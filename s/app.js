// 우리 반 : 학생 앱(s/)과 학부모 앱(p/) 화면. 들어오는 주소와 로그인이 따로다 (2026-12-24 선생님 요청)
//  학생 앱 : 학번 + 비밀번호로만 · 학부모 앱 : 선생님이 보낸 학생마다 다른 링크(또는 그 코드)로만
(function () {
  'use strict';
  var h = UB.h;
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main');
  var me = null;
  var P = UB.APP === 'p';   // 학부모 앱인가
  var PCODE = 'uriban:p:pcode';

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
  function showMany(calls, draw) {
    var drawn = false;
    var p = UB.getMany(calls, function (r, cached) { drawn = true; draw(r, cached); });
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
    if (me.role === 'k') return UB.prefetch([['me'], ['notices']].concat(me.contact && !me.first ? [['chat']] : [])).then(function () { var s = UB.saved('me'); if (s && s.data.me) setMe(s.data.me); });
    var calls = [['me'], ['home'], ['notices'], ['calendar', monthBody(UB.today().slice(0, 7))]];
    if (me.meal) calls.push(['calendar', weekMealBody()]);
    if (!off('att')) calls.push(['attendance']);
    if (me.contact) calls.push(['chat']);
    if (me.att) calls.push(['attReqs']);
    if (me.counsel) calls.push(['counsel']);
    return UB.prefetch(calls).then(function () { var s = UB.saved('me'); if (s && s.data.me) setMe(s.data.me); });
  }
  /** 내 정보가 바뀌었으면 위 줄 · 아래 메뉴를 다시 */
  function setMe(m) {
    var was = JSON.stringify(me);
    if (location.hash.indexOf('#chat') === 0) m.chatNew = 0;   // 지금 대화를 보고 있으면 새 말이 아니다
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

  var viewMe = null;   // 연습에서 로그아웃해 본 사이에 들고 있을 내 정보
  /** 연습의 로그인 화면에서 [로그인] : 넣은 것을 보지 않고 다시 들어간다 */
  function viewIn() { me = viewMe; viewMe = null; if (!me) return; location.hash = '#home'; enter(); }
  /** 선생님 쪽 칸에서 답장 · 확인 · 연습 공지를 했을 때 : 지금 화면을 바로 새로 (쓰던 글이 있으면 그대로 두고 다음 차례에) */
  function viewNews(note) {
    UB.stale('me', 'home', 'notices', 'notice', 'calendar', 'attendance', 'attReqs', 'chat', 'counsel', 'praise');
    if (note) UB.viewNote(note.title, note.body, note.url);
    if (!me) return;
    if (!(UB.chatPull && UB.chatPull()) && !UB.dirty()) soft();   // 대화를 펴 두었으면 새 말만 받아 온다 (치던 말은 그대로)
    prefetchAll();
  }
  /** 선생님 화면 안에서 연 화면 보기 : 선생님 화면이 보내는 표를 받아서 연다 (주소에는 표가 없다). 누른 것은 연습으로만 남는다 */
  function viewStart() {
    page(UB.state('empty', '선생님 화면에서 여는 중…'));
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data) return;
      if (e.data.type === 'ub-news') return viewNews(e.data.note);
      if (e.data.type !== 'ub-view') return;
      UB.setToken(String(e.data.token || ''));
      me = viewMe = null;
      var bar = $('viewbar');
      bar.textContent = '';
      bar.appendChild(UB.icon('eye'));
      bar.appendChild(document.createTextNode(' 연습 · ' + String(e.data.label || '') + ' · 저장 안 됨'));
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
    if (P && !start.on) { start.on = true; window.addEventListener('hashchange', function () { if (/[#&]p=/.test(location.hash)) location.reload(); }); }   // 열어 둔 채 새 링크를 넣었을 때
    var m = P && /[#&]p=([A-Za-z0-9]{6,12})/.exec(location.hash);
    if (m) {
      history.replaceState(null, '', location.pathname);
      return parentLogin(m[1]);
    }
    // 한 번 로그인하면 계속 : 저장된 로그인 → (학부모 앱에서 없으면) 저장된 학부모 코드 → 로그인 화면
    UB.restoreToken().then(function (t) {
      if (!t) {
        var saved = P && UB.ls.getItem(PCODE);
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
    $('who').textContent = me.role === 'p' ? (UB.anon() ? '학부모' : me.name + ' 학부모') : (me.no ? me.no + '번 ' : '') + me.name;
    var bell = $('bell');
    bell.textContent = '';
    bell.appendChild(UB.icon('bell', '새 소식'));
    bell.appendChild(h('span.dot#unreadTop', { hidden: true }));
    bell.hidden = false;
    document.title = me.app;
  }
  var hiddenAt = 0;
  function enter() {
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
      if (me && hiddenAt && Date.now() - hiddenAt > 60000) { if (!UB.dirty()) soft(); prefetchAll(); }
    };
  }

  /**
   * 아래 메뉴 (역할마다, 되도록 간단하게)
   *  학생 : 홈 · 공지 · 캘린더 · 대화 · 전체 / 학부모 : 홈 · 가정통신문 · 캘린더 · 대화 · 설정
   *  수업만 듣는 학생(k) : 홈(교과 앱) · 공지(그 과목 것만) · 대화 · 전체
   */
  function navFor() {
    var talk = me.contact ? ['#chat', 'talk', '대화'] : null;
    if (me.role === 'k') return [['#home', 'home', '홈'], ['#n', 'notice', '공지'], talk, ['#more', 'all', '전체']].filter(Boolean);
    if (me.role === 'p') return [['#home', 'home', '홈'], ['#n', 'letter', '가정통신문'], ['#cal', 'cal', '캘린더'], talk, ['#more', 'set', '설정']].filter(Boolean);
    return [['#home', 'home', '홈'], ['#n', 'notice', '공지'], ['#cal', 'cal', '캘린더'], talk, ['#more', 'all', '전체']].filter(Boolean);
  }
  function parentish() { return !!me && me.role === 'p'; }
  function drawNav() {
    var nav = $('nav');
    nav.textContent = '';
    nav.setAttribute('aria-label', '아래 메뉴');
    navFor().forEach(function (n) {
      nav.appendChild(h('a', { href: n[0], 'data-k': n[0] }, h('span.pill', UB.icon(n[1])), n[2], n[0] === '#n' ? h('span.dot#unread', { hidden: true }) : n[0] === '#chat' ? h('span.dot#chatNew', { hidden: true }) : null));
    });
    nav.hidden = false;
    setUnread(unreadN);
    setChatNew(me.chatNew);
  }
  /** 선생님이 보낸 말 가운데 아직 안 본 것 : 아래 [대화]의 빨간 점 */
  function setChatNew(n) {
    if (me) me.chatNew = n || 0;
    var d = $('chatNew');
    if (d) { d.textContent = n || ''; d.hidden = !n; d.setAttribute('aria-label', '새 대화 ' + n + '개'); }
  }
  function chatSeen() {
    if (!me || !me.chatNew) return;
    setChatNew(0);
    UB.patchSaved('me', function (d) { if (d.me) d.me.chatNew = 0; });
    UB.patchSaved('home', function (d) { if (d.me) d.me.chatNew = 0; });
  }
  var unreadN = 0;
  function setUnread(n) {
    unreadN = n || 0;
    ['unread', 'unreadTop'].forEach(function (id) { var d = $(id); if (d) { d.textContent = n || ''; d.hidden = !n; } });
  }
  /** [전체](학부모는 [설정])로 돌아가는 줄 */
  function back() { return h('p', h('a', { href: '#more' }, parentish() ? '← 설정' : '← 전체')); }

  var PRIV_URL = '../privacy/';
  /** 개인정보 처리방침으로 가는 작은 줄 (로그인 화면 맨 아래) */
  function privLine() { return h('p.small.privline', h('a', { href: PRIV_URL, target: '_blank', rel: 'noopener' }, h('b', '개인정보 처리방침'))); }

  function markNav() {
    var parts = (location.hash || '#home').slice(1).split('/');
    var map = me && me.role === 'k' ? { home: '#home', n: '#n', chat: '#chat' } : { home: '#home', n: '#n', cal: '#cal', chat: '#chat' };
    var tab = map[parts[0]] || '#more';
    Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) { a.classList.toggle('on', a.getAttribute('data-k') === tab); });
  }
  function route() {
    doOpen = '';
    if (!UB.lessons.keep()) window.scrollTo(0, 0);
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
    if (me.role === 'k') return ({ '#more': more, '#pw': password, '#priv': privacy, '#lessons': off('lesson') ? kHome : lessons, '#chat': me.contact ? chat : kHome, '#alerts': alerts, '#n': function () { return id ? notice(id) : notices(); } }[top] || kHome)();
    var view = {
      '#home': home, '#n': function () { return id ? notice(id) : notices(); }, '#cal': calendar,
      '#more': more, '#att': attendance, '#chat': chat, '#contacts': chat, '#counsel': counsel, '#alerts': alerts, '#priv': privacy, '#pw': password, '#lessons': me.role === 's' ? lessons : home, '#praise': me.role === 's' ? praise : home,
    }[top] || home;
    var feat = { '#att': 'att', '#chat': 'chat', '#contacts': 'chat', '#counsel': 'counsel', '#lessons': 'lesson', '#praise': 'praise' }[top];
    if (feat && off(feat)) view = home;   // 선생님이 숨긴 기능 : 없는 것처럼
    view();
  }

  /* ───────── 로그인 ───────── */

  function showLogin(msg) {
    $('nav').hidden = $('bell').hidden = true;   // 로그인이 풀렸으면 새 소식 수도 보이지 않게
    $('who').textContent = '';
    var err = h('p.err', msg || '');
    var sid = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'username', placeholder: '예 : 20301', maxLength: 10 });
    var pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '처음에는 1234' });
    var code = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: '예 : ABCD2345', maxLength: 12, value: UB.ls.getItem(PCODE) || '' });
    var sBtn = h('button.btn.wide', { type: 'submit' }, '로그인');
    var pBtn = h('button.btn.wide', { type: 'submit' }, '들어가기');
    var sForm = h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (UB.view) return viewIn();
      err.textContent = '';
      var s = sid.value.replace(/\s+/g, ''), p = pw.value;
      if (!s || !p) { err.textContent = '학번과 비밀번호를 넣어 주세요.'; return; }
      UB.busy(sBtn, UB.clientHash(s, p).then(function (hash) {
        return UB.api('login', { sid: s, h: hash, first: p === '1234' ? '1234' : undefined });
      }).then(function (r) {
        // 우리 반 명단에 없는 학번 : 교과 앱(학업 관리 · 수행평가) 계정의 비밀번호로 (그 앱과 같은 방식으로 바꿔 보낸다)
        if (!r.school) return r;
        return UB.schoolHash(p).then(function (sh) { return UB.api('login', { sid: s, h: 'school', sh: sh }); });
      })).then(function (r) { UB.setToken(r.token); me = r.me; if (me.first) location.hash = '#pw'; if (!UB.renew()) enter(); })
        .catch(function (e) { err.textContent = e.message; });
    } }, h('label.f', '학번'), sid, h('label.f', '비밀번호'), pw, h('div.btns', sBtn),
      h('p.small', '한 번 로그인하면 이 기기에서는 로그아웃을 누르기 전까지 계속 로그인되어 있습니다.'),
      h('p.small', '비밀번호를 잊었으면 담임 선생님께 말씀드리세요. 처음 비밀번호(1234)로 되돌려 주십니다.'),
      h('p.small', '우리 반이 아니고 물리 수업만 듣는 학생은 학업 관리 · 수행평가 앱의 학번 · 비밀번호로 로그인합니다.'));
    var pForm = h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (UB.view) return viewIn();
      err.textContent = '';
      UB.busy(pBtn, parentLogin(code.value, true)).catch(function (e2) { err.textContent = e2.message; });
    } }, h('p', '담임 선생님이 보내 주신 ', h('b', '학부모 링크'), '를 누르면 바로 들어옵니다.'),
      h('label.f', '또는 학부모 코드 (링크 끝의 8글자)'), code, h('div.btns', pBtn),
      h('p.small', '한 번 들어오면 이 기기에서는 다음부터 링크 없이 바로 열립니다.'),
      h('p.small', '링크를 받지 못했거나 열리지 않으면 담임 선생님께 말씀해 주세요. 링크는 학기가 바뀌면 새로 보내 드립니다.'));
    var title = h('h1', '우리 반'), cls = h('p.cls', '');
    UB.api('hello').then(function (r) {
      title.textContent = r.app; cls.textContent = [r.cls, r.teacher].filter(Boolean).join(' · '); $('appname').textContent = r.app;
    }).catch(function () {});
    page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), title, P ? h('p.cls', h('b', '학부모')) : null, cls, UB.view ? h('div.card.tip', h('p', '연습 : 로그인 화면은 이렇게 보입니다. 아무것도 넣지 않고 [' + (P ? '들어가기' : '로그인') + ']을 누르면 다시 들어갑니다.')) : null, card(null, null, err, P ? pForm : sForm), privLine()), UB.installCard());
    if (P) UB.formKeys(pForm, [code], { button: pBtn, login: true }); else UB.formKeys(sForm, [sid, pw], { button: sBtn, login: true });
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
      // 서버에 닿지 못했을 뿐이면 이 링크로 다시 해 볼 수 있게
      if (e.net || e.busy) return page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { type: 'button', onclick: function () { parentLogin(code); } }, '다시 해 보기')));
      // 링크가 바뀌었으면(새 학기 · 새 링크) 저장해 둔 예전 코드는 버리고, 이 기기에 살아 있는 로그인이 있으면 그것으로, 없으면 로그인 화면
      if (/링크가 맞지/.test(e.message) && UB.ls.getItem(PCODE) === String(code).toUpperCase()) try { UB.ls.removeItem(PCODE); } catch (x) { /* 없어도 된다 */ }
      return UB.restoreToken().then(function (t) { if (t) { start(); UB.toast(e.message, true); } else showLogin(e.message); });
    });
  }

  function logout(btn) {
    if (!btn.dataset.sure) {
      btn.dataset.sure = '1';
      btn.textContent = '한 번 더 누르면 로그아웃';
      setTimeout(function () { delete btn.dataset.sure; btn.textContent = '로그아웃'; }, 3500);
      return;
    }
    if (UB.view) { viewMe = me; me = null; showLogin(); return; }
    UB.busy(btn, UB.push.disable()).then(function () {
      try { UB.ls.removeItem(PCODE); } catch (e) { /* 없어도 된다 */ }   // 로그아웃을 눌렀으면 저절로 다시 들어오지 않게
      UB.setToken(''); me = null; location.hash = '';
      showLogin();
    });
  }

  /* ───────── 홈 ───────── */

  function noticeRow(n) {
    var tags = [n.kind === '가정통신문' ? h('span.tag.yel', '가정통신문') : null, n.ack ? h('span.tag' + (n.answer ? '.green' : '.red'), n.answer || (n.ack === '동의' ? '동의 필요' : '확인 필요')) : null,
      n.paper ? h('span.tag' + (n.handed ? '.green' : '.red'), n.handed ? '냈음' : '종이로 내기') : null, n.due && !n.answer && !n.handed ? h('span.tag.gray', UB.md(n.due) + '까지') : null, n.files ? h('span.tag.gray', '첨부 ' + n.files) : null];
    return h('li', h('a.row' + (n.read ? '' : '.unread'), { href: '#n/' + n.id }, h('div.t', h('b', n.title), h('span.small', UB.when(n.at), ' ', tags))));
  }
  /** 일정 한 줄. onMine : 내가 넣은 일정을 눌렀을 때 */
  function eventLine(e, onMine) {
    var line = h('div', e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학급' ? h('span.tag', '우리 반') : e.kind === '상담' ? h('span.tag.green', '내 상담') : null, ' ', e.time ? h('b', e.time + ' ') : null,
      e.kind === '상담' ? h('a', { href: '#counsel' }, e.title) : e.title, e.end ? h('span.small', ' ' + UB.md(e.date, true) + ' ~ ' + UB.md(e.end)) : null,
      e.by ? h('span.small', ' · ' + e.by) : null, e.body ? h('div.small', UB.para(e.body)) : null);
    if (e.mine && onMine) return h('button.row.evmine', { type: 'button', onclick: function () { onMine(e); }, title: '내가 넣은 일정 : 눌러서 고치기' }, line, UB.icon('note'));
    return line;
  }
  function evKey(e) { return e.id ? 'e:' + e.id : ''; }
  /** 선생님이 끌어서 정한 하루 안의 차례대로 (2026-12-24) */
  function inOrd(by, ord) { Object.keys(ord || {}).forEach(function (d) { if (by[d]) by[d].sort(UB.byOrd(ord[d], evKey)); }); return by; }
  function dayList(events, onMine, none, ord) {
    var by = {};
    events.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
    inOrd(by, ord);
    var days = Object.keys(by).sort();
    if (!days.length) return h('p.empty', none || '일정이 없습니다');
    var today = UB.today();
    return h('div', days.map(function (d) {
      return h('div.day', h('div.d' + (d === today ? '.today' : '') + (by[d].some(function (e) { return e.off; }) ? '.offday' : ''), UB.md(d)), h('div.e', by[d].map(function (e) { return eventLine(e, onMine); })));
    }));
  }
  /** 선생님이 [설정 → 기능 켜고 끄기]에서 숨긴 기능 */
  function off(id) { return !!(me && me.off && me.off.indexOf(id) >= 0); }
  var mealBox = UB.meals;

  /* 홈 안내(앱 설치 · 알림 켜기)를 [다음부터 안 보기]로 닫은 것 : 이 기기에만 적는다. [전체 → 알림]에서 언제든 켤 수 있다 */
  var TIPS = 'uriban:s:tips';
  function tipOff(k) { try { return (',' + (self.localStorage.getItem(TIPS) || '') + ',').indexOf(',' + k + ',') >= 0; } catch (e) { return false; } }
  function tipClose(k) {
    try { self.localStorage.setItem(TIPS, (self.localStorage.getItem(TIPS) || '').split(',').filter(Boolean).concat(k).join(',')); } catch (e) { /* 이번만 */ }
    UB.toast('다음부터 안 보여요. ' + (parentish() ? '[설정 → 알림]' : '[전체 → 알림]') + '에서 언제든 켤 수 있어요');
    soft();
  }
  function big(icon, title, text, btn, tip) {
    return h('div.card.primary.big', h('div.state', UB.icon(icon), h('div', h('b', title), text ? h('p', text) : null,
      tip ? h('div.btns', btn, h('button.btn.ghost.nomore', { type: 'button', onclick: function () { tipClose(tip); } }, '다음부터 안 보기')) : btn || null)));
  }
  /** 앱 설치 → 알림 켜기 (차례로 하나만. 닫은 것은 건너뛴다) */
  function setupTip(why) {
    if (UB.view) return null;
    if (UB.canInstall() && !tipOff('install')) {
      var ins = h('button.btn', { type: 'button', onclick: function () { UB.install().then(function (ok) { if (ok) soft(); }); } }, '앱 설치');
      return big('download', '앱으로 설치해 주세요', '한 번 누르면 홈 화면에 앱이 생겨요.', ins, 'install');
    }
    if (tipOff('push')) return null;
    var push = UB.push.state();
    if (push === 'default') {
      var on = h('button.btn', { type: 'button', onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('알림을 켰습니다'); soft(); }).catch(UB.oops); } }, '알림 켜기');
      return big('bell', '알림을 켜 주세요', why, on, 'push');
    }
    if (push === 'unsupported' && UB.isIOS && !UB.standalone) {
      return big('bell', '홈 화면에 추가해 주세요', h('span', '사파리 아래 ', h('b', '공유 ⬆'), ' → ', h('b', '홈 화면에 추가'), '. 그 앱으로 열어야 알림을 받아요.'), null, 'push');
    }
    return null;
  }

  /* 바로 하기 : 출결 알리기 · 상담 예약을 홈에서 바로 (2026-12-22 선생님 요청). 누르면 단추 바로 아래에 칸이 열린다 */
  var doOpen = '';
  function doCard(r) {
    if (me.role !== 's' && me.role !== 'p') return null;
    var panel = h('div.dopanel', { hidden: true }), tiles = [];
    /** 상담 단추에 적을 말. free : 지금 예약할 수 있는 칸 · soon : 받기 시작하는 때 · all : 열린 칸 모두 */
    var cnsWord = function (mine, free, soon, all) {
      return mine ? '내 상담 ' + UB.md(mine.date) + ' ' + mine.time : free ? '비어 있는 시간 ' + free + '개' : soon ? openWord(soon) + '부터 예약' : all ? '지금은 모두 찼어요' : '열린 시간이 아직 없어요';
    };
    var attWord = function (n) { return n ? '선생님 확인 전 ' + n + '건' : '오늘 · 내일 결석 · 지각 · 조퇴'; };
    var tile = function (id, icon, name, sub, has) {
      var s = h('span.small', sub);
      var b = h('button.dotile' + (has ? '.has' : ''), { type: 'button', 'aria-expanded': 'false', onclick: function () { doOpen = doOpen === id ? '' : id; draw(); } }, h('span.mic', UB.icon(icon)), h('b', name), s);
      tiles.push({ id: id, b: b, s: s });
      return b;
    };
    var list = [
      me.att && !off('att') ? tile('att', 'att', '출결 알리기', attWord(r.attWait), !!r.attWait) : null,
      me.counsel && !off('counsel') ? tile('counsel', 'clock', '상담 예약', cnsWord(r.counsel, r.counselFree, r.counselSoon, r.counselAll), !!r.counsel) : null,
    ].filter(Boolean);
    if (!list.length) return null;
    var draw = function () {
      if (!tiles.some(function (t) { return t.id === doOpen; })) doOpen = '';
      tiles.forEach(function (t) { t.b.setAttribute('aria-expanded', String(t.id === doOpen)); });
      panel.textContent = '';
      panel.hidden = !doOpen;
      if (!doOpen) return;
      var id = doOpen, slot = h('div', UB.wait());
      panel.appendChild(slot);
      var bad = function (e) { if (panel.contains(slot) && !(e && e.login)) { slot.textContent = ''; slot.appendChild(h('p.err', (e && e.message) || String(e))); } };
      if (id === 'att') UB.get('attReqs', null, function (x) { drawReq(slot, x, true); }).catch(bad);
      else {
        var v = null;
        UB.get('counsel', null, function (x) {
          if (v && document.body.contains(v.el)) return v.take(x);
          v = counselView(x, sec, count);
          slot.textContent = ''; slot.appendChild(v.el);
        }, { always: true }).catch(bad);
      }
    };
    /** 예약하거나 취소하면 단추에 적힌 말도 바로 바꾼다 */
    var count = function (x) {
      var mine = x.list.filter(function (c) { return c.mine; })[0], free = x.list.filter(function (c) { return !c.taken && !c.mine; });
      var open = free.filter(function (c) { return openMs(c.openAt) <= UB.now(); });
      tiles.forEach(function (t) { if (t.id === 'counsel') { t.s.textContent = cnsWord(mine, open.length, open.length ? '' : free.map(function (c) { return c.openAt; }).sort()[0], x.list.length); t.b.classList.toggle('has', !!mine); } });
    };
    draw();
    var c = card('바로 하기', null, h('div.dotiles', list), panel);
    c.id = 'docard';
    /** 알리거나 취소한 뒤 단추에 적힌 숫자만 바꾼다 */
    c.count = function (n) { tiles.forEach(function (t) { if (t.id === 'att') { t.s.textContent = attWord(n); t.b.classList.toggle('has', !!n); } }); };
    return c;
  }
  /** 낼 것 : 선생님이 받고 있는데 아직 안 낸 것 (없으면 칸도 없다) */
  function handCard(list) {
    if (!list || !list.length) return null;
    var c = card('낼 것', h('span.tag.yel', list.length + '개'), h('ul.list', list.map(function (x) {
      return h('li', h(x.nid ? 'a.row' : 'div.row', x.nid ? { href: '#n/' + x.nid } : {}, h('span.mic', UB.icon('task')), h('div.t.wrap', h('b', x.title), h('span.small', x.doc ? '담임 선생님께 서류를 내 주세요' : [x.due ? UB.dayLabel(x.due) + '까지' : '', x.note].filter(Boolean).join(' · '))), x.due ? UB.ddTag(x.due) : null));
    })));
    c.id = 'hand';
    return c;
  }
  /** 홈 칸 안에서 쓰는 작은 묶음 (화면에서는 card) */
  function sec(title, more) {
    var c = h('div.qsec', title ? more ? h('div.qhead', h('h3', title), more) : h('h3', title) : null);
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]);
    return c;
  }

  /**
   * 홈 (2026-12-24 선생님이 정한 차례) : 지금 할 일 하나(진하게) · 낼 것 → ① 바로 하기 (출결 알리기 · 상담 예약) ② 학급 달력 ③ 새 소식 (공지 · 가정통신문) ④ 오늘 급식 ⑤ 수업 (학생만)
   * 할 일 차례 : 처음 비밀번호 → 답해야 할 공지 → 앱 설치(안드로이드 · PC) → 알림 켜기(또는 아이폰 홈 화면에 추가) → 안 읽은 소식 → 없으면 빈 칸
   */
  function home() {
    show('home', null, function (r, cached) {
      if (!cached) setMe(r.me);
      setUnread(r.unread);
      var ackN = r.notices.filter(function (n) { return n.ack && !n.answer; })[0];
      var newN = r.notices.filter(function (n) { return !n.read; });
      var focus = null;
      if (me.first) focus = big('lock', '비밀번호를 바꿔 주세요', '처음 비밀번호(1234)를 쓰고 있어요.', h('a.btn', { href: '#pw' }, '비밀번호 바꾸기'));
      else if (ackN) focus = big('task', ackN.ack === '동의' ? '동의 여부를 알려 주세요' : '확인을 눌러 주세요', h('a', { href: '#n/' + ackN.id }, ackN.title), h('a.btn', { href: '#n/' + ackN.id }, '열어서 답하기'));
      else focus = setupTip('새 공지 · 가정통신문이 오면 바로 알려 드려요.');
      if (!focus && newN.length) focus = big('bell', '새 소식 ' + newN.length + '개', h('a', { href: '#n/' + newN[0].id }, newN[0].title), h('a.btn', { href: '#n/' + newN[0].id }, '읽기'));
      var parentTip = me.role === 'p' && UB.isIOS && !UB.standalone && UB.ls.getItem(PCODE)
        ? h('div.card.tip', h('b', '홈 화면 앱에서는 학부모 코드를 넣어 주세요'), h('p', '홈 화면에 추가한 앱을 처음 열면 이 코드를 넣습니다 : ', h('b.mono', UB.ls.getItem(PCODE)))) : null;
      var notes = card('새 소식 (공지 · 가정통신문)', h('a.small', { href: '#n' }, '모두'), r.notices.length ? h('ul.list', r.notices.slice(0, 3).map(noticeRow)) : h('p.empty', '아직 공지가 없어요'));
      var meal = null;
      if (me.meal) {
        meal = r.meal && r.meal.length ? card('오늘 급식', null, mealBox(r.meal))
          : r.mealNext ? card('급식', null, h('p.small', '오늘은 급식이 없어요. 다음 급식 : ' + UB.dayLabel(r.mealNext.date)), mealBox(r.mealNext.list))
          : r.mealError ? null : card('오늘 급식', null, h('p.empty', '이번 주 급식 정보가 없어요'));
        if (meal) meal.classList.add('mealcard');
      }
      page(h('div.shome', h('div.scol', focus, parentTip, handCard(r.hand), doCard(r), homeCal(r)), h('div.scol', notes, meal, subjectsCard())));
    });
  }

  /* ───────── 교과 앱 (학업 관리 · 수행평가) : 로그인 없이 바로 ───────── */

  /** 누르면 우리 반 서버가 3분짜리 한 번 쓰는 링크를 만들어 주고, 그 앱의 학생 화면이 새 창으로 열린다 */
  function openSubject(a, btn, slot) {
    // 선생님의 화면 보기 : 선생님 화면이 테스트 학생으로 새 창에 연다 (실제 학생 계정으로는 들어가지 않는다)
    if (UB.view) { window.parent.postMessage({ type: 'ub-open-subj', app: a.id }, location.origin); return; }
    UB.busy(btn, UB.openLink(function () { return UB.api('subject', { app: a.id }).then(function (r) { return r.url + (UB.anon() && UB.hak() ? '&h=' + UB.hak() : ''); }); }, a.name + ' 열기')).then(function (link) {
      if (!link) return;
      slot.textContent = '';
      slot.appendChild(h('p.small', '준비됐어요. 눌러서 여세요 (3분 안에) : '));
      slot.appendChild(link);
    }).catch(UB.oops);
  }
  function subjectsCard(title) {
    var list = (me && me.subjects) || [];
    var mine = !off('lesson') && (me.lessons || []).length ? me.lessons : null;   // 수업 자료 : 듣는 과목이 있을 때만 홈에 (없어도 [전체]에는 있다)
    var row = mine || (me.role === 'k' && !off('lesson')) ? h('ul.list', h('li', h('a.row', { href: '#lessons' }, h('span.mic', UB.icon('screen')), h('div.t', h('b', '수업 자료'), h('span.small', '수업 때 쓴 화면 다시 보기')))) ) : null;
    if (!list.length) return row ? card(title || '수업', null, row) : null;
    var slot = h('div.subjslot');
    return card(title || (row ? '수업' : '수업 (학업 관리 · 수행평가)'), null, row,
      h('ul.list', list.map(function (a) {
        var b = h('button.row.subj', { type: 'button', onclick: function () { openSubject(a, b, slot); } },
          h('span.mic', UB.icon(a.icon || 'book')), h('div.t', h('b', a.name), h('span.small', a.desc || '')), UB.icon('open'));
        return h('li', b);
      })), slot,
      h('p.small', UB.view ? '연습 : 누르면 테스트 학생으로 새 창에 열립니다 (실제 학생 자료와 섞이지 않음).' : '로그인하지 않아도 바로 열립니다. 새 창에서 열려요.'));
  }
  /** 수업만 듣는 학생(k)의 홈 : 처음 비밀번호면 바꾸기 → 교과 앱 */
  function kHome() {
    showMany([['me'], ['notices']], function (rr, cached) {
      var r = rr[0], list = rr[1].list;
      if (!cached) setMe(r.me);
      setUnread(list.filter(function (n) { return !n.read; }).length);
      var top = me.first ? big('lock', '비밀번호를 바꿔 주세요', '처음 비밀번호(1234)를 쓰고 있어요.' + (me.contact ? ' 바꾸면 선생님과 대화할 수 있어요.' : ''), h('a.btn', { href: '#pw' }, '비밀번호 바꾸기'))
        : me.contact ? setupTip('선생님이 답하시면 바로 알려 드려요.') : null;
      page(top, handCard(r.me.hand), list.length ? card('새 소식', h('a.small', { href: '#n' }, '모두'), h('ul.list', list.slice(0, 3).map(noticeRow))) : null, subjectsCard('내 수업') || card('내 수업', null, h('p.empty', '열 수 있는 앱이 없어요. 선생님께 말씀드려 주세요.')));
    });
  }

  /* ───────── 공지 ───────── */

  function notices() {
    show('notices', null, function (r) {
      setUnread(r.list.filter(function (n) { return !n.read; }).length);
      page(card(parentish() ? '가정통신문 · 공지' : me.role === 'k' ? '수업 공지' : '공지 · 가정통신문', null, r.list.length ? h('ul.list', r.list.map(noticeRow)) : h('p.empty', '등록된 공지가 없어요')));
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
      if (!cached) {
        markNotice(id, { read: true, answer: r.notice.answer });
        var nl = UB.saved('notices');
        if (nl) setUnread(nl.data.list.filter(function (n) { return !n.read; }).length);   // 읽었으면 빨간 숫자도 바로
      }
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
        } }, UB.icon('clip'), h('span', { style: { flex: 1 } }, f.name), h('span.small', UB.size(f.size)));
        return a;
      })) : null;
      var ackBox = null;
      if (n.ack) {
        var choices = n.ack === '동의' ? ['동의', '동의 안 함'] : ['확인'];
        var label = { '확인': '확인했습니다', '동의': '동의합니다', '동의 안 함': '동의하지 않습니다' };
        ackBox = h('div.card' + (n.answer ? '' : '.tip'),
          h('b', n.ack === '동의' ? '동의 여부를 알려 주세요' : '읽었으면 눌러 주세요'), n.due ? h('p.small', UB.dayLabel(n.due) + '까지') : null,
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
      if (n.paper) ackBox = h('div.card' + (n.handed ? '' : '.tip'), h('b', n.handed ? '냈어요' : '종이로 내 주세요'), h('p.small', n.handed ? '선생님이 받았다고 표시했어요.' : (n.due ? UB.dayLabel(n.due) + '까지 ' : '') + '담임 선생님께 내 주세요.'));
      page(h('p', h('a', { href: '#n' }, '← 공지 목록')),
        h('div.card', h('h2', n.title), h('p.small', n.kind, ' · ', UB.when(n.at), n.target === '고름' ? (parentish() ? ' · 우리 집에만 온 글' : ' · 나에게 온 글') : n.target !== '전체' ? ' · ' + (n.to || n.target) + (/^수업:/.test(n.target) ? '' : '에게') : ''),
          h('div.notice-body', UB.para(n.body)), files), ackBox);
    }
  }

  /* ───────── 일정 · 급식 ───────── */

  /** 그달의 날마다 일정 (여러 날이면 날마다) */
  function byDays(r, ym) {
    var first = ym + '-01', last = monthBody(ym).to, by = {};
    r.events.forEach(function (e) {
      var end = e.end || e.date;
      for (var d = e.date < first ? first : e.date; d <= end && d <= last; d = UB.addDays(d, 1)) (by[d] = by[d] || []).push(e);
    });
    return inOrd(by, r.ord);
  }
  function monthOf(ym, by, day, pick) {
    return UB.monthCells(ym, { day: day, word: '눌러서 보기', pick: pick,
      off: function (d) { return (by[d] || []).some(function (e) { return e.off; }); },
      items: function (d) { return (by[d] || []).map(function (e) {
        return { off: e.off, label: (e.time ? e.time.replace(/^0/, '') + ' ' : '') + e.title, cls: e.kind === '학교' ? 'sch' : e.kind === '상담' ? 'cns' : 'cls', open: function () { if (day !== d) pick(d); } };
      }); } });
  }
  function calLegend(r) {
    return h('p.small.legend', off('classcal') ? null : h('span.it.cls', '우리 반'), h('span.it.sch', '학교'),
      r.events.some(function (e) { return e.kind === '상담'; }) ? h('span.it.cns', '내 상담') : null, ' 날을 누르면 그날 일정이 보여요');
  }
  /** 홈 [학급 달력] (2026-12-24 선생님 요청) : 한 달 칸 + 고른 날의 일정 (고르지 않으면 다가오는 셋) */
  var hcMonth = null, hcDay = '';
  function homeCal(r0) {
    var today = UB.today(), box = h('div'), c = h('div.card.calcard.homecal', box);
    hcMonth = hcMonth || today.slice(0, 7);
    var last = null;
    var draw = function () {
      var ym = hcMonth, r = last;
      box.textContent = '';
      box.appendChild(h('div.head', h('h2', off('classcal') ? '달력' : '학급 달력'), h('a.small', { href: '#cal' }, '크게 보기')));
      box.appendChild(UB.calTitle(ym, function (n) { move(UB.addMonth(ym, n)); }, function () { move(today.slice(0, 7)); }));
      if (!r) { box.appendChild(UB.wait()); return; }
      var by = byDays(r, ym);
      var pick = function (d) { hcDay = hcDay === d ? '' : d; draw(); var cell = box.querySelector('[data-day="' + d + '"]'); if (cell) cell.focus({ preventScroll: true }); };
      box.appendChild(monthOf(ym, by, hcDay, pick));
      var list = hcDay ? by[hcDay] || [] : null;
      if (list) box.appendChild(h('div.hcday', h('div.head', h('b', UB.dayLabel(hcDay)), h('button.linkbtn', { type: 'button', onclick: function () { hcDay = ''; draw(); } }, '닫기')), list.length ? h('ul.list.dayev', list.map(function (e) { return h('li', eventLine(e)); })) : h('p.empty', '이날은 일정이 없어요')));
      else {
        var soon = (r0.week || []).filter(function (e) { return (e.end || e.date) >= today; }).slice(0, 3);
        box.appendChild(h('div.hcday', h('b', '다가오는 일정'), soon.length ? h('ul.list.soon', soon.map(function (e) {
          return h('li', h('a.row', { href: '#cal' }, UB.ddTag(e.date), h('div.t', h('b', e.title), h('span.small', UB.md(e.date), e.end ? ' ~ ' + UB.md(e.end) : '', e.time ? ' · ' + e.time : '', e.off ? ' · 쉬는 날' : e.kind === '학급' ? ' · 우리 반' : ''))));
        })) : h('p.empty', '한 달 안에 잡힌 일정이 없어요')));
      }
    };
    var load = function () {
      var ym = hcMonth, sv = UB.saved(UB.keyOf('calendar', monthBody(ym)));
      last = sv ? sv.data : null;
      draw();
      UB.get('calendar', monthBody(ym), function (r) { if (hcMonth === ym) { last = r; draw(); } }).catch(function (e) { if (!last && !(e && e.login) && hcMonth === ym) { box.appendChild(h('p.err', (e && e.message) || String(e))); } });
    };
    var move = function (to) { hcMonth = to; hcDay = ''; load(); };
    load();
    return c;
  }

  var calMonth = null, calDay = '';   // 보고 있는 달 · 고른 날
  /** 캘린더 : 한 달 칸 + (아래 · 넓은 화면은 옆) 고른 날의 일정. 고르지 않으면 이달 일정 (2026-12-22 선생님 요청) */
  function calendar() {
    var showMeal = /meal/.test(location.hash), today = UB.today();
    calMonth = calMonth || today.slice(0, 7);
    if (calDay.slice(0, 7) !== calMonth) calDay = '';
    var ym = calMonth;
    var move = function (to) { calMonth = to; calDay = ''; UB.gen++; calendar(); };
    // 급식은 따로 받아 자리에 채운다 (달력이 급식을 기다리지 않게)
    var mealSlot = h('div', card('이번 주 급식', null, UB.wait()));
    var drawMeal = function (r2) {
      mealSlot.textContent = '';
      mealSlot.appendChild(card('이번 주 급식', null, r2.meals ? h('div', Object.keys(r2.meals).sort().map(function (d) {
        return h('div.day', h('div.d' + (d === today ? '.today' : ''), UB.md(d)), h('div.e', mealBox(r2.meals[d])));
      })) : h('p.empty', r2.mealError || '급식 정보가 없습니다')));
    };
    show('calendar', monthBody(ym), function (r) {
      var left = h('div.card.calcard'), side = h('div.dayside'), formSlot = h('div'), byDay = byDays(r, ym);
      var edit = me.calEdit ? function (e) { formSlot.textContent = ''; formSlot.appendChild(calForm(e || null, calDay)); formSlot.scrollIntoView({ block: 'nearest' }); } : null;
      var pick = function (d) {
        calDay = calDay === d ? '' : d;
        draw();
        var cell = left.querySelector('[data-day="' + d + '"]');
        if (cell) cell.focus({ preventScroll: true });
        side.scrollIntoView({ block: 'nearest' });   // 폰 : 고른 날의 일정이 아래 메뉴에 가리지 않게
      };
      var draw = function () {
        left.textContent = '';
        left.appendChild(UB.calTitle(ym, function (n) { move(UB.addMonth(ym, n)); }, function () { move(today.slice(0, 7)); }));
        left.appendChild(monthOf(ym, byDay, calDay, pick));
        left.appendChild(calLegend(r));
        side.textContent = '';
        if (calDay) {
          var list = byDay[calDay] || [];
          side.appendChild(card(UB.dayLabel(calDay), h('button.btn.small.gray', { type: 'button', onclick: function () { calDay = ''; draw(); } }, '이달 전체'),
            list.length ? h('ul.list.dayev', list.map(function (e) { return h('li', eventLine(e, edit)); })) : h('p.empty', '이날은 일정이 없어요')));
        } else {
          var now = ym === today.slice(0, 7);
          var rest = now ? r.events.filter(function (e) { return (e.end || e.date) >= today; }) : r.events;   // 이달은 지난 일정을 빼고 (지난 날은 달력에서 누르면 보인다)
          side.appendChild(card(+ym.slice(5, 7) + '월 ' + (now ? '남은 일정' : '일정'), null, dayList(rest, edit, now ? '이달에 남은 일정이 없어요' : '이달은 일정이 없어요', r.ord)));
        }
        if (edit) side.appendChild(h('div.btns', h('button.btn', { type: 'button', onclick: function () { edit(null); } }, UB.icon('plus'), calDay ? ' 이날에 학급 일정 넣기' : ' 학급 일정 넣기')));
        if (edit) side.appendChild(h('p.small', '선생님이 맡긴 학급 달력 지정인입니다. 내가 넣은 일정은 눌러서 고치거나 지울 수 있어요.'));
        if (r.neisError) side.appendChild(h('p.small', '학교 일정을 불러오지 못했습니다 : ' + r.neisError));
        if (me.meal && !showMeal) side.appendChild(h('div.btns', h('a.btn.ghost', { href: '#cal/meal' }, UB.icl('meal', '이번 주 급식 보기'))));
      };
      draw();
      page(showMeal && me.meal ? mealSlot : null, h('div.scal', left, h('div', formSlot, side)));
    });
    if (me.meal && showMeal) UB.get('calendar', weekMealBody(), drawMeal).catch(function () { drawMeal({ mealError: '급식을 불러오지 못했습니다. 잠시 뒤에 다시 열어 주세요.' }); });
  }
  /** 지정인의 학급 일정 넣기 · 고치기 (선생님께 알림이 갑니다) */
  function calForm(e, day) {
    var date = h('input', { type: 'date', value: e ? e.date : day || UB.today() });
    var time = h('input', { type: 'time', value: e ? e.time : '' });
    var title = h('input', { type: 'text', maxLength: 80, value: e ? e.title : '', placeholder: '예 : 체육복 챙기기' });
    var body = h('textarea', { maxLength: 1000, placeholder: '자세한 내용 (없어도 됩니다)' });
    body.value = e ? e.body || '' : '';
    var btn = h('button.btn', { type: 'submit' }, e ? '고치기' : '넣기');
    var done = function (msg) { UB.toast(msg); UB.stale('calendar'); UB.gen++; calendar(); };
    var del = e ? h('button.btn.danger.ghost', { type: 'button', onclick: function () {
      if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '한 번 더 누르면 지웁니다'; return; }
      UB.busy(del, UB.api('calDel', { id: e.id })).then(function () { done('지웠습니다'); }).catch(UB.oops);
    } }, '지우기') : null;
    return card(e ? '내가 넣은 일정 고치기' : '학급 일정 넣기', null, h('form', { onsubmit: function (ev) {
      ev.preventDefault();
      if (!title.value.trim()) return UB.toast('무엇인지 적어 주세요', true);
      UB.busy(btn, UB.api('calSave', { row: { id: e ? e.id : '', date: date.value, time: time.value, title: title.value, body: body.value } }))
        .then(function () { done(e ? '고쳤습니다' : '넣었습니다. 반 친구들 달력에 보여요.'); }).catch(UB.oops);
    } }, h('label.f', '날짜'), date, h('label.f', '시각 (없어도 됩니다)'), time, h('label.f', '무엇'), title, h('label.f', '자세히'), body,
      h('div.btns', btn, del, h('button.btn.gray', { type: 'button', onclick: function () { UB.gen++; calendar(); } }, '그만두기'))));
  }

  /* ───────── 선생님과 1:1 대화 (카톡방처럼, 선생님하고만) ───────── */

  function chat() {
    if (!me.contact) return page(UB.state('empty', '지금은 앱으로 대화를 받지 않아요', '선생님께 직접 연락해 주세요.'));
    var k = me.role === 'k';
    // 처음 비밀번호(1234)는 누구나 알므로, 남이 내 대화를 볼 수 없게 바꾼 뒤에만 (서버도 막는다)
    if (k && me.first) return page(big('lock', '비밀번호를 먼저 바꿔 주세요', '처음 비밀번호(1234)는 누구나 알아서, 바꾼 뒤에 대화할 수 있어요.', h('a.btn', { href: '#pw' }, '비밀번호 바꾸기')));
    var box = null;
    show('chat', null, function (r) {
      chatSeen();
      if (box && document.body.contains(box)) return box.update(r);
      var canAtt = !k && r.on && r.att && !off('att'), tools = null;
      if (canAtt) {   // 대화창에서 바로 출결 알리기 (2026-12-24 선생님 요청)
        var panel = h('div.attpanel', { hidden: true });
        var openB = h('button.btn.small.ghost', { type: 'button', 'aria-expanded': 'false', onclick: function () { if (panel.hidden) attPanel(null); else shut(); } }, UB.icl('att', '출결 알리기'));
        var shut = function () { panel.hidden = true; panel.textContent = ''; openB.setAttribute('aria-expanded', 'false'); UB.cleared(); };
        var sent = function (x) { shut(); if (x.msg) box.put(x.msg, true); };
        /** g : 보낸 말에서 짐작한 것 (있으면 그 말에 이어 적는다) */
        var attPanel = function (g, mid) {
          panel.hidden = false; openB.setAttribute('aria-expanded', 'true');
          panel.textContent = ''; panel.classList.toggle('ask', !!g);
          setTimeout(function () { tools.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, 60);
          if (!g) { attForm(panel, r.today, null, sent); return; }
          var yes = h('button.btn.small', { type: 'button', onclick: function () {
            UB.busy(yes, attSend(Object.assign({ mid: mid, text: '' }, g))).then(sent).catch(UB.oops);
          } }, '네, 적어 주세요');
          panel.appendChild(h('div.attask', { role: 'status' }, h('b', '출결 표에 적을까요?'), h('div', UB.attWord(g, r.today)),
            h('div.btns', yes, h('button.btn.small.ghost', { type: 'button', onclick: function () { panel.textContent = ''; panel.classList.remove('ask'); attForm(panel, r.today, g, sent, mid); } }, '고치기'), h('button.btn.small.gray', { type: 'button', onclick: shut }, '아니요'))));
        };
        tools = h('div.ctools', panel, openB);
      }
      box = UB.chatView({
        tools: tools,
        attActs: canAtt ? function (m) {
          if (m.att.state !== '신청') return [];
          var c = h('button.btn.small.gray', { type: 'button', onclick: function () {
            if (!c.dataset.sure) { c.dataset.sure = 1; c.textContent = '한 번 더 누르면 취소'; return; }
            UB.busy(c, attCancel(m.att.id), '취소하는 중…').then(function () { box.put({ id: m.id, att: Object.assign({}, m.att, { state: '취소' }) }); UB.toast('취소했습니다'); }).catch(UB.oops);
          } }, '알림 취소');
          return [c];
        } : null,
        list: r.list, read: r.read, off: !r.on,
        offText: '지금은 앱으로 대화를 받지 않습니다. 선생님께 직접 연락해 주세요.',
        placeholder: '선생님께 보낼 말', empty: k ? '수업에서 궁금한 것을 물어보세요. 선생님만 봅니다.' : '궁금한 것 · 건의할 것 · 결석 연락을 보내 보세요. 담임 선생님만 봅니다.',
        send: function (t, rid) {
          return UB.api('chatSend', { text: t, rid: rid }).then(function (x) {
            UB.stale('chat');
            // 결석 · 지각 이야기 같으면 물어본다 (저절로 적지 않는다). 이미 같은 것을 알렸으면 묻지 않는다
            var g = canAtt && (panel.hidden || panel.querySelector('.attask')) ? UB.attGuess(t, r.today) : null;
            if (g && !box.list().some(function (m) { return m.att && m.att.date === g.date && m.att.type === g.type && (m.att.state === '신청' || m.att.state === '확인'); })) setTimeout(function () { attPanel(g, x.msg.id); }, 0);
            return x.msg;
          });
        },
        load: function () { return UB.api('chat').then(function (x) { UB.save('chat', x); return x; }); },
      });
      page(h('div.card.chatcard', h('div.head', h('h2', (r.teacher || (k ? '선생님' : '담임 선생님')) + '과 대화')),
        h('p.small', UB.icon('lock'), parentish() ? ' 선생님과 우리 집만 봅니다. 다른 학부모 · 학생은 볼 수 없어요.' : ' 선생님과 나만 봅니다. 다른 친구 · 학부모는 볼 수 없어요.'), box));
    }, { always: true });   // 미리 받아 둔 것이 있어도 서버에 다시 묻는다 : 그래야 선생님께 '읽음'으로 보인다
  }

  /* ───────── 상담 예약 : 선생님이 연 시간 가운데 하나 (먼저 누른 사람이 쓴다) ───────── */

  function counsel() {
    if (me.role !== 's' && me.role !== 'p') return go('#home');
    var v = null;
    show('counsel', null, function (r) {
      if (v && document.body.contains(v.el)) return v.take(r);
      v = counselView(r, card);
      page(back(), v.el);
    }, { always: true });
  }
  /** 받기 시작하는 때 '3/4 (목) 19:00' */
  function openWord(at) { return UB.md(at.slice(0, 10)) + ' ' + at.slice(11, 16); }
  function openMs(at) { return at ? Date.parse(at.replace(' ', 'T') + ':00+09:00') : 0; }
  /** 남은 시간 '2일 3시간' · '3분 07초' */
  function leftWord(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? d + '일 ' + hh + '시간' : hh ? hh + '시간 ' + m + '분' : m ? m + '분 ' + ('0' + s % 60).slice(-2) + '초' : s + '초';
  }
  /**
   * 상담 칸 (따로 여는 화면 · 홈의 바로 하기가 같이 쓴다). box = card 또는 sec. onchange(목록) : 바뀌었을 때
   * 한꺼번에 몰릴 때를 위해 (2026-12-22 선생님 요청)
   *  · 열어 둔 동안 20~30초마다 조용히 새 목록을 받는다 (고르고 적던 것은 그대로 둔다)
   *  · 고른 시간이 그사이 찼으면 바로 알려 주고, 적은 글은 남긴 채 다른 시간을 고르게 한다
   *  · 차례가 오지 않으면 저절로 다시 누른다. 됐는지 모르면 서버에 물어보고 사실대로 보여 준다
   */
  function counselView(r, box, onchange) {
    var el = h('div.cv'), top = h('div'), note = h('p.cvnote', { role: 'status', hidden: true }), list = h('div'), form = h('div');
    var st = { pick: null, topic: '', moving: false, busy: false }, sig = '', polls = 0, next = 0, btn = null;
    [top, note, list, form].forEach(function (x) { el.appendChild(x); });
    var say = function (text, bad) { note.textContent = text || ''; note.hidden = !text; note.className = 'cvnote' + (bad ? ' bad' : '');
      if (!text) return;
      var y = note.getBoundingClientRect();
      if (y.top < 80 || y.bottom > innerHeight - 80) note.scrollIntoView({ block: 'center' });   // 아래쪽 단추를 누르고 있어도 까닭이 보이게
    };
    var mine = function () { return r.list.filter(function (c) { return c.mine; })[0] || null; };
    var soon = function (c) { return openMs(c.openAt) > UB.now(); };
    var later = function () { next = Date.now() + 20000 + Math.random() * 10000; };

    /** 새 목록으로 바꾼다 */
    var take = function (x) {
      var clean = UB.save('counsel', { on: x.on, list: x.list, wait: x.wait });
      var changed = JSON.stringify(clean) !== JSON.stringify({ on: r.on, list: r.list, wait: r.wait });
      r = clean;
      later();
      if (st.pick) {
        var now = r.list.filter(function (c) { return c.id === st.pick.id; })[0];
        if (!now || now.taken) { closeForm(); if (!st.busy) say('고른 시간이 방금 찼어요. 남은 시간에서 다시 골라 주세요. 적은 글은 그대로 있어요.', true); }
        else st.pick = now;
      }
      if (!mine()) st.moving = false;
      draw();
      if (changed) { UB.stale('home', 'calendar'); if (onchange) onchange(r); }
    };
    var ask = function () { return UB.api('counsel').then(function (x) { take(x); return x; }); };
    var closeForm = function () { st.pick = null; btn = null; form.textContent = ''; };

    /** 보내기 (예약 · 취소 · 기다리기). done(답) : 됐을 때 · truth() : 됐는지 모를 때 지금 목록을 보고 됐으면 할 말 */
    var send = function (b, action, body, done, truth) {
      if (st.busy) return;
      st.busy = true;
      say('');
      var text = b.textContent, end = function () { st.busy = false; b.disabled = false; b.textContent = text; tick(); };
      b.disabled = true; b.textContent = '로딩중...';
      UB.patient(action, body, function () { say('신청이 몰려 차례를 기다리는 중이에요. 이 화면을 그대로 두세요.'); }).then(function (x) {
        end(); say(''); done(x); take(x.counsel);
      }, function (e) {
        if (e.login) return end();
        if (e.data && e.data.counsel) { end(); take(e.data.counsel); return say(e.message, true); }
        if (!e.busy && !e.net) { end(); say(e.message, true); return ask().catch(function () {}); }
        // 답을 못 받았다 : 됐는지 서버에 물어본다
        return UB.api('counsel').then(function (x) {
          end(); take(x);
          var ok = truth();
          if (ok) { say(''); UB.toast(ok); } else say('사람이 몰려서 이번에는 되지 않았어요. 지금 남은 시간이에요. 다시 눌러 주세요.', true);
        }, function () { end(); say('됐는지 확인하지 못했어요. 인터넷을 확인하고 [새로 보기]를 눌러 주세요.', true); });
      });
    };

    var draw = function () {
      var m = mine(), now = JSON.stringify([r, st.moving, r.list.map(soon)]);
      if (now === sig) return tick();   // 같으면 다시 그리지 않는다 (누르려던 단추가 바뀌지 않게)
      sig = now;
      top.textContent = ''; list.textContent = '';
      if (!r.on) { top.appendChild(UB.state('empty', '지금은 앱으로 상담 예약을 받지 않아요', '선생님께 직접 말씀드려 주세요.')); closeForm(); return; }
      if (m) {
        var cancel = h('button.btn.danger.ghost', { type: 'button', onclick: function () {
          if (!cancel.dataset.sure) {
            cancel.dataset.sure = 1; cancel.textContent = '한 번 더 누르면 취소';
            setTimeout(function () { if (cancel.dataset.sure) { delete cancel.dataset.sure; cancel.textContent = '예약 취소'; } }, 4000);
            return;
          }
          delete cancel.dataset.sure; cancel.textContent = '예약 취소';
          send(cancel, 'counselCancel', { id: m.id }, function () { UB.toast('예약을 취소했습니다'); }, function () { return mine() ? '' : '예약을 취소했습니다'; });
        } }, '예약 취소');
        var move = h('button.btn.gray', { type: 'button', 'aria-expanded': String(st.moving), onclick: function () { st.moving = !st.moving; if (st.moving) st.topic = m.topic || ''; closeForm(); say(''); draw(); } }, st.moving ? '그대로 두기' : '다른 시간으로 바꾸기');
        top.appendChild(h('div.card.primary', h('div.state', UB.icon('clock'), h('div', h('b', '내 상담 : ' + UB.md(m.date) + ' ' + m.time + (m.end ? ' ~ ' + m.end : '')),
          h('p', m.place ? '장소 : ' + m.place : '장소는 선생님이 알려 주십니다'), m.topic ? h('p.small', '이야기할 것 : ' + m.topic) : null, h('div.btns', move, cancel)))));
        if (!st.moving) { closeForm(); return; }
      }
      var others = r.list.filter(function (c) { return !c.mine; }), free = others.filter(function (c) { return !c.taken; }), by = {};
      others.forEach(function (c) { (by[c.date] = by[c.date] || []).push(c); });
      var again = h('button.btn.small.gray', { type: 'button', onclick: function () { polls = 0; UB.busy(again, ask()).then(function () { say(''); }).catch(UB.oops); } }, '새로 보기');
      var ats = free.filter(soon).map(function (c) { return c.openAt; }).sort();
      list.appendChild(box(m ? '바꿀 시간 고르기' : '상담 시간 고르기', again,
        ats.length ? h('p.cvopen', UB.icon('clock'), h('span', h('b', openWord(ats[0])), '부터 예약할 수 있어요 · ', h('b.left', { 'data-at': ats[0] }))) : null,
        others.length ? h('p.small', m ? '새 시간을 잡으면 지금 예약은 저절로 풀려요. 못 잡으면 지금 예약은 그대로예요.'
          : ats.length ? '미리 시간을 고르고 이야기할 것을 적어 두면, 시작할 때 단추만 누르면 돼요.' : '먼저 예약한 사람이 쓰게 돼요. 누가 예약했는지는 서로 보이지 않아요.') : null,
        others.length ? h('div', Object.keys(by).sort().map(function (d) {
          return h('div.day', h('div.d', UB.md(d)), h('div.e.slots', by[d].map(function (c) {
            return h('button.btn.small' + (c.taken ? '.gray' : '.ghost'), { type: 'button', 'data-id': c.id, disabled: c.taken, 'aria-pressed': 'false', onclick: function () { choose(c); } }, c.time + (c.taken ? ' 예약됨' : ''));
          })));
        })) : h('p.empty', '선생님이 연 상담 시간이 아직 없어요')));
      if (!m && (!free.length || r.wait)) list.appendChild(waitBox(others.length, free.length));
      tick();
    };
    /** 다 찼을 때 : 빈 시간이 생기면 알림 */
    var waitBox = function (any, free) {
      var b = h('button.btn' + (r.wait ? '.gray' : ''), { type: 'button', onclick: function () {
        var on = !r.wait;
        send(b, 'counselWait', { on: on }, function () { UB.toast(on ? '빈 시간이 생기면 알려 드릴게요' : '그만 기다립니다'); }, function () { return r.wait === on ? (on ? '빈 시간이 생기면 알려 드릴게요' : '그만 기다립니다') : ''; });
      } }, r.wait ? '그만 기다리기' : any ? '빈 시간이 생기면 알림 받기' : '시간이 열리면 알림 받기');
      var ring = UB.push.state() === 'granted';
      return box(r.wait ? '기다리는 중' : any ? '지금은 모두 찼어요' : '미리 알림 받기', null,
        h('p.small', r.wait ? (free ? '지금 빈 시간이 있어요. 위에서 고르세요.' : '빈 시간이 생기면 알림을 보내 드려요. 기다리는 사람이 여럿이면 먼저 예약한 사람이 쓰게 돼요.')
          : any ? '누가 취소하거나 선생님이 시간을 더 열면 알림을 보내 드려요.' : '선생님이 상담 시간을 열면 알림을 보내 드려요.'),
        ring ? null : h('p.small', UB.icon('info'), ' 이 기기는 알림이 꺼져 있어요. ', h('a', { href: '#alerts' }, '알림 켜기')),
        h('div.btns', b));
    };
    var choose = function (c) {
      if (st.busy) return;
      st.pick = c;
      say('');
      form.textContent = '';
      var topic = h('input', { type: 'text', maxLength: 200, value: st.topic, placeholder: '이야기하고 싶은 것 (없어도 됩니다)', oninput: function () { st.topic = topic.value; } });
      btn = h('button.btn', { type: 'submit' });
      form.appendChild(box(UB.md(c.date) + ' ' + c.time + (c.end ? ' ~ ' + c.end : '') + (st.moving ? '로 바꾸기' : ' 예약'), null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!st.pick || soon(st.pick)) return;
        var m = mine(), id = st.pick.id, word = m ? '상담 시간을 바꿨습니다' : '예약했습니다';
        send(btn, 'counselBook', { id: id, topic: topic.value, move: m ? m.id : '' }, function () { closeForm(); st.moving = false; st.topic = ''; UB.cleared(); UB.toast(word); }, function () {
          var x = mine();
          if (!x || x.id !== id) return '';
          closeForm(); st.moving = false; st.topic = ''; UB.cleared(); sig = ''; draw();
          return word;
        });
      } }, c.place ? h('p', '장소 : ' + c.place) : null, h('label.f', '이야기할 것'), topic,
        h('div.btns', btn, h('button.btn.gray', { type: 'button', onclick: function () { if (st.busy) return; closeForm(); say(''); tick(); } }, '그만두기')))));
      tick();
      form.scrollIntoView({ block: 'nearest' });
    };

    /** 1초마다 : 남은 시간 · 누를 수 있는지 · 새 목록 받기 */
    var tick = function () {
      Array.prototype.forEach.call(el.querySelectorAll('.left'), function (x) { x.textContent = leftWord(openMs(x.dataset.at) - UB.now()) + ' 남음'; });
      Array.prototype.forEach.call(list.querySelectorAll('.slots button'), function (x) { var on = !!st.pick && x.dataset.id === st.pick.id; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on)); });
      if (btn && st.pick && !st.busy) {
        var wait = soon(st.pick);
        btn.disabled = wait;
        btn.textContent = wait ? leftWord(openMs(st.pick.openAt) - UB.now()) + ' 뒤에 누를 수 있어요' : st.moving ? '이 시간으로 바꾸기' : '이 시간으로 예약';
      }
    };
    later();
    draw();
    var timer = setInterval(function () {
      if (!document.body.contains(el)) { clearInterval(timer); return; }
      if (document.visibilityState !== 'visible') return;
      if (JSON.stringify([r, st.moving, r.list.map(soon)]) !== sig) draw(); else tick();   // 받기 시작하는 때가 되면 저절로 열린다
      if (st.busy || Date.now() < next || polls >= 40) return;   // 40번(15분쯤)이면 쉰다. 화면을 누르면 다시
      polls++; later();
      UB.api('counsel').then(function (x) { if (!st.busy && document.body.contains(el)) take(x); }, function () {});
    }, 1000);
    el.addEventListener('pointerdown', function () { polls = 0; });
    return { el: el, take: take };
  }

  /* ───────── 수업 자료 (수업 때 쓴 화면) ───────── */

  function lessons() {
    var hash = (location.hash || '').slice(1).split('/');
    UB.lessons.view({ parts: hash, page: page, mine: me.lessons, top: back(), note: '수업 때 쓴 화면 그대로입니다. 빈칸을 누르면 답이 보여요. 휴대폰은 가로로 돌리면 크게 보입니다.' });
  }

  /* ───────── 더보기 ───────── */

  function more() {
    var out = h('button.btn.danger.wide', { onclick: function (e) { logout(e.currentTarget); } }, '로그아웃');
    var item = function (href, icon, text, sub) { return h('li', h('a.row', { href: href }, h('span.mic', UB.icon(icon)), h('div.t', h('b', text), sub ? h('span.small', sub) : null))); };
    if (me.role === 'k') {
      return page(card(null, null, h('ul.list', item('#home', 'book', '내 수업'), off('lesson') ? null : item('#lessons', 'screen', '수업 자료', '수업 때 쓴 화면'), me.contact ? item('#alerts', 'bell', '알림') : null, item('#pw', 'lock', '비밀번호 바꾸기'), item('#priv', 'info', '개인정보', '처리방침 · 내 정보 요청'))),
        card('화면 밝기', null, UB.theme.picker()), UB.installCard(),
        card(null, null, h('p.small', '수업 학생 · ', me.sid, me.name === me.sid ? '' : ' ' + me.name), out));
    }
    var s = me.role === 's';
    page(card(null, null, h('ul.list',
      !off('att') ? item('#att', 'att', (me.att ? '출결 알리기 · ' : '') + (s ? '내 출결' : '우리 아이 출결'), me.att ? '오늘 · 내일 결석 · 지각 · 조퇴 · 결과' : null) : null,
      me.counsel ? item('#counsel', 'clock', '상담 예약') : null,
      s && !off('praise') ? item('#praise', 'heart', '칭찬합니다', '친구 칭찬하기 · 칭찬 보드') : null,
      s && !off('lesson') ? item('#lessons', 'screen', '수업 자료', '수업 때 쓴 화면') : null,
      item('#alerts', 'bell', '알림'),
      s ? item('#pw', 'lock', '비밀번호 바꾸기') : null,
      item('#priv', 'info', '개인정보', '처리방침 · 내 정보 요청'))),
    card('화면 밝기', null, UB.theme.picker()),
    UB.installCard(),
    card(null, null, h('p.small', me.app, ' · ', me.cls, me.teacher ? ' · ' + me.teacher : ''), out));
  }

  /* ───────── 학급 특색 활동 : 칭찬합니다 (2026-12-31 선생님 요청) ─────────
   * 쓰면 '선생님 확인 전'이 되고, 선생님이 올려야 보드에 보인다. 익명은 친구들에게만 익명이다 (선생님은 안다). 우리 반 학생만 본다 */
  var PR_STATE = { '기다림': ['.yel', '선생님 확인 전'], '보임': ['.green', '보드에 올라감'], '돌려줌': ['.gray', '올리지 않음'], '숨김': ['.gray', '보드에서 내림'] };
  function praise() { show('praise', null, function (r) { drawPraise(r, false); }, { always: true }); }
  function drawPraise(r, writing) {
    var put = function (x) { UB.cleared(); drawPraise(UB.save('praise', x), false); };
    var write = h('button.btn.wide', { type: 'button', disabled: !r.left, onclick: function () { drawPraise(r, true); var f = main.querySelector('form select, form input'); if (f && !UB.coarse) f.focus(); } }, UB.icl('heart', '친구 칭찬하기'));
    var board = r.list.length ? h('div.prboard', r.list.map(function (p) {
      return h('div.prcard' + (p.me ? '.me' : ''), h('div.prto', UB.icon('heart'), h('b', p.me ? '나에게' : p.to + '에게')), h('div.prtext', UB.para(p.text)), h('div.small', (p.from || '익명') + ' · ' + UB.md(p.at)));
    })) : UB.state('empty', '아직 올라온 칭찬이 없어요', '첫 칭찬을 써 보세요.');
    var mine = r.mine.length ? card('내가 쓴 칭찬', null, h('ul.list', r.mine.map(function (p) {
      var st = PR_STATE[p.state] || PR_STATE['기다림'];
      var no = p.state === '기다림' ? h('button.btn.small.ghost', { type: 'button', onclick: function () {
        if (!no.dataset.sure) { no.dataset.sure = 1; no.textContent = '한 번 더 누르면 지움'; return; }
        UB.busy(no, UB.api('praiseCancel', { id: p.id })).then(function (x) { UB.toast('지웠습니다'); put(x); }).catch(UB.oops);
      } }, '지우기') : null;
      return h('li', h('div.prhead', h('b', p.to + '에게'), h('span.small', UB.md(p.at) + (p.anon ? ' · 익명' : ' · 이름 밝힘')), h('span.tag' + st[0], st[1])), h('div.prtext', UB.para(p.text)), p.why ? h('p.small', h('b', '선생님 : '), p.why) : null, no ? h('div.btns', no) : null);
    }))) : null;
    page(back(), card('칭찬합니다', null, writing ? praiseForm(r, put) : h('div', h('p.sub', '친구의 고마운 점, 멋진 점을 적어 주세요. 선생님이 확인한 뒤 우리 반 칭찬 보드에 올라갑니다.'), write,
      r.left ? null : h('p.small', '오늘은 ' + r.day + '개를 모두 썼어요. 내일 또 쓸 수 있어요.'))),
      card('칭찬 보드' + (r.total ? ' ' + r.total : ''), null, board), mine);
  }
  function praiseForm(r, put) {
    var who = r.hak ? h('input', { type: 'text', inputMode: 'numeric', maxLength: 10, autocomplete: 'off', placeholder: '친구의 학번' })
      : h('select', h('option', { value: '' }, '친구를 고르세요'), r.friends.map(function (f) { return h('option', { value: f.k }, (f.no ? f.no + '번 ' : '') + f.name); }));
    var text = h('textarea', { maxLength: r.max, rows: 4, placeholder: '예 : 청소 시간에 아무도 안 볼 때도 분리수거를 끝까지 해 줬어요.' }), anon = null;
    var kinds = h('div.seg.bigseg.two', [['name', '이름 밝히기'], ['anon', '익명으로']].map(function (x) {
      return h('label', h('input', { type: 'radio', name: 'pranon', onchange: function () { anon = x[0] === 'anon'; main.dataset.dirty = '1'; } }), x[1]);
    }));
    var btn = h('button.btn', { type: 'submit' }, '선생님께 보내기'), none = r.hak ? false : !r.friends.length;
    if (none) return UB.state('empty', '아직 반 명단이 없어요', '선생님이 명단을 넣으면 쓸 수 있어요.');
    return h('form.prform', { onsubmit: function (e) {
      e.preventDefault();
      if (!who.value.trim()) return UB.toast(r.hak ? '친구의 학번을 넣어 주세요' : '칭찬할 친구를 골라 주세요', true);
      if (text.value.trim().length < 5) return UB.toast('어떤 점을 칭찬하는지 조금 더 적어 주세요', true);
      if (anon === null) return UB.toast('이름을 밝힐지, 익명으로 할지 골라 주세요', true);
      var body = { text: text.value, anon: anon };
      body[r.hak ? 'hak' : 'to'] = who.value.trim();
      UB.busy(btn, UB.api('praiseSend', body)).then(function (x) { UB.toast('보냈어요. 선생님이 확인하면 보드에 올라갑니다.'); put(x); }).catch(UB.oops);
    } }, h('label.f', '누구를 칭찬하나요?'), who, h('label.f', '어떤 점이 고맙거나 멋졌나요?'), text, h('label.f', '보드에 내 이름을'), kinds,
      h('p.small', UB.icon('info'), ' 익명을 골라도 선생님은 누가 썼는지 봅니다. 친구들에게는 [익명]으로만 보여요.'),
      h('div.btns', btn, h('button.btn.gray', { type: 'button', onclick: function () { UB.cleared(); drawPraise(r, false); } }, '그만두기')));
  }

  function attRow(a) {
    return h('li', h('div.row', h('div.t', h('b', UB.md(a.date), ' ', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.reason, a.wait ? [' ', h('span.tag.yel', '선생님 확인 전')] : null),
      h('span.small', [a.period ? a.period + '교시' : '', a.doc ? '서류 : ' + a.doc : ''].filter(Boolean).join(' · ')))));
  }
  function attendance() {
    var reqSlot = h('div');
    show('attendance', null, function (r) {
      var sum = {};
      r.list.forEach(function (a) { sum[a.type] = (sum[a.type] || 0) + 1; });
      var totals = ['결석', '지각', '조퇴', '결과'].map(function (k) { return h('div.tot', h('span.small', k), h('b.stat', sum[k] || 0)); });
      page(back(), reqSlot, card(me.role === 'p' ? '우리 아이 출결' : '내 출결', null,
        h('div.totals.four', totals),
        h('p.small', '결석 · 지각 · 조퇴 · 결과만 적힙니다. 다른 날은 모두 출석입니다.'),
        r.list.length ? h('ul.list', r.list.map(attRow)) : h('p.empty', '기록이 없어요 (모두 출석)'),
        h('p.small', UB.icon('info'), ' 담임 선생님이 적은 참고 기록입니다. 공식 기록(나이스)과 다를 수 있습니다.' + (r.list.length ? ' 가장 최근 기록 : ' + UB.md(r.list[0].date) : ''))));
    });
    if (me.att) UB.get('attReqs', null, function (r) { drawReq(reqSlot, r); }).catch(function () {});
  }
  var REQ_STATE = { '신청': ['.yel', '선생님 확인 전'], '확인': ['.green', '선생님 확인'], '반려': ['.red', '돌려받음'], '취소': ['.gray', '취소함'] };
  /** 출결을 알린다 → 출결 표에 바로 적히고 대화창에도 남는다 */
  function attSend(x) {
    return UB.api('attReqSend', x).then(function (y) {
      UB.patchSaved('attReqs', function (d) { if (!d.list.some(function (a) { return a.id === y.req.id; })) d.list.unshift(y.req); });
      UB.stale('chat', 'attendance', 'home', 'attReqs');
      UB.toast(y.both ? '이미 알린 것이에요. 학부모님 확인으로 적었습니다.' : '출결 표에 적혔습니다. 선생님이 확인하면 알림이 와요.');
      return y;
    });
  }
  function attCancel(id) {
    return UB.api('attReqCancel', { id: id }).then(function () {
      UB.patchSaved('attReqs', function (d) { d.list.forEach(function (x) { if (x.id === id) x.state = '취소'; }); });
      UB.stale('chat', 'attendance', 'home', 'attReqs');
    });
  }
  /** 알리는 칸 : 날짜 → 무엇 → 까닭 → [알리기] (큰 단추만, 오늘 · 내일만). pre : 미리 골라 둘 것 · mid : 이어 적을 말 */
  function attForm(slot, today, pre, sent, mid) {
    var pick = { date: (pre && pre.date) || today, type: (pre && pre.type) || '', why: (pre && pre.why) || '' }, tag = 'q' + (++attForm.n);
    var big = function (name, items, key, onchg) {
      return h('div.seg.bigseg', items.map(function (it) {
        return h('label', h('input', { type: 'radio', name: name + tag, checked: pick[key] === it[0], onchange: function () { pick[key] = it[0]; main.dataset.dirty = '1'; if (onchg) onchg(); } }), it[1]);   // 고르는 중에 새 내용이 와도 지워지지 않게
      }));
    };
    var tmr = UB.addDays(today, 1);
    var period = h('input', { type: 'text', inputMode: 'numeric', maxLength: 10, placeholder: '예 : 3', value: (pre && pre.period) || '' });
    var pWrap = h('div', { hidden: !pick.type || pick.type === '결석' }, h('label.f', '몇 교시? (모르면 비워 두세요)'), period);
    var text = h('input', { type: 'text', maxLength: 300, placeholder: '선생님께 한마디 (없어도 됩니다)' });
    var btn = h('button.btn.wide', { type: 'submit' }, '선생님께 알리기');
    slot.appendChild(h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!pick.type) return UB.toast('결석 · 지각 · 조퇴 · 결과 가운데 골라 주세요', true);
      if (!pick.why) return UB.toast('까닭을 골라 주세요', true);
      UB.busy(btn, attSend({ date: pick.date, type: pick.type, why: pick.why, period: pick.type === '결석' ? '' : period.value, text: text.value, mid: mid || '' })).then(sent).catch(UB.oops);
    } },
      h('label.f', '언제'), big('d', [[today, '오늘 ' + UB.md(today)], [tmr, '내일 ' + UB.md(tmr)]], 'date'),
      h('label.f', '무엇'), big('t', [['결석', '결석'], ['지각', '지각'], ['조퇴', '조퇴'], ['결과', '결과']], 'type', function () { pWrap.hidden = pick.type === '결석'; }),
      h('label.f', '까닭'), big('w', [['아파서', '아파서'], ['집안 사정', '집안 사정'], ['기타', '기타']], 'why'),
      pWrap, h('label.f', '한마디'), text, h('div.btns', btn),
      h('p.small', '출결 표에 바로 적히고, 선생님이 ' + (parentish() ? '확인합니다.' : '학부모님께 확인합니다.') + ' 진단서 · 확인서 같은 서류는 따로 내 주세요.')));
  }
  attForm.n = 0;
  /** 출결 알리기 + 알린 것. inHome : 홈의 바로 하기 안에서 */
  function drawReq(slot, r, inHome, force) {
    if (!force && slot.querySelector('form') && UB.dirty()) return;   // 적는 중이면 그대로 둔다
    var box = inHome ? sec : card;
    var redraw = function () {
      UB.cleared();
      var s2 = UB.saved('attReqs');
      if (!s2) return;
      drawReq(slot, s2.data, inHome, true);
      var n = s2.data.list.filter(function (a) { return a.state === '신청'; }).length, c = document.getElementById('docard');
      UB.patchSaved('home', function (d) { d.attWait = n; });
      if (c && c.count) c.count(n);
    };
    slot.textContent = '';
    if (!r.on) { slot.appendChild(UB.state('empty', '지금은 앱으로 출결을 받지 않아요', '선생님께 직접 말씀드려 주세요.')); return; }
    var form = h('div');
    attForm(form, r.today, null, redraw);
    var mine = r.list.filter(function (a) { return a.state !== '취소'; });
    var rows = mine.length ? h('ul.list', mine.map(function (a) {
      var st = REQ_STATE[a.state] || REQ_STATE['신청'];
      var other = a.mine === false;   // 학생과 학부모가 같은 목록을 본다 (적은 말은 서로 안 보임)
      var cancel = a.state === '신청' && !other ? h('button.btn.small.ghost', { type: 'button', onclick: function () {
        if (!cancel.dataset.sure) { cancel.dataset.sure = 1; cancel.textContent = '한 번 더 누르면 취소'; return; }
        UB.busy(cancel, attCancel(a.id), '취소하는 중…').then(function () { UB.toast('취소했습니다'); redraw(); }).catch(UB.oops);
      } }, '취소') : null;
      return h('li', h('div.row', h('div.t', h('b', UB.md(a.date), ' ', a.type, ' · ', a.why, a.period ? ' · ' + a.period + '교시' : ''),
        other ? h('span.small', a.by === '학부모' ? '학부모님이 알렸어요' : '학생이 알렸어요') : a.text ? h('span.small', a.text) : null, a.reply ? h('div', h('b', '선생님 : '), a.reply) : null), h('span.tag' + st[0], st[1]), cancel));
    })) : null;
    slot.appendChild(box(inHome ? null : '출결 알리기', null, form));
    if (rows) slot.appendChild(box('알린 것', null, rows));
  }

  function alerts() {
    var st = UB.push.state();
    var word = { granted: '켜져 있습니다 ✓', denied: '막혀 있습니다', default: '아직 켜지 않았습니다', off: '꺼 두었습니다', unsupported: '이 화면에서는 받을 수 없습니다' }[st];
    var on = h('button.btn', { onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('알림을 켰습니다'); alerts(); }).catch(UB.oops); } }, UB.icl('bell', '알림 받기'));
    var test = h('button.btn.ghost', { onclick: function () {
      UB.busy(test, UB.push.sync(true).then(UB.push.test)).then(function (r) { UB.toast(r.sent ? '보냈습니다. 몇 초 안에 알림이 옵니다.' : '보내지 못했습니다 : ' + ((r.results[0] || {}).reason || ''), !r.sent); }).catch(UB.oops);
    } }, '이 기기에 시험 알림');
    var offB = h('button.btn.gray', { onclick: function () { UB.busy(offB, UB.push.turnOff()).then(function () { UB.toast('이 기기의 알림을 껐습니다'); alerts(); }).catch(UB.oops); } }, '이 기기 알림 끄기');
    page(back(), card('알림', null, h('p', '이 기기의 알림 : ', h('b', word)),
      h('div.btns', st === 'granted' ? [test, offB] : st === 'unsupported' ? null : on),
      st === 'denied' ? h('p.small', '휴대폰 설정 → 알림 → (크롬 또는 이 앱) 에서 알림을 허용한 뒤 다시 열어 주세요.') : null,
      h('p.small', (me.role === 'k' ? '알림은 선생님이 답하셨을 때 옵니다.' : '알림은 새 공지 · 가정통신문 · 선생님 답 · 내일 일정이 있을 때 옵니다.') + ' 휴대폰이 꺼져 있었으면 켜질 때 옵니다 (7일 동안).')),
    UB.installCard('알림'));
  }

  /* 개인정보 (2026-12-29 학운위 점검표) : 처리방침 보기 + 내 정보를 보여 달라 · 고쳐 달라 · 지워 달라 · 쓰지 말라고 요청하기.
   * 요청은 선생님과의 대화에 [개인정보 요청]으로 간다. 대화를 쓰지 않을 때는 담당자 연락처(처리방침 제10조)로 */
  var PRIV_ASK = [['열람', '보여 주세요', '예 : 앱에 있는 제 정보를 모두 보고 싶어요'], ['정정', '고쳐 주세요', '예 : 3월 5일 출결이 달라요'], ['삭제', '지워 주세요', '예 : 지난번 상담 대화를 지워 주세요'], ['처리정지', '멈춰 주세요', '예 : 앱 대신 종이로 하고 싶어요']];
  function privacy() {
    var can = me.contact && !(me.role === 'k' && me.first), kind = '';
    var open = h('a.btn.ghost.wide', { href: PRIV_URL, target: '_blank', rel: 'noopener' }, '개인정보 처리방침 보기');
    var out = [back(), card('개인정보', null, h('p', '앱이 어떤 정보를 왜 쓰고 언제 지우는지 적어 두었어요.'), open)];
    if (can) {
      var text = h('textarea', { rows: 3, maxLength: 500, 'aria-label': '무엇을' });
      var btn = h('button.btn.wide', { type: 'submit' }, '선생님께 요청하기');
      out.push(card((parentish() ? '아이와 내 정보' : '내 정보') + ' 요청하기', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!kind) return UB.toast('무엇을 원하는지 골라 주세요', true);
        if (!text.value.trim() && kind !== '열람') return UB.toast('어떤 정보인지 적어 주세요', true);
        UB.busy(btn, UB.api('chatSend', { text: '[개인정보 요청 · ' + kind + '] ' + (text.value.trim() || '앱에 있는 정보를 보여 주세요') })).then(function () {
          UB.cleared(); UB.stale('chat');
          UB.toast('요청했어요. 10일 안에 대화로 답이 와요.');
          go('#chat');
        }).catch(function (x) { if (/받지 않|쓰지 않는/.test(x.message)) { me.contact = false; privacy(); } else UB.oops(x); });   // 그사이 선생님이 대화를 껐으면 : 담당자에게
      } }, h('div.seg.bigseg.two', PRIV_ASK.map(function (x) {
        return h('label', h('input', { type: 'radio', name: 'privask', onchange: function () { kind = x[0]; text.placeholder = x[2]; main.dataset.dirty = '1'; } }), x[1]);
      })), h('label.f', '무엇을'), text, h('div.btns', btn), h('p.small', '언제든지 요청할 수 있고, 요청했다고 불이익이 없어요. 성적처럼 법으로 남겨야 하는 것은 지울 수 없는 까닭을 알려 드려요.'))));
    } else out.push(card('내 정보 요청하기', null, h('p', '처리방침 맨 아래쪽 제10조의 담당자에게 전화하거나 직접 말씀해 주세요.')));
    page.apply(null, out);
  }

  function password() {
    if (me.role === 'k') return kPassword();
    if (me.role !== 's') return go('#more');
    var old = h('input', { type: 'password', autocomplete: 'current-password' });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var err = h('p.err');
    var btn = h('button.btn', { type: 'submit' }, '바꾸기');
    var first = UB.view ? !me.tryPw : me.first;   // 연습 : 처음(1234)인 학생이 바꾸는 것부터
    page(card('비밀번호 바꾸기', null, first ? h('p', '처음 비밀번호(1234)는 누구나 압니다. ', h('b', '나만 아는 비밀번호'), '로 바꿔 주세요.') : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        err.textContent = '';
        var bad = UB.pwProblem(pw1.value, me.sid);
        if (bad) { err.textContent = bad; return; }
        if (pw1.value !== pw2.value) { err.textContent = '새 비밀번호 두 칸이 다릅니다.'; return; }
        UB.busy(btn, Promise.all([first ? '' : UB.clientHash(me.sid, old.value), UB.clientHash(me.sid, pw1.value), UB.schoolHash(pw1.value)]).then(function (x) {
          return UB.api('password', { old: x[0] || undefined, h: x[1], sh: x[2] });
        })).then(function () {
          me.first = false; if (UB.view) me.tryPw = true;
          UB.save('me', { me: me });
          UB.patchSaved('home', function (d) { if (d.me) d.me.first = false; });
          UB.toast('비밀번호를 바꿨습니다');
          go('#home');
        }).catch(function (e2) { err.textContent = e2.message; });
      } }, first ? null : [h('label.f', '지금 비밀번호' + (UB.view ? ' (연습에서 방금 정한 것)' : '')), old], h('label.f', '새 비밀번호 (8글자 이상)'), pw1, h('label.f', '새 비밀번호 한 번 더'), pw2, err,
        h('div.btns', btn, first ? h('a.btn.gray', { href: '#home' }, '다음에') : null)),
      h('p.small', '비밀번호는 이 기기에서 잠근 뒤 보내므로 선생님도 볼 수 없습니다. 잊으면 선생님이 1234 로 되돌려 주십니다.')));
  }

  /** 수업만 듣는 학생 : 교과 앱(학업 관리 · 수행평가) 계정의 비밀번호를 바꾼다 — 그 앱들도 같은 비밀번호를 쓴다 */
  function kPassword() {
    var old = h('input', { type: 'password', autocomplete: 'current-password' });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var err = h('p.err');
    var btn = h('button.btn', { type: 'submit' }, '바꾸기');
    var first = UB.view ? !me.tryPw : me.first;   // 연습 : 처음(1234)인 학생이 바꾸는 것부터
    page(card('비밀번호 바꾸기', null, first ? h('p', '처음 비밀번호(1234)는 누구나 압니다. ', h('b', '나만 아는 비밀번호'), '로 바꿔 주세요.') : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        err.textContent = '';
        var bad = UB.pwProblem(pw1.value, me.sid);
        if (bad) { err.textContent = bad; return; }
        if (pw1.value !== pw2.value) { err.textContent = '새 비밀번호 두 칸이 다릅니다.'; return; }
        UB.busy(btn, Promise.all([first ? '' : UB.schoolHash(old.value), UB.schoolHash(pw1.value)]).then(function (x) {
          return UB.api('password', { osh: x[0] || undefined, sh: x[1] });
        })).then(function () {
          me.first = false; if (UB.view) me.tryPw = true;
          UB.save('me', { me: me });
          UB.toast('비밀번호를 바꿨습니다');
          go('#home');
        }).catch(function (e2) { err.textContent = e2.message; });
      } }, first ? null : [h('label.f', '지금 비밀번호' + (UB.view ? ' (연습에서 방금 정한 것)' : '')), old], h('label.f', '새 비밀번호 (8글자 이상)'), pw1, h('label.f', '새 비밀번호 한 번 더'), pw2, err,
        h('div.btns', btn, first ? h('a.btn.gray', { href: '#home' }, '다음에') : null)),
      h('p.small', '학업 관리 · 수행평가 앱도 이 비밀번호로 바뀝니다. 잊으면 선생님이 1234 로 되돌려 주십니다.')));
  }

  start();
})();
