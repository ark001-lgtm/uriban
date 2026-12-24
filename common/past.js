/**
 * past.js — 지난 학기 열어 보기 (2026-12-24 선생님 요청). 선생님 · 학생 · 학부모 앱이 같이 쓴다
 *  · 새 학기 · 새 학년을 시작할 때 만든 사본을 읽기만 한다 (서버 gas/Past.js). 고치거나 보내는 단추가 없다.
 *  · 받은 것은 이 화면을 보는 동안만 기억하고 기기에 저장하지 않는다.
 *  주소 : #past → 고르기, #past/<학기>/<칸>/<자세히>
 */
(function () {
  'use strict';
  var h = UB.h, mem = {}, memTok = '', st = {};   // st : 학기마다 보던 달 · 찾던 말

  /** 그 학기의 자료를 한 번만 받는다 */
  function ask(k, act, body) {
    if (UB.token() !== memTok) { mem = {}; memTok = UB.token(); }
    var id = k + '|' + UB.keyOf(act, body);
    if (!mem[id]) mem[id] = UB.api(act, Object.assign({}, body, { past: k })).catch(function (e) { delete mem[id]; throw e; });
    return mem[id];
  }
  function monthBody(ym) { return { from: ym + '-01', to: new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10) }; }
  function card(title, more) {
    var c = h('div.card', title ? h('div.head', h('h2', title), more || null) : null);
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i].nodeType ? arguments[i] : h('div', arguments[i]));
    return c;
  }
  function none(t) { return h('p.empty', t); }
  function savedWord(p) { return p.saved ? UB.dayLabel(p.saved.slice(0, 10)) + ' ' + p.saved.slice(0, 4) + '년' : ''; }
  function stamp(p) { return p.saved ? p.saved.slice(0, 4) + '. ' + (+p.saved.slice(5, 7)) + '. ' + (+p.saved.slice(8, 10)) + '. ' + (p.saved.slice(11, 16) === '23:59' ? '' : p.saved.slice(11, 16)) : ''; }
  var TYPES = ['결석', '지각', '조퇴', '결과'];
  function attTag(a) { return h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type); }
  function totals(list) { return h('div.totals.four', TYPES.map(function (t) { return h('div.tot', h('span.small', t), h('b.stat', String(list.filter(function (a) { return a.type === t; }).length))); })); }

  /* ───────── 칸마다 그리기 : fn(o, id) → Promise<[보일 것...]>. o = { k, info, role, to(칸, 자세히) → 주소 } ───────── */

  function noticeRow(o, n) {
    var ro = n.roles || (n.target === '학생' ? 's' : n.target === '학부모' ? 'p' : 'sp');
    var sub = o.role !== 't' ? '' : ' · ' + (n.to || n.target) + ' · ' + (ro === 'sp' ? '읽음 학생 ' + n.sRead + ' · 학부모 ' + n.pRead + ' / ' + n.students : '읽음 ' + (ro === 'p' ? n.pRead : n.sRead) + ' / ' + n.students);
    return h('li', h('a.row', { href: o.to('n', n.id) }, h('div.t', h('b', n.title), h('span.small', UB.when(n.at) + sub, ' ', n.kind === '가정통신문' ? h('span.tag.yel', '가정통신문') : null, ' ',
      o.role !== 't' && n.ack ? h('span.tag' + (n.answer ? '.green' : '.gray'), n.answer || '답 안 함') : null, ' ', n.files ? h('span.tag.gray', '첨부 ' + n.files) : null))));
  }
  function drawNotices(o, id) {
    var t = o.role === 't';
    if (!id) return ask(o.k, t ? 't.notices' : 'notices').then(function (r) { return [card('공지 · 가정통신문 ' + r.list.length + '개', null, r.list.length ? h('ul.list', r.list.map(function (n) { return noticeRow(o, n); })) : none('이 학기에 올린 공지가 없습니다'))]; });
    return Promise.all([ask(o.k, 'notice', { id: id }), t ? ask(o.k, 't.noticeStatus', { id: id }) : null]).then(function (r) {
      var n = r[0].notice, s = r[1];
      var files = (n.fileList || []).length ? h('div.files', n.fileList.map(function (f) {
        var a = h('a', { href: '#', onclick: function (e) { e.preventDefault(); var stop = UB.load('파일을 여는 중…'); UB.openFile(n.id, f, { past: o.k }).catch(UB.oops).then(stop); } }, UB.icon('clip'), h('span', { style: { flex: 1 } }, f.name), h('span.small', UB.size(f.size)));
        return a;
      })) : null;
      var body = card(n.title, null, h('p.small', n.kind + ' · ' + UB.when(n.at) + (n.due ? ' · ' + UB.dayLabel(n.due) + '까지' : '')), h('div.notice-body', UB.para(n.body)), files, !t && n.answer ? h('p', '보낸 답 : ', h('b', n.answer)) : null);
      var back = h('p', h('a', { href: o.to('n') }, '← 공지 목록'));
      if (!s) return [back, body];
      var ro = s.notice.roles || 'sp', cell = function (x) { return h('td', x ? [h('span.tag' + (x.answer === '동의 안 함' ? '.red' : '.green'), x.answer), h('div.small', UB.when(x.at))] : h('span.small', '–')); };
      return [back, h('div.cols', body, card(s.notice.ack ? '누가 답했나' : '누가 읽었나', null, h('div.scroll', h('table.t', h('thead', h('tr', h('th', '번호'), h('th', '이름'), ro.indexOf('s') >= 0 ? h('th', '학생') : null, ro.indexOf('p') >= 0 ? h('th', '학부모') : null)),
        h('tbody', s.people.map(function (p) { return h('tr', h('td', p.k ? '수업' : p.no), h('td', p.name), ro.indexOf('s') >= 0 ? cell(p.s) : null, ro.indexOf('p') >= 0 ? cell(p.p) : null); }))))))];
    });
  }

  function drawCal(o) {
    var s = st[o.k] = st[o.k] || {}, box = h('div.card.calcard'), list = card(null, null);
    s.ym = s.ym || o.info.today.slice(0, 7); s.day = s.day || '';
    var draw = function (r) {
      var ym = s.ym, by = {}, b = monthBody(ym);
      r.events.forEach(function (e) { var end = e.end || e.date; for (var d = e.date < b.from ? b.from : e.date; d <= end && d <= b.to; d = UB.addDays(d, 1)) (by[d] = by[d] || []).push(e); });
      var pick = function (d) { s.day = s.day === d ? '' : d; draw(r); };
      box.textContent = '';
      box.appendChild(UB.calTitle(ym, function (n) { s.ym = UB.addMonth(ym, n); s.day = ''; load(); }, function () { s.ym = o.info.today.slice(0, 7); s.day = ''; load(); }));
      box.appendChild(UB.monthCells(ym, { day: s.day, word: '눌러서 보기', pick: pick, off: function (d) { return (by[d] || []).some(function (e) { return e.off; }); },
        items: function (d) { return (by[d] || []).map(function (e) { return { off: e.off, label: (e.time ? e.time.replace(/^0/, '') + ' ' : '') + e.title, cls: e.kind === '학교' ? 'sch' : e.kind === '상담' ? 'cns' : 'cls', open: function () { pick(d); } }; }); } }));
      list.textContent = '';
      list.appendChild(h('div.head', h('h2', s.day ? UB.dayLabel(s.day) : +ym.slice(5, 7) + '월 일정')));
      var show = s.day ? (by[s.day] || []) : r.events.filter(function (e) { return (e.end || e.date) >= b.from && e.date <= b.to; }).sort(function (x, y) { return x.date + (x.time || '') < y.date + (y.time || '') ? -1 : 1; });
      list.appendChild(show.length ? h('ul.list.pastlines', show.map(function (e) { return h('li', h('div.t', h('b', e.title), h('span.small', UB.md(e.date) + (e.end ? ' ~ ' + UB.md(e.end) : '') + (e.time ? ' · ' + e.time : '') + (e.off ? ' · 쉬는 날' : '')), e.body ? h('div.small', UB.para(e.body)) : null)); })) : none('일정이 없습니다'));
    };
    var load = function () { var ym = s.ym; list.textContent = ''; list.appendChild(UB.wait()); return ask(o.k, 'calendar', monthBody(ym)).then(function (r) { if (s.ym === ym) draw(r); }).catch(UB.oops); };
    return ask(o.k, 'calendar', monthBody(s.ym)).then(function (r) { draw(r); return [h('div.cols.calcols', box, list)]; });
  }

  function drawAtt(o) {
    if (o.role !== 't') {
      return ask(o.k, 'attendance').then(function (r) {
        return [card('출결', null, totals(r.list), r.list.length ? h('ul.list', r.list.map(function (a) { return h('li', h('div.row', h('div.t', h('b', UB.md(a.date) + ' '), attTag(a), ' ' + a.reason + ' ', h('span.small', [a.period ? a.period + '교시' : '', a.doc ? '서류 : ' + a.doc : ''].filter(Boolean).join(' · '))))); })) : none('기록이 없습니다 (모두 출석)'))];
      });
    }
    return ask(o.k, 't.list', { tab: 'attendance' }).then(function (r) {
      var s = st[o.k] = st[o.k] || {}, box = h('div'), names = [];
      r.list.slice().sort(function (a, b) { return a.no - b.no; }).forEach(function (a) { if (!names.some(function (x) { return x[0] === a.sid; })) names.push([a.sid, a.no + '번 ' + a.name]); });
      var pick = h('select', { 'aria-label': '학생' }, h('option', { value: '' }, '모두'), names.map(function (x) { return h('option', { value: x[0], selected: s.att === x[0] }, x[1]); }));
      var draw = function () {
        s.att = pick.value;
        var l = r.list.filter(function (a) { return !s.att || a.sid === s.att; });
        box.textContent = '';
        box.appendChild(totals(l));
        box.appendChild(l.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '날짜'), h('th', '학생'), h('th', '구분'), h('th', '교시 · 서류'), h('th', '메모'))), h('tbody', l.map(function (a) {
          return h('tr', h('td', UB.md(a.date)), h('td', a.no + ' ' + a.name), h('td', attTag(a), ' ' + a.reason), h('td', a.period, a.doc ? h('div.small', '서류 ' + a.doc) : null), h('td', a.memo));
        })))) : none('기록이 없습니다 (모두 출석)'));
      };
      pick.onchange = draw;
      draw();
      var c = card('출결 ' + r.list.length + '건', pick, box);
      c.classList.add('pastone');
      return [c];
    });
  }

  function recRow(x, one) {
    return h('li', h('div.rec', h('div.rhead', one ? null : h('b', (x.no ? x.no + '번 ' : '') + x.name), h('span.small', UB.dayLabel(x.date) + (x.time ? ' ' + x.time : '')), x.with !== '학생' ? h('span.tag', x.with) : null, x.way !== '만나서' ? h('span.tag.gray', x.way) : null),
      x.topic ? h('div.rtopic', x.topic) : null, x.text ? h('div.rtext', UB.para(x.text)) : h('p.small', '적은 내용이 없습니다')));
  }
  function drawRecs(o) {
    return ask(o.k, 't.crecs').then(function (r) {
      var s = st[o.k] = st[o.k] || {}, box = h('ul.list.recs'), more = 40;
      var rest = h('button.btn.wide.gray', { type: 'button', onclick: function () { more += 60; draw(); } }, '더 보기');
      var draw = function () {
        var q = (s.rec || '').trim().toLowerCase(), l = r.list.filter(function (x) { return !q || (x.name + ' ' + x.sid + ' ' + x.topic + ' ' + x.text).toLowerCase().indexOf(q) >= 0; });
        box.textContent = '';
        l.slice(0, more).forEach(function (x) { box.appendChild(recRow(x)); });
        if (!l.length) box.appendChild(h('li', none(r.list.length ? '찾는 기록이 없습니다' : '상담 기록이 없습니다')));
        rest.hidden = l.length <= more;
      };
      draw();
      return [card('상담 기록 ' + r.total + '개', null, h('div.find', h('input', { type: 'search', placeholder: '이름 · 주제 · 내용 찾기', 'aria-label': '상담 기록에서 찾기', value: s.rec || '', oninput: function (e) { s.rec = e.target.value; draw(); } })), box, rest)];
    });
  }

  function chatBox(r) { return UB.chatView({ teacher: !!r.t, list: r.list, read: '9999', off: true, offText: '지난 학기 대화는 보기만 됩니다', empty: '주고받은 말이 없습니다' }); }
  function drawChat(o, id) {
    if (o.role !== 't') return ask(o.k, 'chat').then(function (r) { return [h('div.card.chatcard', h('div.head', h('h2', (r.teacher || '담임 선생님') + '과 대화')), chatBox({ list: r.list }))]; });
    if (!id) return ask(o.k, 't.rooms').then(function (r) {
      return [card('대화 ' + r.rooms.length + '개', null, r.rooms.length ? h('ul.list.rooms', r.rooms.map(function (x) {
        return h('li', h('a.row.room', { href: o.to('chat', x.sid + '/' + x.who) }, h('span.av' + (x.who === 'p' ? '.par' : ''), x.k ? x.name.slice(0, 1) : String(x.no || '·')), h('div.t', h('b', x.name + (x.who === 'p' ? ' 학부모' : '')), h('span.small.last', (x.last.t ? '나 : ' : '') + x.last.text)), h('span.small', UB.md(x.last.at.slice(0, 10)))));
      })) : none('대화가 없습니다'))];
    });
    var p = id.split('/');
    return ask(o.k, 't.chat', { sid: p[0], who: p[1] === 'p' ? 'p' : 's' }).then(function (r) {
      return [h('p', h('a', { href: o.to('chat') }, '← 대화 목록')), h('div.card.chatcard', h('div.head', h('h2', (r.no ? r.no + '번 ' : '') + r.name + (r.who === 'p' ? ' 학부모' : ''))), chatBox({ t: true, list: r.list }))];
    });
  }

  function drawCols(o) {
    return ask(o.k, 't.collects').then(function (r) {
      return [card('걷은 것 ' + r.list.length + '개', null, r.list.length ? h('ul.list', r.list.map(function (c) {
        var ppl = (r.groups[c.target] || []).filter(function (p) { return c.skip[p.sid] === undefined; }), left = ppl.filter(function (p) { return c.done[p.sid] === undefined; });
        return h('li', h('details', h('summary', h('b', c.title), h('span.small', ' · ' + (c.due ? UB.md(c.due) + '까지 · ' : '') + '냄 ' + (ppl.length - left.length) + ' / ' + ppl.length + (c.closed ? ' · 끝' : ''))),
          c.note ? h('p.small', c.note) : null, h('p', left.length ? ['안 낸 학생 : ', left.map(function (p) { return p.name; }).join(', ')] : '모두 냈습니다')));
      })) : none('걷은 것이 없습니다'))];
    });
  }

  function drawNotes(o) {
    return ask(o.k, 't.list', { tab: 'notes' }).then(function (r) {
      return [card('메모와 링크 ' + r.list.length + '개', null, r.list.length ? h('ul.list', r.list.map(function (n) { return h('li', h('b', n.title || '제목 없음'), n.body ? UB.para(n.body) : null, h('div.small', UB.when(n.updated))); })) : none('메모가 없습니다'))];
    });
  }

  function drawOne(o, sid) {
    if (!sid) return ask(o.k, 't.students').then(function (r) {
      var row = function (s) { return h('a.qpill', { href: o.to('one', s.sid) }, (s.no ? s.no + '번 ' : '') + s.name); };
      return [card('학생 ' + r.list.length + '명', null, h('p.small', '학생을 누르면 이 학기의 출결 · 상담 기록 · 대화를 한 번에 봅니다.'), h('div.qpills.peoplep', r.list.map(row)), (r.left || []).length ? [h('h3.dayadd', '전출 · 자퇴한 학생'), h('div.qpills.peoplep', r.left.map(row))] : null)];
    });
    return ask(o.k, 't.one', { sid: sid }).then(function (r) {
      var w = r.who, left = [], right = [];
      if (r.recs) left.push(card('상담 기록 ' + r.recs.length + '개', null, r.recs.length ? h('ul.list.recs', r.recs.map(function (x) { return recRow(x, true); })) : none('상담 기록이 없습니다')));
      (r.chat || []).forEach(function (c) {
        if (c.total) left.push(card((c.who === 'p' ? '학부모와' : '학생과') + ' 대화', h('a.small', { href: o.to('chat', sid + '/' + c.who) }, '모두 ' + c.total + '개'), h('ul.list.onechat', c.list.map(function (m) { return h('li', h('b', m.t ? '나' : c.who === 'p' ? '학부모' : '학생'), h('span', m.text), h('span.small', UB.when(m.at))); }))));
      });
      if (r.att) right.push(card('출결', null, totals(r.att), r.att.length ? h('ul.list.pastlines', r.att.map(function (a) { return h('li', h('div.t', h('b', UB.dayLabel(a.date)), h('span.small', a.reason + ' ' + a.type + (a.period ? ' · ' + a.period + '교시' : '') + (a.doc ? ' · 서류 ' + a.doc : '') + (a.memo ? ' · ' + a.memo : '')))); })) : none('기록이 없습니다 (모두 출석)')));
      if (r.hand) right.push(card('안 낸 것', null, r.hand.length ? h('ul.list', r.hand.map(function (x) { return h('li', h('b', x.title)); })) : none('모두 냈습니다')));
      return [h('p', h('a', { href: o.to('one') }, '← 학생 고르기')), card((w.no ? w.no + '번 ' : '') + w.name, null, h('p.small', '학번 ' + w.sid + (w.subjects.length ? ' · ' + w.subjects.join(', ') : '')), w.memo ? UB.para(w.memo) : null), h('div.cols.onecols', h('div', left), h('div', right))];
    });
  }

  var TABS = {
    t: [['n', 'notice', '공지', drawNotices], ['cal', 'cal', '달력', drawCal], ['att', 'att', '출결', drawAtt], ['rec', 'note', '상담 기록', drawRecs], ['chat', 'talk', '대화', drawChat], ['col', 'task', '걷은 것', drawCols], ['one', 'person', '학생 모아 보기', drawOne], ['memo', 'link', '메모 · 링크', drawNotes]],
    s: [['n', 'notice', '공지', drawNotices], ['att', 'att', '출결', drawAtt], ['chat', 'talk', '대화', drawChat], ['cal', 'cal', '달력', drawCal]],
    q: [['n', 'notice', '공지', drawNotices], ['cal', 'cal', '달력', drawCal]],
  };
  TABS.p = TABS.s;
  var FEAT = { att: 'att', chat: 'chat', cal: '' };

  /** o = { list(me.past), role, page, parts(주소를 / 로 나눈 것), top(맨 위에 둘 것), school(성적 · 수행평가 안내를 붙일지) } */
  UB.past = function (o) {
    var list = o.list || [], k = o.parts[1] || '', tab = o.parts[2] || '', id = o.parts.slice(3).join('/');
    if (!list.length) return o.page(o.top || null, card('지난 학기', null, UB.state('empty', '아직 지난 학기가 없습니다', o.role === 't' ? '[설정 → 새 학기 · 새 학년]에서 새 학기를 시작하면 그때까지의 기록이 여기에 남습니다.' : '새 학기가 시작되면 지난 기록을 여기서 볼 수 있어요.')));
    var p = list.filter(function (x) { return x.k === k; })[0];
    if (!p) {
      return o.page(o.top || null, card('지난 학기', null, h('p.small', '보고 싶은 학기를 고르세요. 그 학기의 마지막 모습 그대로이고, 보기만 됩니다.'),
        h('ul.list.pastlist', list.map(function (x) { return h('li', h('a.row', { href: '#past/' + x.k }, h('span.mic', UB.icon('past')), h('div.t', h('b', x.name), h('span.small', '저장한 날 ' + stamp(x))))); })),
        o.role === 't' ? h('p.small', '학업 관리 · 에세이 · 실험은 여기에 들어 있지 않습니다. 지난 성적과 세특은 학업 관리의 [생활기록부 보관함]에서 봅니다.') : null));
    }
    var gen = UB.gen, to = function (t, d) { return '#past/' + k + '/' + t + (d ? '/' + d : ''); };
    var bar = h('div.card.pastbar', { role: 'note' }, UB.icon('past'), h('div.t', h('b', p.name), h('span.small', stamp(p) + ' 저장 · 보기만 됩니다')),
      h('div.btns', list.length > 1 ? h('a.btn.small.gray', { href: '#past' }, '다른 학기') : null, h('a.btn.small', { href: '#home' }, '지금 학기로')));
    var tabs = h('nav.pasttabs', { 'aria-label': '지난 학기 메뉴' });
    o.page(o.top || null, bar, tabs, UB.skeleton('지난 학기를 여는 중…'));
    var bad = function (e) { if (UB.gen === gen && !(e && e.login)) o.page(o.top || null, bar, UB.state('fail', '열지 못했습니다', (e && e.message) || String(e), function () { UB.past(o); })); };
    ask(k, 'past').then(function (info) {
      if (UB.gen !== gen) return null;
      var off = info.off || [], mine = TABS[o.role].filter(function (t) { return !FEAT[t[0]] || off.indexOf(FEAT[t[0]]) < 0; });
      var cur = mine.filter(function (t) { return t[0] === tab; })[0] || mine[0];
      mine.forEach(function (t) { tabs.appendChild(h('a' + (t === cur ? '.on' : ''), { href: to(t[0]), 'aria-current': t === cur ? 'page' : null }, UB.icl(t[1], t[2]))); });
      var on = tabs.querySelector('.on');
      if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = on.offsetLeft - 40;
      if (info.url) bar.querySelector('.btns').insertBefore(h('a.btn.small.gray', { href: info.url, target: '_blank', rel: 'noopener' }, '사본 시트'), bar.querySelector('.btns').firstChild);
      return cur[3]({ k: k, info: info, role: o.role, to: to }, cur[0] === tab ? id : '').then(function (l) { if (UB.gen === gen) o.page.apply(null, [o.top || null, bar, tabs].concat(l)); });
    }).catch(bad);
    return null;
  };
  UB.past.when = stamp;
  UB.past.savedWord = savedWord;
})();
