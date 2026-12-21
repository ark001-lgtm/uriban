// 우리 반 : 선생님 앱 화면 (학생 · 학부모 앱과 주소 · 로그인이 따로)
(function () {
  'use strict';
  var h = UB.h;
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main');
  var me = null;
  var roster = [];

  UB.onLoginLost = function (msg) { UB.setToken(''); me = null; showLogin(msg); };

  function page() {
    main.textContent = '';
    delete main.dataset.view;
    delete main.dataset.note;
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
  function showMany(calls, draw, opt) {
    var drawn = false;
    var p = UB.getMany(calls, function (r, cached) { drawn = true; draw(r, cached); }, opt);
    if (!drawn) loading();
    return p.catch(failed);
  }
  /** 바꾼 뒤 지금 화면을 다시 (저장해 둔 것을 바로 보이고 서버에 새로 묻는다) */
  function again(fn) { UB.gen++; fn(); }
  function monthBody(ym) {
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    return { from: ym + '-01', to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
  }
  function attBody(ym) { return Object.assign({ tab: 'attendance' }, monthBody(ym)); }
  /** 다른 메뉴 내용을 한 번에 미리 받아 둔다 → 메뉴를 눌러도 기다리지 않는다 */
  function prefetchAll() {
    if (!me) return Promise.resolve();
    var ym = UB.today().slice(0, 7);
    return UB.prefetch([['me'], ['t.home'], ['t.notices'], ['t.contacts'], ['t.list', { tab: 'todos' }], ['t.list', { tab: 'notes' }],
      ['t.board', { board: '건의함' }], ['t.board', { board: '자유게시판' }], ['t.students'], ['seats'], ['calendar', monthBody(ym)],
      ['t.list', attBody(ym)], ['t.settings'], ['t.devices'], ['t.sends']]).then(function () {
      var st = UB.saved('t.students');
      if (st) roster = st.data.list;
      var sm = UB.saved('me');
      if (me && sm && sm.data.me) me.school = sm.data.me.school;   // 교과 앱 연결이 켜졌는지
    });
  }
  function failed(e) {
    if (e && e.login) return;
    page(h('div.card.warn', h('b', '불러오지 못했습니다'), h('p', (e && e.message) || String(e)), h('button.btn', { onclick: route }, '다시 해 보기')));
  }
  function card(title, more) {
    var c = h('div.card');
    if (title) c.appendChild(h('div.head', h('h2', title), more || null));
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]);
    return c;
  }
  function seg(name, list, value, onchange) {
    return h('div.seg', list.map(function (x) {
      var v = Array.isArray(x) ? x[0] : x, label = Array.isArray(x) ? x[1] : x;
      return h('label', h('input', { type: 'radio', name: name, value: v, checked: v === value, onchange: function () { onchange(v); } }), label);
    }));
  }
  function segValue(box) { var c = box.querySelector('input:checked'); return c ? c.value : ''; }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  function hashPw(pw) { return UB.clientHash('teacher', pw); }
  function sure(btn, text, fn) {
    if (!btn.dataset.sure) {
      var old = btn.textContent;
      btn.dataset.sure = 1; btn.textContent = text;
      setTimeout(function () { delete btn.dataset.sure; btn.textContent = old; }, 3500);
      return;
    }
    delete btn.dataset.sure;
    fn();
  }
  function stName(s) { return (s.no ? s.no + '번 ' : '') + s.name; }

  /* ───────── 시작 · 로그인 ───────── */

  function start() {
    UB.swStart();
    UB.installTop($('topTools'));
    UB.restoreToken().then(function (tok) {
      if (!tok) return showLogin();
      // 저장해 둔 내 정보가 있으면 서버를 기다리지 않고 바로 연다
      var sm = UB.saved('me');
      if (sm && sm.data.me && sm.data.me.otp) { me = sm.data.me; enter(); return; }
      return UB.api('me').then(function (r) { me = r.me; UB.save('me', r); if (!me.otp) return otpSetup(); enter(); });
    }).catch(function (e) {
      if (!e.login) page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: start }, '다시 해 보기')));
    });
  }

  function showLogin(msg) {
    hideMenus();
    dropFrames();
    $('who').textContent = '';
    loading();
    UB.api('tstatus').then(function (st) {
      if (!st.set) return firstSetup(msg);
      var err = h('p.err', msg || '');
      var pw = h('input', { type: 'password', autocomplete: 'current-password' });
      var otp = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, placeholder: '6자리' });
      var btn = h('button.btn.wide', { type: 'submit' }, '로그인');
      page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), h('h1', '우리 반 선생님'),
        card(null, null, h('form', { onsubmit: function (e) {
          e.preventDefault();
          err.textContent = '';
          UB.busy(btn, hashPw(pw.value).then(function (x) { return UB.api('tlogin', { h: x, otp: otp.value }); }))
            .then(function (r) { UB.setToken(r.token); start(); }).catch(function (e2) { err.textContent = e2.message; });
        } }, h('label.f', '선생님 비밀번호'), pw, st.otp ? [h('label.f', '구글 OTP (Google Authenticator 의 "우리 반" 6자리)'), otp] : null, err, h('div.btns', btn),
          h('p.small', '안전을 위해 선생님 앱은 앱(창)을 닫았다 다시 열면 로그인을 한 번 더 합니다. 학생 · 학부모 앱은 한 번 로그인하면 계속 됩니다.'),
          h('p.small', '비밀번호나 OTP 를 잃어버렸으면 Apps Script 편집기에서 resetTeacher 를 실행하세요. 학생 자료는 그대로입니다.')))));
    }).catch(function (e) { page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: function () { showLogin(); } }, '다시 해 보기'))); });
  }

  function firstSetup(msg) {
    var err = h('p.err', msg || '');
    var code = h('input', { type: 'text', inputMode: 'numeric', placeholder: '예 : 1234-5678', maxLength: 12 });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var btn = h('button.btn.wide', { type: 'submit' }, '비밀번호 정하기');
    page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), h('h1', '처음 설정'),
      card(null, null, h('p', 'Apps Script 편집기에서 ', h('b', 'setup'), ' 을 실행하면 아래 ', h('b', '실행 로그'), '에 처음 설정 코드가 보입니다.'),
        h('form', { onsubmit: function (e) {
          e.preventDefault();
          err.textContent = '';
          var bad = UB.pwProblem(pw1.value, '', 10);
          if (bad) { err.textContent = bad; return; }
          if (pw1.value !== pw2.value) { err.textContent = '두 비밀번호가 다릅니다.'; return; }
          UB.busy(btn, hashPw(pw1.value).then(function (x) { return UB.api('tsetup', { code: code.value, h: x }); }))
            .then(function (r) { UB.setToken(r.token); me = { otp: false }; otpSetup(); }).catch(function (e2) { err.textContent = e2.message; });
        } }, h('label.f', '처음 설정 코드'), code, h('label.f', '선생님 비밀번호 (10글자 이상)'), pw1, h('label.f', '한 번 더'), pw2, err, h('div.btns', btn)))));
  }

  function otpSetup() {
    hideMenus();
    var box = h('div');
    var err = h('p.err');
    var code = h('input', { type: 'text', inputMode: 'numeric', maxLength: 6, placeholder: '6자리' });
    var make = h('button.btn', { type: 'button', onclick: function () {
      UB.busy(make, UB.api('t.otpBegin')).then(function (r) {
        box.textContent = '';
        var img = null;
        try { var q = qrcode(0, 'M'); q.addData(r.uri); q.make(); img = h('img', { src: q.createDataURL(6, 2), alt: 'OTP QR 코드' }); } catch (e) { img = null; }
        box.appendChild(h('div', img ? h('div.qr', img) : h('p', 'QR 코드를 그리지 못했습니다. 아래 키를 앱에 직접 넣으세요.'),
          h('p.small', '키 직접 넣기 : ', h('span.mono', r.secret.replace(/(.{4})/g, '$1 '))),
          h('form', { onsubmit: function (e) {
            e.preventDefault();
            err.textContent = '';
            UB.busy(okBtn, UB.api('t.otpConfirm', { code: code.value })).then(function () { UB.toast('OTP 를 등록했습니다'); start(); }).catch(function (e2) { err.textContent = e2.message; });
          } }, h('label.f', '앱에 보이는 6자리'), code, err, h('div.btns', okBtn))));
      }).catch(function (e) { err.textContent = e.message; box.appendChild(err); });
    } }, 'QR 코드 만들기');
    var okBtn = h('button.btn', { type: 'submit' }, '확인하고 등록');
    page(h('div.login', h('h1', '구글 OTP 등록'), card(null, null,
      h('p', '선생님 휴대폰에 ', h('b', 'Google Authenticator'), ' 앱을 설치하고, [QR 코드 만들기] → 앱의 [+] → [QR 코드 스캔] 으로 찍으세요.'),
      h('p.small', '다른 기기에서 로그인할 때 비밀번호와 함께 이 6자리를 넣습니다 (학생 개인 정보를 지키려고).'),
      h('div.btns', make), box)));
  }

  /* ───────── 메뉴 : PC 는 왼쪽 옆 메뉴(접기), 휴대폰 · 태블릿은 아래 메뉴 + [메뉴] 서랍 ───────── */

  /** 교과 앱 : [id, 아이콘, 이름, 설명] — 학생 계정은 학업 관리의 '계정 및 과목 관리' (세 앱이 같은 계정) */
  var SUBJ = [['academic', 'book', '학업 관리', '수업 자료 · 과제 · 성적 · 세특'], ['essay', 'note', '에세이 수행평가', '에세이 과제 · 채점'],
    ['experiment', 'flask', '실험 수행평가', '계획서 · 보고서 · 동료평가'], ['accounts', 'person', '학생 계정', '학생 계정 · 수강 과목 · 비밀번호 되돌리기']];
  var MENU = [
    [null, [['#home', 'home', '홈']]],
    ['담임 업무', [['#n', 'notice', '공지 · 가정통신문'], ['#att', 'att', '출결'], ['#contacts', 'inbox', '연락'], ['#cal', 'cal', '일정'], ['#todos', 'note', '교무수첩'],
      ['#board', 'chat', '게시판'], ['#seats', 'seat', '자리']]],
    ['교과 업무', SUBJ.map(function (a) { return ['#subj/' + a[0], a[1], a[2]]; })],
    ['학생 · 보호자', [['#students', 'person', '학생 명단'], ['#view', 'eye', '학생 · 학부모 화면 보기']]],
    ['알림', [['#push', 'send', '알림 보내기']]],
    ['시스템', [['#settings', 'set', '설정']]],
  ];
  var TNAV = [['#home', 'home', '홈'], ['#n', 'notice', '공지'], ['#att', 'att', '출결'], ['#todos', 'note', '교무수첩']];
  var FOLD = 'uriban:t:fold';
  var wide = self.matchMedia ? matchMedia('(min-width: 1024px)') : { matches: true };
  /** 로그인 · 처음 설정 화면에서는 메뉴를 숨긴다 */
  function hideMenus() {
    ['side', 'tnav', 'menuBtn', 'sideShade'].forEach(function (id) { $(id).hidden = true; });
    $('topTools').textContent = '';
    document.body.classList.remove('drawer');
  }
  function drawer(open) {
    document.body.classList.toggle('drawer', open);
    $('sideShade').hidden = !open;
    $('menuBtn').setAttribute('aria-expanded', String(open));
    if (open) { var a = document.querySelector('#side a.on') || document.querySelector('#side a'); if (a) a.focus(); }
  }
  function drawMenus() {
    var side = $('side');
    side.textContent = '';
    MENU.forEach(function (g) {
      if (g[0]) side.appendChild(h('div.grp', g[0]));
      g[1].forEach(function (m) {
        var dot = m[0] === '#contacts' ? h('span.dot#dotC', { hidden: true }) : m[0] === '#board' ? h('span.dot#dotB', { hidden: true }) : null;
        side.appendChild(h('a', { href: m[0], 'data-k': m[0], title: m[2], onclick: function () { if (!wide.matches) drawer(false); } }, UB.icon(m[1]), h('span.lb', m[2]), dot));
      });
    });
    side.hidden = false;
    var nav = $('tnav');
    nav.textContent = '';
    TNAV.forEach(function (m) { nav.appendChild(h('a', { href: m[0], 'data-k': m[0] }, h('span.pill', UB.icon(m[1])), m[2])); });
    nav.appendChild(h('button', { type: 'button', onclick: function () { drawer(true); } }, h('span.pill', UB.icon('menu')), '메뉴'));
    nav.hidden = false;
    var mb = $('menuBtn');
    mb.textContent = '';
    mb.appendChild(UB.icon('side', '메뉴 접기 · 펴기'));
    mb.hidden = false;
    mb.onclick = function () {
      if (!wide.matches) return drawer(!document.body.classList.contains('drawer'));
      var f = !document.body.classList.contains('fold');
      document.body.classList.toggle('fold', f);
      try { if (f) localStorage.setItem(FOLD, '1'); else localStorage.removeItem(FOLD); } catch (e) { /* 이번만 */ }
    };
    try { document.body.classList.toggle('fold', localStorage.getItem(FOLD) === '1'); } catch (e) { /* 없어도 된다 */ }
    $('sideShade').onclick = function () { drawer(false); };
    var tools = $('topTools');
    tools.textContent = '';
    tools.style.display = 'flex';
    tools.style.alignItems = 'center';
    tools.style.gap = '4px';
    tools.appendChild(h('span.term.wideonly', UB.term()));
    tools.appendChild(h('button.iconbtn#findBtn', { type: 'button', title: '찾기 (Ctrl+K)', onclick: openFinder }, UB.icon('search', '찾기'), h('span.wideonly', '찾기'), h('kbd.wideonly', 'Ctrl K')));
    tools.appendChild(h('a.iconbtn', { href: '#contacts', title: '새 연락 · 건의' }, UB.icon('bell', '새 연락 · 건의'), h('span.dot#dotT', { hidden: true })));
    tools.appendChild(h('a.iconbtn.wideonly', { href: '#settings', title: '설정' }, UB.icon('set', '설정')));
  }
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K') && me && me.otp) { e.preventDefault(); openFinder(); }
    else if (e.key === 'Escape' && document.body.classList.contains('drawer')) { drawer(false); $('menuBtn').focus(); }
  });

  /* ───────── 찾기 (Ctrl/⌘ + K) ─────────
   * 이 기기에 받아 둔 것(학생 명단 · 공지 · 일정 · 교무수첩 · 메모 · 메뉴)에서만 찾는다 → 글자를 칠 때마다 서버 · 시트를 읽지 않는다.
   * 한글을 조합하는 동안에는 찾지 않고, 조합이 끝나면 찾는다. 결과에는 제목만 (내용 · 성적 · 답안은 보이지 않는다). */
  function finderItems(q) {
    var out = [];
    var low = q.toLowerCase();
    var hit = function () { for (var i = 0; i < arguments.length; i++) if (String(arguments[i] || '').toLowerCase().indexOf(low) >= 0) return true; return false; };
    MENU.forEach(function (g) { g[1].forEach(function (m) { if (!q || hit(m[2], g[0])) out.push({ kind: '메뉴', icon: m[1], title: m[2], href: m[0] }); }); });
    if (!q) return out;
    var st = UB.saved('t.students');
    (st ? st.data.list : roster).forEach(function (s) { if (hit(s.name, s.sid, s.no + '번')) out.push({ kind: '학생', icon: 'person', title: s.no + '번 ' + s.name, sub: s.sid + ' · 학생 화면 보기', href: '#view/' + s.sid + '/s' }); });
    var nt = UB.saved('t.notices');
    (nt ? nt.data.list : []).forEach(function (n) { if (hit(n.title, n.kind)) out.push({ kind: n.kind || '공지', icon: 'notice', title: n.title, sub: UB.when(n.at), href: '#n/' + n.id }); });
    var seen = {};
    UB.savedAll('calendar').forEach(function (s) {
      (s.data.events || []).forEach(function (e) {
        var k = e.date + '|' + e.title;
        if (seen[k] || !hit(e.title)) return;
        seen[k] = 1;
        out.push({ kind: '일정', icon: 'cal', title: e.title, sub: UB.md(e.date) + (e.time ? ' ' + e.time : ''), href: '#cal' });
      });
    });
    var td = UB.saved(TODO_KEY);
    (td ? td.data.list : []).forEach(function (t) { if (hit(t.title, t.tag)) out.push({ kind: '할 일', icon: 'task', title: t.title, sub: t.due ? '마감 ' + UB.md(t.due) : '', href: '#todos' }); });
    var nn = UB.saved(NOTE_KEY);
    (nn ? nn.data.list : []).forEach(function (n) { if (hit(n.title, n.tag, n.body)) out.push({ kind: '메모', icon: 'note', title: n.title || '(제목 없음)', sub: n.tag || '', href: '#todos/note/' + encodeURIComponent(n.id) }); });
    return out.slice(0, 40);
  }
  function openFinder() {
    if ($('finder')) { $('finder').querySelector('input').focus(); return; }
    var opener = document.activeElement;
    var input = h('input', { type: 'search', placeholder: '학생 · 공지 · 일정 · 할 일 · 메모 · 메뉴', 'aria-label': '찾을 말', autocomplete: 'off', 'aria-controls': 'findList' });
    var list = h('ul.list#findList', { role: 'listbox', 'aria-label': '찾은 것' });
    var count = h('p.small.sr', { 'aria-live': 'polite' });
    var items = [], sel = 0, timer = 0, seq = 0;
    var close = function () { box.remove(); document.body.style.overflow = ''; if (opener && opener.focus) opener.focus(); };
    var pick = function (it) { close(); go(it.href); };
    var draw = function () {
      list.textContent = '';
      if (!items.length) list.appendChild(h('li', h('p.empty', input.value.trim() ? '찾은 것이 없어요' : '')));
      items.forEach(function (it, i) {
        list.appendChild(h('li', { role: 'option', 'aria-selected': String(i === sel), id: 'fi' + i },
          h('a.row' + (i === sel ? '.sel' : ''), { href: it.href, onclick: function (e) { e.preventDefault(); pick(it); } }, h('span.mic', UB.icon(it.icon)),
            h('div.t', h('b', it.title), h('span.small', it.kind + (it.sub ? ' · ' + it.sub : ''))))));
      });
      input.setAttribute('aria-activedescendant', items.length ? 'fi' + sel : '');
      count.textContent = input.value.trim() ? items.length + '개 찾음' : '';
      var on = list.querySelector('.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    var run = function () {
      var my = ++seq;
      var found = finderItems(input.value.trim());
      if (my !== seq) return;   // 더 나중에 친 것이 있으면 버린다
      items = found; sel = 0; draw();
    };
    var later = function () { clearTimeout(timer); timer = setTimeout(run, 120); };
    input.addEventListener('input', function (e) { if (!e.isComposing) later(); });
    input.addEventListener('compositionend', later);
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) pick(items[sel]); }
    });
    var box = h('div#finder', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '찾기', onclick: function (e) { if (e.target === box) close(); },
      onkeydown: function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') { e.preventDefault(); input.focus(); } } },
      h('div.fbox', h('div.frow', UB.icon('search'), input, h('button.iconbtn', { type: 'button', onclick: close }, UB.icon('x', '닫기'))),
        h('p.small.fnote', '이 기기에 받아 둔 내용에서 찾습니다 · ↑↓ 고르기 · Enter 열기 · Esc 닫기'), list, count));
    document.body.appendChild(box);
    document.body.style.overflow = 'hidden';
    run();
    input.focus();
    // 찾을 거리가 기기에 없으면(처음 연 기기) 열 때 한 번만 받아 둔다 — 글자마다 부르지 않는다
    UB.prefetch([['t.students'], ['t.notices'], ['t.list', { tab: 'todos' }], ['t.list', { tab: 'notes' }]], 600000).then(function (n) {
      if (n && document.body.contains(box)) run();
    });
  }

  /* ───────── 학생 · 학부모 화면 보기 (읽기만) ─────────
   * 서버에서 2시간짜리 읽기 전용 표를 받아, 같은 주소의 학생 앱(iframe)에 postMessage 로만 건넨다 (주소 · 기기 저장소에 남기지 않음).
   * 그 화면에서는 바꾸는 일을 할 수 없고, 공지를 열어도 학생 · 학부모의 '읽음'으로 남지 않는다. */
  var viewW = 390;
  var viewMsg = null;
  window.addEventListener('message', function (e) { if (viewMsg) viewMsg(e); });
  function viewAs(arg) {
    var parts = String(arg || '').split('/');
    var sid = parts[0] || '', as = parts[1] === 'p' ? 'p' : 's';
    var st = UB.saved('t.students');
    var list = st ? st.data.list : roster;
    if (!list.length) return show('t.students', null, function (r) { roster = r.list; viewAs(arg); });
    var s = list.filter(function (x) { return x.sid === sid; })[0];
    var pickS = h('select', { 'aria-label': '학생', onchange: function () { go('#view/' + pickS.value + '/' + as); } },
      h('option', { value: '' }, '학생을 고르세요'), list.map(function (x) { return h('option', { value: x.sid, selected: x.sid === sid }, x.no + '번 ' + x.name); }));
    var seg = h('div.seg', { role: 'radiogroup', 'aria-label': '누구 화면' }, [['s', '학생 화면'], ['p', '학부모 화면']].map(function (o) {
      return h('label', h('input', { type: 'radio', name: 'vas', checked: as === o[0], onchange: function () { go('#view/' + sid + '/' + o[0]); } }), o[1]);
    }));
    var size = h('div.seg', { role: 'radiogroup', 'aria-label': '화면 크기' }, [[390, '휴대폰'], [768, '태블릿'], [0, '넓게']].map(function (o) {
      return h('label', h('input', { type: 'radio', name: 'vw', checked: viewW === o[0], onchange: function () { viewW = o[0]; frameBox.style.maxWidth = viewW ? viewW + 'px' : '100%'; } }), o[1]);
    }));
    var tools = card('학생 · 학부모 화면 보기', null,
      h('div.vtools', h('div', h('label.f', '학생'), pickS), h('div', h('label.f', '누구 화면'), seg), h('div', h('label.f', '크기'), size)),
      h('p.small', UB.icon('info'), ' 보기만 됩니다. 여기서 누른 것은 바뀌지 않고, 공지를 열어도 그 학생 · 학부모가 읽은 것으로 남지 않습니다. 2시간 뒤 끝납니다.'));
    if (!s) { viewMsg = null; return page(tools, UB.state('empty', '학생을 고르면 그 학생(또는 학부모)이 보는 화면이 여기에 나옵니다.')); }
    var frame = h('iframe.vframe', { title: s.name + (as === 'p' ? ' 학부모' : ' 학생') + ' 화면 미리 보기', src: '../s/?preview=1' });
    var frameBox = h('div.vbox', { style: { maxWidth: viewW ? viewW + 'px' : '100%' } }, frame);
    var status = h('p.small', { role: 'status' }, '여는 중…');
    var label = s.no + '번 ' + s.name + (as === 'p' ? ' 학부모' : ' 학생') + ' 화면';
    var tok = null, ready = false;
    var send = function () {
      if (!tok || !ready || !frame.contentWindow) return;
      frame.contentWindow.postMessage({ type: 'ub-view', token: tok, label: label }, location.origin);
      status.textContent = label + ' · ' + new Date().toTimeString().slice(0, 5) + '에 열었습니다';
    };
    var getTok = function () {
      tok = null;
      return UB.api('t.viewAs', { sid: s.sid, as: as }).then(function (r) { tok = r.viewToken; send(); })
        .catch(function (e) { status.textContent = ''; status.appendChild(UB.state('fail', '열지 못했어요', e.message, reopen)); });
    };
    var reopen = function () { ready = false; status.textContent = '다시 여는 중…'; getTok(); frame.src = '../s/?preview=1'; };
    viewMsg = function (e) {
      if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data || e.data.type !== 'ub-view-ready') return;
      ready = true; send();
    };
    page(h('div.vlayout', h('div.vleft', tools, h('div.vhead', status, h('button.btn.small.gray', { type: 'button', onclick: reopen }, '다시 열기'))), frameBox));
    getTok();
  }

  /* ───────── 교과 업무 (학업 관리 · 에세이 · 실험 · 학생 계정) ─────────
   * 교사 관리 사이트와 같은 서명 링크(3분 안에 한 번)를 서버에서 받아 이 화면 안에 띄운다 → 교과 앱에 따로 로그인하지 않는다.
   * 띄운 앱은 다른 메뉴에 다녀와도 그대로 (쓰던 것이 날아가지 않게). 로그아웃 · 로그인 만료면 닫는다. */
  var frames = {};
  function frameLayer() {
    var l = $('sframes');
    if (!l) { l = h('div#sframes', { hidden: true }); main.parentNode.insertBefore(l, main.nextSibling); }
    return l;
  }
  function hideFrames() {
    document.body.classList.remove('subj');
    var l = $('sframes');
    if (l) l.hidden = true;
  }
  function dropFrames() {
    hideFrames();
    var l = $('sframes');
    if (l) l.remove();
    frames = {};
  }
  function subjLink(id, role) { return UB.api('t.school', { app: id, role: role || 'teacher' }).then(function (r) { return r.url; }); }
  function subjPage(id, moved) {
    var a = SUBJ.filter(function (x) { return x[0] === id; })[0] || SUBJ[0];
    id = a[0];
    if (!me.school) {
      hideFrames();
      return page(card(a[2], null, h('p', '교과 앱 연결이 아직 설정되지 않았습니다.'), h('p.small', '서버를 다시 올리면 켜집니다. 그동안은 교사 관리 사이트에서 여세요.')));
    }
    if (!moved && frames[id]) return;   // 다시 그리기(돌아오기 · 새로 고침)에서는 띄운 앱을 건드리지 않는다
    var slot = h('div.subjslot');
    var win = function (role, label, cls) {
      var b = h('button.btn.small' + (cls || ''), { type: 'button', onclick: function () {
        UB.busy(b, UB.openLink(function () { return subjLink(id, role); }, a[2] + ' 열기')).then(function (link) {
          if (!link) return;
          slot.textContent = '';
          slot.appendChild(h('span.small', '창이 막혀서 열지 못했습니다. 눌러서 여세요 (3분 안에) : '));
          slot.appendChild(link);
        }).catch(UB.oops);
      } }, label);
      return b;
    };
    var status = h('span.small', { role: 'status' });
    var load = function () {
      var f = frames[id];
      status.textContent = '여는 중…';
      return subjLink(id).then(function (url) {
        f.src = url;
        status.textContent = new Date().toTimeString().slice(0, 5) + '에 열었습니다';
      }).catch(function (e) { status.textContent = ''; slot.textContent = ''; slot.appendChild(h('p.err', e.message)); });
    };
    var reload = h('button.btn.small.gray', { type: 'button', onclick: load }, '다시 열기');
    page(h('div.shead', h('h2', a[2]), h('span.small', a[3]), h('span.sp'), status, reload,
      win('teacher', '새 창으로', '.gray'), id !== 'accounts' ? win('test', '테스트 학생으로 보기', '.gray') : null), slot);
    var l = frameLayer();
    Object.keys(frames).forEach(function (k) { frames[k].hidden = k !== id; });
    document.body.classList.add('subj');
    l.hidden = false;
    if (!frames[id]) {
      frames[id] = h('iframe', { title: a[2] + ' (교과 앱)', referrerPolicy: 'no-referrer' });
      l.appendChild(frames[id]);
      load();
    } else {
      frames[id].hidden = false;
      status.textContent = '열어 둔 화면';
    }
  }

  function enter() {
    $('appname').textContent = (me.app || '우리 반') + ' · 선생님';
    $('who').textContent = me.cls && (me.app || '').indexOf(me.cls) < 0 ? me.cls : '';
    drawMenus();
    UB.save('me', { me: me });
    var st = UB.saved('t.students');
    if (st) roster = st.data.list;
    window.onhashchange = route;
    route();
    setTimeout(prefetchAll, 600);
    UB.push.sync().catch(function () {});
    var hiddenAt = 0;
    document.onvisibilitychange = function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (me && hiddenAt && Date.now() - hiddenAt > 60000) { soft(); prefetchAll(); }
    };
  }
  function dots(c, b) {
    [['dotC', c], ['dotB', b], ['dotT', c + b]].forEach(function (x) { var d = $(x[0]); if (d) { d.textContent = x[1]; d.hidden = !x[1]; } });
  }
  function route() {
    if (leaveHook) { leaveHook(); leaveHook = null; }   // 쓰던 메모는 저장하고 옮긴다
    delete main.dataset.note;
    window.scrollTo(0, 0);
    soft(true);
  }
  /** 지금 화면을 다시 (자리는 그대로) */
  function soft(moved) {
    if (!me) return;
    UB.gen++;
    var hash = location.hash || '#home';
    var parts = hash.slice(1).split('/');
    var top = '#' + parts[0];
    var key = top === '#subj' ? '#subj/' + (parts[1] || 'academic') : top;
    Array.prototype.forEach.call(document.querySelectorAll('#side a, #tnav a'), function (a) {
      var on = a.getAttribute('data-k') === key;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var on = document.querySelector('#side a.on');
    if (moved && on && on.scrollIntoView && wide.matches) on.scrollIntoView({ block: 'nearest' });
    if (top !== '#view') viewMsg = null;
    if (top !== '#subj') hideFrames();
    var id = decodeURIComponent(parts.slice(1).join('/'));
    ({ '#home': home, '#n': function () { return id ? noticeStatus(id) : notices(); }, '#push': pushPage, '#att': attendance, '#contacts': contacts,
      '#cal': calendar, '#todos': todos, '#board': function () { return board(id || '건의함'); }, '#seats': seats, '#students': students, '#settings': settings,
      '#view': function () { return viewAs(parts.slice(1).join('/')); },
      '#subj': function () { return subjPage(parts[1] || 'academic', moved); },
    }[top] || home)();
  }

  /* ───────── 홈 ───────── */

  /* 홈 : 맨 위에 이번 달 달력 (내 일정 · 우리 반 · 학교 · 할 일). 날을 누르면 오른쪽(폰은 아래)에 그날 것, 거기서 바로 넣기 */
  var hmMonth = null, hmDay = null, hmParts = null;
  function home() {
    hmMonth = UB.today().slice(0, 7); hmDay = UB.today(); hmParts = null;
    showMany([['t.home'], ['calendar', monthBody(hmMonth)], ['t.list', { tab: 'todos' }]], function (r, cached) { drawHome(r[0], cached); });
  }
  /** 달력 · 고른 날만 저장해 둔 것으로 다시 그린다 (빠른 추가 칸은 그대로) */
  function homeCal() {
    var P = hmParts;
    if (!P) return;
    var c = UB.saved(UB.keyOf('calendar', monthBody(hmMonth))), t = UB.saved(TODO_KEY), hm = UB.saved('t.home');
    var ym = hmMonth;
    var move = function (n) {
      hmMonth = addMonth(ym, n);
      hmDay = hmMonth === UB.today().slice(0, 7) ? UB.today() : hmMonth + '-01';
      homeCal();
      UB.get('calendar', monthBody(hmMonth), function () { if (hmParts === P) homeCal(); }).catch(UB.oops);
    };
    P.cal.textContent = '';
    P.cal.appendChild(calTitle(ym, move, function () { hmMonth = UB.today().slice(0, 7); hmDay = UB.today(); homeCal(); }));
    if (!c || !t) { P.cal.appendChild(h('p.empty', '불러오는 중…')); P.head.textContent = ''; P.list.textContent = ''; return; }
    var g = monthGrid(c.data, t.data, { ym: ym, day: hmDay, pick: function (day) { hmDay = day; homeCal(); } });
    P.cal.appendChild(g.grid);
    P.cal.appendChild(legend(c.data.neisError ? '· 나이스 : ' + c.data.neisError : ''));
    var it = itemsOf(g.byDay, hmDay);
    var isToday = hmDay === UB.today();
    P.head.textContent = '';
    P.head.appendChild(h('h2', UB.dayLabel(hmDay)));
    P.head.appendChild(isToday ? h('span.tag', '오늘') : h('a.small', { href: '#', onclick: function (e) { e.preventDefault(); hmMonth = UB.today().slice(0, 7); hmDay = UB.today(); homeCal(); } }, '오늘로'));
    P.list.textContent = '';
    P.list.appendChild(it.es.length || it.ts.length ? h('ul.list', it.es.map(eventRow), it.ts.map(todoRow)) : h('p.empty', '이날은 비어 있습니다. 아래 칸에 적으면 이날로 들어갑니다.'));
    var meal = isToday && hm && hm.data.meal;
    if (meal && meal.length) P.list.appendChild(h('div', h('h3', { style: { marginTop: '12px' } }, '오늘 급식'), mealBox(meal)));
  }
  function drawHome(r, cached) {
    dots(r.contactsNew, r.postsNew);
    // 달력 (빠른 추가 칸은 처음 한 번만 만들어 둔다 → 다시 그려도 치던 글이 그대로)
    var quick = hmParts && main.contains(hmParts.quick) ? hmParts.quick : quickBar({ day: function () { return hmDay; } });
    hmParts = { cal: h('div'), head: h('div.head'), list: h('div'), quick: quick };
    var calCard = h('div.card.s8.calcard', hmParts.cal);
    var dayCard = h('div.card.s4.daycard', hmParts.head, hmParts.list, h('div.dayadd', quick));
    var todo = r.todos.length ? h('ul.list', r.todos.map(function (t) { return h('li', h('a.row', { href: '#todos' }, h('div.t', h('b', t.title), h('span.small', '마감 ' + UB.md(t.due))))); })) : null;
    var sv = UB.saved('t.home');
    var asOf = '우리 반 · ' + (sv ? new Date(sv.at).toTimeString().slice(0, 5) : '지금') + ' 기준';
    var today = card('오늘의 업무', h('a.small', { href: '#todos' }, '교무수첩'), h('p.sub', asOf),
      h('ul.list',
        h('li', h('a.row', { href: '#contacts' }, h('span.mic', UB.icon('inbox')), h('div.t', h('b', '학생 · 학부모 연락')), h('span.tag' + (r.contactsNew ? '.red' : '.gray'), '새 ' + r.contactsNew))),
        h('li', h('a.row', { href: '#board/건의함' }, h('span.mic', UB.icon('chat')), h('div.t', h('b', '건의함 (답 안 한 글)')), h('span.tag' + (r.postsNew ? '.red' : '.gray'), r.postsNew + '개')))),
      todo ? h('h3', { style: { marginTop: '12px' } }, '오늘까지 할 일') : null, todo);
    var act = function (href, icon, text) { return h('a.qact', { href: href }, h('span.mic', UB.icon(icon)), text); };
    var quickRun = card('빠른 실행', null, h('div.qacts', act('#n', 'notice', '새 공지'), act('#push', 'send', '알림 보내기'), act('#att', 'att', '출결 적기'),
      act('#view', 'eye', '화면 보기'), act('#seats', 'seat', '자리 바꾸기'), act('#students', 'person', '학생 명단')));
    var cls = card('담임반 현황', h('a.small', { href: '#students' }, '명단'), h('p.sub', asOf),
      h('div.totals', h('div.tot', h('span.small', '학생'), h('b.stat', r.students)), h('div.tot', h('span.small', '학생 알림'), h('b.stat', r.devices.s)),
        h('div.tot', h('span.small', '학부모 알림'), h('b.stat', r.devices.p)), h('div.tot', h('span.small', '내 기기'), h('b.stat', r.devices.t))),
      r.students ? null : h('p.err', '학생 명단이 비어 있습니다. [학생 명단]에서 붙여 넣으세요.'));
    var nts = card('최근 공지', h('a.small', { href: '#n' }, '모두'), r.notices.length ? h('ul.list', r.notices.map(noticeRow)) : h('p.empty', '공지가 없습니다'),
      h('div.btns', h('a.btn.small', { href: '#n' }, '새 공지')));
    var subj = card('교과 업무', null, h('div.qacts', SUBJ.map(function (x) { return act('#subj/' + x[0], x[1], x[2]); })),
      h('p.small', '성적 · 수행평가 · 과제 · 세특. 따로 로그인하지 않고 여기서 바로 엽니다.'));
    today.classList.add('s4'); quickRun.classList.add('s4', 'qrun'); cls.classList.add('s4'); nts.classList.add('s6'); subj.classList.add('s6');
    page(h('div.bento', calCard, dayCard, today, quickRun, cls, nts, subj), myPushCard(), UB.installCard('알림'),
      cached ? h('p.small.sys', UB.icon('info'), ' 저장해 둔 내용 · 새 내용을 받는 중') : h('p.small.sys', UB.icon('ok'), ' 서버 연결 정상 · ' + new Date().toTimeString().slice(0, 5) + ' 확인'));
    homeCal();
  }
  function myPushCard() {
    var st = UB.push.state();
    if (st === 'granted' || st === 'unsupported') return null;
    var b = h('button.btn', { onclick: function () { UB.busy(b, UB.push.enable()).then(function () { UB.toast('이 기기에서 알림을 받습니다'); c.remove(); }).catch(UB.oops); } }, '🔔 이 기기에서 알림 받기');
    var c = card(null, null, h('p', '학생 · 학부모 연락과 건의가 오면 이 기기로 알려 드립니다.'), st === 'denied' ? h('p.err', '이 기기의 알림이 막혀 있습니다 (브라우저 설정).') : h('div.btns', b));
    return c;
  }
  function dayList(events) {
    var by = {};
    events.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
    var days = Object.keys(by).sort();
    if (!days.length) return h('p.empty', '일정이 없습니다');
    return h('div', days.map(function (d) {
      return h('div.day', h('div.d' + (d === UB.today() ? '.today' : ''), UB.md(d)), h('div.e', by[d].map(function (e) {
        return h('div', e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학급' ? h('span.tag', '우리 반') : e.kind === '선생님만' ? h('span.tag.yel', '선생님만') : null, ' ', e.time ? h('b', e.time + ' ') : null, e.title,
          e.end ? h('span.small', ' ~ ' + UB.md(e.end)) : null, e.id ? h('button.btn.small.danger', { style: { marginLeft: '8px' }, onclick: function (ev) {
            var b = ev.currentTarget;
            sure(b, '정말 지울까요?', function () { UB.busy(b, UB.api('t.del', { tab: 'events', id: e.id })).then(function () { UB.toast('지웠습니다'); UB.stale('calendar', 't.home', 'home'); again(soft); }).catch(UB.oops); });
          } }, '지우기') : null);
      })));
    }));
  }
  function mealBox(list) {
    if (!list || !list.length) return h('p.empty', '급식 정보가 없습니다');
    return h('div', list.map(function (m) { return h('div', h('b', m.type), h('div.meal', m.dishes.join(' · '))); }));
  }

  /* ───────── 공지 ───────── */

  function noticeRow(n) {
    var who = n.target === '학생' ? n.sRead : n.target === '학부모' ? n.pRead : null;
    var stat = n.target === '전체' ? '학생 ' + n.sRead + ' · 학부모 ' + n.pRead + ' / ' + n.students : '읽음 ' + who + ' / ' + n.students;
    if (n.ack) stat += ' · 답 ' + (n.sAns + n.pAns);
    return h('li', h('a.row', { href: '#n/' + n.id }, h('div.t', h('b', n.title),
      h('span.small', UB.when(n.at), ' · ', n.target, ' · ', stat, ' '),
      n.kind === '가정통신문' ? h('span.tag.yel', '가정통신문') : null, ' ',
      n.state === '숨김' ? h('span.tag.gray', '숨김') : !n.live ? h('span.tag.yel', '예약 ' + UB.when(n.at)) : null, ' ',
      n.important ? h('span.tag' + (n.pushed ? '.green' : '.gray'), n.pushed ? '알림 보냄' : '알림 예정') : null)));
  }
  function notices(edit) {
    show('t.notices', null, function (r) {
      page(h('div.cols', noticeForm(edit), card('공지 목록', null, r.list.length ? h('ul.list', r.list.map(noticeRow)) : h('p.empty', '아직 공지가 없습니다'))));
    });
  }
  function noticeForm(n) {
    n = n || { kind: '공지', target: '전체', ack: '', important: true };
    var files = (n.fileList || []).slice();
    var kind = seg('kind', ['공지', '가정통신문'], n.kind, function () {});
    var target = seg('target', [['전체', '학생 · 학부모'], ['학생', '학생만'], ['학부모', '학부모만']], n.target, function () {});
    var ack = seg('ack', [['', '받지 않음'], ['확인', '"확인했습니다" 받기'], ['동의', '동의 · 미동의 받기']], n.ack || '', function () {});
    var title = h('input', { type: 'text', maxLength: 80, value: n.title || '' });
    var body = h('textarea', { maxLength: 6000, value: n.body || '', style: { minHeight: '160px' } });
    var imp = h('input', { type: 'checkbox', checked: n.important !== false });
    var when = h('input', { type: 'datetime-local', value: n.publishAt ? n.publishAt.replace(' ', 'T') : '' });
    var fileList = h('div.files');
    var drawFiles = function () {
      fileList.textContent = '';
      files.forEach(function (f, i) { fileList.appendChild(h('a', { href: '#', onclick: function (e) { e.preventDefault(); files.splice(i, 1); drawFiles(); } }, '📎', h('span', { style: { flex: 1 } }, f.name), h('span.small', UB.size(f.size) + ' · 빼기 ✕'))); });
    };
    drawFiles();
    var pick = h('input', { type: 'file', multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.hwp,.hwpx,.docx,.xlsx,.pptx', onchange: function () {
      var list = Array.prototype.slice.call(pick.files);
      pick.value = '';
      list.reduce(function (p, f) {
        return p.then(function () {
          if (f.size > 10 * 1048576) throw new Error(f.name + ' : 10MB 가 넘습니다');
          UB.toast(f.name + ' 올리는 중…');
          return new Promise(function (ok, no) { var rd = new FileReader(); rd.onload = function () { ok(String(rd.result).split(',')[1]); }; rd.onerror = no; rd.readAsDataURL(f); })
            .then(function (data) { return UB.api('t.upload', { name: f.name, type: f.type, data: data }); })
            .then(function (r) { files.push(r.file); drawFiles(); UB.toast('올렸습니다 : ' + f.name); });
        });
      }, Promise.resolve()).catch(UB.oops);
    } });
    var btn = h('button.btn', { type: 'submit' }, n.id ? '고친 내용 저장' : '올리기');
    var result = h('div');
    return card(n.id ? '공지 고치기' : '✏️ 새 공지', n.id ? h('a.small', { href: '#n' }, '새로 쓰기') : null, h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) return UB.toast('제목을 적어 주세요', true);
      var data = { id: n.id, kind: segValue(kind), target: segValue(target), ack: segValue(ack), title: title.value, body: body.value,
        important: imp.checked, publishAt: when.value ? when.value.replace('T', ' ') : '', files: files };
      UB.busy(btn, UB.api('t.noticeSave', { notice: data })).then(function (r) {
        UB.toast(r.push ? '올렸습니다 · 알림 ' + r.push.sent + '대' : '올렸습니다');
        UB.stale('t.notices', 't.home', 't.noticeStatus', 't.sends');
        if (r.push && r.push.failed) { result.textContent = ''; result.appendChild(pushResult(r.push)); return; }
        go('#n/' + r.notice.id);
      }).catch(UB.oops);
    } }, h('label.f', '종류'), kind, h('label.f', '누구에게'), target, h('label.f', '제목'), title, h('label.f', '내용'), body,
      h('label.f', '첨부 (PDF 를 권합니다. 한글 파일은 휴대폰에서 잘 안 열립니다)'), fileList, pick,
      h('label.f', '답 받기'), ack,
      h('label.check', imp, '휴대폰 알림 보내기'),
      h('label.f', '게시 시각 (비워 두면 바로. 정하면 그때 보이고 알림이 갑니다)'), when,
      h('div.btns', btn), result));
  }

  function pushResult(r) {
    var bad = r.results.filter(function (x) { return !x.ok; });
    return h('div.card' + (bad.length ? '.warn' : ''), h('b', '보냄 ' + r.sent + '대 · 못 보냄 ' + r.failed + '대'),
      bad.length ? h('ul', bad.map(function (x) { return h('li', x.who + ' (' + x.label + ') : ' + x.reason); })) : null,
      r.noDevice && r.noDevice.length ? h('p.small', '알림을 켜지 않은 사람 (' + r.noDevice.length + ') : ' + r.noDevice.join(', ') + ' — 문자 등으로 따로 알려 주세요.') : null);
  }

  function noticeStatus(id) {
    show('t.noticeStatus', { id: id }, function (r) {
      var n = r.notice;
      var showS = n.target !== '학부모', showP = n.target !== '학생';
      var cellOf = function (x, dev) {
        if (x) return h('td', h('span.tag' + (x.answer === '동의 안 함' ? '.red' : '.green'), x.answer), h('div.small', UB.when(x.at)));
        return h('td', h('span.tag.gray', '아직'), dev ? null : h('div.small', '알림 기기 없음'));
      };
      var table = h('div.scroll', h('table.t', h('thead', h('tr', h('th', '번호'), h('th', '이름'), showS ? h('th', '학생') : null, showP ? h('th', '학부모') : null)),
        h('tbody', r.people.map(function (p) { return h('tr', h('td', p.no), h('td', p.name), showS ? cellOf(p.s, p.sDev) : null, showP ? cellOf(p.p, p.pDev) : null); }))));
      var res = h('div');
      var remind = h('button.btn', { onclick: function () {
        UB.busy(remind, UB.api('t.remind', { id: id })).then(function (x) { UB.toast('다시 알림 ' + x.sent + '대'); UB.stale('t.sends'); res.textContent = ''; res.appendChild(pushResult(x)); }).catch(UB.oops);
      } }, '🔔 아직 ' + (n.ack ? '답 안 한' : '안 읽은') + ' 사람에게 다시 알림');
      var state = function (st, label, cls) {
        var b = h('button.btn.small' + (cls || '.gray'), { onclick: function () {
          var run = function () { UB.busy(b, UB.api('t.noticeState', { id: id, state: st })).then(function () { UB.toast(label + ' 했습니다'); UB.stale('t.notices', 't.home', 't.noticeStatus'); if (st === '지움') go('#n'); else again(soft); }).catch(UB.oops); };
          if (st === '지움') sure(b, '정말 지울까요?', run); else run();
        } }, label);
        return b;
      };
      var edit = h('button.btn.small.ghost', { onclick: function () {
        UB.api('notice', { id: id }).then(function (x) {
          var full = x.notice; full.body = r.body; full.important = n.important;
          page(h('p', h('a', { href: '#n/' + id }, '← 돌아가기')), noticeForm(full));
        }).catch(UB.oops);
      } }, '고치기');
      page(h('p', h('a', { href: '#n' }, '← 공지 목록')),
        h('div.cols', card(n.title, null, h('p.small', n.kind, ' · ', n.target, ' · ', UB.when(n.at), n.ack ? ' · ' + n.ack + ' 받기' : ''),
          h('div.notice-body', UB.para(r.body)), h('div.btns', remind, edit, state('숨김', '숨기기'), state('보임', '다시 보이기'), state('지움', '지우기', '.danger')), res),
        card('누가 ' + (n.ack ? '답했나' : '읽었나'), null, table)));
    }, { fresh: 10000 });
  }

  /* ───────── 알림 보내기 ───────── */

  function pushPage() {
    showMany([['t.students'], ['t.devices'], ['t.sends']], function (r) {
      roster = r[0].list;
      var devs = r[1].devices;
      var count = function (role, sid) { return devs.filter(function (d) { return d.r === role && d.u === sid; }).length; };
      var to = 'all';
      var who = 's';
      var pickBox = h('div', { hidden: true });
      var whoSeg = seg('who', [['s', '학생'], ['p', '학부모'], ['sp', '학생 + 학부모']], who, function (v) { who = v; });
      var checks = roster.map(function (s) {
        return h('label.check', h('input', { type: 'checkbox', value: s.sid }), stName(s), h('span.small', ' 학생 ' + count('s', s.sid) + ' · 학부모 ' + count('p', s.sid)));
      });
      pickBox.appendChild(h('div', h('label.f', '누구의 기기로'), whoSeg, h('label.f', '학생 고르기'),
        h('div.btns', h('button.btn.small.gray', { type: 'button', onclick: function () { checks.forEach(function (c) { c.querySelector('input').checked = true; }); } }, '모두 고르기'),
          h('button.btn.small.gray', { type: 'button', onclick: function () { checks.forEach(function (c) { c.querySelector('input').checked = false; }); } }, '모두 빼기')),
        h('div', { style: { columns: '220px', marginTop: '6px' } }, checks)));
      var toSeg = seg('to', [['all', '학생 · 학부모 모두'], ['students', '학생 모두'], ['parents', '학부모 모두'], ['pick', '골라서']], to, function (v) { to = v; pickBox.hidden = v !== 'pick'; });
      var text = h('textarea', { maxLength: 120, style: { minHeight: '80px' }, placeholder: '예 : 내일 체육복 챙겨 오세요.' });
      var res = h('div');
      var btn = h('button.btn', { type: 'submit' }, '보내기');
      var form = h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!text.value.trim()) return UB.toast('알림 글을 적어 주세요', true);
        var sids = checks.map(function (c) { return c.querySelector('input'); }).filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
        if (to === 'pick' && !sids.length) return UB.toast('학생을 골라 주세요', true);
        UB.busy(btn, UB.api('t.send', { to: to, sids: sids, who: who, body: text.value })).then(function (x) {
          res.textContent = ''; res.appendChild(pushResult(x)); UB.toast('보냄 ' + x.sent + '대'); UB.stale('t.sends', 't.devices');
        }).catch(UB.oops);
      } }, h('label.f', '받는 사람'), toSeg, pickBox, h('label.f', '알림 글 (120자)'), text, h('div.btns', btn), res,
        h('p.small', '공지를 올릴 때 [휴대폰 알림 보내기]를 고르면 따로 보내지 않아도 됩니다. 휴대폰이 꺼져 있었으면 켜질 때 받습니다 (7일 동안).'));
      var devList = h('div.scroll', h('table.t', h('thead', h('tr', h('th', '누구'), h('th', '기기'), h('th', '등록'), h('th', '마지막으로 받음'))),
        h('tbody', devs.map(function (d) { return h('tr', h('td', d.who), h('td', d.label, h('div.small', d.kind)), h('td', UB.when(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '))), h('td', d.last ? UB.when(new Date(d.last.at + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')) : '-')); }))));
      var log = h('ul.list', r[2].list.map(function (s) {
        return h('li', h('div.row', h('div.t', h('b', s.body), h('span.small', UB.when(s.at), ' · ', s.to, ' · 보냄 ', s.sent, ' · 못 보냄 ', s.failed), s.why ? h('div.small', s.why) : null)));
      }));
      page(h('div.cols', card('🔔 알림 보내기', null, form), h('div', card('알림 받는 기기 ' + devs.length + '대', null, devs.length ? devList : h('p.empty', '아직 없습니다')),
        card('보낸 기록', null, r[2].list.length ? log : h('p.empty', '아직 없습니다')))));
    });
  }

  /* ───────── 출결 ───────── */

  var attMonth = null;
  function attendance() {
    attMonth = attMonth || UB.today().slice(0, 7);
    var y = +attMonth.slice(0, 4), m = +attMonth.slice(5, 7);
    showMany([['t.students'], ['t.list', attBody(attMonth)]], function (r) {
      roster = r[0].list;
      var list = r[1].list;
      var form = attForm({});
      var move = function (d) { attMonth = new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); again(attendance); };
      var rows = list.map(function (a) {
        return h('tr', h('td', UB.md(a.date)), h('td', a.no + ' ' + a.name), h('td', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.reason),
          h('td', a.period, a.doc ? h('div.small', '서류 ' + a.doc) : null), h('td', a.memo),
          h('td', h('button.btn.small.ghost', { onclick: function () { form.replaceWith(form = attForm(a)); window.scrollTo(0, 0); } }, '고치기')));
      });
      page(h('div.cols', form, card(y + '년 ' + m + '월 출결', h('span', h('button.btn.small.gray', { onclick: function () { move(-1); } }, '◀'), ' ', h('button.btn.small.gray', { onclick: function () { move(1); } }, '▶')),
        list.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '날짜'), h('th', '학생'), h('th', '구분'), h('th', '교시 · 서류'), h('th', '메모 (선생님만)'), h('th', ''))), h('tbody', rows)))
          : h('p.empty', '이 달 기록이 없습니다 (모두 출석)'),
        h('p.small', '학생 · 학부모는 자기 기록만 봅니다 (메모는 선생님만).'))));
    });
  }
  function attForm(a) {
    var date = h('input', { type: 'date', value: a.date || UB.today() });
    var who = h('select', h('option', { value: '' }, '학생 고르기'), roster.map(function (s) { return h('option', { value: s.sid, selected: s.sid === a.sid }, stName(s)); }));
    var type = seg('type', ['결석', '지각', '조퇴', '결과'], a.type || '결석', function () {});
    var reason = seg('reason', ['질병', '미인정', '기타', '출석인정'], a.reason || '질병', function () {});
    var period = h('input', { type: 'text', maxLength: 20, placeholder: '예 : 1~3', value: a.period || '' });
    var doc = h('select', ['', '제출', '미제출', '필요 없음'].map(function (d) { return h('option', { value: d, selected: d === (a.doc || '') }, d || '서류 (고르기)'); }));
    var memo = h('input', { type: 'text', maxLength: 300, value: a.memo || '' });
    var btn = h('button.btn', { type: 'submit' }, a.id ? '고친 것 저장' : '적기');
    var del = a.id ? h('button.btn.danger', { type: 'button', onclick: function () {
      sure(del, '정말 지울까요?', function () { UB.busy(del, UB.api('t.del', { tab: 'attendance', id: a.id })).then(function () { UB.toast('지웠습니다'); UB.stale('t.list'); again(attendance); }).catch(UB.oops); });
    } }, '지우기') : null;
    return card(a.id ? '출결 고치기' : '출결 적기', a.id ? h('a.small', { href: '#att', onclick: function (e) { e.preventDefault(); again(attendance); } }, '새로 적기') : null, h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!who.value) return UB.toast('학생을 골라 주세요', true);
      UB.busy(btn, UB.api('t.save', { tab: 'attendance', row: { id: a.id, date: date.value, sid: who.value, type: segValue(type), reason: segValue(reason), period: period.value, doc: doc.value, memo: memo.value } }))
        .then(function () { UB.toast('적었습니다'); attMonth = date.value.slice(0, 7); UB.stale('t.list'); again(attendance); }).catch(UB.oops);
    } }, h('label.f', '날짜'), date, h('label.f', '학생'), who, h('label.f', '구분'), type, h('label.f', '사유'), reason,
      h('label.f', '교시'), period, h('label.f', '서류'), doc, h('label.f', '메모 (선생님만 봄)'), memo, h('div.btns', btn, del)));
  }

  /* ───────── 연락 ───────── */

  function contacts() {
    show('t.contacts', null, function (r) {
      dots(r.list.filter(function (c) { return !c.done; }).length, null);
      page(card('학생 · 학부모 연락', null, h('p.small', '확인을 누르면 보낸 사람에게 "확인함"으로 보입니다. 답을 적으면 알림이 갑니다.'),
        r.list.length ? h('ul.list', r.list.map(function (c) {
          var reply = h('input', { type: 'text', maxLength: 300, placeholder: '답 (선택)', value: c.reply || '' });
          var b = h('button.btn.small' + (c.done ? '.gray' : ''), { onclick: function () {
            UB.busy(b, UB.api('t.contactReply', { id: c.id, done: true, reply: reply.value })).then(function () {
              UB.toast(reply.value ? '답을 보냈습니다' : '확인했습니다');
              UB.patchSaved('t.contacts', function (d) { d.list.forEach(function (x) { if (x.id === c.id) { x.done = true; x.reply = reply.value; } }); });
              UB.stale('t.contacts', 't.home');
              again(contacts);
            }).catch(UB.oops);
          } }, c.done ? '답 고치기' : '확인');
          return h('li', h('div', { style: { padding: '10px 0' } }, h('div', h('b', c.no + '번 ' + c.name + (c.who === '학부모' ? ' 학부모' : '')), ' ', h('span.tag' + (c.kind === '결석' ? '.red' : '.yel'), c.kind), ' ', UB.md(c.date), ' ',
            h('span.tag' + (c.done ? '.green' : '.red'), c.done ? '확인함' : '새 연락')),
          UB.para(c.text), h('div.small', UB.when(c.at)), h('div', { style: { display: 'flex', gap: '8px', marginTop: '6px' } }, reply, b)));
        })) : h('p.empty', '받은 연락이 없습니다')));
    });
  }

  /* ───────── 일정 ───────── */

  var calMonth = null;
  function calendar() {
    calMonth = calMonth || UB.today().slice(0, 7);
    var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7);
    var move = function (d) { calMonth = new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); again(calendar); };
    show('calendar', monthBody(calMonth), function (r) {
      var date = h('input', { type: 'date', value: UB.today() });
      var end = h('input', { type: 'date' });
      var title = h('input', { type: 'text', maxLength: 60 });
      var body = h('input', { type: 'text', maxLength: 500 });
      var target = seg('tg', [['모두', '학생 · 학부모도 봄'], ['선생님', '선생님만']], '모두', function () {});
      var btn = h('button.btn', { type: 'submit' }, '넣기');
      page(h('div.cols', card('학급 일정 넣기', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        UB.busy(btn, UB.api('t.save', { tab: 'events', row: { date: date.value, end: end.value, title: title.value, body: body.value, target: segValue(target) } }))
          .then(function () { UB.toast('넣었습니다'); calMonth = date.value.slice(0, 7); UB.stale('calendar', 't.home'); again(calendar); }).catch(UB.oops);
      } }, h('label.f', '날짜'), date, h('label.f', '끝나는 날 (여러 날이면)'), end, h('label.f', '제목'), title, h('label.f', '내용 (선택)'), body, h('label.f', '누가 보나'), target,
        h('div.btns', btn), h('p.small', '학교 학사일정은 나이스에서 저절로 가져옵니다. 다음 날 학급 일정이 있으면 저녁 7시에 학생 · 학부모에게 알림이 갑니다 (설정에서 끌 수 있음).'))),
      card(y + '년 ' + m + '월', h('span', h('button.btn.small.gray', { onclick: function () { move(-1); } }, '◀'), ' ', h('button.btn.small.gray', { onclick: function () { move(1); } }, '▶')),
        dayList(r.events), r.neisError ? h('p.small', '나이스 : ' + r.neisError) : null)));
    });
  }

  /* ───────── 교무수첩 (노션처럼 : 한 줄로 바로 넣기 · 할 일 · 달력 · 메모) ───────── */

  var TODO_KEY = UB.keyOf('t.list', { tab: 'todos' });
  var NOTE_KEY = UB.keyOf('t.list', { tab: 'notes' });
  var nbMonth = null;    // 달력 : 보고 있는 달
  var nbDay = null;      // 달력 : 고른 날 (빠른 추가에 날짜를 안 적으면 이 날로)
  var nbFind = '';       // 할 일 · 메모 찾기
  var nbParts = null;    // 지금 그려 둔 교무수첩 { quick, seg, body }
  var newNote = null;    // 빠른 추가에서 만든 새 메모 { title, tag }
  var leaveHook = null;  // 메모를 쓰다가 다른 화면으로 가면 바로 저장

  function nowStamp() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' '); }
  function timeWord(t) {
    if (!t) return '';
    var hr = +t.slice(0, 2), mi = +t.slice(3, 5);
    return (hr < 12 ? '오전 ' : '오후 ') + (hr % 12 || 12) + '시' + (mi ? ' ' + mi + '분' : '');
  }
  function sortEvents(list) {
    list.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if ((a.kind === '학교') !== (b.kind === '학교')) return a.kind === '학교' ? -1 : 1;
      return (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0;
    });
    return list;
  }
  function ensureSaved(key) { if (!UB.saved(key)) { UB.save(key, { list: [] }); UB.stale(key); } }

  /** 빠른 추가 : "내일 3시 학부모 상담 #상담" 처럼 한 줄로 치면 날짜 · 시각 · 분류를 알아서 나눈다 */
  function quickBar(opt) {
    opt = opt || {};
    var kind = '';     // '' 이면 저절로 : 시각이 있으면 일정, 없으면 할 일
    var mine = true;   // 일정 : 선생님만 보기
    var input = h('input.qinput', { type: 'text', maxLength: 200, enterKeyHint: 'done', autocomplete: 'off',
      placeholder: '예 : 내일 3시 학부모 상담' });
    var pills = h('div.qpills');
    var chips = h('div.qchips');
    var now = function () {
      var q = UB.quick(input.value, UB.today());
      if (!q.date && opt.day && opt.day()) q.date = opt.day();
      return q;
    };
    var kindOf = function (q) { return kind || (q.time ? 'event' : 'todo'); };
    var draw = function () {
      var q = now();
      var k = kindOf(q);
      var has = !!input.value.trim();
      pills.textContent = '';
      [['todo', '☑️ 할 일'], ['event', '📅 일정'], ['note', '📝 메모']].forEach(function (x) {
        pills.appendChild(h('button.qpill' + (k === x[0] ? '.on' : ''), { type: 'button', onclick: function () { kind = x[0]; draw(); input.focus(); } }, x[1]));
      });
      if (k === 'event') pills.appendChild(h('button.qpill.lock', { type: 'button', onclick: function () { mine = !mine; draw(); } }, mine ? '🔒 나만 보기' : '👥 학생 · 학부모도 봄'));
      chips.textContent = '';
      if (k === 'note') { if (has) chips.appendChild(h('span.chip', '📝 새 메모를 열어 이어 씁니다')); return; }
      if (q.date) chips.appendChild(h('span.chip', '📆 ' + UB.md(q.date) + (q.end ? ' ~ ' + UB.md(q.end) : '')));
      else if (k === 'event' && has) chips.appendChild(h('span.chip.bad', '날짜도 적어 주세요 (내일 · 12/24 · 금요일)'));
      if (q.time) chips.appendChild(h('span.chip' + (k === 'event' ? '' : '.gray'), '🕒 ' + timeWord(q.time) + (k === 'event' ? '' : ' (일정에만 적힘)')));
      if (q.tag) chips.appendChild(h('span.chip', '# ' + q.tag));
      if (q.important && k === 'todo') chips.appendChild(h('span.chip', '⭐ 중요'));
      if (!has) chips.appendChild(h('span.small', '날짜(내일 · 금요일 · 12/24) · 시각(3시 · 15:30) · #분류 · ! 중요 를 같이 적으면 알아서 나눕니다'));
    };
    input.addEventListener('input', draw);
    var btn = h('button.btn', { type: 'submit' }, '넣기');
    var form = h('form.quick', { 'data-free': opt.free ? '1' : null, onsubmit: function (e) {
      e.preventDefault();
      var text = input.value;
      var q = now();
      var k = kindOf(q);
      if (k !== 'note' && !q.title) return UB.toast('무엇을 할지 적어 주세요', true);
      if (k === 'event' && !q.date) return UB.toast('일정은 날짜가 있어야 합니다', true);
      input.value = ''; kind = ''; draw();
      var back = function (err) { if (!input.value) input.value = text; draw(); UB.oops(err); };
      if (k === 'todo') addTodo({ title: q.title, due: q.date, tag: q.tag, important: q.important }).catch(back);
      else if (k === 'event') addEvent({ date: q.date, end: q.end, time: q.time, title: q.title, target: mine ? '선생님' : '모두' }).catch(back);
      else {
        newNote = { title: text.replace(/(^|\s)#[^\s#]+/, ' ').trim(), tag: q.tag };
        location.hash = '#todos/note/new';
      }
    } }, h('div.qrow', input, btn), pills, chips);
    form.redraw = draw;
    draw();
    return form;
  }

  /* 할 일 · 일정 넣고 고치기 : 화면에 먼저 보이고, 서버에는 뒤에서 보낸다 (안 되면 되돌린다) */

  function addTodo(row) {
    ensureSaved(TODO_KEY);
    var tmp = Object.assign({ id: 'tmp' + Date.now(), memo: '', done: false, doneAt: '', created: nowStamp() }, row);
    UB.patchSaved(TODO_KEY, function (d) { d.list.unshift(tmp); });
    redrawNotebook();
    return UB.api('t.save', { tab: 'todos', row: row }).then(function (r) {
      UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.map(function (t) { return t.id === tmp.id ? r.row : t; }); });
      UB.stale('t.home');
      redrawNotebook();
      UB.toast('할 일을 넣었습니다' + (row.due ? ' · ' + UB.md(row.due) : ''));
    }, function (e) {
      UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.filter(function (t) { return t.id !== tmp.id; }); });
      redrawNotebook();
      throw e;
    });
  }
  function saveTodo(t, patch) {
    var next = Object.assign({}, t, patch);
    if ('done' in patch) next.doneAt = patch.done ? nowStamp() : '';
    UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.map(function (x) { return x.id === t.id ? next : x; }); });
    redrawNotebook();
    var send = Object.assign({}, next);
    if ('done' in patch) send.doneAt = '';   // 끝낸 시각은 서버가 적는다
    return UB.api('t.save', { tab: 'todos', row: send }).then(function (r) {
      UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.map(function (x) { return x.id === t.id ? r.row : x; }); });
      UB.stale('t.home');
    }, function (e) {
      UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.map(function (x) { return x.id === t.id ? t : x; }); });
      redrawNotebook();
      UB.oops(e);
    });
  }
  function delTodo(t) {
    UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.filter(function (x) { return x.id !== t.id; }); });
    redrawNotebook();
    UB.toast('지웠습니다');
    return UB.api('t.del', { tab: 'todos', id: t.id }).then(function () { UB.stale('t.home'); }, function (e) {
      UB.patchSaved(TODO_KEY, function (d) { d.list.unshift(t); });
      redrawNotebook();
      UB.oops(e);
    });
  }
  /** 일정 : 이번 주 (홈) · 그 달 달력에 바로 넣어 보인다 */
  function placeEvent(ev, fn) {
    var today = UB.today();
    UB.patchSaved('t.home', function (d) { if (d.week && ev.date >= today && ev.date <= UB.addDays(today, 6)) sortEvents(fn(d.week)); });
    UB.patchSaved(UB.keyOf('calendar', monthBody(ev.date.slice(0, 7))), function (d) { sortEvents(fn(d.events)); });
  }
  function addEvent(row) {
    var mark = 'e' + Date.now();
    var ev = { id: '', date: row.date, end: row.end || '', time: row.time || '', title: row.title, body: '', kind: row.target === '선생님' ? '선생님만' : '학급', tmp: mark };
    placeEvent(ev, function (l) { l.push(ev); return l; });
    redrawNotebook();
    return UB.api('t.save', { tab: 'events', row: row }).then(function (r) {
      placeEvent(ev, function (l) { l.forEach(function (x) { if (x.tmp === mark) { x.id = r.row.id; delete x.tmp; } }); return l; });
      UB.stale('calendar', 't.home', 'home');
      redrawNotebook();
      UB.toast('일정을 넣었습니다 · ' + UB.md(row.date) + (row.time ? ' ' + timeWord(row.time) : '') + (row.target === '선생님' ? ' (나만 보기)' : ''));
    }, function (e) {
      placeEvent(ev, function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].tmp === mark) l.splice(i, 1); return l; });
      redrawNotebook();
      throw e;
    });
  }
  function delEvent(e) {
    placeEvent(e, function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].id === e.id) l.splice(i, 1); return l; });
    redrawNotebook();
    UB.toast('지웠습니다');
    return UB.api('t.del', { tab: 'events', id: e.id }).then(function () { UB.stale('calendar', 't.home', 'home'); }, function (err) {
      placeEvent(e, function (l) { l.push(e); return l; });
      redrawNotebook();
      UB.oops(err);
    });
  }

  /* 화면 */

  function nbCalls(sub) {
    if (sub === 'cal') { nbMonth = nbMonth || UB.today().slice(0, 7); return [['calendar', monthBody(nbMonth)], ['t.list', { tab: 'todos' }]]; }
    if (sub === 'notes') return [['t.list', { tab: 'notes' }]];
    return [['t.list', { tab: 'todos' }], ['t.home']];
  }
  function nbSub() { var p = (location.hash || '').slice(1).split('/'); return p[0] === 'todos' ? p[1] || '' : null; }

  function todos() {
    var parts = location.hash.slice(1).split('/');
    var sub = parts[1] || '';
    if (sub === 'note') return noteEditor(decodeURIComponent(parts.slice(2).join('/')));
    if (sub !== 'cal') nbDay = null;
    showMany(nbCalls(sub), function (r) { drawNotebook(sub, r); });
  }
  /** 바꾼 것을 저장해 둔 내용으로 바로 다시 그린다 (서버를 기다리지 않음). 교무수첩 밖(홈)에서는 다시 그리지 않는다 */
  function redrawNotebook() {
    if (hmParts && main.contains(hmParts.cal)) return homeCal();
    var sub = nbSub();
    if (sub === null || sub === 'note') return;
    var saved = nbCalls(sub).map(function (c) { return UB.saved(UB.keyOf(c[0], c[1])); });
    if (saved.every(Boolean)) drawNotebook(sub, saved.map(function (s) { return s.data; }));
  }
  function drawNotebook(sub, r) {
    var seg = h('div.nbseg', [['', '☑️ 할 일'], ['cal', '📅 달력'], ['notes', '📝 메모']].map(function (x) {
      return h('a' + (sub === x[0] ? '.on' : ''), { href: '#todos' + (x[0] ? '/' + x[0] : '') }, x[1]);
    }));
    var body = sub === 'cal' ? calView(r[0], r[1]) : sub === 'notes' ? notesView(r[0]) : agendaView(r[0], r[1]);
    // 빠른 추가 칸은 그대로 두고 아래만 바꾼다 (치던 글 · 자판이 그대로 있게)
    if (nbParts && main.dataset.view === 'nb' && main.contains(nbParts.quick)) {
      UB.cleared();
      nbParts.seg.replaceWith(seg);
      nbParts.body.replaceWith(body);
      nbParts.seg = seg; nbParts.body = body;
      nbParts.quick.redraw();
      return;
    }
    var quick = quickBar({ free: true, day: function () { return nbSub() === 'cal' ? nbDay : null; } });
    page(h('div.card.nbquick', quick), seg, body);
    main.dataset.view = 'nb';
    nbParts = { quick: quick, seg: seg, body: body };
  }

  function findBox(onChange) {
    return h('div.find', { 'data-free': '1' }, h('input', { type: 'search', placeholder: '🔍 찾기', value: nbFind, oninput: function (e) { nbFind = e.target.value; onChange(); } }));
  }
  function hit(t) {
    var f = nbFind.trim().toLowerCase();
    return !f || [t.title, t.tag, t.memo, t.body].join(' ').toLowerCase().indexOf(f) >= 0;
  }

  function todoRow(t) {
    var today = UB.today();
    var tmp = /^tmp/.test(t.id);
    var box = h('input.todo-box', { type: 'checkbox', checked: t.done, disabled: tmp, 'aria-label': '끝냄', onchange: function () { saveTodo(t, { done: box.checked }); } });
    var editor = h('div.todo-edit', { hidden: true });
    var late = !t.done && t.due && t.due < today;
    var meta = [t.due ? (late ? h('span.late', UB.md(t.due) + ' 지남') : UB.md(t.due)) : null, t.tag ? '#' + t.tag : null, t.memo ? '📝 메모' : null, tmp ? '저장 중…' : null]
      .filter(Boolean).reduce(function (a, x) { if (a.length) a.push(' · '); a.push(x); return a; }, []);
    return h('li.todo' + (t.done ? '.done' : ''), h('div.row',
      box,
      h('div.t', { style: { cursor: tmp ? 'default' : 'pointer' }, onclick: function () {
        if (tmp) return;
        if (!editor.childNodes.length) editor.appendChild(todoEditor(t, function () { editor.hidden = true; }));
        editor.hidden = !editor.hidden;
      } }, h('b', t.important ? '⭐ ' : '', t.title), meta.length ? h('span.small', meta) : null)),
    editor);
  }
  function todoEditor(t, close) {
    var title = h('input', { type: 'text', maxLength: 100, value: t.title });
    var due = h('input', { type: 'date', value: t.due || '' });
    var tag = h('input', { type: 'text', maxLength: 20, value: t.tag || '', placeholder: '분류' });
    var imp = h('input', { type: 'checkbox', checked: t.important });
    var memo = h('textarea', { maxLength: 2000, placeholder: '메모', value: t.memo || '' });
    var del = h('button.btn.small.danger', { type: 'button', onclick: function () { sure(del, '정말 지울까요?', function () { delTodo(t); }); } }, '지우기');
    return h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) return UB.toast('할 일을 적어 주세요', true);
      close();
      saveTodo(t, { title: title.value.trim(), due: due.value, tag: tag.value.replace(/^#/, '').trim(), important: imp.checked, memo: memo.value });
    } }, title, h('div.two', due, tag), h('label.check', imp, '⭐ 중요'), memo,
      h('div.btns', h('button.btn.small', { type: 'submit' }, '저장'), h('button.btn.small.gray', { type: 'button', onclick: close }, '닫기'), del));
  }
  function eventRow(e) {
    var kindTag = e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학교' ? h('span.tag.gray', '학교') : e.kind === '학급' ? h('span.tag', '우리 반') : h('span.tag.yel', '나만');
    var del = e.id ? h('button.btn.small.gray', { type: 'button', 'aria-label': '일정 지우기', onclick: function () { sure(del, '지울까요?', function () { delEvent(e); }); } }, '✕') : null;
    return h('li.ev', h('div.row', h('span.when', e.time ? timeWord(e.time) : '하루'),
      h('div.t', h('b', e.title), h('span.small', kindTag, e.end ? ' ~ ' + UB.md(e.end) : '', e.tmp ? ' 저장 중…' : '')), del));
  }

  /** 할 일 : 지난 일 · 오늘 · 내일 · 이번 주 · 다음에 · 날짜 없음 (오늘 · 이번 주 일정도 같이) */
  function agendaView(td, home) {
    var box = h('div.nbbody');
    var listBox = h('div');
    var draw = function () {
      var today = UB.today(), tmr = UB.addDays(today, 1), wk = UB.addDays(today, 6);
      var list = td.list.filter(hit);
      var open = list.filter(function (t) { return !t.done; });
      var done = list.filter(function (t) { return t.done; }).sort(function (a, b) { return (a.doneAt || '') < (b.doneAt || '') ? 1 : -1; });
      var evs = nbFind.trim() ? [] : (home.week || []).filter(function (e) { return (e.end || e.date) >= today && e.date <= wk; });
      var groups = [
        ['지난 일', function (t) { return t.due && t.due < today; }, null, '.late'],
        ['오늘 · ' + UB.md(today), function (t) { return t.due === today; }, function (e) { return e.date <= today; }],
        ['내일 · ' + UB.md(tmr), function (t) { return t.due === tmr; }, function (e) { return e.date === tmr; }],
        ['이번 주', function (t) { return t.due > tmr && t.due <= wk; }, function (e) { return e.date > tmr; }],
        ['다음에', function (t) { return t.due > wk; }],
        ['날짜 없음', function (t) { return !t.due; }],
      ];
      listBox.textContent = '';
      var any = false;
      groups.forEach(function (g) {
        var ts = open.filter(g[1]).sort(function (a, b) {
          if ((a.due || '') !== (b.due || '')) return (a.due || '') < (b.due || '') ? -1 : 1;
          return a.important === b.important ? 0 : a.important ? -1 : 1;
        });
        var es = g[2] ? evs.filter(g[2]) : [];
        if (!ts.length && !es.length) return;
        any = true;
        var items = [];
        if (g[0] === '이번 주') {
          var days = {};
          es.forEach(function (e) { (days[e.date] = days[e.date] || { e: [], t: [] }).e.push(e); });
          ts.forEach(function (t) { (days[t.due] = days[t.due] || { e: [], t: [] }).t.push(t); });
          Object.keys(days).sort().forEach(function (d) {
            items.push(h('li.dayhead', UB.md(d)));
            days[d].e.forEach(function (e) { items.push(eventRow(e)); });
            days[d].t.forEach(function (t) { items.push(todoRow(t)); });
          });
        } else {
          es.forEach(function (e) { items.push(eventRow(e)); });
          ts.forEach(function (t) { items.push(todoRow(t)); });
        }
        var count = [ts.length ? '할 일 ' + ts.length : '', es.length ? '일정 ' + es.length : ''].filter(Boolean).join(' · ');
        listBox.appendChild(h('div.card.grp' + (g[3] || ''), h('div.head', h('h3', g[0]), h('span.small', count)), h('ul.list', items)));
      });
      if (done.length) listBox.appendChild(h('details.card.grp.donebox', h('summary', '✓ 끝낸 일 ' + done.length + '개'), h('ul.list', done.slice(0, 50).map(todoRow))));
      if (!any && !done.length) listBox.appendChild(h('div.card', h('p.empty', nbFind ? '찾는 것이 없습니다' : '할 일이 없습니다. 위 칸에 한 줄로 적어 보세요.')));
    };
    box.appendChild(findBox(draw));
    box.appendChild(listBox);
    box.appendChild(h('p.small', '마감이 오늘인 할 일과 오늘 일정은 아침 7시 30분에 알림이 옵니다. 줄을 누르면 고치거나 메모를 적을 수 있습니다.'));
    draw();
    return box;
  }

  /** 달력 : 한 달 칸에 일정 · 할 일. 날을 누르면 그날 것이 아래에 */
  function addMonth(ym, n) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7); }
  /** 한 달 달력 칸 (교무수첩 · 홈이 함께 씀). ctx = { ym, day(고른 날), pick(날) } → { grid, byDay } */
  function monthGrid(cal, td, ctx) {
    var ym = ctx.ym;
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var today = UB.today();
    var first = ym + '-01';
    var last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    var byDay = {};
    var put = function (d, item) { (byDay[d] = byDay[d] || []).push(item); };
    cal.events.forEach(function (e) {
      var end = e.end && e.end > e.date ? e.end : e.date;
      for (var d = e.date, i = 0; d <= end && i < 62; i++, d = UB.addDays(d, 1)) if (d >= first && d <= last) put(d, { e: e });
    });
    td.list.forEach(function (t) { if (t.due && t.due >= first && t.due <= last) put(t.due, { t: t }); });
    var grid = h('div.cal7', '일월화수목금토'.split('').map(function (w, i) { return h('div.w' + (i === 0 ? '.sun' : i === 6 ? '.sat' : ''), w); }));
    var lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    for (var i = 0; i < lead; i++) grid.appendChild(h('div.cell.empty'));
    var dayCell = function (day) {
      var items = byDay[day] || [];
      var dw = new Date(Date.UTC(y, m - 1, +day.slice(8, 10))).getUTCDay();
      var off = items.some(function (x) { return x.e && x.e.off; });
      return h('button.cell' + (day === today ? '.today' : '') + (day === ctx.day ? '.sel' : '') + (dw === 0 || off ? '.sun' : dw === 6 ? '.sat' : ''), {
        type: 'button', 'aria-label': UB.dayLabel(day) + (items.length ? ' · ' + items.length + '개' : ''), onclick: function () { ctx.pick(day); },
      }, h('span.n', +day.slice(8, 10)), items.slice(0, 3).map(function (x) {
        if (x.e) return h('span.it.' + (x.e.kind === '학교' ? 'sch' : x.e.kind === '학급' ? 'cls' : 'me'), (x.e.time ? x.e.time.replace(/^0/, '') + ' ' : '') + x.e.title);
        return h('span.it.td' + (x.t.done ? '.done' : ''), x.t.title);
      }), items.length > 3 ? h('span.more', '+' + (items.length - 3)) : null);
    };
    for (var d = first; d <= last; d = UB.addDays(d, 1)) grid.appendChild(dayCell(d));
    return { grid: grid, byDay: byDay };
  }
  function calTitle(ym, move, toToday) {
    return h('div.head.calhead', h('button.btn.small.gray', { type: 'button', 'aria-label': '지난달', onclick: function () { move(-1); } }, '◀'),
      h('h2', { style: { textAlign: 'center', flex: 1, margin: 0 } }, +ym.slice(0, 4) + '년 ' + +ym.slice(5, 7) + '월'),
      ym !== UB.today().slice(0, 7) ? h('button.btn.small.gray', { type: 'button', onclick: toToday }, '오늘') : null,
      h('button.btn.small.gray', { type: 'button', 'aria-label': '다음 달', onclick: function () { move(1); } }, '▶'));
  }
  function legend(text) { return h('p.small.legend', h('span.it.me', '나만'), h('span.it.cls', '우리 반'), h('span.it.sch', '학교'), h('span.it.td', '할 일'), text ? ' ' + text : null); }
  function itemsOf(byDay, day) {
    var items = byDay[day] || [];
    return { es: items.filter(function (x) { return x.e; }).map(function (x) { return x.e; }), ts: items.filter(function (x) { return x.t; }).map(function (x) { return x.t; }) };
  }
  function calView(cal, td) {
    var box = h('div.nbbody');
    var ym = nbMonth;
    var g = monthGrid(cal, td, { ym: ym, day: nbDay, pick: function (day) { nbDay = nbDay === day ? null : day; redrawNotebook(); } });
    box.appendChild(h('div.card', calTitle(ym, function (n) { nbMonth = addMonth(ym, n); nbDay = null; again(todos); },
      function () { nbMonth = UB.today().slice(0, 7); nbDay = UB.today(); again(todos); }), g.grid,
      legend('날을 누르면 그날 것이 아래에 보이고, 위 칸에 날짜 없이 적으면 그날로 들어갑니다.'),
      cal.neisError ? h('p.small', '나이스 : ' + cal.neisError) : null));
    if (nbDay && nbDay.slice(0, 7) === ym) {
      var it = itemsOf(g.byDay, nbDay);
      box.appendChild(h('div.card.grp', h('div.head', h('h3', UB.md(nbDay)), h('a.small', { href: '#', onclick: function (e) { e.preventDefault(); nbDay = null; redrawNotebook(); } }, '닫기')),
        it.es.length || it.ts.length ? h('ul.list', it.es.map(eventRow), it.ts.map(todoRow)) : h('p.empty', '이날은 비어 있습니다. 위 칸에 적으면 이날로 들어갑니다.')));
    }
    return box;
  }

  /** 메모 : 고정한 것 먼저, 최근에 고친 것 순 */
  function notesView(nd) {
    var box = h('div.nbbody');
    var listBox = h('div.notes');
    var draw = function () {
      var list = nd.list.filter(hit);
      listBox.textContent = '';
      if (!list.length) listBox.appendChild(h('div.card', h('p.empty', nbFind ? '찾는 메모가 없습니다' : '메모가 없습니다. [새 메모]를 누르거나, 위 칸에 적고 📝 메모를 골라 보세요.')));
      list.forEach(function (n) {
        var first = String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 90);
        listBox.appendChild(h('a.card.note-card', { href: '#todos/note/' + encodeURIComponent(n.id) },
          h('b', n.pinned ? '📌 ' : '', n.title || '제목 없음'), first ? h('p.small', first) : null,
          h('span.small', n.tag ? h('span.tag', '#' + n.tag) : null, ' ', UB.when(n.updated))));
      });
    };
    box.appendChild(h('div.nbtools', findBox(draw), h('button.btn', { type: 'button', onclick: function () { newNote = { title: '', tag: '' }; location.hash = '#todos/note/new'; } }, '＋ 새 메모')));
    box.appendChild(listBox);
    draw();
    return box;
  }

  /** 메모 쓰기 : 치는 대로 저절로 저장 (잠깐 멈추면 저장, 다른 화면으로 가도 저장) */
  function noteEditor(id, tried) {
    if (main.dataset.note === id) return;   // 이미 쓰는 중 (다시 그리면 치던 것이 사라진다)
    var gen = UB.gen;
    var n = null;
    if (id === 'new') n = Object.assign({ id: '', title: '', body: '', tag: '', pinned: false }, newNote || {});
    else { var s = UB.saved(NOTE_KEY); n = s && s.data.list.filter(function (x) { return x.id === id; })[0]; }
    newNote = null;
    if (!n) {
      if (tried) return page(h('p', h('a', { href: '#todos/notes' }, '← 메모 목록')), card(null, null, h('p.empty', '없는 메모입니다 (지웠을 수 있습니다).')));
      loading();
      return UB.api('t.list', { tab: 'notes' }).then(function (r) { UB.save(NOTE_KEY, r); if (gen === UB.gen) noteEditor(id, true); }).catch(failed);
    }
    var note = Object.assign({}, n);
    var title = h('input.note-title', { type: 'text', maxLength: 100, placeholder: '제목', value: note.title === '제목 없음' ? '' : note.title });
    var tag = h('input.note-tag', { type: 'text', maxLength: 20, placeholder: '# 분류 (선택)', value: note.tag || '' });
    var body = h('textarea.note-body', { maxLength: 20000, placeholder: '여기에 적습니다. 치는 대로 저장됩니다.', value: note.body || '' });
    var state = h('span.saved', note.id ? '저장됨 ✓' : '');
    var timer = null, saving = false, more = false;
    var grow = function () { body.style.height = 'auto'; body.style.height = Math.max(body.scrollHeight + 4, 280) + 'px'; };
    var flush = function () {
      clearTimeout(timer); timer = null;
      if (saving) { more = true; return; }
      if (!note.id && !title.value.trim() && !body.value.trim()) { state.textContent = ''; return; }   // 빈 새 메모는 만들지 않는다
      saving = true;
      state.textContent = '저장 중…'; state.className = 'saved';
      var row = { id: note.id || undefined, title: title.value.trim() || '제목 없음', body: body.value, tag: tag.value.replace(/^#/, '').trim(), pinned: note.pinned };
      UB.api('t.save', { tab: 'notes', row: row }).then(function (r) {
        var wasNew = !note.id;
        note.id = r.row.id;
        note.created = r.row.created;
        ensureSaved(NOTE_KEY);
        UB.patchSaved(NOTE_KEY, function (d) {
          d.list = d.list.filter(function (x) { return x.id !== r.row.id; });
          d.list.unshift(r.row);
          d.list.sort(function (a, b) { return a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.updated < b.updated ? 1 : -1; });
        });
        if (wasNew && main.dataset.note === 'new') {
          main.dataset.note = note.id;
          if (location.hash === '#todos/note/new') history.replaceState(null, '', '#todos/note/' + encodeURIComponent(note.id));
        }
        state.textContent = '저장됨 ✓ ' + nowStamp().slice(11, 16);
      }, function (e) {
        state.textContent = '저장 못 함 · 눌러서 다시';
        state.className = 'saved bad';
        state.onclick = function () { state.onclick = null; flush(); };
        if (!e.login) UB.toast('메모를 저장하지 못했습니다 : ' + e.message, true);
      }).then(function () {
        saving = false;
        if (more) { more = false; flush(); }
      });
    };
    var later = function (ms) {
      state.textContent = '고치는 중…'; state.className = 'saved';
      clearTimeout(timer);
      timer = setTimeout(flush, ms === undefined ? 1200 : ms);
    };
    [title, body, tag].forEach(function (el) { el.addEventListener('input', function () { later(); }); });
    body.addEventListener('input', grow);
    leaveHook = function () { if (timer) flush(); };
    var pin = h('button.btn.small.gray', { type: 'button', onclick: function () { note.pinned = !note.pinned; pin.textContent = note.pinned ? '📌 고정함' : '📌 고정'; later(0); } }, note.pinned ? '📌 고정함' : '📌 고정');
    var del = h('button.btn.small.danger', { type: 'button', onclick: function () {
      sure(del, '정말 지울까요?', function () {
        clearTimeout(timer); timer = null; leaveHook = null;
        if (note.id) {
          var gone = note.id;
          UB.patchSaved(NOTE_KEY, function (d) { d.list = d.list.filter(function (x) { return x.id !== gone; }); });
          UB.api('t.del', { tab: 'notes', id: gone }).then(function () { UB.toast('메모를 지웠습니다'); }, function (e) { UB.stale(NOTE_KEY); UB.oops(e); });
        }
        location.hash = '#todos/notes';
      });
    } }, '지우기');
    page(h('div.note-top', h('a', { href: '#todos/notes' }, '← 메모 목록'), state, pin, del),
      h('div.card.note', title, tag, body, note.updated ? h('p.small', '만든 날 ' + UB.when(note.created) + ' · 고친 날 ' + UB.when(note.updated)) : null));
    main.dataset.note = id;
    grow();
    if (!note.title) title.focus(); else if (id === 'new') body.focus();
    if (id === 'new' && note.title) flush();   // 빠른 추가에서 온 새 메모는 바로 만든다
  }
  window.addEventListener('pagehide', function () { if (leaveHook) leaveHook(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && leaveHook) leaveHook(); });

  /* ───────── 게시판 ───────── */

  function board(name) {
    var bkey = UB.keyOf('t.board', { board: name });
    var redo = function () { UB.stale(bkey, 't.home'); again(soft); };
    show('t.board', { board: name }, function (r) {
      var s = seg('bd', ['건의함', '자유게시판'], name, function (v) { go('#board/' + v); });
      if (name === '건의함') dots(null, r.list.filter(function (p) { return p.state === '보임' && !p.answer; }).length);
      var items = r.list.map(function (p) {
        var foot;
        if (name === '건의함') {
          var ans = h('textarea', { maxLength: 1000, value: p.answer || '', placeholder: '답 (적으면 그 학생에게 알림)', style: { minHeight: '70px' } });
          var b = h('button.btn.small', { onclick: function () { UB.busy(b, UB.api('t.postAnswer', { id: p.id, answer: ans.value })).then(function () {
            UB.toast('답을 달았습니다');
            UB.patchSaved(bkey, function (d) { d.list.forEach(function (x) { if (x.id === p.id) x.answer = ans.value; }); });
            redo();
          }).catch(UB.oops); } }, p.answer ? '답 고치기' : '답 달기');
          foot = h('div', ans, h('div.btns', b));
        } else {
          var t = h('button.btn.small.gray', { onclick: function () { UB.busy(t, UB.api('t.postState', { id: p.id, state: p.state === '보임' ? '숨김' : '보임' })).then(redo).catch(UB.oops); } },
            p.state === '보임' ? '숨기기' : '다시 보이기');
          var cm = h('div', { hidden: true });
          var more = h('button.btn.small.ghost', { onclick: function () {
            cm.hidden = !cm.hidden;
            if (cm.hidden || cm.childNodes.length) return;
            UB.api('post', { id: p.id }).then(function (x) {
              cm.appendChild(x.post.comments.length ? h('ul.list', x.post.comments.map(function (c) {
                var cb = h('button.btn.small.gray', { onclick: function () { UB.api('t.commentState', { id: c.id, state: c.state === '보임' ? '숨김' : '보임' }).then(redo).catch(UB.oops); } }, c.state === '보임' ? '숨기기' : '보이기');
                return h('li', h('div.row', h('div.t', h('b', c.name, ' ', c.state !== '보임' ? h('span.tag.gray', '숨김') : null), UB.para(c.body)), cb));
              })) : h('p.small', '댓글이 없습니다'));
            }).catch(UB.oops);
          } }, '댓글 ' + (p.comments || 0));
          foot = h('div', h('div.btns', t, more), cm);
        }
        return h('div.card', h('div.head', h('h3', p.title), p.state !== '보임' ? h('span.tag.gray', p.state) : null, name === '건의함' ? h('span.tag' + (p.answer ? '.green' : '.red'), p.answer ? '답함' : '새 글') : null),
          h('p.small', p.name, ' · ', UB.when(p.at)), UB.para(p.body), foot);
      });
      page(card(null, null, s, r.on ? h('p.small', name === '건의함' ? '실명 · 쓴 학생과 선생님만 봅니다.' : '학생끼리 실명으로 봅니다. 숨긴 글은 학생에게 안 보입니다.')
        : h('p.err', '설정에서 꺼져 있어 학생에게 안 보입니다.')), items.length ? h('div.cols', items) : card(null, null, h('p.empty', '글이 없습니다')));
    });
  }

  /* ───────── 자리 ───────── */

  function seats() {
    show('seats', null, function (r) {
      var cur = r.seats;
      var res = h('div');
      var mix = h('button.btn', { onclick: function () { UB.busy(mix, UB.api('t.seatsShuffle')).then(function (x) { drawShuffle(res, x); }).catch(UB.oops); } }, '🔀 섞어 보기');
      page(h('div.cols', card('지금 자리', null, cur ? UB.seatView(cur) : h('p.empty', '아직 정하지 않았습니다'), cur && cur.at ? h('p.small', UB.when(cur.at) + ' 에 정함') : null,
        h('div.btns', mix), h('p.small', '교실 모양(자리 크기 · 짝 · 빈칸)과 지킬 것(고정 · 앞쪽 · 떨어뜨리기)은 ', h('a', { href: '#settings' }, '설정'), '에서 정합니다. 섞어 보기는 몇 번을 눌러도 저장하지 않습니다.')), res));
    });
  }
  function drawShuffle(box, x) {
    var grid = x.grid.map(function (row) { return row.slice(); });
    var picked = null;
    var notify = h('input', { type: 'checkbox', checked: true });
    var view = h('div');
    var names = {};
    x.named.forEach(function (row) { row.forEach(function (c) { if (c && c.no) names[c.no] = c.name; }); });
    var redraw = function () {
      view.textContent = '';
      view.appendChild(UB.seatView({ grid: grid.map(function (row) { return row.map(function (v) { return typeof v === 'number' ? { no: v, name: names[v] } : v; }); }), rows: x.rows, cols: x.cols, pair: x.pair }, {
        onPick: function (r, c, cell) {
          if (!picked) { picked = [r, c]; cell.classList.add('pick'); return; }
          var t = grid[r][c]; grid[r][c] = grid[picked[0]][picked[1]]; grid[picked[0]][picked[1]] = t;
          picked = null; redraw();
        },
      }));
    };
    redraw();
    var apply = h('button.btn', { onclick: function () {
      UB.busy(apply, UB.api('t.seatsApply', { grid: grid, notify: notify.checked })).then(function (r) { UB.toast('자리를 정했습니다' + (r.push ? ' · 알림 ' + r.push.sent + '대' : '')); UB.stale('seats'); again(seats); }).catch(UB.oops);
    } }, '✓ 이대로 정하기');
    box.textContent = '';
    box.appendChild(card('섞은 자리 (아직 저장 안 함)', null, view, h('p.small', '두 자리를 차례로 누르면 서로 바뀝니다.'),
      x.problems.length ? h('div.card.warn', h('b', '못 지킨 것'), h('ul', x.problems.map(function (p) { return h('li', p); }))) : h('p', '✓ 지킬 것을 모두 지켰습니다'),
      x.warnings.length ? h('div.card.tip', h('b', '설정 확인'), h('ul', x.warnings.map(function (p) { return h('li', p); }))) : null,
      h('label.check', notify, '학생에게 알림 보내기'), h('div.btns', apply)));
  }

  /* ───────── 학생 ───────── */

  function students() {
    show('t.students', null, function (r) {
      roster = r.list;
      var paste = h('textarea', { placeholder: '1\t김하나\t20301\n2\t이두리\t20302', style: { minHeight: '120px' } });
      var pb = h('button.btn', { type: 'submit' }, '명단 넣기');
      var copy = function (text) {
        return function (e) {
          var b = e.currentTarget;
          (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { UB.toast('복사했습니다. 카카오톡 등으로 그 학부모께만 보내세요.'); },
            function () { b.replaceWith(h('input', { type: 'text', readOnly: true, value: text, onfocus: function (ev) { ev.target.select(); } })); });
        };
      };
      var rows = r.list.map(function (s) {
        var reset = h('button.btn.small.gray', { onclick: function () {
          sure(reset, '1234 로 되돌릴까요?', function () { UB.busy(reset, UB.api('t.resetPw', { sid: s.sid })).then(function () { UB.toast(s.name + ' : 1234 로 되돌렸습니다'); UB.stale('t.students'); again(students); }).catch(UB.oops); });
        } }, '1234로');
        var newP = h('button.btn.small.gray', { onclick: function () {
          sure(newP, '예전 링크를 끊을까요?', function () { UB.busy(newP, UB.api('t.newParent', { sid: s.sid })).then(function () { UB.toast('새 링크를 만들었습니다'); UB.stale('t.students'); again(students); }).catch(UB.oops); });
        } }, '새 링크');
        return h('tr', h('td', s.no), h('td', h('b', s.name), h('div.small', s.sid)),
          h('td', h('span.tag' + (s.pw === '바꿈' ? '.green' : '.yel'), s.pw), ' ', reset),
          h('td', '학생 ' + s.sDev + ' · 학부모 ' + s.pDev),
          h('td', s.parentLink ? h('button.btn.small.ghost', { onclick: copy(s.parentLink) }, '학부모 링크 복사') : '-', ' ', newP),
          h('td', h('a.btn.small.gray', { href: '#view/' + s.sid + '/s' }, '학생'), ' ', h('a.btn.small.gray', { href: '#view/' + s.sid + '/p' }, '학부모')));
      });
      page(card('학생 ' + r.list.length + '명', null,
        r.list.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '번호'), h('th', '이름 · 학번'), h('th', '비밀번호'), h('th', '알림 기기'), h('th', '학부모'), h('th', '화면 보기'))), h('tbody', rows))) : h('p.empty', '명단이 비어 있습니다'),
        h('p.small', '학생 앱 주소 : ', h('b', r.shell), ' — 학생은 학번과 처음 비밀번호 1234 로 들어와 바꿉니다. 학부모 링크는 학생마다 다르니 그 학부모께만 보내 주세요.')),
      card('명단 넣기 · 고치기', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        UB.busy(pb, UB.api('t.studentsPaste', { text: paste.value })).then(function (x) {
          UB.toast('새로 ' + x.added + '명 · 고침 ' + x.updated + '명');
          UB.stale('t.students', 't.home');
          if (x.skipped.length) alertBox('못 읽은 줄 : ' + x.skipped.join(' / ')); else again(students);
        }).catch(UB.oops);
      } }, h('p.small', '엑셀에서 [번호 · 이름 · 학번] 세 열을 복사해 붙여 넣으세요. 학번이 같으면 번호 · 이름을 고칩니다. 학생을 빼려면 구글 시트 "학생" 탭에서 줄을 지우세요.'), paste, h('div.btns', pb))));
    });
  }
  function alertBox(text) { main.insertBefore(h('div.card.warn', text), main.firstChild); window.scrollTo(0, 0); }

  /* ───────── 설정 ───────── */

  function settings() {
    show('t.settings', null, function (r) {
      var inputs = {};
      var rows = r.list.map(function (s) {
        inputs[s.key] = h('input', { type: s.key === '나이스 인증키' ? 'password' : 'text', value: s.value || '' });
        return h('div', { style: { marginBottom: '8px' } }, h('label.f', s.key), inputs[s.key], s.note ? h('div.small', s.note) : null);
      });
      var save = h('button.btn', { type: 'submit' }, '설정 저장');
      var refresh = h('button.btn.gray', { type: 'button', onclick: function () { UB.busy(refresh, UB.api('t.refresh')).then(function () { UB.forgetSaved(); UB.save('me', { me: me }); UB.toast('시트를 다시 읽었습니다'); prefetchAll(); }).catch(UB.oops); } }, '시트 다시 불러오기');
      var old = h('input', { type: 'password', autocomplete: 'current-password' });
      var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
      var pwBtn = h('button.btn', { type: 'submit' }, '비밀번호 바꾸기');
      var outAll = h('button.btn.gray', { onclick: function () { sure(outAll, '다른 기기를 모두 로그아웃할까요?', function () { UB.busy(outAll, UB.api('t.logoutAll')).then(function () { UB.toast('다른 기기의 선생님 로그인을 모두 풀었습니다'); }).catch(UB.oops); }); } }, '다른 기기 모두 로그아웃');
      var out = h('button.btn.danger', { onclick: function () { sure(out, '한 번 더 누르면 로그아웃', function () { UB.busy(out, UB.push.disable()).then(function () { UB.setToken(''); me = null; location.hash = ''; showLogin(); }); }); } }, '로그아웃');
      var test = h('button.btn.ghost', { onclick: function () { UB.busy(test, UB.push.sync(true).then(UB.push.test)).then(function (x) { UB.toast(x.sent ? '시험 알림을 보냈습니다' : '보내지 못했습니다', !x.sent); }).catch(UB.oops); } }, '이 기기에 시험 알림');
      var on = h('button.btn', { onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('이 기기에서 알림을 받습니다'); again(settings); }).catch(UB.oops); } }, '🔔 이 기기에서 알림 받기');
      page(h('div.cols',
        card('학급 설정', h('a.small', { href: r.sheet, target: '_blank', rel: 'noopener' }, '구글 시트 열기'), h('form', { onsubmit: function (e) {
          e.preventDefault();
          var v = {};
          Object.keys(inputs).forEach(function (k) { v[k] = inputs[k].value; });
          UB.busy(save, UB.api('t.settingsSave', { values: v })).then(function () { UB.toast('저장했습니다'); UB.forgetSaved(); UB.save('me', { me: me }); prefetchAll(); }).catch(UB.oops);
        } }, rows, h('div.btns', save, refresh)), h('p.small', '구글 시트를 직접 고쳐도 됩니다. 고치면 바로 앱에 보입니다 (안 보이면 [시트 다시 불러오기]).')),
        h('div',
          card('화면 밝기', null, UB.theme.picker(), h('p.small', '기기 설정을 따르거나 밝게 · 어둡게로 고정합니다. 이 기기에만 적용됩니다.')),
          card('이 기기 알림', null, h('p', UB.push.state() === 'granted' ? '이 기기는 연락 · 건의 알림을 받습니다 ✓' : '이 기기는 아직 알림을 받지 않습니다'), h('div.btns', UB.push.state() === 'granted' ? test : on)),
          card('선생님 계정', null, h('form', { onsubmit: function (e) {
            e.preventDefault();
            var bad = UB.pwProblem(pw1.value, '', 10);
            if (bad) return UB.toast(bad, true);
            UB.busy(pwBtn, Promise.all([hashPw(old.value), hashPw(pw1.value)]).then(function (x) { return UB.api('t.password', { old: x[0], h: x[1] }); }))
              .then(function () { UB.toast('비밀번호를 바꿨습니다 (다른 기기는 다시 로그인)'); old.value = pw1.value = ''; }).catch(UB.oops);
          } }, h('label.f', '지금 비밀번호'), old, h('label.f', '새 비밀번호 (10글자 이상)'), pw1, h('div.btns', pwBtn)),
            h('div.btns', h('button.btn.gray', { onclick: otpSetup }, 'OTP 다시 등록 (휴대폰을 바꿨을 때)'), outAll, out)),
          card(null, null, h('p.small', '우리 반 ' + r.version + ' · 학생 앱 : ', h('b', 'https://ark001-lgtm.github.io/uriban/'))))));
    });
  }

  start();
})();
