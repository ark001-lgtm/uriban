/**
 * names.js — 이름표 : 이름 보호를 켠 학년에 토큰을 이름으로 바꿔 보이는 곳 (2026-12-28 선생님 요청). 선생님 앱만 쓴다. 서버 쪽은 gas/Token.js
 *
 *  · 서버에는 토큰(S-7F3K2QM)만 있고, 이름 · 번호 · 학번 · 학부모 전화는 이 기기에만 있다.
 *  · 저장 : 선생님 비밀번호로 잠가서(PBKDF2 → AES-GCM) 기기에 둔다. 로그인할 때 풀고, 푼 것은 이 창에만 있다 → 창을 닫으면 사라진다.
 *  · 바꾸는 곳은 서버와 주고받는 한 곳뿐이다 : 온 것(into)은 토큰 → 학번 · 이름, 보내는 것(out)은 학번 → 토큰. 그래서 다른 화면은 예전과 똑같이 학번과 이름으로 그린다.
 *  · 이름이 있어야 하는 일(명단 넣기 · 이름 고치기 · 전화 · 새 학년)은 여기서 가로채 이 기기에만 적고, 서버에는 학번만 보낸다.
 *  · 이름표가 없는 기기에서는 이름 대신 토큰이 보인다. 명단 엑셀을 다시 고르면 같은 토큰이 나오므로 이름표가 되살아난다.
 */
