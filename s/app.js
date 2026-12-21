// 우리 반 : 학생 · 학부모 앱 화면
(function () {
  'use strict';
  var h = UB.h;
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main');
  var me = null;
  var PCODE = 'uriban:s:pcode';

  UB.onLoginLost = function (msg) {
    UB.setToken(''); me = null;
    if (UB.view) { $('nav').hidden = true; return page(UB.state('expired', '미리 보기가 끝났습니다', msg + ' 선생님 화면에서 [다시 열기]를 누르세요.')); }
    showLogin(msg);
  };

  function page() {
    main.textContent = '';
    UB.cleared();
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) main.appendChild(arguments[i]);
  }
  function loading() { page(UB.skeleton()); }
  /** 화면 내용 : 기기에 저장해 둔 것을 바로 그리고, 새것이 오면 바꾼다 (처음이면 빈 틀) */
  function show(action, body, draw, opt) {
    var drawn = false;
    var p = UB.get(action, body, function (r, cached) { drawn = true; draw(r, cached); }, opt);
    if (!drawn) loading();
    return p.catch(failed);
  }
  function monthBody(ym) {
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    return { from: ym + '-01', to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
  }
  function weekMealBody() { var t = UB.today(); return { from: t, to: UB.addDays(t, 6), meal: true }; }
  /** 다른 화면 내용을 한 번에 미리 받아 둔다 → 메뉴를 눌러도 기다리지 않는다 */
  function prefetchAll() {
    if (!me) return Promise.resolve();
    if (me.role === 'k') return UB.prefetch([['me']]).then(function () { var s = UB.saved('me'); if (s && s.data.me) setMe(s.data.me); });
    var calls = [['me'], ['home'], ['notices'], ['calendar', monthBody(UB.today().slice(0, 7))], ['seats'], ['attendance']];
    if (me.meal) calls.push(['calendar', weekMealBody()]);
    if (me.board) calls.push(['board', { board: '건의함' }], ['board', { board: '자유게시판' }]);
    if (me.contact) calls.push(['contacts']);
    return UB.prefetch(calls).then(function () { var s = UB.saved('me'); if (s && s.data.me) setMe(s.data.me); });
  }
  /** 내 정보가 바뀌었으면 위 줄 · 아래 메뉴를 다시 */
  function setMe(m) {
    var was = JSON.stringify(me);
    me = m;
    UB.save('me', { me: m });
    if (was !== JSON.stringify(m)) { header(); drawNav(); markNav(); }
  }
  function failed(e) {
    if (e && e.login) return;
    page(UB.state('fail', '불러오지 못했어요', (e && e.message) || String(e), route));
  }
  function card(title, more) {
    var c = h('div.card');
    if (title) c.appendChild(h('div.head', h('h2', title), more || null));
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]);
    return c;
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  /* ───────── 시작 ───────── */

  /** 선생님 화면 안에서 연 미리 보기 : 선생님 화면이 보내는 읽기 전용 표를 받아서 연다 (주소에는 표가 없다) */
  function viewStart() {
    page(UB.state('empty', '선생님 화면에서 여는 중…'));
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== 'ub-view') return;
      UB.setToken(String(e.data.token || ''));
      me = null;
      var bar = $('viewbar');
      bar.textContent = '';
      bar.appendChild(UB.icon('eye'));
      bar.appendChild(document.createTextNode(' 미리 보기 · ' + String(e.data.label || '') + ' · 바꿀 수 없음'));
      bar.hidden = false;
      location.hash = '#home';
      UB.api('me').then(function (r) { me = r.me; enter(); }).catch(function (x) { if (!x.login) page(UB.state('fail', '열지 못했어요', x.message)); });
    });
    window.parent.postMessage({ type: 'ub-view-ready' }, location.origin);
  }

  function start() {
    if (UB.view) return viewStart();
    UB.swStart();
    UB.installTop($('bell'));
    var m = /[#&]p=([A-Za-z0-9]{6,12})/.exec(location.hash);
    if (m) {
      history.replaceState(null, '', location.pathname);
      return parentLogin(m[1]);
    }
    // 한 번 로그인하면 계속 : 저장된 로그인 → (없으면) 저장된 학부모 코드 → 로그인 화면
    UB.restoreToken().then(function (t) {
      if (!t) {
        var saved = UB.ls.getItem(PCODE);
        return saved ? parentLogin(saved) : showLogin();
      }
      // 저장해 둔 내 정보가 있으면 서버를 기다리지 않고 바로 연다 (새 정보는 뒤에서)
      var sm = UB.saved('me');
      if (sm && sm.data.me) { me = sm.data.me; enter(); return; }
      return UB.api('me').then(function (r) { me = r.me; UB.save('me', r); enter(); });
    }).catch(function (e) {
      if (e.login) return;
      page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: start }, '다시 해 보기')));
    });
  }

  /** 위 줄 : 날짜 · 이름 · 알림(새 공지) */
  function header() {
    var app = $('appname');
    app.textContent = '';
    app.appendChild(h('small', me.role === 'k' ? '수업 (학업 관리 · 수행평가)' : me.app));
    app.appendChild(document.createTextNode(UB.dayLabel()));
    $('who').textContent = me.role === 'p' ? me.name + ' 학부모' : (me.no ? me.no + '번 ' : '') + me.name;
    var bell = $('bell');
    if (me.role === 'k') { bell.hidden = true; document.title = me.app; return; }   // 수업만 듣는 학생은 우리 반 공지가 없다
    bell.textContent = '';
    bell.appendChild(UB.icon('bell', '새 소식'));
    bell.appendChild(h('span.dot#unreadTop', { hidden: true }));
    bell.hidden = false;
    document.title = me.app;
  }
  var hiddenAt = 0;
  function enter() {
    try { UB.ls.setItem('uriban:s:role', me.role); } catch (e) { /* 다음 로그인 화면에서 학생 · 학부모 칸을 미리 고르려고 */ }
    UB.save('me', { me: me });
    header();
    drawNav();
    window.onhashchange = route;
    route();
    setTimeout(prefetchAll, 600);
    UB.push.sync().catch(function () {});
    document.onvisibilitychange = function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      UB.push.sync().catch(function () {});
      // 한동안 다른 앱을 보다 돌아오면 : 지금 화면은 새로, 다른 화면은 미리
      if (me && hiddenAt && Date.now() - hiddenAt > 60000) { soft(); prefetchAll(); }
    };
  }

  /**
   * 아래 메뉴 (역할마다, 되도록 간단하게) — 학생 : 홈 · 공지 · 일정 · 전체 / 학부모 : 홈 · 가정통신문 · 일정 · 출결 · 설정
   * 수업만 듣는 학생(k) : 홈(교과 앱) · 전체
   */
  function navFor() {
    if (me.role === 'k') return [['#home', 'home', '홈'], ['#more', 'all', '전체']];
    if (me.role === 'p') return [['#home', 'home', '홈'], ['#n', 'letter', '가정통신문'], ['#cal', 'cal', '일정'], ['#att', 'att', '출결'], ['#more', 'set', '설정']];
    return [['#home', 'home', '홈'], ['#n', 'notice', '공지'], ['#cal', 'cal', '일정'], ['#more', 'all', '전체']];
  }
  function drawNav() {
    var nav = $('nav');
    nav.textContent = '';
    nav.setAttribute('aria-label', '아래 메뉴');
    navFor().forEach(function (n) {
      nav.appendChild(h('a', { href: n[0], 'data-k': n[0] }, h('span.pill', UB.icon(n[1])), n[2], n[0] === '#n' ? h('span.dot#unread', { hidden: true }) : null));
    });
    nav.hidden = false;
  }
  function setUnread(n) {
    ['unread', 'unreadTop'].forEach(function (id) { var d = $(id); if (d) { d.textContent = n; d.hidden = !n; } });
  }
  /** [전체](학부모는 [설정])로 돌아가는 줄 */
  function back() { return h('p', h('a', { href: '#more' }, me && me.role === 'p' ? '← 설정' : '← 전체')); }

  function markNav() {
    var parts = (location.hash || '#home').slice(1).split('/');
    var map = me && me.role === 'p' ? { home: '#home', n: '#n', cal: '#cal', att: '#att' }
      : me && me.role === 'k' ? { home: '#home' } : { home: '#home', n: '#n', cal: '#cal' };
    var tab = map[parts[0]] || '#more';
    Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) { a.classList.toggle('on', a.getAttribute('data-k') === tab); });
  }
  function route() {
    window.scrollTo(0, 0);
    soft();
  }
  /** 지금 화면을 다시 (자리는 그대로) */
  function soft() {
    if (!me) return;
    UB.gen++;
    var hash = location.hash || '#home';
    var parts = hash.slice(1).split('/');
    var top = '#' + parts[0];
    markNav();
    var id = decodeURIComponent(parts.slice(1).join('/'));
    if (me.role === 'k') return ({ '#more': more, '#pw': password }[top] || kHome)();
    var view = {
      '#home': home, '#n': function () { return id ? notice(id) : notices(); }, '#cal': calendar,
      '#board': function () { return board(id || '건의함'); }, '#post': function () { return post(id); }, '#write': function () { return write(id); },
      '#more': more, '#att': attendance, '#contacts': contacts, '#seats': seats, '#alerts': alerts, '#pw': password,
    }[top] || home;
    view();
  }

  /* ───────── 로그인 ───────── */

  function showLogin(msg, as) {
    $('nav').hidden = true;
    $('who').textContent = '';
    var tab = as || (me && me.role) || UB.ls.getItem('uriban:s:role') || 's';
    var err = h('p.err', msg || '');
    var sid = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'username', placeholder: '예 : 20301', maxLength: 10 });
    var pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '처음에는 1234' });
    var code = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: '예 : ABCD2345', maxLength: 12, value: UB.ls.getItem(PCODE) || '' });
    var sBtn = h('button.btn.wide', { type: 'submit' }, '로그인');
    var pBtn = h('button.btn.wide', { type: 'submit' }, '들어가기');
    var sForm = h('form', { onsubmit: function (e) {
      e.preventDefault();
      err.textContent = '';
      var s = sid.value.replace(/\s+/g, ''), p = pw.value;
      if (!s || !p) { err.textContent = '학번과 비밀번호를 넣어 주세요.'; return; }
      UB.busy(sBtn, UB.clientHash(s, p).then(function (hash) {
        return UB.api('login', { sid: s, h: hash, first: p === '1234' ? '1234' : undefined });
      }).then(function (r) {
        // 우리 반 명단에 없는 학번 : 교과 앱(학업 관리 · 수행평가) 계정의 비밀번호로 (그 앱과 같은 방식으로 바꿔 보낸다)
        if (!r.school) return r;
        return UB.schoolHash(p).then(function (sh) { return UB.api('login', { sid: s, h: 'school', sh: sh }); });
      })).then(function (r) { UB.setToken(r.token); me = r.me; if (me.first) location.hash = '#pw'; enter(); })
        .catch(function (e) { err.textContent = e.message; });
    } }, h('label.f', '학번'), sid, h('label.f', '비밀번호'), pw, h('div.btns', sBtn),
      h('p.small', '한 번 로그인하면 이 기기에서는 로그아웃을 누르기 전까지 계속 로그인되어 있습니다.'),
      h('p.small', '비밀번호를 잊었으면 담임 선생님께 말씀드리세요. 처음 비밀번호(1234)로 되돌려 주십니다.'),
      h('p.small', '우리 반이 아니고 물리 수업만 듣는 학생은 학업 관리 · 수행평가 앱의 학번 · 비밀번호로 로그인합니다.'));
    var pForm = h('form', { hidden: true, onsubmit: function (e) {
      e.preventDefault();
      err.textContent = '';
      UB.busy(pBtn, parentLogin(code.value, true)).catch(function (e2) { err.textContent = e2.message; });
    } }, h('p', '담임 선생님이 보내 주신 ', h('b', '학부모 링크'), '를 누르면 바로 들어옵니다.'),
      h('label.f', '또는 학부모 코드 (링크 끝의 8글자)'), code, h('div.btns', pBtn),
      h('p.small', '한 번 들어오면 이 기기에서는 다음부터 링크 없이 바로 열립니다.'));
    var seg = h('div.seg',
      h('label', h('input', { type: 'radio', name: 'who', checked: tab === 's', onchange: function () { sForm.hidden = false; pForm.hidden = true; } }), '학생'),
      h('label', h('input', { type: 'radio', name: 'who', checked: tab === 'p', onchange: function () { sForm.hidden = true; pForm.hidden = false; } }), '학부모'));
    if (tab === 'p') { sForm.hidden = true; pForm.hidden = false; }
    var title = h('h1', '우리 반'), cls = h('p.cls', '');
    UB.api('hello').then(function (r) { title.textContent = r.app; cls.textContent = [r.cls, r.teacher].filter(Boolean).join(' · '); $('appname').textContent = r.app; }).catch(function () {});
    page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), title, cls, card(null, null, seg, err, sForm, pForm)), UB.installCard());
  }

  function parentLogin(code, fromForm) {
    var p = UB.api('parent', { code: code }).then(function (r) {
      UB.setToken(r.token);
      try { UB.ls.setItem(PCODE, String(code).toUpperCase()); } catch (e) { /* 없어도 된다 */ }
      me = r.me;
      enter();
    });
    if (fromForm) return p;
    loading();
    return p.catch(function (e) {
      if (!e.login) throw e;
      try { UB.ls.removeItem(PCODE); } catch (x) { /* 없어도 된다 */ }   // 선생님이 링크를 새로 만들었으면 예전 코드는 버린다
      showLogin(e.message);
    });
  }

  function logout(btn) {
    if (!btn.dataset.sure) {
      btn.dataset.sure = '1';
      btn.textContent = '한 번 더 누르면 로그아웃';
      setTimeout(function () { delete btn.dataset.sure; btn.textContent = '로그아웃'; }, 3500);
      return;
    }
    UB.busy(btn, UB.push.disable()).then(function () {
      try { UB.ls.removeItem(PCODE); } catch (e) { /* 없어도 된다 */ }   // 로그아웃을 눌렀으면 저절로 다시 들어오지 않게
      var wasParent = me && me.role === 'p';
      UB.setToken(''); me = null; location.hash = '';
      showLogin(null, wasParent ? 'p' : 's');
    });
  }

  /* ───────── 홈 ───────── */

  function noticeRow(n) {
    var tags = [n.kind === '가정통신문' ? h('span.tag.yel', '가정통신문') : null, n.ack ? h('span.tag' + (n.answer ? '.green' : '.red'), n.answer || (n.ack === '동의' ? '동의 필요' : '확인 필요')) : null, n.files ? h('span.tag.gray', '📎 ' + n.files) : null];
    return h('li', h('a.row' + (n.read ? '' : '.unread'), { href: '#n/' + n.id }, h('div.t', h('b', n.title), h('span.small', UB.when(n.at), ' ', tags))));
  }
  function dayList(events, meals) {
    var by = {};
    events.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
    var days = Object.keys(by).sort();
    if (!days.length) return h('p.empty', '일정이 없습니다');
    var today = UB.today();
    return h('div', days.map(function (d) {
      return h('div.day', h('div.d' + (d === today ? '.today' : ''), UB.md(d)), h('div.e', by[d].map(function (e) {
        return h('div', e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학급' ? h('span.tag', '우리 반') : null, ' ', e.time ? h('b', e.time + ' ') : null, e.title, e.end ? h('span.small', ' ~ ' + UB.md(e.end)) : null,
          e.body ? h('div.small', e.body) : null);
      })));
    }));
  }
  function mealBox(list) {
    if (!list || !list.length) return h('p.empty', '급식 정보가 없습니다');
    return h('div', list.map(function (m) { return h('div', h('b', m.type), h('div.meal', m.dishes.join(' · '))); }));
  }

  /**
   * 홈 : 되도록 간단하게 — ① 지금 할 일 하나(진하게) ② 새 소식 ③ 오늘 (일정 · 급식 · 자리)
   * 할 일 차례 : 처음 비밀번호 → 답해야 할 공지 → 앱 설치(안드로이드 · PC) → 알림 켜기(또는 아이폰 홈 화면에 추가) → 안 읽은 소식 → 없으면 빈 칸
   */
  function home() {
    show('home', null, function (r, cached) {
      if (!cached) setMe(r.me);
      setUnread(r.unread);
      var big = function (icon, title, text, btn) {
        return h('div.card.primary.big', h('div.state', UB.icon(icon), h('div', h('b', title), text ? h('p', text) : null, btn || null)));
      };
      var ackN = r.notices.filter(function (n) { return n.ack && !n.answer; })[0];
      var newN = r.notices.filter(function (n) { return !n.read; });
      var push = UB.view ? 'skip' : UB.push.state();
      var focus = null;
      if (me.first && !UB.view) focus = big('lock', '비밀번호를 바꿔 주세요', '처음 비밀번호(1234)를 쓰고 있어요.', h('a.btn', { href: '#pw' }, '비밀번호 바꾸기'));
      else if (ackN) focus = big('task', ackN.ack === '동의' ? '동의 여부를 알려 주세요' : '확인을 눌러 주세요', h('a', { href: '#n/' + ackN.id }, ackN.title), h('a.btn', { href: '#n/' + ackN.id }, '열어서 답하기'));
      else if (UB.canInstall()) {
        var ins = h('button.btn', { type: 'button', onclick: function () { UB.install().then(function (ok) { if (ok) home(); }); } }, '앱 설치');
        focus = big('download', '앱으로 설치해 주세요', '한 번 누르면 홈 화면에 우리 반 앱이 생겨요.', ins);
      } else if (push === 'default') {
        var on = h('button.btn', { type: 'button', onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('알림을 켰습니다'); home(); }).catch(UB.oops); } }, '알림 켜기');
        focus = big('bell', '알림을 켜 주세요', '새 공지 · 가정통신문이 오면 바로 알려 드려요.', on);
      } else if (push === 'unsupported' && UB.isIOS && !UB.standalone) {
        focus = big('bell', '홈 화면에 추가해 주세요', h('span', '사파리 아래 ', h('b', '공유 ⬆'), ' → ', h('b', '홈 화면에 추가'), '. 그 앱으로 열어야 알림을 받아요.'));
      } else if (newN.length) focus = big('bell', '새 소식 ' + newN.length + '개', h('a', { href: '#n/' + newN[0].id }, newN[0].title), h('a.btn', { href: '#n/' + newN[0].id }, '읽기'));
      var parentTip = me.role === 'p' && UB.isIOS && !UB.standalone && UB.ls.getItem(PCODE)
        ? h('div.card.tip', h('b', '홈 화면 앱에서는 학부모 코드를 넣어 주세요'), h('p', '홈 화면에 추가한 앱을 처음 열면 [학부모]를 누르고 이 코드를 넣습니다 : ', h('b.mono', UB.ls.getItem(PCODE)))) : null;
      var notes = card('새 소식', h('a.small', { href: '#n' }, '모두'), r.notices.length ? h('ul.list', r.notices.slice(0, 3).map(noticeRow)) : h('p.empty', '아직 공지가 없어요'));
      var todayEv = r.week.filter(function (e) { return e.date === r.today || (e.end && e.date <= r.today && e.end >= r.today); });
      var line = function (label, body) { return h('div.tline', h('span.small', label), h('div', body)); };
      var today = card('오늘 · ' + UB.dayLabel(r.today), h('a.small', { href: '#cal' }, '이번 주'),
        line('일정', todayEv.length ? todayEv.map(function (e) { return (e.time ? e.time + ' ' : '') + e.title + (e.off ? ' (쉬는 날)' : ''); }).join(' · ') : '없어요'),
        r.meal && r.meal.length ? line('급식', r.meal.map(function (m) { return m.dishes.join(' · '); }).join(' / ')) : null,
        r.seat ? line(me.role === 'p' ? '자리' : '내 자리', '칠판 쪽에서 ' + r.seat.row + '번째 줄 · 왼쪽에서 ' + r.seat.col + '번째') : null);
      page(focus, parentTip, notes, today, subjectsCard());
    });
  }

  /* ───────── 교과 앱 (학업 관리 · 에세이 · 실험) : 로그인 없이 바로 ───────── */

  /** 누르면 우리 반 서버가 3분짜리 한 번 쓰는 링크를 만들어 주고, 그 앱의 학생 화면이 새 창으로 열린다 */
  function openSubject(a, btn, slot) {
    if (UB.view) return UB.toast('미리 보기에서는 열 수 없습니다', true);
    UB.busy(btn, UB.openLink(function () { return UB.api('subject', { app: a.id }).then(function (r) { return r.url; }); }, a.name + ' 열기')).then(function (link) {
      if (!link) return;
      slot.textContent = '';
      slot.appendChild(h('p.small', '준비됐어요. 눌러서 여세요 (3분 안에) : '));
      slot.appendChild(link);
    }).catch(UB.oops);
  }
  function subjectsCard(title) {
    var list = (me && me.subjects) || [];
    if (!list.length) return null;
    var slot = h('div.subjslot');
    return card(title || '수업 (학업 관리 · 수행평가)', null,
      h('ul.list', list.map(function (a) {
        var b = h('button.row.subj', { type: 'button', onclick: function () { openSubject(a, b, slot); } },
          h('span.mic', UB.icon(a.icon || 'book')), h('div.t', h('b', a.name), h('span.small', a.desc || '')), UB.icon('open'));
        return h('li', b);
      })), slot,
      h('p.small', '로그인하지 않아도 바로 열립니다. 새 창에서 열려요.'));
  }
  /** 수업만 듣는 학생(k)의 홈 : 처음 비밀번호면 바꾸기 → 교과 앱 */
  function kHome() {
    show('me', null, function (r, cached) {
      if (!cached) setMe(r.me);
      var first = me.first ? h('div.card.primary.big', h('div.state', UB.icon('lock'), h('div', h('b', '비밀번호를 바꿔 주세요'), h('p', '처음 비밀번호(1234)를 쓰고 있어요.'), h('a.btn', { href: '#pw' }, '비밀번호 바꾸기')))) : null;
      var ins = !first && UB.canInstall() ? h('div.card.primary.big', h('div.state', UB.icon('download'), h('div', h('b', '앱으로 설치해 주세요'), h('p', '한 번 누르면 홈 화면에 앱이 생겨요.'),
        h('button.btn', { type: 'button', onclick: function () { UB.install().then(function (ok) { if (ok) kHome(); }); } }, '앱 설치')))) : null;
      page(first, ins, subjectsCard('내 수업') || card('내 수업', null, h('p.empty', '열 수 있는 앱이 없어요. 선생님께 말씀드려 주세요.')));
    });
  }

  /* ───────── 공지 ───────── */

  function notices() {
    show('notices', null, function (r) {
      setUnread(r.list.filter(function (n) { return !n.read; }).length);
      page(card(me.role === 'p' ? '가정통신문 · 공지' : '공지 · 가정통신문', null, r.list.length ? h('ul.list', r.list.map(noticeRow)) : h('p.empty', '등록된 공지가 없어요')));
    });
  }
  /** 공지를 읽었거나 답했으면 저장해 둔 목록 · 홈도 같이 고친다 (돌아가면 바로 맞게 보이게) */
  function markNotice(id, patch) {
    var fix = function (list) { (list || []).forEach(function (n) { if (n.id === id) Object.assign(n, patch); }); };
    UB.patchSaved('notices', function (d) { fix(d.list); });
    UB.patchSaved('home', function (d) { fix(d.notices); d.unread = d.notices && UB.saved('notices') ? UB.saved('notices').data.list.filter(function (n) { return !n.read; }).length : d.unread; });
  }

  function notice(id) {
    // 목록에 받아 둔 내용이 있으면 바로 보여 준다. 서버에는 '읽음'을 남기려고 언제나 묻는다
    var key = UB.keyOf('notice', { id: id });
    if (!UB.saved(key)) {
      var sl = UB.saved('notices');
      var item = sl && sl.data.list.filter(function (x) { return x.id === id && x.body !== undefined; })[0];
      if (item) UB.save(key, { notice: item });
    }
    show('notice', { id: id }, function (r, cached) {
      if (!cached) markNotice(id, { read: true, answer: r.notice.answer });
      drawNotice(r);
    }, { always: true });
    function drawNotice(r) {
      var n = r.notice;
      if (!n.fileList) n.fileList = [];
      var files = n.fileList.length ? h('div.files', n.fileList.map(function (f) {
        var a = h('a', { href: '#', onclick: function (e) {
          e.preventDefault();
          a.style.opacity = .5;
          UB.openFile(n.id, f).catch(UB.oops).then(function () { a.style.opacity = 1; });
        } }, '📎', h('span', { style: { flex: 1 } }, f.name), h('span.small', UB.size(f.size)));
        return a;
      })) : null;
      var ackBox = null;
      if (n.ack) {
        var choices = n.ack === '동의' ? ['동의', '동의 안 함'] : ['확인'];
        var label = { '확인': '확인했습니다', '동의': '동의합니다', '동의 안 함': '동의하지 않습니다' };
        ackBox = h('div.card' + (n.answer ? '' : '.tip'),
          h('b', n.ack === '동의' ? '동의 여부를 알려 주세요' : '읽었으면 눌러 주세요'),
          n.answer ? h('p', '보낸 답 : ', h('b', n.answer), h('span.small', ' (다시 고를 수 있습니다)')) : null,
          h('div.btns', choices.map(function (c) {
            var b = h('button.btn' + (n.answer === c ? '' : '.ghost'), { onclick: function () {
              // 누르자마자 답한 것으로 보이고, 서버에는 뒤에서 보낸다 (안 되면 되돌린다)
              var before = n.answer;
              var set = function (x) {
                UB.patchSaved(key, function (d) { d.notice.answer = x; d.notice.read = true; });
                markNotice(id, { answer: x, read: true });
              };
              var g = ++UB.gen;   // 열 때 부른 답이 늦게 와서 화면을 되돌리지 않게
              set(c);
              n.answer = c;
              drawNotice(r);
              UB.toast('보냈습니다');
              UB.api('answer', { id: n.id, answer: c }).then(function () { set(c); }, function (e) {
                set(before);
                if (UB.gen === g) { n.answer = before; drawNotice(r); }
                UB.oops(e);
              });
            } }, (n.answer === c ? '✓ ' : '') + label[c]);
            return b;
          })));
      }
      page(h('p', h('a', { href: '#n' }, '← 공지 목록')),
        h('div.card', h('h2', n.title), h('p.small', n.kind, ' · ', UB.when(n.at), n.target !== '전체' ? ' · ' + n.target + '에게' : ''),
          h('div.notice-body', UB.para(n.body)), files), ackBox);
    }
  }

  /* ───────── 일정 · 급식 ───────── */

  var calMonth = null;
  function calendar() {
    var showMeal = /meal/.test(location.hash);
    var today = UB.today();
    calMonth = calMonth || today.slice(0, 7);
    var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7);
    var move = function (d) { var t = new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); calMonth = t; UB.gen++; calendar(); };
    // 급식은 따로 받아 자리에 채운다 (달력이 급식을 기다리지 않게)
    var mealSlot = h('div');
    var drawMeal = function (r2) {
      mealSlot.textContent = '';
      mealSlot.appendChild(card('이번 주 급식', null, r2.meals ? h('div', Object.keys(r2.meals).sort().map(function (d) {
        return h('div.day', h('div.d' + (d === today ? '.today' : ''), UB.md(d)), h('div.e', mealBox(r2.meals[d])));
      })) : h('p.empty', r2.mealError || '급식 정보가 없습니다')));
    };
    show('calendar', monthBody(calMonth), function (r) {
      var head = h('div.head', h('button.btn.small.gray', { onclick: function () { move(-1); } }, '◀'), h('h2', { style: { textAlign: 'center' } }, y + '년 ' + m + '월'),
        h('button.btn.small.gray', { onclick: function () { move(1); } }, '▶'));
      var meals = null;
      if (me.meal) meals = showMeal ? mealSlot : h('div.btns', h('a.btn.ghost', { href: '#cal/meal' }, '🍚 이번 주 급식 보기'));
      page(h('div.card', head, dayList(r.events), r.neisError ? h('p.small', '학교 일정을 불러오지 못했습니다 : ' + r.neisError) : null), meals);
    });
    if (me.meal && showMeal) UB.get('calendar', weekMealBody(), drawMeal).catch(function () {});
  }

  /* ───────── 게시판 ───────── */

  function board(name) {
    var drawn = false;
    var p = UB.get('board', { board: name }, function (r) {
      drawn = true;
      var seg = h('div.seg', ['건의함', '자유게시판'].map(function (b) {
        return h('label', h('input', { type: 'radio', name: 'b', checked: b === name, onchange: function () { go('#board/' + b); } }), b);
      }));
      var tip = name === '건의함' ? '실명으로 선생님께만 보입니다. 다른 친구는 볼 수 없습니다.' : '우리 반 친구들이 실명으로 같이 봅니다. 서로 존중해 주세요.';
      page(back(), card(name, UB.view ? null : h('a.btn.small', { href: '#write/' + name }, '✏️ 글쓰기'), seg, h('p.small', tip),
        r.list.length ? h('ul.list', r.list.map(function (p) {
          return h('li', h('a.row', { href: '#post/' + p.id }, h('div.t', h('b', p.title),
            h('span.small', name === '자유게시판' ? p.name + ' · ' : '', UB.when(p.at), p.comments ? ' · 댓글 ' + p.comments : '', ' '),
            name === '건의함' ? h('span.tag' + (p.answer ? '.green' : '.gray'), p.answer ? '답 있음' : '답 기다림') : null)));
        })) : h('p.empty', '아직 글이 없습니다')));
    });
    if (!drawn) loading();
    p.catch(function (e) {
      if (e.login) return;
      page(card('게시판', null, h('p', e.message), h('div.seg', ['건의함', '자유게시판'].filter(function (b) { return b !== name; }).map(function (b) { return h('a.btn.ghost.small', { href: '#board/' + b }, b + ' 보기'); }))));
    });
  }

  function write(name) {
    var title = h('input', { type: 'text', maxLength: 80 });
    var body = h('textarea', { maxLength: 3000 });
    var btn = h('button.btn', { type: 'submit' }, '올리기');
    page(card(name + ' 글쓰기', null, h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim() || !body.value.trim()) return UB.toast('제목과 내용을 적어 주세요', true);
      UB.busy(btn, UB.api('write', { board: name, title: title.value, body: body.value })).then(function (r) {
        // 방금 쓴 글을 목록 맨 위에 바로 (서버에서 다시 받기를 기다리지 않게)
        UB.patchSaved(UB.keyOf('board', { board: name }), function (d) { d.list.unshift(r.post); });
        UB.toast('올렸습니다');
        go('#board/' + name);
      }).catch(UB.oops);
    } }, h('label.f', '제목'), title, h('label.f', '내용'), body,
      h('p.small', name === '건의함' ? '선생님께만 보입니다 (이름이 함께 갑니다).' : '반 친구들이 이름과 함께 봅니다.'),
      h('div.btns', btn, h('a.btn.gray', { href: '#board/' + name }, '그만두기')))));
  }

  function post(id) {
    show('post', { id: id }, function (r) { drawPost(r.post); });
  }
  function drawPost(p) {
    var del = function (kind, cid) {
      return function (e) {
        var b = e.target;
        if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '정말 지울까요?'; return; }
        UB.busy(b, UB.api('delMine', { kind: kind, id: cid })).then(function (r) {
          UB.toast('지웠습니다');
          if (kind === 'post') {
            UB.patchSaved(UB.keyOf('board', { board: p.board }), function (d) { d.list = d.list.filter(function (x) { return x.id !== cid; }); });
            go('#board/' + p.board);
          } else {
            UB.patchSaved(UB.keyOf('post', { id: p.id }), function (d) { d.post.comments = d.post.comments.filter(function (x) { return x.id !== cid; }); });
            UB.gen++; post(p.id);
          }
        }).catch(UB.oops);
      };
    };
    var cm = null;
    if (p.board === '자유게시판') {
      var input = h('textarea', { maxLength: 500, style: { minHeight: '70px' }, placeholder: '댓글' });
      var btn = h('button.btn.small', { type: 'submit' }, '댓글 달기');
      cm = card('댓글 ' + p.comments.length, null, h('ul.list', p.comments.map(function (c) {
        return h('li', h('div.row', h('div.t', h('b', c.name, h('span.small', ' ' + UB.when(c.at))), h('div', UB.para(c.body))),
          c.mine ? h('button.btn.small.danger', { onclick: del('comment', c.id) }, '지우기') : null));
      })), h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!input.value.trim()) return;
        UB.busy(btn, UB.api('comment', { pid: p.id, body: input.value })).then(function (r) { UB.save(UB.keyOf('post', { id: p.id }), r); drawPost(r.post); }).catch(UB.oops);
      } }, input, h('div.btns', btn)));
    }
    page(h('p', h('a', { href: '#board/' + p.board }, '← ' + p.board)),
      h('div.card', h('h2', p.title), h('p.small', p.name, ' · ', UB.when(p.at)), h('div.notice-body', UB.para(p.body)),
        p.mine ? h('div.btns', h('button.btn.small.danger', { onclick: del('post', p.id) }, '내 글 지우기')) : null),
      p.board === '건의함' ? card('선생님 답', null, p.answer ? h('div', UB.para(p.answer), h('p.small', UB.when(p.answerAt))) : h('p.empty', '아직 답이 없습니다. 답이 달리면 알림이 갑니다.')) : null,
      cm);
  }

  /* ───────── 더보기 ───────── */

  function more() {
    var out = UB.view ? null : h('button.btn.danger.wide', { onclick: function (e) { logout(e.currentTarget); } }, '로그아웃');
    var item = function (href, icon, text) { return h('li', h('a.row', { href: href }, h('span.mic', UB.icon(icon)), h('div.t', h('b', text)))); };
    var p = me.role === 'p';
    if (me.role === 'k') {
      return page(card(null, null, h('ul.list', item('#home', 'book', '내 수업'), item('#pw', 'lock', '비밀번호 바꾸기'))),
        card('화면 밝기', null, UB.theme.picker()), UB.installCard(),
        card(null, null, h('p.small', '수업 학생 · ', me.sid, ' ', me.name), out));
    }
    page(card(null, null, h('ul.list',
      p ? null : item('#att', 'att', '내 출결'),
      item('#seats', 'seat', p ? '우리 아이 자리' : '자리'),
      p || !me.board ? null : item('#board', 'chat', '게시판'),
      me.contact ? item('#contacts', 'inbox', '선생님께 연락') : null,
      UB.view ? null : item('#alerts', 'bell', '알림'),
      me.role === 's' && !UB.view ? item('#pw', 'lock', '비밀번호 바꾸기') : null)),
    card('화면 밝기', null, UB.theme.picker()),
    UB.installCard(),
    card(null, null, h('p.small', me.app, ' · ', me.cls, me.teacher ? ' · ' + me.teacher : ''), out));
  }

  function attRow(a) {
    return h('li', h('div.row', h('div.t', h('b', UB.md(a.date), ' ', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.reason),
      h('span.small', [a.period ? a.period + '교시' : '', a.doc ? '서류 : ' + a.doc : ''].filter(Boolean).join(' · ')))));
  }
  function attendance() {
    show('attendance', null, function (r) {
      var sum = {};
      r.list.forEach(function (a) { sum[a.type] = (sum[a.type] || 0) + 1; });
      var totals = ['결석', '지각', '조퇴', '결과'].map(function (k) { return h('div.tot', h('span.small', k), h('b.stat', sum[k] || 0)); });
      page(me.role === 's' ? back() : null, card(me.role === 'p' ? '우리 아이 출결' : '내 출결', null,
        h('div.totals.four', totals),
        h('p.small', '결석 · 지각 · 조퇴 · 결과만 적힙니다. 다른 날은 모두 출석입니다.'),
        r.list.length ? h('ul.list', r.list.map(attRow)) : h('p.empty', '기록이 없어요 (모두 출석)'),
        h('p.small', UB.icon('info'), ' 담임 선생님이 적은 참고 기록입니다. 공식 기록(나이스)과 다를 수 있습니다.' + (r.list.length ? ' 가장 최근 기록 : ' + UB.md(r.list[0].date) : ''))));
    });
  }

  function contacts() {
    if (!me.contact) return page(card('선생님께 연락', null, h('p', '지금은 앱으로 연락을 받지 않습니다. 선생님께 직접 연락해 주세요.')));
    show('contacts', null, function (r) {
      var kind = '결석';
      var seg = h('div.seg', ['결석', '지각', '조퇴', '결과', '기타'].map(function (k) {
        return h('label', h('input', { type: 'radio', name: 'k', checked: k === kind, onchange: function () { kind = k; } }), k);
      }));
      var date = h('input', { type: 'date', value: UB.today() });
      var text = h('textarea', { maxLength: 500, placeholder: '예 : 열이 나서 병원에 들렀다가 3교시에 등교합니다.' });
      var btn = h('button.btn', { type: 'submit' }, '선생님께 보내기');
      var form = h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!text.value.trim()) return UB.toast('내용을 적어 주세요', true);
        UB.busy(btn, UB.api('contact', { kind: kind, date: date.value, text: text.value })).then(function (x) {
          UB.patchSaved('contacts', function (d) { d.list.unshift(x.contact); });
          UB.toast('보냈습니다. 선생님께 알림이 갔습니다.');
          UB.gen++; contacts();
        }).catch(UB.oops);
      } }, h('label.f', '무엇을 알릴까요'), seg, h('label.f', '날짜'), date, h('label.f', '내용'), text, h('div.btns', btn));
      page(back(), card('선생님께 연락', null, form),
        card('보낸 연락', null, r.list.length ? h('ul.list', r.list.map(function (c) {
          return h('li', h('div.row', h('div.t', h('b', h('span.tag', c.kind), ' ', UB.md(c.date)), h('div', UB.para(c.text)),
            c.reply ? h('div', h('b', '선생님 : '), c.reply) : null, h('span.small', UB.when(c.at))),
            h('span.tag' + (c.done ? '.green' : '.gray'), c.done ? '확인함' : '보냄')));
        })) : h('p.empty', '보낸 연락이 없습니다')));
    });
  }

  function seats() {
    show('seats', null, function (r) {
      var s = r.seats;
      page(back(), card('자리', null, s ? UB.seatView(s) : h('p.empty', '아직 자리를 정하지 않았습니다'),
        s && s.mine ? h('p', me.role === 'p' ? '우리 아이 자리 : ' : '내 자리 : ', h('b', '칠판 쪽에서 ' + s.mine.row + '번째 줄, 왼쪽에서 ' + s.mine.col + '번째 칸')) : null,
        s && s.at ? h('p.small', UB.when(s.at) + ' 에 정한 자리') : null));
    });
  }

  function alerts() {
    var st = UB.push.state();
    var word = { granted: '켜져 있습니다 ✓', denied: '막혀 있습니다', default: '아직 켜지 않았습니다', unsupported: '이 화면에서는 받을 수 없습니다' }[st];
    var on = h('button.btn', { onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('알림을 켰습니다'); alerts(); }).catch(UB.oops); } }, '🔔 알림 받기');
    var test = h('button.btn.ghost', { onclick: function () {
      UB.busy(test, UB.push.sync(true).then(UB.push.test)).then(function (r) { UB.toast(r.sent ? '보냈습니다. 몇 초 안에 알림이 옵니다.' : '보내지 못했습니다 : ' + ((r.results[0] || {}).reason || ''), !r.sent); }).catch(UB.oops);
    } }, '이 기기에 시험 알림');
    page(back(), card('알림', null, h('p', '이 기기의 알림 : ', h('b', word)),
      h('div.btns', st === 'granted' ? test : st === 'unsupported' ? null : on),
      st === 'denied' ? h('p.small', '휴대폰 설정 → 알림 → (크롬 또는 이 앱) 에서 알림을 허용한 뒤 다시 열어 주세요.') : null,
      h('p.small', '알림은 새 공지 · 가정통신문 · 선생님 답 · 내일 일정이 있을 때 옵니다. 휴대폰이 꺼져 있었으면 켜질 때 옵니다 (7일 동안).')),
    UB.installCard('알림'));
  }

  function password() {
    if (me.role === 'k') return kPassword();
    if (me.role !== 's') return go('#more');
    var old = h('input', { type: 'password', autocomplete: 'current-password' });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var err = h('p.err');
    var btn = h('button.btn', { type: 'submit' }, '바꾸기');
    page(card('비밀번호 바꾸기', null, me.first ? h('p', '처음 비밀번호(1234)는 누구나 압니다. ', h('b', '나만 아는 비밀번호'), '로 바꿔 주세요.') : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        err.textContent = '';
        var bad = UB.pwProblem(pw1.value, me.sid);
        if (bad) { err.textContent = bad; return; }
        if (pw1.value !== pw2.value) { err.textContent = '새 비밀번호 두 칸이 다릅니다.'; return; }
        UB.busy(btn, Promise.all([me.first ? '' : UB.clientHash(me.sid, old.value), UB.clientHash(me.sid, pw1.value)]).then(function (x) {
          return UB.api('password', { old: x[0] || undefined, h: x[1] });
        })).then(function () {
          me.first = false;
          UB.save('me', { me: me });
          UB.patchSaved('home', function (d) { if (d.me) d.me.first = false; });
          UB.toast('비밀번호를 바꿨습니다');
          go('#home');
        }).catch(function (e2) { err.textContent = e2.message; });
      } }, me.first ? null : [h('label.f', '지금 비밀번호'), old], h('label.f', '새 비밀번호 (8글자 이상)'), pw1, h('label.f', '새 비밀번호 한 번 더'), pw2, err,
        h('div.btns', btn, me.first ? h('a.btn.gray', { href: '#home' }, '다음에') : null)),
      h('p.small', '비밀번호는 이 기기에서 잠근 뒤 보내므로 선생님도 볼 수 없습니다. 잊으면 선생님이 1234 로 되돌려 주십니다.')));
  }

  /** 수업만 듣는 학생 : 교과 앱(학업 관리 · 수행평가) 계정의 비밀번호를 바꾼다 — 그 앱들도 같은 비밀번호를 쓴다 */
  function kPassword() {
    var old = h('input', { type: 'password', autocomplete: 'current-password' });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var err = h('p.err');
    var btn = h('button.btn', { type: 'submit' }, '바꾸기');
    page(card('비밀번호 바꾸기', null, me.first ? h('p', '처음 비밀번호(1234)는 누구나 압니다. ', h('b', '나만 아는 비밀번호'), '로 바꿔 주세요.') : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        err.textContent = '';
        var bad = UB.pwProblem(pw1.value, me.sid);
        if (bad) { err.textContent = bad; return; }
        if (pw1.value !== pw2.value) { err.textContent = '새 비밀번호 두 칸이 다릅니다.'; return; }
        UB.busy(btn, Promise.all([me.first ? '' : UB.schoolHash(old.value), UB.schoolHash(pw1.value)]).then(function (x) {
          return UB.api('password', { osh: x[0] || undefined, sh: x[1] });
        })).then(function () {
          me.first = false;
          UB.save('me', { me: me });
          UB.toast('비밀번호를 바꿨습니다');
          go('#home');
        }).catch(function (e2) { err.textContent = e2.message; });
      } }, me.first ? null : [h('label.f', '지금 비밀번호'), old], h('label.f', '새 비밀번호 (8글자 이상)'), pw1, h('label.f', '새 비밀번호 한 번 더'), pw2, err,
        h('div.btns', btn, me.first ? h('a.btn.gray', { href: '#home' }, '다음에') : null)),
      h('p.small', '학업 관리 · 에세이 · 실험 수행평가 앱도 이 비밀번호로 바뀝니다. 잊으면 선생님이 1234 로 되돌려 주십니다.')));
  }

  start();
})();
