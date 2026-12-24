// 엑셀 파일 읽기 · 양식 만들기 (선생님 명단용). 파일은 이 기기 안에서만 읽고 어디로도 보내지 않는다.
// 읽는 것 : .xlsx · 옛 .xls(97~2003) · 엑셀로 저장한 웹 표(HTML) · XML 스프레드시트 · CSV. 바깥 도구를 쓰지 않는다.
(function (root) {
  'use strict';
  var X = {};
  var MAX_FILE = 15 * 1024 * 1024, MAX_ROWS = 5000, MAX_COLS = 200;
  function bad(msg) { var e = new Error(msg); e.user = true; return e; }

  /* ───────── 압축(zip) 풀기 ───────── */

  function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(bad('이 브라우저에서는 엑셀 파일을 읽을 수 없습니다. 크롬이나 사파리를 최신으로 올려 주세요.'));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  /** → { names, text(name) } */
  function unzip(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), end = -1;
    for (var i = u8.length - 22; i >= 0 && i > u8.length - 66000; i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw bad('엑셀 파일이 깨졌거나 다 받아지지 않았습니다.');
    var n = dv.getUint16(end + 10, true), at = dv.getUint32(end + 16, true), files = {};
    for (var k = 0; k < n && at + 46 <= u8.length && dv.getUint32(at, true) === 0x02014b50; k++) {
      var nl = dv.getUint16(at + 28, true);
      var name = new TextDecoder().decode(u8.subarray(at + 46, at + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '');
      files[name.toLowerCase()] = { how: dv.getUint16(at + 10, true), size: dv.getUint32(at + 20, true), at: dv.getUint32(at + 42, true) };
      at += 46 + nl + dv.getUint16(at + 30, true) + dv.getUint16(at + 32, true);
    }
    return {
      has: function (name) { return !!files[name.toLowerCase()]; },
      text: function (name) {
        var f = files[name.toLowerCase()];
        if (!f) return Promise.resolve('');
        var from = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true);
        var body = u8.subarray(from, from + f.size);
        return (f.how === 8 ? inflate(body) : Promise.resolve(body)).then(function (b) { return new TextDecoder().decode(b); });
      },
    };
  }

  /* ───────── .xlsx ───────── */

  function xml(text) { return new DOMParser().parseFromString(text, 'application/xml'); }
  function tags(node, name) { return Array.prototype.slice.call(node.getElementsByTagNameNS('*', name)); }
  /** 글 조각 합치기 (한자 · 일본어 읽는 법 표시 rPh 는 뺀다) */
  function textOf(node) {
    return tags(node, 't').filter(function (t) { return !(t.parentNode && t.parentNode.localName === 'rPh'); }).map(function (t) { return t.textContent; }).join('');
  }
  function colOf(ref) {
    var m = /^([A-Z]+)/.exec(ref || ''), n = 0;
    if (!m) return -1;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64;
    return n - 1;
  }
  function numText(v) { var n = Number(v); return v === '' || !isFinite(n) ? String(v) : String(Math.abs(n) < 1e15 ? +n.toFixed(6) : n); }
  function put(rows, r, c, v) {
    if (r < 0 || c < 0 || r >= MAX_ROWS || c >= MAX_COLS) return;
    while (rows.length <= r) rows.push([]);
    var row = rows[r];
    while (row.length < c) row.push('');
    row[c] = String(v === null || v === undefined ? '' : v).trim();
  }
  function readXlsx(u8) {
    var z = unzip(u8);
    if (!z.has('xl/workbook.xml')) throw bad('엑셀 파일이 아닙니다. 엑셀(.xlsx)로 저장한 파일을 골라 주세요.');
    return Promise.all([z.text('xl/workbook.xml'), z.text('xl/_rels/workbook.xml.rels'), z.text('xl/sharedStrings.xml')]).then(function (t) {
      var rel = {};
      tags(xml(t[1]), 'Relationship').forEach(function (r) { rel[r.getAttribute('Id')] = r.getAttribute('Target'); });
      var strings = t[2] ? tags(xml(t[2]), 'si').map(textOf) : [];
      var list = tags(xml(t[0]), 'sheet').map(function (s) {
        var id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
        var to = rel[id] || '';
        return { name: s.getAttribute('name') || '', path: to.charAt(0) === '/' ? to.slice(1) : 'xl/' + to };
      }).filter(function (s) { return z.has(s.path); });
      return Promise.all(list.map(function (s) {
        return z.text(s.path).then(function (text) {
          var rows = [], nextR = 0;
          tags(xml(text), 'row').forEach(function (row) {
            var r = row.getAttribute('r') ? +row.getAttribute('r') - 1 : nextR, nextC = 0;
            nextR = r + 1;
            tags(row, 'c').forEach(function (c) {
              var at = colOf(c.getAttribute('r')); if (at < 0) at = nextC;
              nextC = at + 1;
              var type = c.getAttribute('t'), v = tags(c, 'v')[0], val = v ? v.textContent : '';
              if (type === 's') val = strings[+val] || '';
              else if (type === 'inlineStr') val = textOf(c);
              else if (type === 'e') val = '';
              else if (type !== 'str' && type !== 'b') val = numText(val);
              put(rows, r, at, val);
            });
          });
          return { name: s.name, rows: rows };
        });
      }));
    });
  }

  /* ───────── 옛 .xls (BIFF8) ───────── */

  /** 옛 파일 상자(CFB)에서 이름으로 꺼내기 */
  function cfb(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var ss = 1 << dv.getUint16(30, true), ms = 1 << dv.getUint16(32, true), cut = dv.getUint32(56, true);
    var sec = function (n) { return (n + 1) * ss; };
    var fatSecs = [], i, j;
    for (i = 0; i < 109; i++) { var f = dv.getUint32(76 + i * 4, true); if (f < 0xfffffffa) fatSecs.push(f); }
    var dif = dv.getUint32(68, true), guard = 0;
    while (dif < 0xfffffffa && guard++ < 1000 && sec(dif) + ss <= u8.length) {
      for (j = 0; j < ss / 4 - 1; j++) { var g = dv.getUint32(sec(dif) + j * 4, true); if (g < 0xfffffffa) fatSecs.push(g); }
      dif = dv.getUint32(sec(dif) + ss - 4, true);
    }
    var fat = [];
    fatSecs.forEach(function (s) { for (var k = 0; k < ss / 4 && sec(s) + k * 4 + 4 <= u8.length; k++) fat.push(dv.getUint32(sec(s) + k * 4, true)); });
    var chain = function (start, table, size, read) {
      var parts = [], total = 0, seen = 0;
      for (var s = start; s < 0xfffffffa && seen++ <= table.length; s = table[s]) { var p = read(s); parts.push(p); total += p.length; if (size && total >= size) break; }
      var out = new Uint8Array(total), at = 0;
      parts.forEach(function (p) { out.set(p, at); at += p.length; });
      return size ? out.subarray(0, size) : out;
    };
    var big = function (start, size) { return chain(start, fat, size, function (s) { return u8.subarray(sec(s), sec(s) + ss); }); };
    var dir = big(dv.getUint32(48, true)), dd = new DataView(dir.buffer, dir.byteOffset, dir.byteLength), ent = {}, rootEnt = null;
    for (i = 0; i + 128 <= dir.length; i += 128) {
      var nl = dd.getUint16(i + 64, true);
      if (!nl) continue;
      var e = { name: new TextDecoder('utf-16le').decode(dir.subarray(i, i + Math.max(0, nl - 2))), type: dir[i + 66], start: dd.getUint32(i + 116, true), size: dd.getUint32(i + 120, true) };
      if (e.type === 5) rootEnt = e;
      ent[e.name.toLowerCase()] = e;
    }
    var miniFat = null, mini = null;
    return {
      has: function (n) { return !!ent[n.toLowerCase()]; },
      get: function (n) {
        var e = ent[n.toLowerCase()];
        if (e.size >= cut) return big(e.start, e.size);
        if (!mini) {
          var mf = big(dv.getUint32(60, true)), md = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
          miniFat = [];
          for (var k = 0; k + 4 <= mf.length; k += 4) miniFat.push(md.getUint32(k, true));
          mini = big(rootEnt.start, rootEnt.size);
        }
        return chain(e.start, miniFat, e.size, function (s) { return mini.subarray(s * ms, s * ms + ms); });
      },
    };
  }
  function rk(v) {
    var n;
    if (v & 2) n = v >> 2;
    else { var b = new DataView(new ArrayBuffer(8)); b.setInt32(4, v & ~3, true); n = b.getFloat64(0, true); }
    return v & 1 ? n / 100 : n;
  }
  function readXls(u8) {
    var box = cfb(u8);
    if (box.has('EncryptedPackage')) throw bad('암호가 걸린 엑셀 파일입니다. 엑셀에서 열어 암호를 풀고 다시 저장한 파일을 골라 주세요.');
    if (!box.has('Workbook')) throw bad(box.has('Book') ? '아주 예전 엑셀 형식입니다. 엑셀에서 [다른 이름으로 저장 → .xlsx]로 바꿔 주세요.' : '엑셀 파일이 아닙니다. 엑셀(.xlsx)로 저장한 파일을 골라 주세요.');
    var d = box.get('Workbook'), dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    var strings = [], sheets = [], cur = null, byPos = {}, last = null, at = 0;
    /** 문자열 표(SST)는 여러 조각(CONTINUE)으로 나뉜다 : 글 가운데서 끊기면 다음 조각 첫 글자에 글자 폭 표시가 다시 온다 */
    var readSst = function (chunks) {
      var ci = 0, p = 8, c = chunks[0];
      var hop = function () { while (c && p >= c.length) { p -= c.length; c = chunks[++ci]; } };
      var u8at = function () { hop(); return c ? c[p++] : 0; };
      var u16 = function () { return u8at() | (u8at() << 8); };
      var u32 = function () { return u16() + u16() * 65536; };
      var count = c.length >= 8 ? new DataView(c.buffer, c.byteOffset).getUint32(4, true) : 0;
      for (var i = 0; i < count && c; i++) {
        var len = u16(), fl = u8at(), runs = fl & 8 ? u16() : 0, ext = fl & 4 ? u32() : 0, wide = fl & 1, s = '';
        while (len > 0 && c) {
          if (p >= c.length) { c = chunks[++ci]; p = 0; if (!c) break; wide = c[p++] & 1; }
          var can = Math.min(len, wide ? (c.length - p) >> 1 : c.length - p);
          if (!can) { p = c.length; continue; }
          for (var k = 0; k < can; k++) { s += String.fromCharCode(wide ? c[p] | (c[p + 1] << 8) : c[p]); p += wide ? 2 : 1; }
          len -= can;
        }
        p += runs * 4 + ext;
        strings.push(s);
      }
    };
    var sst = null;
    var uni = function (o) { // 글자 수(2) · 폭 표시(1) · 글
      var n = dv.getUint16(o, true), w = d[o + 2] & 1, s = '';
      for (var i = 0; i < n; i++) s += String.fromCharCode(w ? dv.getUint16(o + 3 + i * 2, true) : d[o + 3 + i]);
      return s;
    };
    while (at + 4 <= d.length) {
      var id = dv.getUint16(at, true), len = dv.getUint16(at + 2, true), o = at + 4;
      if (o + len > d.length) break;
      if (sst && id !== 0x3c) { readSst(sst); sst = null; }
      if (byPos[at]) cur = byPos[at];
      if (id === 0x2f) throw bad('암호가 걸린 엑셀 파일입니다. 엑셀에서 열어 암호를 풀고 다시 저장한 파일을 골라 주세요.');
      else if (id === 0x85) {
        var nl = d[o + 6], w = d[o + 7] & 1, nm = '';
        for (var q = 0; q < nl; q++) nm += String.fromCharCode(w ? dv.getUint16(o + 8 + q * 2, true) : d[o + 8 + q]);
        var sh = { name: nm, rows: [] };
        if (d[o + 5] === 0) { sheets.push(sh); byPos[dv.getUint32(o, true)] = sh; }
      } else if (id === 0xfc) sst = [d.subarray(o, o + len)];
      else if (id === 0x3c && sst) sst.push(d.subarray(o, o + len));
      else if (cur && len >= 6) {
        var r = dv.getUint16(o, true), col = dv.getUint16(o + 2, true);
        if (id === 0xfd) put(cur.rows, r, col, strings[dv.getUint32(o + 6, true)] || '');
        else if (id === 0x204) put(cur.rows, r, col, uni(o + 6));
        else if (id === 0x27e) put(cur.rows, r, col, numText(rk(dv.getInt32(o + 6, true))));
        else if (id === 0xbd) for (var m = 0; m < (len - 6) / 6; m++) put(cur.rows, r, col + m, numText(rk(dv.getInt32(o + 4 + m * 6 + 2, true))));
        else if (id === 0x203) put(cur.rows, r, col, numText(dv.getFloat64(o + 6, true)));
        else if (id === 0x06) { if (dv.getUint16(o + 12, true) !== 0xffff) put(cur.rows, r, col, numText(dv.getFloat64(o + 6, true))); else last = [r, col]; }
      }
      if (id === 0x207 && cur && last) { put(cur.rows, last[0], last[1], uni(o)); last = null; }
      at = o + len;
    }
    return sheets;
  }

  /* ───────── 웹 표 · XML · CSV ───────── */

  function decode(u8) {
    if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('euc-kr').decode(u8); }
  }
  function readMarkup(text) {
    if (/<(\w+:)?Workbook[\s>]/.test(text)) {   // 엑셀 2003 XML
      return tags(xml(text), 'Worksheet').map(function (ws) {
        var rows = [], r = 0;
        tags(ws, 'Row').forEach(function (row) {
          var ix = row.getAttribute('ss:Index'), c = 0;
          if (ix) r = +ix - 1;
          tags(row, 'Cell').forEach(function (cell) {
            var ci = cell.getAttribute('ss:Index'); if (ci) c = +ci - 1;
            var v = tags(cell, 'Data')[0];
            put(rows, r, c, v ? v.textContent : '');
            c += 1 + (+cell.getAttribute('ss:MergeAcross') || 0);
          });
          r++;
        });
        return { name: ws.getAttribute('ss:Name') || '', rows: rows };
      });
    }
    var doc = new DOMParser().parseFromString(text, 'text/html');
    return Array.prototype.map.call(doc.querySelectorAll('table'), function (t, i) {
      var rows = [], busy = {};
      Array.prototype.forEach.call(t.rows, function (tr, r) {
        var c = 0;
        Array.prototype.forEach.call(tr.cells, function (td) {
          while (busy[r + ',' + c]) c++;
          put(rows, r, c, td.textContent.replace(/\s+/g, ' '));
          var rs = Math.min(td.rowSpan || 1, 500), cs = Math.min(td.colSpan || 1, 100);
          for (var a = 0; a < rs; a++) for (var b = 0; b < cs; b++) busy[(r + a) + ',' + (c + b)] = 1;
          c += cs;
        });
      });
      return { name: '표 ' + (i + 1), rows: rows };
    });
  }
  function readCsv(text) {
    var head = text.split(/\r?\n/, 1)[0], sep = head.indexOf('\t') >= 0 ? '\t' : head.indexOf(',') < 0 && head.indexOf(';') >= 0 ? ';' : ',';
    var rows = [], row = [], cell = '', q = false;
    var endCell = function () { row.push(cell.trim()); cell = ''; };
    for (var i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
      var ch = text[i];
      if (q) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (ch === '"' && !cell.trim()) { q = true; cell = ''; }
      else if (ch === sep) endCell();
      else if (ch === '\n') { endCell(); rows.push(row); row = []; }
      else if (ch !== '\r') cell += ch;
    }
    if (cell || row.length) { endCell(); rows.push(row); }
    return [{ name: 'CSV', rows: rows }];
  }

  /** 파일 → Promise<[{ name, rows: [[글, …], …] }]> */
  X.read = function (file) {
    if (/\.(hwpx?|pdf|cell|hcell|numbers|show|docx?)$/i.test(file.name || '')) return Promise.reject(bad('엑셀 파일이 아닙니다. 그 프로그램에서 [다른 이름으로 저장 → 엑셀(.xlsx)]로 바꾼 파일을 골라 주세요.'));
    if (file.size > MAX_FILE) return Promise.reject(bad('파일이 너무 큽니다 (15MB까지).'));
    return file.arrayBuffer().then(function (b) {
      var u8 = new Uint8Array(b);
      if (!u8.length) throw bad('빈 파일입니다.');
      if (u8[0] === 0x50 && u8[1] === 0x4b) return readXlsx(u8);
      if (u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) return readXls(u8);
      var text = decode(u8).replace(/^\uFEFF/, '');
      return /^\s*</.test(text) ? readMarkup(text) : readCsv(text);
    }).catch(function (e) { throw e && e.user ? e : bad('엑셀 파일을 읽지 못했습니다. 엑셀에서 열어 [다른 이름으로 저장 → .xlsx]로 저장한 뒤 다시 골라 주세요.'); });
  };

  /* ───────── 양식 만들기 (.xlsx) ───────── */

  var CRC = null;
  function crc32(u8) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var x = 0xffffffff;
    for (var i = 0; i < u8.length; i++) x = CRC[(x ^ u8[i]) & 255] ^ (x >>> 8);
    return (x ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cen = [], at = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f[0]), body = enc.encode(f[1]), crc = crc32(body);
      var h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, body.length, true); h.setUint16(26, nm.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, body.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true);
      parts.push(h.buffer, nm, body); cen.push(c.buffer, nm);
      at += 30 + nm.length + body.length;
    });
    var size = cen.reduce(function (n, p) { return n + p.byteLength; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function esc(s) { return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colName(i) { var s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  /** sheets = [{ name, widths: [], rows: [[…]], head: 첫 줄을 제목으로 }] → Blob */
  X.write = function (sheets) {
    var NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    var files = [
      ['[Content_Types].xml', XH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', XH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', XH + '<workbook ' + NS + ' xmlns:r="' + REL + '"><sheets>' + sheets.map(function (s, i) { return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', XH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('')
        + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', XH + '<styleSheet ' + NS + '><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
        + '<fill><patternFill patternType="solid"><fgColor rgb="FFEDE7FA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf></cellXfs></styleSheet>'],
    ];
    sheets.forEach(function (s, i) {
      var rows = s.rows.map(function (row, r) {
        return '<row r="' + (r + 1) + '">' + row.map(function (v, c) {
          var ref = ' r="' + colName(c) + (r + 1) + '"' + (s.head && r === 0 ? ' s="1"' : '');
          if (v === '' || v === null || v === undefined) return '';
          return typeof v === 'number' ? '<c' + ref + '><v>' + v + '</v></c>' : '<c' + ref + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
        }).join('') + '</row>';
      }).join('');
      files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', XH + '<worksheet ' + NS + '>' + (s.head ? '<sheetViews><sheetView workbookViewId="0"' + (i === 0 ? ' tabSelected="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '')
        + (s.widths ? '<cols>' + s.widths.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' : '') + '<sheetData>' + rows + '</sheetData></worksheet>']);
    });
    return zip(files);
  };

  /* ───────── 표에서 학생 찾기 (우리 양식 · 나이스 명렬표 · 학년 전체 명단) ─────────
   * 제목 줄(번호 · 성명 …)이 어디에 있든 찾고, 한 줄에 두 단(번호 성명 | 번호 성명)이 있어도 읽는다.
   * 번호 · 이름 · 학번(없으면 학년 · 반 · 번호로 만듦) · 수강 과목만 꺼내고, 생년월일 같은 나머지는 버린다. */
  function flat(s) { return String(s || '').replace(/[\s()（）·.\-_/*]/g, ''); }
  var IS = {
    name: /^(학생)?(성명|이름|학생명)(한글)?$/, no: /^(출석)?번호?$|^no$/i, sid: /^학번$|^학생번호$/, grade: /^학년$/, cls: /^(반|학급|반명|학반)$/, both: /^학년반$/, subs: /^(수강|이수|선택)?과목(명)?$/, out: /^(비고|학적(상태|변동|구분)?|변동(사항)?|구분)$/,
    tel: /^(학부모|보호자|어머니|아버지|모|부|어머님|아버님)(님)?(의)?(전화|연락처|휴대폰|휴대전화|핸드폰|전화번호|휴대폰번호|휴대전화번호|핸드폰번호)$/,   // 학부모 전화 (opt.tel 일 때만 읽는다)
  };
  var GONE = /전출|자퇴|퇴학|제적|휴학|유예|면제/;
  function int(v) { var m = /\d+/.exec(String(v || '')); return m ? parseInt(m[0], 10) : 0; }
  function pad2(n) { return ('0' + n).slice(-2); }
  /** opt = { grade, cls(반), subjects: [과목 이름], sidLen(우리 학교 학번 자릿수) } → { list, bad, gone, hasSubjects } */
  X.students = function (sheets, opt) {
    opt = opt || {};
    var subjects = opt.subjects || [], seen = {}, out = { list: [], bad: [], gone: [], hasSubjects: false };
    sheets.forEach(function (sh) {
      var blocks = null, title = { grade: 0, cls: 0 };
      sh.rows.forEach(function (row, r) {
        var keys = row.map(flat);
        var names = keys.map(function (k, i) { return IS.name.test(k) ? i : -1; }).filter(function (i) { return i >= 0; });
        var hasId = keys.some(function (k) { return IS.no.test(k) || IS.sid.test(k); });
        if (names.length && hasId) {
          blocks = names.map(function (nc, b) {
            var from = b ? names[b - 1] + 1 : 0, to = b + 1 < names.length ? names[b + 1] : row.length;
            // 다음 단의 번호 칸부터는 다음 단 것이다
            if (b + 1 < names.length) for (var x = nc + 1; x < to; x++) if (IS.no.test(keys[x]) || IS.sid.test(keys[x])) { to = x; break; }
            if (b) for (var y = from; y < nc; y++) if (IS.no.test(keys[y]) || IS.sid.test(keys[y]) || IS.grade.test(keys[y])) { from = y; break; }
            var find = function (re) { for (var i = nc - 1; i >= from; i--) if (re.test(keys[i])) return i; for (i = nc + 1; i < to; i++) if (re.test(keys[i])) return i; return -1; };
            var subs = [];
            subjects.forEach(function (s) { for (var i = from; i < to; i++) if (keys[i] && keys[i] === flat(s)) subs.push([s, i]); });
            var o = { name: nc, no: find(IS.no), sid: find(IS.sid), grade: find(IS.grade), cls: find(IS.cls), both: find(IS.both), list: find(IS.subs), out: find(IS.out), subs: subs, g: 0, c: 0 };
            o.tels = [];
            if (opt.tel) for (var ti = from; ti < to; ti++) { var tm = IS.tel.exec(keys[ti]); if (tm) o.tels.push([/^(어머|모)/.test(tm[1]) ? '어머니' : /^(아버|부$)/.test(tm[1]) ? '아버지' : '', ti]); }
            if (o.tels.length) out.hasTel = true;
            if (subs.length || o.list >= 0) out.hasSubjects = true;
            return o;
          });
          return;
        }
        if (!blocks) {   // 제목에 적힌 '2학년 3반'
          var m = /(\d)\s*학년\s*(\d{1,2})\s*반/.exec(row.join(' '));
          if (m) title = { grade: +m[1], cls: +m[2] };
          return;
        }
        blocks.forEach(function (b) {
          var get = function (i) { return i >= 0 ? String(row[i] || '').trim() : ''; };
          if (get(b.grade)) b.g = int(get(b.grade));   // 합친 칸은 첫 줄에만 값이 있다
          if (get(b.cls)) b.c = int(get(b.cls));
          var both = /(\d)\D+(\d{1,2})/.exec(get(b.both));
          if (both) { b.g = +both[1]; b.c = +both[2]; }
          var raw = get(b.name);
          if (!raw) return;
          var name = raw.replace(/\([^)]*\)|（[^）]*）/g, ' ').replace(/[^가-힣A-Za-z\s·]/g, '').replace(/\s+/g, ' ').trim();
          if (/^[가-힣](\s[가-힣])+$/.test(name)) name = name.replace(/\s/g, '');   // '김 하 나'
          var no = int(get(b.no)), sid = get(b.sid).replace(/\s/g, '');
          if (!name || name.length > 20 || /^(합계|총계|소계|계|이상|이하여백|담임.*)$/.test(name.replace(/\s/g, ''))) return;
          if (!no && !sid) return;
          if (GONE.test(raw + ' ' + get(b.out))) { out.gone.push((no ? no + '번 ' : '') + name); return; }
          var g = b.g || title.grade || opt.grade || 0, c = b.c || title.cls || opt.cls || 0;
          if (!/^\d{4,10}$/.test(sid)) {
            if (!g || !c || !no) { out.bad.push((no ? no + '번 ' : '') + name + ' (학번을 알 수 없음)'); return; }
            sid = String(g) + (opt.sidLen === 4 ? String(c) : pad2(c)) + pad2(no);
          }
          if (seen[sid]) { if (seen[sid] !== name) out.bad.push(name + ' (학번 ' + sid + '이 두 번 나옴)'); return; }
          seen[sid] = name;
          var subs = b.subs.filter(function (x) { return get(x[1]) && !/^(x|n|-|0|아니오|없음)$/i.test(get(x[1])); }).map(function (x) { return x[0]; });
          get(b.list).split(/[,，、\/]/).forEach(function (s) {
            s = s.trim(); if (!s) return;
            var k = subjects.filter(function (x) { return flat(x) === flat(s); })[0];
            if (!k) out.bad.push(name + ' (없는 과목 : ' + s + ')'); else if (subs.indexOf(k) < 0) subs.push(k);
          });
          var tels = [];
          (b.tels || []).forEach(function (t) {
            String(row[t[1]] || '').split(/[,\n\/]/).forEach(function (v) {
              var num = /\+?\d[\d\s().-]{6,}\d/.exec(v);
              if (num) tels.push({ who: v.replace(num[0], ' ').replace(/[^가-힣A-Za-z\s]/g, ' ').trim().slice(0, 10) || t[0], tel: num[0].trim() });
            });
          });
          var one = { no: no, name: name, sid: sid, grade: g, cls: c, subjects: subs };
          if (tels.length) one.tels = tels.slice(0, 2);
          out.list.push(one);
        });
      });
    });
    out.list.sort(function (x, y) { return x.sid.length - y.sid.length || (x.sid < y.sid ? -1 : 1); });   // 두 단으로 된 표도 번호 차례로
    return out;
  };

  root.UBX = X;
})(typeof self !== 'undefined' ? self : globalThis);