(function () {
  'use strict';
  var UB = self.UB, ON = 'uriban:t:tok', BOX = 'uriban:t:names', KEY = 'uriban:t:nk', TOK = /@{0,2}S-[A-HJKMNP-Z2-9]{7}/g, ONE = /^S-[A-HJKMNP-Z2-9]{7}$/;
  // T = { 토큰 : { n 이름, no 번호, h 학번, y 학년도, r 우리 반(1), a 교과 계정 있음(1), t [{ who, tel }] } }, H = 지금 학년도의 { 학번 : 토큰 }
  var T = {}, H = {}, salt = '', locked = false, ready = Promise.resolve(), plain = [];

  function lget(k) { try { return self.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lset(k, v) { try { if (v) self.localStorage.setItem(k, v); else self.localStorage.removeItem(k); } catch (e) { /* 이번 창에서만 */ } }
  function sget(k) { try { return self.sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function sset(k, v) { try { if (v) self.sessionStorage.setItem(k, v); else self.sessionStorage.removeItem(k); } catch (e) { /* 이번 화면에서만 */ } }
  function parse(t) { try { return JSON.parse(t); } catch (e) { return null; } }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function bytes(t) { var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; }

  function index() {
    H = {}; plain = [];
    Object.keys(T).forEach(function (t) { var e = T[t]; if (e.y !== salt) return; H[e.h] = t; if (e.n.length >= 3) plain.push([e.n, '@' + t]); });
    plain.sort(function (a, b) { return b[0].length - a[0].length; });
  }

  /* ───────── 잠가서 저장 ───────── */

  function derive(pw, s) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(s), iterations: 310000 }, k, 256); }).then(b64);
  }
  function aes(k) { return crypto.subtle.importKey('raw', bytes(k), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function newSalt() { return b64(crypto.getRandomValues(new Uint8Array(16))); }
  /** 이 창에 적고, 열쇠가 있으면 잠가서 기기에도 둔다 → 기기에 저장했는지 */
  function save() {
    index();
    sset(BOX, JSON.stringify(T));
    if (N.changed) N.changed();   // 띄워 둔 교과 앱에도 다시 건넨다
    return ready.then(function () {
      var k = parse(sget(KEY)), iv = crypto.getRandomValues(new Uint8Array(12));
      if (!k) return false;
      return aes(k.k).then(function (key) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(T))); })
        .then(function (d) { lset(BOX, JSON.stringify({ v: 1, s: k.s, i: b64(iv), d: b64(d) })); locked = false; return true; });
    });
  }

  var N = UB.names = {
    on: function () { return !!salt; },
    /** 서버가 알려 준 이 학년의 학년도 ('' 이면 이름 보호를 켜지 않은 학년) */
    mode: function (y) {
      y = String(y || '');
      if (y === salt) return;
      UB.forgetSaved();   // 예전 방식으로 저장해 둔 화면(이름이 들어 있음)을 기기에서 지운다
      lset(ON, y); salt = y;
      index();
      UB.forgetSaved();
    },
    /** 로그인할 때 : 비밀번호로 이름표를 연다. 이 기기에 이름표가 없으면 기다리지 않는다 */
    unlock: function (pw) {
      var box = parse(lget(BOX)), s = (box && box.s) || newSalt();
      var p = derive(pw, s).then(function (k) {
        sset(KEY, JSON.stringify({ k: k, s: s }));
        if (!box) return;
        return aes(k).then(function (key) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.i) }, key, bytes(box.d)); }).then(function (d) {
          T = parse(new TextDecoder().decode(d)) || {}; locked = false;
          sset(BOX, JSON.stringify(T));
          index();
        }, function () { locked = true; });   // 비밀번호를 다른 기기에서 바꾼 것 : 명단을 다시 고르면 새로 만들어진다
      });
      ready = p.catch(function () { /* 이 창에서만 쓴다 */ });
      return box ? ready : Promise.resolve();
    },
    /** 비밀번호를 바꾼 뒤 : 새 비밀번호로 다시 잠근다 */
    rekey: function (pw) {
      var s = newSalt();
      ready = derive(pw, s).then(function (k) { sset(KEY, JSON.stringify({ k: k, s: s })); }).catch(function () {});
      return ready.then(function () { return Object.keys(T).length ? save() : false; });
    },
    /** 이 기기의 이름표 : { n 우리 반, kept 기기에 저장되는지, locked 열지 못했는지 } */
    state: function () { return { n: Object.keys(T).filter(function (t) { return T[t].r && T[t].y === salt; }).length, kept: !!sget(KEY), locked: locked }; },
    knows: function () { return Object.keys(H).length > 0; },
    /** 화면에 보일 학번 (지난 학년 학생은 토큰으로 다루므로) */
    hak: function (sid) { return T[sid] ? T[sid].h : sid; },
    blank: function (sid) { return ONE.test(sid); },
    clear: function () { T = {}; index(); sset(BOX, ''); lset(BOX, ''); locked = false; UB.forgetSaved(); },
    shut: function () { T = {}; index(); sset(BOX, ''); sset(KEY, ''); },   // 로그아웃 : 잠근 것만 남긴다
  };

  /* ───────── 온 것 : 토큰 → 학번 · 이름 ───────── */

  function show(s) {
    if (s.indexOf('S-') < 0) return s;
    return s.replace(TOK, function (t) {
      var at = t.lastIndexOf('@') + 1, b = t.slice(at), e = T[b];
      if (!e) return b;
      if (at) return (at === 2 && e.no ? e.no + '번 ' : '') + e.n;
      return e.y === salt ? e.h : b;   // 지난 학년 학생은 토큰 그대로 (지금 학생과 학번이 같을 수 있다)
    });
  }
  var KEEP = { token: 1, viewToken: 1, url: 1 };
  function walk(v) {
    if (typeof v === 'string') return show(v);
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    var o = {}, e = typeof v.sid === 'string' ? T[v.sid] : null;
    Object.keys(v).forEach(function (k) { o[show(k)] = KEEP[k] ? v[k] : walk(v[k]); });
    if (e) {
      if ('no' in o) o.no = e.no || 0;
      if ('cls' in o && o.cls) o.cls = String(e.no || '·');
    }
    return o;
  }
  /** 서버는 번호를 몰라 토큰 차례로 준다 → 번호 차례, 그다음 수업 학생은 학번 차례 */
  function order(l) { return Array.isArray(l) ? l.sort(function (a, b) { return a.k !== b.k && (a.k || b.k) ? (a.k ? 1 : -1) : (a.no || 99) - (b.no || 99) || (a.sid < b.sid ? -1 : 1); }) : l; }
  function sorted(action, o) {
    if (action === 't.students' || (o.list && 'parents' in o)) { order(o.list); order(o.left); }
    if (o.students && o.students.list) { order(o.students.list); order(o.students.left); }
    if (action === 't.noticeStatus') order(o.people);
    if (action === 't.accounts') o.list.sort(function (a, b) { return a.sid < b.sid ? -1 : 1; });
    if (o.accounts && o.accounts.list) o.accounts.list.sort(function (a, b) { return a.sid < b.sid ? -1 : 1; });
    if (o.groups) Object.keys(o.groups).forEach(function (k) { order(o.groups[k]); });
    return o;
  }
  /** 교과 앱 계정이 있는 학생 표시 (명단에서 지울 때 이름표를 남길지) */
  function learn(action, j) {
    var l = action === 't.accounts' ? j.list : j.accounts && j.accounts.list, changed = false;
    if (!Array.isArray(l)) return false;
    l.forEach(function (x) {
      var e = T[x.sid];
      if (e && !e.a) { e.a = 1; changed = true; }
    });
    return changed;
  }
  function modeOf(j) {
    if (j.me && j.me.role === 't' && 'tok' in j.me) N.mode(j.me.tok);
    if (j.year && 'tok' in j.year) N.mode(j.year.tok);
  }
  function into(action, j, body) {
    var parts = action === 'many' && Array.isArray(j.results) ? j.results.map(function (r, i) { return [((body.calls || [])[i] || [])[0], r]; }) : [[action, j]], fresh = false;
    parts.forEach(function (p) { if (p[1] && p[1].ok !== false) modeOf(p[1]); });
    if (!salt && !Object.keys(T).length) return j;
    parts.forEach(function (p) { if (salt && p[1] && p[1].ok !== false && !(body && body.past) && learn(p[0], p[1])) fresh = true; });
    if (fresh) save();
    if (action === 't.tokens') return j;
    if (action !== 'many') return sorted(action, walk(j));
    var out = Object.assign({}, j);
    out.results = parts.map(function (p) { return p[1] && p[1].ok !== false ? sorted(p[0], walk(p[1])) : walk(p[1]); });
    return out;
  }

  /* ───────── 보내는 것 : 학번 → 토큰 ───────── */

  var RAW = { 't.tokens': 1, 't.studentsPaste': 1, 't.yearStart': 1, 't.accountsSave': 1 };   // accountsSave : 처음 보는 학번의 반을 서버가 알아야 해서   // 학번을 그대로 보내는 일
  /** 선생님만 보는 글 : 우리 반 학생 이름이 있으면 토큰으로 바꿔 저장한다 (볼 때는 다시 이름으로) */
  function hide(o, keys) {
    keys.forEach(function (k) {
      if (typeof o[k] !== 'string') return;
      var s = o[k];
      plain.forEach(function (p) { if (s.indexOf(p[0]) >= 0) s = s.split(p[0]).join(p[1]); });
      if (s !== o[k] && !((k === 'title' || k === 'topic') && s.length > 60)) o[k] = s;   // 짧은 칸은 넘치면 그대로
    });
    return o;
  }
  function priv(action, b) {
    if (action === 't.crecSave' && b.row) hide(b.row, ['text', 'topic']);
    if (action === 't.counselMemo') hide(b, ['memo']);
    if (action === 't.save' && b.row && (b.tab === 'notes' || b.tab === 'todos' || b.tab === 'attendance' || (b.tab === 'events' && b.row.target === '선생님'))) hide(b.row, ['title', 'body', 'memo']);
    return b;
  }
  function conv(v) {
    if (Array.isArray(v)) return v.map(conv);
    if (!v || typeof v !== 'object') return v;
    var o = {};
    Object.keys(v).forEach(function (k) {
      var x = v[k];
      if (k === 'sid' && typeof x === 'string') o[k] = H[x] || x;
      else if (k === 'sids' && Array.isArray(x)) o[k] = x.map(function (s) { return H[s] || s; });
      else if (k === 'marks' && x && typeof x === 'object') { o[k] = {}; Object.keys(x).forEach(function (s) { o[k][H[s] || s] = x[s]; }); }
      else o[k] = conv(x);
    });
    return o;
  }
  function out(action, body) { return !salt || !body || RAW[action] || body.past ? body : priv(action, conv(body)); }
  UB.lens = { into: into, out: out };

  /* ───────── 이름이 있어야 하는 일은 이 기기에서 ───────── */

  var api = UB.api;
  function call(action, body) { return api.call(UB, action, body); }
  function tidy(n) { return String(n || '').replace(/[^가-힣A-Za-z\s·]/g, '').trim().slice(0, 20); }
  /** 한 줄에 '번호 이름 학번' (서버의 rosterLines_ 와 같은 규칙) */
  function lines(text) {
    var list = [], skipped = [];
    String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String).slice(0, 60).forEach(function (line) {
      var no = 0, sid = '', name = [];
      line.split(/[\t,]+|\s+/).filter(String).forEach(function (p) {
        if (/^\d{4,10}$/.test(p) && !sid) sid = p; else if (/^\d{1,2}(번)?$/.test(p) && !no) no = parseInt(p, 10); else name.push(p);
      });
      name = tidy(name.join(' '));
      if (!sid || !name) skipped.push(line); else list.push({ no: no, name: name, sid: sid });
    });
    return { list: list, skipped: skipped };
  }
  function haks(l) { return l.map(function (x) { return x.sid; }).join('\n'); }
  /** 학번들 → { 학번 : 토큰 } (서버에 물어본다. 한 번에 300개씩) */
  function tokens(sids) {
    var toks = {}, next = function (i) {
      if (i >= sids.length) return Promise.resolve(toks);
      return call('t.tokens', { sids: sids.slice(i, i + 300) }).then(function (r) { Object.assign(toks, r.toks); return next(i + 300); });
    };
    return next(0);
  }
  /** 이름표 되살리기 (다른 기기 · 지워졌을 때) : 명단 파일의 학번을 토큰으로 바꿔, 지금 화면에 토큰으로 보이는 학생만 채운다. 서버의 것은 바꾸지 않는다 → 되살린 수
   *  list = 파일의 [{ no, name, sid }], cls · acc = 우리 반 명단 · 교과 계정의 sid 들 */
  N.restore = function (list, cls, acc) {
    var want = {}, ask = list.filter(function (x) { return !H[x.sid]; }), n = 0;
    cls.concat(acc).forEach(function (s) { if (ONE.test(s) && !T[s]) want[s] = 1; });
    if (!salt || !ask.length || !Object.keys(want).length) return Promise.resolve(0);
    return tokens(ask.map(function (x) { return x.sid; })).then(function (toks) {
      ask.forEach(function (x) {
        var t = toks[x.sid];
        if (!want[t]) return;
        T[t] = { n: tidy(x.name), no: x.no || 0, h: x.sid, y: salt, a: acc.indexOf(t) >= 0 ? 1 : 0 };
        if (cls.indexOf(t) >= 0) {
          T[t].r = 1;
          T[t].t = (x.tels || []).map(function (y) { return { who: String(y.who || '').slice(0, 10), tel: tel(y.tel) }; }).filter(function (y) { return y.tel; });   // 파일에 학부모 전화가 있으면 함께
        }
        n++;
      });
      if (!n) return 0;
      UB.forgetSaved();
      return save().then(function () { return n; });
    });
  };
  /** 이름표에 넣기 [{ no, name, sid 학번 }] : 토큰은 서버에 물어본다 (이름은 보내지 않는다). acc : 교과 계정 (우리 반 표시를 하지 않는다) */
  function put(list, acc) {
    return tokens(list.map(function (x) { return x.sid; })).then(function (toks) {
      list.forEach(function (x) {
        var t = toks[x.sid], e = T[t] || {};
        if (!t) return;
        T[t] = { n: x.name, no: x.no || e.no || 0, h: x.sid, y: salt, a: acc || e.a ? 1 : 0, t: e.t };
        if (!acc || e.r) T[t].r = 1;
      });
      UB.forgetSaved();   // 토큰으로 저장해 둔 화면을 버린다
      return save();
    });
  }
  /** '1012345678' → '010-1234-5678' (서버의 telFix_ 와 같은 규칙) */
  function tel(v) {
    var d = String(v || '').replace(/[^0-9+]/g, '');
    if (d.indexOf('+82') === 0) d = '0' + d.slice(3).replace(/^0/, '');
    if (/^1[0-9]\d{7,8}$/.test(d)) d = '0' + d;
    if (!/^0\d{8,11}$/.test(d)) return '';
    var a = d.indexOf('02') === 0 ? 2 : /^050\d{9}$/.test(d) ? 4 : 3;
    return d.slice(0, a) + '-' + d.slice(a, d.length - 4) + '-' + d.slice(-4);
  }
  function tels() { var o = {}; Object.keys(H).forEach(function (h) { var e = T[H[h]]; if (e.r && e.t && e.t.length) o[h] = e.t; }); return { tels: o }; }
  function stop(msg) { return Promise.reject(new Error(msg)); }

  var HERE = {
    't.studentsPaste': function (b) {
      var p = lines(b.text);
      if (!p.list.length) return stop('읽은 줄이 없습니다. 한 줄에 "번호 이름 학번" 으로 넣어 주세요.');
      return put(p.list).then(function () { return call('t.studentsPaste', { text: haks(p.list) }); }).then(function (r) { r.skipped = p.skipped.concat(r.skipped); return r; });
    },
    't.studentSave': function (b) {
      var t = H[b.sid], e = T[t], name = tidy(b.name), body = { sid: b.sid };
      if (!name) return stop('이름을 적어 주세요.');
      if (!e) return stop('이 기기에는 이 학생의 이름표가 없습니다. 명단 엑셀 파일을 먼저 골라 주세요.');
      var no = parseInt(b.no, 10);
      e.n = name;
      if (e.r) e.no = no > 0 && no < 100 ? no : 0;
      if (Array.isArray(b.subjects)) body.subjects = b.subjects;
      UB.forgetSaved();
      return save().then(function () { return call('t.studentSave', body); });
    },
    't.studentDel': function (b) {
      var t = H[b.sid];
      return call('t.studentDel', b).then(function (r) {
        if (b.cls && T[t]) { if (b.acc || !T[t].a) delete T[t]; else { delete T[t].r; delete T[t].t; T[t].no = 0; } save(); }
        return r;
      });
    },
    /** 교과 계정 넣기 · 고치기 : 이름은 이 기기에, 서버에는 학번과 과목만 (수업만 듣는 학생도 여기서 이름표가 생긴다) */
    't.accountsSave': function (b) {
      var named = [], skip = [], list = [];
      (b.list || []).forEach(function (x) {
        var sid = String(x.sid || ''), name = tidy(x.name);
        if (/^\d{4,10}$/.test(sid)) { if (name) named.push({ sid: sid, name: name }); else if (!H[sid]) { skip.push(sid + ' (이름 없음)'); return; } }
        list.push({ sid: sid, subjects: x.subjects });
      });
      if (!list.length) return stop('고칠 학생이 없습니다. 학번과 이름을 넣어 주세요.');
      list.sort(function (x, y) { return x.sid < y.sid ? -1 : 1; });   // 계정 시트에 학번 차례로 들어가게 (교과 앱은 그 차례로 보인다)
      return (named.length ? put(named, true) : Promise.resolve()).then(function () { return call('t.accountsSave', { how: b.how, list: list }); })
        .then(function (r) { r.skipped = skip.concat(r.skipped || []); return r; });
    },
    't.accountsDel': function (b) {
      return call('t.accountsDel', b).then(function (r) {
        (b.sids || []).forEach(function (s) { var t = H[s] || s, e = T[t]; if (!e) return; if (e.r) e.a = 0; else delete T[t]; });
        save();
        return r;
      });
    },
    't.tels': function () { return Promise.resolve(tels()); },
    't.telSave': function (b) {
      var bad = [], next = [];
      (b.list || []).forEach(function (x) {
        var e = T[H[x.sid]];
        if (!e) return;
        next.push([e, (x.tels || []).slice(0, 2).filter(function (y) { return y && String(y.tel || '').trim(); }).map(function (y) {
          var n = tel(y.tel);
          if (!n) bad.push(e.n + ' ' + y.tel);
          return { who: String(y.who || '').replace(/[^가-힣A-Za-z\s]/g, '').trim().slice(0, 10), tel: n };
        })]);
      });
      if (bad.length) return stop('전화번호를 다시 봐 주세요 : ' + bad.slice(0, 3).join(' / '));
      next.forEach(function (x) { x[0].t = x[1]; });
      return save().then(tels);
    },
    /** 새 학년을 이름 보호로 시작 : 서버에는 학번만, 이름은 시작한 뒤 이 기기에 */
    't.yearStart': function (b) {
      if (!b.tok) return call('t.yearStart', b);
      var p = lines(b.text);
      if (p.skipped.length) return stop('읽지 못한 줄이 있습니다 : ' + p.skipped.slice(0, 5).join(' / '));
      return call('t.yearStart', Object.assign({}, b, { text: haks(p.list) })).then(function (r) {
        if (!p.list.length) return r;
        return put(p.list).then(function () { return call('t.students'); }).then(function (s) { r.students = s; return r; })
          .catch(function () { UB.toast('새 학년은 시작했습니다. 이름표를 만들지 못했으니 [학생 명단 · 계정]에서 명단 파일을 다시 골라 주세요', true); return r; });
      });
    },
  };
  /** 화면 안에 띄운 교과 앱에 건넬 이름표 (지금 학년 것만, 전화는 빼고). 이 기기 안의 창에서 창으로만 간다 (t/app.js) */
  N.share = function () {
    var o = {};
    Object.keys(T).forEach(function (t) { var e = T[t]; if (e.y === salt) o[t] = [e.n, e.h, e.no || 0]; });
    return { hub: 'names', salt: salt, list: o };
  };
  UB.api = function (action, body) {
    var f = (salt || action === 't.yearStart') && !(body && body.past) ? HERE[action] : null;
    return f ? f(body || {}) : api.apply(UB, arguments);
  };

  salt = lget(ON);
  T = parse(sget(BOX)) || {};
  index();
})();
