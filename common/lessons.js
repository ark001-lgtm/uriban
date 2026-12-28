/*
 * 수업 자료 (2026-12-23 선생님 요청 : 수업 자료 웹앱을 우리 반 앱에 합치기)
 *  · 수업 화면은 같은 깃허브 주소의 /class/ 에 있다 (ark001-lgtm/class). 목록은 거기 list.json 을 읽는다.
 *  · 목록은 앱 화면 모양대로 그리고, 누르면 앱을 떠나지 않고 전체 화면으로 덮어 연다. 닫으면 보던 목록 그대로.
 *  · 주소 : #lessons/<과목>  ·  #lessons/<과목>/<소단원>
 *  · 따로 있던 시뮬레이션은 없앴다 (2026-12-28 선생님 요청 : 수업 화면 안에 녹임). 예전 주소(…/s0)는 그 소단원의 수업 화면으로
 *  · 개인 정보는 하나도 오가지 않는다 (수업 화면은 누구인지 모른다).
 */
(function () {
  'use strict';
  var UB = self.UB, h = UB.h, BASE = '/class/', LAST = 'uriban:lessons:subj', SEEN = 'uriban:lessons:seen';
  var box = null, frame = null, at = '', viaList = false, query = '';

  /** 목록 : 기기에 둔 것을 먼저 그리고, 새것이 오면 바꾼다 */
  function load(draw) {
    var s = UB.saved('lessons'), gen = UB.gen;
    if (s) draw(s.data);
    if (s && Date.now() - s.at < 60000) return Promise.resolve();
    return fetch(BASE + 'list.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('목록 ' + r.status); return r.json(); }).then(function (j) {
      var d = UB.save('lessons', j);
      if (gen === UB.gen && !(s && JSON.stringify(s.data) === JSON.stringify(d))) draw(d);
    }).catch(function () { if (!s && gen === UB.gen) draw(null); });
  }
  function squash(x) { return String(x || '').replace(/\s+/g, '').toLowerCase(); }
  /** 듣는 과목을 앞에 */
  function order(d, mine) {
    var m = (mine || []).map(squash);
    var mineOf = function (s) { return m.indexOf(squash(s.name)) >= 0; };
    return { list: d.subjects.filter(mineOf).concat(d.subjects.filter(function (s) { return !mineOf(s); })), mine: d.subjects.filter(mineOf) };
  }
  function href(sub, l) { return '#lessons/' + sub.id + '/' + l.id; }
  function lessonRow(sub, l) {
    var name = [h('span.lno', l.no), h('span.ltt', l.title)];
    return h('li.lsn', { 'data-id': l.id }, l.href ? h('a.lgo', { href: href(sub, l) }, name) : h('span.lgo.off', name));
  }
  function units(subs, q) {
    var out = [];
    subs.forEach(function (sub) {
      sub.units.forEach(function (u) {
        var ls = u.lessons.filter(function (l) { return !q || squash([sub.name, u.name, l.no, l.title].join(' ')).indexOf(q) >= 0; });
        if (ls.length) out.push(h('div.card.lunit', h('div.head', h('h2', u.name), h('span.small', q ? sub.name : ls.length + '개')), h('ul.list', ls.map(function (l) { return lessonRow(sub, l); }))));
      });
    });
    return out;
  }
  /**
   * 목록 화면. o = { parts : 주소 조각, page : 화면에 그리기, mine : [듣는 과목 이름], top : 위에 놓을 것, note : 맨 아래 한 줄 }
   */
  function view(o) {
    var want = o.parts[1] || '';
    if (o.parts[2]) {   // 수업 화면 열기
      var main = document.getElementById('main');
      viaList = !!main.querySelector('.lessons[data-sub="' + want + '"]') || !!main.querySelector('.lessons.finding');
      if (!viaList) draw(want);
      return openAt(want, o.parts[2]);
    }
    close();
    var here = document.querySelector('#main .lessons');
    if (viaList && here && (here.classList.contains('finding') || here.getAttribute('data-sub') === want || !want)) { viaList = false; return; }   // 닫고 돌아옴 : 보던 자리 그대로
    draw(want);

    function draw(first) {
      load(function (d) {
        if (!d) return o.page(UB.state('fail', '수업 자료 목록을 받지 못했습니다', '인터넷을 확인하고 다시 열어 주세요.', function () { UB.gen++; view(o); }));
        var ord = order(d, o.mine), subs = ord.list, last = null;
        try { last = localStorage.getItem(LAST); } catch (e) { last = null; }
        var find = function (id) { return subs.filter(function (s) { return s.id === id; })[0]; };
        var cur = find(first) || (ord.mine.length ? ord.mine.filter(function (s) { return s.id === last; })[0] || ord.mine[0] : find(last)) || subs[0];
        if (!cur) return o.page(h('div.card', h('p.empty', '아직 수업 자료가 없습니다')));
        var wrap = h('div.lessons', { 'data-sub': cur.id }), body = h('div.lgrid'), note = h('p.small');
        // 과목은 설정처럼 왼쪽 메뉴로 (2026-12-24 선생님 요청). 휴대폰은 위에 한 줄
        var tabs = UB.subnav('과목', subs.map(function (s) { return ['#lessons/' + s.id, 'book', s.name]; }), '#lessons/' + cur.id), links = tabs.querySelectorAll('a');
        Array.prototype.forEach.call(links, function (a, i) { a.addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); input.value = query = ''; pick(subs[i]); }); });
        var input = h('input.lfind', { type: 'search', placeholder: '소단원 찾기 (예 : 축전기)', 'aria-label': '소단원 찾기', autocomplete: 'off', value: query });
        var fill = function () {
          var q = squash(query), list = units(q ? subs : [cur], q);
          wrap.classList.toggle('finding', !!q);
          body.textContent = '';
          list.forEach(function (x) { body.appendChild(x); });
          if (!list.length) body.appendChild(h('div.card', h('p.empty', '‘' + query.trim() + '’에 맞는 소단원이 없습니다')));
          note.textContent = q ? '찾은 소단원 ' + body.querySelectorAll('.lsn').length + '개' : [cur.name, cur.note].filter(Boolean).join(' · ');
        };
        var pick = function (s) {
          cur = s; wrap.setAttribute('data-sub', s.id);
          Array.prototype.forEach.call(links, function (a, i) { var on = subs[i] === s; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
          try { localStorage.setItem(LAST, s.id); } catch (e) { /* 다음에 처음 과목부터 */ }
          try { history.replaceState(null, '', '#lessons/' + s.id); } catch (e) { /* 주소만 그대로 */ }
          fill();
        };
        input.addEventListener('input', function (e) { if (!e.isComposing) { query = input.value; fill(); } });
        input.addEventListener('compositionend', function () { query = input.value; fill(); });
        wrap.appendChild(h('div.setwrap.subwrap', h('div.card.setcard', tabs), h('div.setpane.subpane', h('div.card.lbar', input, note), body)));
        fill();
        o.page(o.top || null, wrap, o.note ? h('p.small', o.note) : null);
      });
    }
  }

  /** 전체 화면으로 덮어 열기 */
  function openAt(subId, id) {
    var key = subId + '/' + id;
    if (box && at === key) return;
    load(function (d) {
      if (at === key && box) return;
      var sub = d && d.subjects.filter(function (s) { return s.id === subId; })[0], l = null;
      if (sub) sub.units.forEach(function (u) { u.lessons.forEach(function (x) { if (x.id === id) l = x; }); });
      var url = l ? l.href : '';
      if (!url) { if (!d) return; UB.toast('없는 수업 화면입니다', true); location.replace('#lessons'); return; }
      close();
      at = key;
      remember(key);
      // 화면 밝기는 앱에서 고른 것을 따른다 (같은 기기 저장소를 쓴다)
      try { var t = UB.theme.get(); if (t === 'system') localStorage.removeItem('suup-theme'); else localStorage.setItem('suup-theme', t); } catch (e) { /* 기기 밝기대로 */ }
      var x = h('button.lclose', { type: 'button', onclick: leave }, UB.icon('x'), '닫기');
      frame = h('iframe', { name: 'suup', title: l.title + ' 수업 화면', allow: 'fullscreen', src: BASE + url });
      frame.addEventListener('load', function () {
        // 다 열렸으면 닫기 단추는 치운다 (수업 화면 안에 [목록]이 있다). 못 열었으면 남겨 둔다
        UB.blockDev(frame.contentWindow);   // 수업 화면을 누른 뒤에도 F12 막기
        try { x.hidden = !!frame.contentDocument.querySelector('[data-suup-list]'); frame.contentWindow.focus(); } catch (e) { x.hidden = false; }
      });
      box = h('div#lessonbox', { role: 'dialog', 'aria-modal': 'true', 'aria-label': l.title }, h('p.lwait', UB.spin(), '여는 중…'), frame, x);
      document.body.appendChild(box);
      document.body.classList.add('lessonopen');
    });
  }
  function close() {
    if (box) box.remove();
    box = frame = null; at = '';
    document.body.classList.remove('lessonopen');
  }
  /** 닫기 : 목록에서 열었으면 뒤로, 바로 열었으면 그 과목 목록으로 */
  function leave() {
    if (!box) return;
    if (viaList) { history.back(); return; }
    location.replace('#lessons/' + at.split('/')[0]);
  }
  self.addEventListener('message', function (e) {
    if (e.origin === location.origin && frame && e.source === frame.contentWindow && e.data && e.data.type === 'suup-close') leave();
  });
  self.addEventListener('hashchange', function () { if (box && !/^#lessons\/[^/]+\/./.test(location.hash)) close(); });
  document.addEventListener('keydown', function (e) { if (box && e.key === 'Escape') { e.preventDefault(); leave(); } });

  /** 최근에 연 수업 : 어느 소단원인지만 이 기기에 적어 둔다 (열 개까지) */
  function seen() { try { var l = JSON.parse(localStorage.getItem(SEEN) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function remember(k) { try { localStorage.setItem(SEEN, JSON.stringify([k].concat(seen().filter(function (x) { return x !== k; })).slice(0, 10))); } catch (e) { /* 없어도 된다 */ } }
  function recent(d, n) {
    var by = {};
    d.subjects.forEach(function (sub) { sub.units.forEach(function (u) { u.lessons.forEach(function (l) { by[sub.id + '/' + l.id] = { no: l.no, title: l.title, sub: sub.name, href: href(sub, l) }; }); }); });
    return seen().map(function (k) { return by[k]; }).filter(Boolean).slice(0, n);
  }

  /** 찾기(Ctrl+K)에 넣을 것 */
  function find(hit) {
    var s = UB.saved('lessons'), out = [];
    if (s) s.data.subjects.forEach(function (sub) { sub.units.forEach(function (u) { u.lessons.forEach(function (l) { if (l.href && hit(l.title, l.no, sub.name)) out.push({ kind: '수업 자료', icon: 'screen', title: l.no + ' ' + l.title, sub: sub.name, href: href(sub, l) }); }); }); });
    return out;
  }
  UB.lessons = {
    view: view, find: find, load: load, recent: recent,
    isOpen: function () { return !!box; },
    /** 목록 ↔ 수업 화면을 오갈 때는 화면 자리를 그대로 둔다 */
    keep: function () { return /^#lessons/.test(location.hash) && !!document.querySelector('#main .lessons') && (viaList || /^#lessons\/[^/]+\/./.test(location.hash)); },
  };
})();
