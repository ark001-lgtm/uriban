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
    // 화면 안의 옆 메뉴(UB.subnav)가 있으면 그 뒤의 것은 모두 그 오른쪽에 (휴대폰은 위아래로)
    var to = main;
    for (var i = 0; i < arguments.length; i++) {
      var x = arguments[i];
      if (!x) continue;
      if (to === main && x.classList && x.classList.contains('subnav')) { to = h('div.setpane.subpane'); main.appendChild(h('div.setwrap.subwrap', h('div.card.setcard', x), to)); }
      else to.appendChild(x);
    }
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
    var calls = [['me'], ['t.home'], ['t.notices'], featOn('chat') ? ['t.rooms'] : null, ['t.list', { tab: 'todos' }], ['t.list', { tab: 'notes' }],
      ['t.students'], ['t.accounts'], ['calendar', monthBody(ym)], ['calendar', agendaBody()], featOn('att') ? ['t.attReqs'] : null, featOn('counsel') ? ['t.counsel'] : null, featOn('counsel') ? ['t.crecs'] : null, featOn('collect') ? ['t.collects'] : null, featOn('praise') ? ['t.praises'] : null,
      featOn('att') ? ['t.list', attBody(ym)] : null, ['t.settings'], ['t.devices'], featOn('push') ? ['t.sends'] : null].filter(Boolean);
    return UB.prefetch(calls).then(function () {
      var st = UB.saved('t.students');
      if (st) roster = st.data.list;
      var sm = UB.saved('me');
      if (me && sm && sm.data.me) me.school = sm.data.me.school;   // 교과 앱 연결이 켜졌는지
      preloadSubj();   // 교과 업무 화면을 뒤에서 미리 띄워 둔다
    });
  }
  function failed(e) {
    if (e && e.login) return;
    page(h('div.card.warn', h('b', '불러오지 못했습니다'), h('p', (e && e.message) || String(e)), h('button.btn', { onclick: route }, '다시 해 보기')));
  }
  function card(title, more) {
    var c = h('div.card');
    if (title) c.appendChild(h('div.head', h('h2', title), more || null));
    var add = function (x) { if (Array.isArray(x)) x.forEach(add); else if (x) c.appendChild(x); };
    for (var i = 2; i < arguments.length; i++) add(arguments[i]);
    return c;
  }
  var phone = window.matchMedia('(max-width: 767px)');
  /* 휴대폰 (2026-12-31 선생님 요청 : 교사용 모바일) : 쓰는 칸은 단추 하나로 접어 두고, 볼 것(목록)이 먼저 나오게 한다. PC · 아이패드는 그대로.
   * key : 화면 주소. 홈의 [빠른 실행]처럼 쓰러 온 것이면 펴진 채로 연다 */
  var foldOpen = {}, foldAsk = '';
  function fold(key, icon, label, el, open) {
    if (!phone.matches) return el;
    if (open) foldOpen[key] = true;
    var b = h('button.btn.wide.foldb', { type: 'button', 'aria-expanded': 'false', onclick: function () { foldOpen[key] = true; show(); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, UB.icl(icon, label));
    var show = function () { b.hidden = !!foldOpen[key]; el.hidden = !foldOpen[key]; };
    show();
    return h('div.foldbox', b, el);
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
      if (sm && sm.data.me && sm.data.me.otp) {
        me = sm.data.me;
        enter();
        UB.api('me').then(function (r) { if (me) { var had = JSON.stringify(me.past || ''); Object.assign(me, r.me); if (!r.me.past) delete me.past; UB.save('me', r); if (JSON.stringify(me.past || '') !== had) drawMenus(); } }).catch(function () {});   // 뒤에서 새 정보로
        return;
      }
      return UB.api('me').then(function (r) { me = r.me; UB.save('me', r); if (!me.otp) return otpSetup(); enter(); });
    }).catch(function (e) {
      if (!e.login) page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: start }, '다시 해 보기')));
    });
  }

  function showLogin(msg) {
    hideMenus();
    dropFrames();
    telBook = null;
    $('who').textContent = '';
    loading();
    UB.api('tstatus').then(function (st) {
      if (!st.set) return firstSetup(msg);
      var err = h('p.err', msg || '');
      var pw = h('input', { type: 'password', autocomplete: 'current-password' });
      var btn = h('button.btn.wide', { type: 'submit' }, '로그인'), form = null, ver = h('p.small.ver');
      var otp = UB.otpInput(function () { if (pw.value && !btn.disabled && form.isConnected) { if (form.requestSubmit) form.requestSubmit(btn); else btn.click(); } });   // 여섯 자리가 차면 바로 로그인
      page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), h('h1', '우리 반 선생님'),
        card(null, null, form = h('form', { onsubmit: function (e) {
          e.preventDefault();
          if (btn.disabled) return;
          err.textContent = '';
          UB.busy(btn, hashPw(pw.value).then(function (x) { return UB.api('tlogin', { h: x, otp: otp.value }); }))
            .then(function (r) { UB.setToken(r.token); return UB.names.unlock(pw.value); })   // 이름표도 이 비밀번호로 연다 (names.js)
            .then(function () { return UB.api('me'); })
            .then(function (r) { me = r.me; UB.save('me', r); }).then(function () { if (!me.otp) return otpSetup(); if (!UB.renew()) enter(); })
            .catch(function (e2) { err.textContent = e2.message; if (!form.isConnected) return; if (/OTP/.test(e2.message) && otp.isConnected) { otp.value = ''; otp.focus(); } else { pw.focus(); pw.select(); } });
        } }, h('label.f', '선생님 비밀번호'), pw, st.otp ? [h('label.f', '구글 OTP (Google Authenticator 의 "우리 반" 6자리)'), otp] : null, err, h('div.btns', btn),
          h('p.small', '안전을 위해 선생님 앱은 앱(창)을 닫았다 다시 열면 로그인을 한 번 더 합니다. 학생 · 학부모 앱은 한 번 로그인하면 계속 됩니다.'),
          h('p.small', '비밀번호나 OTP 를 잃어버렸으면 Apps Script 편집기에서 resetTeacher 를 실행하세요. 학생 자료는 그대로입니다.'), ver))));
      UB.formKeys(form, [pw, st.otp ? otp : null], { button: btn, otp: st.otp ? otp : null, login: true });
      UB.swVer().then(function (v) { if (v) ver.textContent = '화면 ' + v; });
    }).catch(function (e) { page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: function () { showLogin(); } }, '다시 해 보기'))); });
  }

  function firstSetup(msg) {
    var err = h('p.err', msg || '');
    var code = h('input', { type: 'text', inputMode: 'numeric', placeholder: '예 : 1234-5678', maxLength: 12 });
    var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
    var pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var btn = h('button.btn.wide', { type: 'submit' }, '비밀번호 정하기'), form;
    page(h('div.login', h('img.logo', { src: 'icons/icon-192.png', alt: '' }), h('h1', '처음 설정'),
      card(null, null, h('p', 'Apps Script 편집기에서 ', h('b', 'setup'), ' 을 실행하면 아래 ', h('b', '실행 로그'), '에 처음 설정 코드가 보입니다.'),
        form = h('form', { onsubmit: function (e) {
          e.preventDefault();
          err.textContent = '';
          var bad = UB.pwProblem(pw1.value, '', 10);
          if (bad) { err.textContent = bad; return; }
          if (pw1.value !== pw2.value) { err.textContent = '두 비밀번호가 다릅니다.'; return; }
          UB.busy(btn, hashPw(pw1.value).then(function (x) { return UB.api('tsetup', { code: code.value, h: x }); }))
            .then(function (r) { UB.setToken(r.token); UB.names.unlock(pw1.value); me = { otp: false }; otpSetup(); }).catch(function (e2) { err.textContent = e2.message; });
        } }, h('label.f', '처음 설정 코드'), code, h('label.f', '선생님 비밀번호 (10글자 이상)'), pw1, h('label.f', '한 번 더'), pw2, err, h('div.btns', btn)))));
    UB.formKeys(form, [code, pw1, pw2], { button: btn });
  }

  function otpSetup() {
    hideMenus();
    var box = h('div');
    var err = h('p.err');
    var code = UB.otpInput(), form;
    var make = h('button.btn', { type: 'button', onclick: function () {
      UB.busy(make, UB.api('t.otpBegin')).then(function (r) {
        box.textContent = '';
        var img = null;
        try { var q = qrcode(0, 'M'); q.addData(r.uri); q.make(); img = h('img', { src: q.createDataURL(6, 2), alt: 'OTP QR 코드' }); } catch (e) { img = null; }
        box.appendChild(h('div', img ? h('div.qr', img) : h('p', 'QR 코드를 그리지 못했습니다. 아래 키를 앱에 직접 넣으세요.'),
          h('p.small', '키 직접 넣기 : ', h('span.mono', r.secret.replace(/(.{4})/g, '$1 '))),
          form = h('form', { onsubmit: function (e) {
            e.preventDefault();
            err.textContent = '';
            UB.busy(okBtn, UB.api('t.otpConfirm', { code: code.value })).then(function () { UB.toast('OTP 를 등록했습니다'); start(); }).catch(function (e2) { err.textContent = e2.message; });
          } }, h('label.f', '앱에 보이는 6자리'), code, err, h('div.btns', okBtn))));
        UB.formKeys(form, [code], { button: okBtn, otp: code });
      }).catch(function (e) { err.textContent = e.message; box.appendChild(err); });
    } }, 'QR 코드 만들기');
    var okBtn = h('button.btn', { type: 'submit' }, '확인하고 등록');
    page(h('div.login', h('h1', '구글 OTP 등록'), card(null, null,
      h('p', '선생님 휴대폰에 ', h('b', 'Google Authenticator'), ' 앱을 설치하고, [QR 코드 만들기] → 앱의 [+] → [QR 코드 스캔] 으로 찍으세요.'),
      h('p.small', '다른 기기에서 로그인할 때 비밀번호와 함께 이 6자리를 넣습니다 (학생 개인 정보를 지키려고).'),
      h('div.btns', make), box)));
  }

  /* ───────── 메뉴 : PC 는 왼쪽 옆 메뉴(접기), 휴대폰 · 태블릿은 아래 메뉴 + [메뉴] 서랍 ───────── */

  /** 교과 업무 : [id, 아이콘, 이름, 설명]. 학생 계정(세 앱이 같은 계정)은 [학생 명단 · 계정] 한 화면에서 (2026-12-22) */
  var SUBJ = [['academic', 'book', '학업 관리', '수업 자료실 · 과제 · 성적 · 세특'], ['assess', 'task', '수행평가', '에세이 · 실험 보고서 · 동료평가']];
  /** 수행평가 앱 안의 종류 (2026-12-31 : 에세이와 실험을 메뉴 하나로). 종류마다 틀이 하나씩이고, 어느 평가인지는 그 화면의 왼쪽 메뉴에서 고른다 */
  var KINDS = [['essay', '에세이'], ['experiment', '실험']], kindNow = '';
  try { kindNow = localStorage.getItem('ub-kind') || ''; } catch (e) { /* 처음 것으로 */ }
  function isKind(id) { return KINDS.some(function (k) { return k[0] === id; }); }
  if (!isKind(kindNow)) kindNow = KINDS[0][0];
  function setKind(id) { kindNow = id; try { localStorage.setItem('ub-kind', id); } catch (e) { /* 이 창에서만 */ } }
  /** 메뉴 하나가 쓰는 틀들 */
  function frameIds(id) { return id === 'assess' ? KINDS.map(function (k) { return k[0]; }) : [id]; }
  var MENU = [
    [null, [['#home', 'home', '홈']]],
    ['담임 업무', [['#n', 'notice', '공지 · 알림'], ['#chat', 'talk', '대화'], ['#att', 'att', '출결'], ['#counsel', 'clock', '상담'],
      ['#cal', 'cal', '학급 달력'], ['#todos', 'note', '교무수첩']]],
    ['교과 업무', [['#lessons', 'screen', '수업 자료']].concat(SUBJ.map(function (a) { return ['#subj/' + a[0], a[1], a[2]]; }))],
    ['학급 특색 활동 업무', [['#praise', 'heart', '칭찬합니다']]],   // 2026-12-31 선생님 요청. 앞으로 [20일 챌린지] 같은 활동을 여기에 더한다
    ['학생 · 보호자', [['#students', 'person', '학생 명단 · 계정'], ['#view', 'eye', '학생 · 학부모 화면 보기']]],
    ['시스템', [['#past', 'past', '지난 학기'], ['#settings', 'set', '설정']]],   // 지난 학기는 열어 볼 것이 있을 때만
  ];
  /** 공지 · 가정통신문과 알림 보내기는 한 메뉴로 묶었다 (12-22 선생님 요청) : 옆 메뉴 설정에 저장된 예전 이름도 알아본다 */
  var MENU_OLD = { '공지 · 가정통신문': '공지 · 알림', '알림 보내기': '공지 · 알림', '걷을 것': '공지 · 알림', '제출함': '공지 · 알림',
    '에세이 수행평가': '수행평가', '실험 수행평가': '수행평가' };
  /** 메뉴를 꾸민 뒤에 새로 생긴 메뉴 : 끈 적이 없으면(저장된 이름 앞에 '-') 보인다 */
  var MENU_NEW = ['수업 자료', '칭찬합니다'];
  function menuPick(v) {
    var l = menuNames(v);
    MENU_NEW.forEach(function (n) { if (l.indexOf(n) < 0 && l.indexOf('-' + n) < 0) l.push(n); });
    return l;
  }
  function menuNames(v) { return splitList(v).map(function (n) { return MENU_OLD[n] || n; }).filter(function (n, i, l) { return l.indexOf(n) === i; }); }
  /* 기능 숨기기 · 메뉴 꾸미기 (2026-12-22) : 설정에서 숨긴 기능은 메뉴 · 홈 · 학생 · 학부모 화면에서 모두 빠진다 (서버도 막는다) */
  var FEATS = [['chat', '대화', '학생 · 학부모 · 수업 학생과 1:1 대화'], ['att', '출결', '출결 기록 · 학생 · 학부모가 대화창에서 알린 결석 · 지각 · 학부모가 보는 우리 아이 출결'],
    ['counsel', '상담', '상담 시간 열기 · 학생 · 학부모 상담 예약 · 상담 기록'],
    ['collect', '제출함', '[공지 · 알림] 안의 제출함 : 누가 냈는지 표시하고 안 낸 사람에게만 알림'], ['classcal', '학급 달력', '학생 · 학부모가 보는 학급 일정 (학교 학사일정은 그대로)'],
    ['praise', '칭찬합니다', '학생이 친구를 칭찬하는 글을 쓰고, 선생님이 올린 것만 우리 반 칭찬 보드에 보임'],
    ['meal', '급식', '선생님 · 학생 홈의 급식'], ['lesson', '수업 자료', '수업 때 쓰는 화면 (학생 화면의 수업 자료도)'], ['subj', '교과 업무', '학업 관리 · 수행평가 (학생 화면의 수업 칸도)'],
    ['push', '알림 보내기', '[공지 · 알림] 안의 알림 보내기 (선생님만)'], ['view', '화면 보기', '학생 · 학부모 화면 보기 (선생님 메뉴만)']];
  var FEAT_OF = { '#chat': 'chat', '#att': 'att', '#counsel': 'counsel', '#collect': 'collect', '#cal': 'classcal', '#push': 'push', '#view': 'view', '#lessons': 'lesson', '#praise': 'praise',
    '#subj/academic': 'subj', '#subj/assess': 'subj', '#subj/essay': 'subj', '#subj/experiment': 'subj' };
  var SHORT = { '#n': '공지', '#chat': '대화', '#att': '출결', '#counsel': '상담', '#collect': '제출함', '#cal': '달력', '#todos': '교무수첩', '#students': '학생', '#view': '화면 보기',
    '#push': '알림', '#lessons': '수업', '#praise': '칭찬', '#subj/academic': '학업', '#subj/assess': '수행평가' };
  function featOn(id) { return !(me && me.off && me.off.indexOf(id) >= 0); }
  function hrefOn(href) { var f = FEAT_OF[href]; return !f || featOn(f); }
  function splitList(v) { return String(v || '').split(/\s*[,，]\s*/).map(function (x) { return x.trim(); }).filter(String); }
  /** 옆 메뉴 : 숨긴 기능은 빼고, 설정 '메뉴 칸'이 있으면 그것만 그 차례로 (무리 안에서). 홈 · 설정은 늘 있다 */
  function menuGroups(pickList) {
    var pick = pickList || (me && me.menuItems ? menuPick(me.menuItems) : null);
    return MENU.map(function (g) {
      var items = g[1].filter(function (m) { return hrefOn(m[0]) && (m[0] !== '#past' || (me && me.past && me.past.length)); });
      if (pick && pick.length && g[0] && g[0] !== '시스템') {
        items = items.filter(function (m) { return pick.indexOf(m[2]) >= 0; }).sort(function (a, b) { return pick.indexOf(a[2]) - pick.indexOf(b[2]); });
      }
      return [g[0], items];
    }).filter(function (g) { return g[1].length; });
  }
  /** 휴대폰 아래 메뉴 : 홈 + (대화 · 출결 · 교무수첩 중 보이는 것, 모자라면 옆 메뉴 차례대로) 셋 + [메뉴] */
  function tnavItems() {
    var vis = [];
    menuGroups().forEach(function (g) { g[1].forEach(function (m) { if (m[0] !== '#home' && m[0] !== '#settings' && m[0] !== '#past') vis.push(m); }); });
    var out = ['#chat', '#att', '#todos'].map(function (k) { return vis.filter(function (m) { return m[0] === k; })[0]; }).filter(Boolean);
    vis.forEach(function (m) { if (out.length < 3 && out.indexOf(m) < 0) out.push(m); });
    return [['#home', 'home', '홈']].concat(out.slice(0, 3).map(function (m) { return [m[0], m[1], SHORT[m[0]] || m[2]]; }));
  }
  var FOLD = 'uriban:t:fold', SHUT = 'uriban:t:shut';   // 옆 메뉴 접기 · 닫아 둔 묶음
  var wide = self.matchMedia ? matchMedia('(min-width: 1024px)') : { matches: true };
  /** 로그인 · 처음 설정 화면에서는 메뉴를 숨긴다 */
  function hideMenus() {
    ['side', 'tnav', 'menuBtn', 'sideShade'].forEach(function (id) { $(id).hidden = true; });
    document.body.classList.add('nomenu');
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
    var shut = [];
    try { shut = splitList(localStorage.getItem(SHUT)); } catch (e) { /* 모두 펴 둔다 */ }
    menuGroups().forEach(function (g) {
      // 묶음 제목을 누르면 접고 편다 (보고 있는 메뉴와 새 것이 있는 메뉴는 접어도 보인다)
      var box = h('div.gbox' + (g[0] && shut.indexOf(g[0]) >= 0 ? '.shut' : ''));
      if (g[0] && g[0] !== '시스템') {
        var head = h('button.grp', { type: 'button', 'aria-expanded': String(shut.indexOf(g[0]) < 0), onclick: function () {
          var now = box.classList.toggle('shut');
          head.setAttribute('aria-expanded', String(!now));
          shut = shut.filter(function (x) { return x !== g[0]; }).concat(now ? [g[0]] : []);
          try { localStorage.setItem(SHUT, shut.join(',')); } catch (e) { /* 이번만 */ }
        } }, h('span', g[0]), UB.icon('down'));
        box.appendChild(head);
      }
      g[1].forEach(function (m) {
        var dot = m[0] === '#chat' ? h('span.dot#dotC', { hidden: true }) : m[0] === '#att' ? h('span.dot#dotA', { hidden: true }) : m[0] === '#praise' ? h('span.dot#dotP', { hidden: true }) : null;
        box.appendChild(h('a', { href: m[0], 'data-k': m[0], title: m[2], onclick: function () { if (!wide.matches) drawer(false); } }, UB.icon(m[1]), h('span.lb', m[2]), dot));
      });
      side.appendChild(box);
    });
    side.hidden = false;
    document.body.classList.remove('nomenu');
    var nav = $('tnav');
    nav.textContent = '';
    tnavItems().forEach(function (m) { nav.appendChild(h('a', { href: m[0], 'data-k': m[0] }, h('span.pill', UB.icon(m[1]), m[0] === '#chat' ? h('span.dot#dotNC', { hidden: true }) : m[0] === '#att' ? h('span.dot#dotNA', { hidden: true }) : null), m[2])); });
    nav.appendChild(h('button', { type: 'button', onclick: function () { drawer(true); } }, h('span.pill', UB.icon('menu')), '메뉴'));
    nav.hidden = false;
    var mb = $('menuBtn');
    mb.textContent = '';
    var mbWord = h('span.wideonly');
    mb.appendChild(UB.icon('side'));
    mb.appendChild(mbWord);
    mb.hidden = false;
    var folded = function (f) {
      document.body.classList.toggle('fold', f);
      mbWord.textContent = f ? '메뉴 펴기' : '메뉴 접기';
      mb.setAttribute('aria-label', wide.matches ? mbWord.textContent : '메뉴 열기');
      mb.title = mb.getAttribute('aria-label');
    };
    mb.onclick = function () {
      if (!wide.matches) return drawer(!document.body.classList.contains('drawer'));
      var f = !document.body.classList.contains('fold');
      folded(f);
      try { if (f) localStorage.setItem(FOLD, '1'); else localStorage.removeItem(FOLD); } catch (e) { /* 이번만 */ }
    };
    var f0 = false;
    try { f0 = localStorage.getItem(FOLD) === '1'; } catch (e) { /* 펴 둔다 */ }
    folded(f0);
    $('sideShade').onclick = function () { drawer(false); };
    var tools = $('topTools');
    tools.textContent = '';
    tools.style.display = 'flex';
    tools.style.alignItems = 'center';
    tools.style.gap = '4px';
    // 지난 학기가 있으면 눌러서 고른다 (2026-12-24 선생님 요청)
    tools.appendChild(me.past && me.past.length ? h('a.term.wideonly', { href: '#past', title: '지난 학기 보기' }, UB.term(), UB.icon('down')) : h('span.term.wideonly', UB.term()));
    tools.appendChild(h('button.iconbtn#findBtn', { type: 'button', title: '찾기 (Ctrl+K)', onclick: openFinder }, UB.icon('search', '찾기'), h('span.wideonly', '찾기'), h('kbd.wideonly', 'Ctrl K')));
    tools.appendChild(h('a.iconbtn', { href: '#home', title: '새 대화 · 출결 알림' }, UB.icon('bell', '새 대화 · 출결 알림'), h('span.dot#dotT', { hidden: true })));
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
    menuGroups().forEach(function (g) { g[1].forEach(function (m) { if (!q || hit(m[2], g[0])) out.push({ kind: '메뉴', icon: m[1], title: m[2], href: m[0] }); }); });
    if (!q) return out;
    if (featOn('push') && hit('알림 보내기')) out.push({ kind: '메뉴', icon: 'send', title: '알림 보내기', href: '#push' });
    if (hit('가정통신문')) out.push({ kind: '메뉴', icon: 'notice', title: '가정통신문', href: '#n' });
    var st = UB.saved('t.students');
    (st ? st.data.list : roster).forEach(function (s) { if (hit(s.name, s.sid, s.no + '번')) out.push({ kind: '학생', icon: 'person', title: s.no + '번 ' + s.name, sub: s.sid + ' · 모아 보기', href: '#one/' + s.sid }); });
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
    (td ? td.data.list : []).forEach(function (t) { if (!t.done && hit(t.title, t.tag)) out.push({ kind: '일정', icon: 'cal', title: t.title, sub: t.due ? UB.md(t.due) : '', href: '#todos' }); });
    var nn = UB.saved(NOTE_KEY);
    (nn ? nn.data.list : []).forEach(function (n) { if (n.url ? hit(n.title, n.url) : hit(n.title, n.tag, n.body)) out.push(n.url ? { kind: '링크', icon: 'link', title: n.title, sub: hostOf(n.url), href: n.url, out: true } : { kind: '메모', icon: 'note', title: n.title || '(제목 없음)', sub: n.tag || '', href: '#todos/note/' + encodeURIComponent(n.id) }); });
    if (featOn('lesson')) out = out.concat(UB.lessons.find(hit));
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
    var pick = function (it) { close(); if (it.out) window.open(it.href, '_blank', 'noopener'); else go(it.href); };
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

  /* ───────── 학생 · 학부모 화면 보기 (누른 것은 연습으로만) ─────────
   * 서버에서 2시간짜리 보기 표를 받아, 같은 주소의 학생 앱(iframe)에 postMessage 로만 건넨다 (주소 · 기기 저장소에 남기지 않음).
   * 대화 · 출결 · 상담 · 공지 답까지 진짜처럼 눌러 볼 수 있다. 서버가 모두 '연습 상자'에만 적으므로(gas/Try.js) 진짜 자료 · 학생 · 학부모에게는 아무것도 남거나 가지 않는다.
   * 옆의 [선생님 쪽] 칸(tryPanel)에서 선생님께 어떻게 오는지 보고 답장 · 확인까지 해 본다 (2026-12-28 선생님 요청). */
  var viewW = 390;
  var viewMsg = null;
  window.addEventListener('message', function (e) { if (viewMsg) viewMsg(e); });
  var DEMO = { sid: 'demo', no: 0, name: '예시 학생' };
  function viewAs(arg, asked) {
    var parts = String(arg || '').split('/');
    var as = parts[1] === 'p' || (parts[1] === 'k' && me.school) ? parts[1] : 's', sid = parts[0] || DEMO.sid;
    var st = UB.saved('t.students');
    var list = st ? st.data.list : roster;
    // 명단을 아직 안 받았으면 한 번만 받아 온다 (명단이 비어 있어도 다시 부르지 않게)
    if (!st && !asked) return show('t.students', null, function (r) { roster = r.list; viewAs(arg, true); });
    var empty = !list.length;
    list = as === 'k' ? [DEMO] : [DEMO].concat(list);   // 수업만 듣는 학생의 화면은 예시 학생으로만
    var s = as === 'k' ? DEMO : list.filter(function (x) { return x.sid === sid; })[0];
    var pickS = h('select', { 'aria-label': '학생', disabled: list.length < 2, onchange: function () { go('#view/' + pickS.value + '/' + as); } },
      s ? null : h('option', { value: '' }, '학생을 고르세요'), list.map(function (x) { return h('option', { value: x.sid, selected: !!s && x.sid === s.sid }, x === DEMO ? x.name + ' (연습용)' : (x.no ? x.no + '번 ' : '') + x.name); }));
    var seg = h('div.seg', { role: 'radiogroup', 'aria-label': '누구 화면' }, [['s', '학생 화면'], ['p', '학부모 화면']].concat(me.school ? [['k', '수업 학생']] : []).map(function (o) {
      return h('label', h('input', { type: 'radio', name: 'vas', checked: as === o[0], onchange: function () { go('#view/' + sid + '/' + o[0]); } }), o[1]);
    }));
    var size = h('div.seg', { role: 'radiogroup', 'aria-label': '화면 크기' }, [[390, '휴대폰'], [768, '태블릿'], [0, '넓게']].map(function (o) {
      return h('label', h('input', { type: 'radio', name: 'vw', checked: viewW === o[0], onchange: function () { viewW = o[0]; frameBox.style.maxWidth = viewW ? viewW + 'px' : '100%'; } }), o[1]);
    }));
    var tools = card('학생 · 학부모 화면 보기', null,
      h('div.vtools', h('div', h('label.f', '학생'), pickS), h('div', h('label.f', '누구 화면'), seg), h('div', h('label.f', '크기'), size)),
      empty && as !== 'k' ? h('p.small', '학생 명단이 비어 있어 예시 학생으로 보여 드립니다. ', h('a', { href: '#students' }, '학생 명단 넣기')) : null,
      as === 'k' ? h('p.small', '우리 반이 아니고 수업만 듣는 학생에게 보이는 화면입니다.') : null,
      h('p.small', UB.icon('info'), ' 진짜처럼 보내고 눌러 보세요. 모두 ', h('b', '연습'), '이라서 진짜 자료에는 남지 않고, 학생 · 학부모에게 알림도 가지 않습니다.'));
    if (!s) { viewMsg = null; return page(tools, UB.state('empty', '학생을 고르면 그 학생(또는 학부모)이 보는 화면이 여기에 나옵니다.')); }
    var viewUrl = '../' + (as === 'p' ? 'p' : 's') + '/?preview=1';   // 학생 앱 s/ (수업 학생도) · 학부모 앱 p/
    var whoName = s === DEMO ? (as === 'p' ? '예시 학부모' : as === 'k' ? '예시 수업 학생' : '예시 학생') : (s.no ? s.no + '번 ' : '') + s.name + (as === 'p' ? ' 학부모' : ' 학생');
    var frame = h('iframe.vframe', { title: whoName + ' 화면 미리 보기', src: viewUrl });
    var frameBox = h('div.vbox', { style: { maxWidth: viewW ? viewW + 'px' : '100%' } }, frame);
    var status = h('p.small', { role: 'status' }, '여는 중…');
    var label = whoName + ' 화면';
    var tok = null, ready = false;
    var panel = tryPanel(s, as, whoName, function (note) { if (ready && frame.contentWindow) frame.contentWindow.postMessage({ type: 'ub-news', note: note }, location.origin); }, function () { reopen(); });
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
    var reopen = function () { ready = false; status.textContent = '다시 여는 중…'; getTok(); frame.src = viewUrl; };
    viewMsg = function (e) {
      if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
      if (e.data.type === 'ub-open-subj') {
        var a = SUBJ.filter(function (x) { return x[0] === e.data.app; })[0];
        if (a) openSubj(winLinks(a[0], 'test'), a[2] + ' · 테스트 학생').then(function (link) {
          if (link) { status.textContent = '창이 막혀서 열지 못했습니다. 눌러서 여세요 : '; status.appendChild(link); }
        }).catch(UB.oops);
        return;
      }
      if (e.data.type === 'ub-did') return panel.pull();
      if (e.data.type !== 'ub-view-ready') return;
      ready = true; send();
    };
    page(h('div.vlayout', h('div.vleft', tools, h('div.vhead', status, h('button.btn.small.gray', { type: 'button', onclick: reopen }, '다시 열기'))), frameBox, panel.el));
    getTok();
  }

  /**
   * [선생님 쪽] : 화면 보기에서 누른 일이 선생님께 어떻게 오는지 (대화 · 알림 · 예약 · 답). 답장 · 출결 확인 · 연습 공지 · 연습 상담 시간까지 여기서.
   * 모두 t.try 로만 부른다 (서버 Try.js) → 진짜 대화 · 알림으로 나갈 수 없다. news(알림) : 옆 화면이 바로 새로 받게 · again() : 옆 화면을 처음부터
   */
  function tryPanel(s, as, whoName, news, again) {
    var el = h('div.vright'), talk = h('div'), came = h('div'), box = null, seen = null, seq = 0, shown = 0;
    var to = as === 'p' ? 'p' : 's', scr = as === 'p' ? '학부모 화면' : '학생 화면';
    var call = function (act, body, rid) {
      var n = ++seq, x = { sid: s.sid, as: as, act: act, body: body || {} };
      if (rid) x.rid = rid;
      return UB.api('t.try', x).then(function (r) {
        if (n > shown && document.body.contains(el)) { shown = n; take(r.state, !!act); }   // 늦게 온 예전 모습으로 되돌아가지 않게
        return r;
      });
    };
    var pull = function () { call('').catch(function (e) { if (!box && !(e && e.login)) { came.textContent = ''; came.appendChild(h('p.err', (e && e.message) || String(e))); } }); };
    var take = function (st, mine) {
      var fresh = seen ? st.log.filter(function (l) { return !seen[l.id]; }) : [];
      seen = {};
      st.log.forEach(function (l) { seen[l.id] = 1; });
      drawTalk(st); drawCame(st);
      slotB.hidden = as === 'k' || !st.counsel;
      heartB.hidden = as !== 's' || !st.praise;
      clearB.disabled = !st.any;
      if (mine) {
        news(fresh.filter(function (l) { return l.r === to && l.u === s.sid; })[0] || null);
        setTimeout(function () { if (document.body.contains(el)) pull(); }, 5000);   // 옆 화면이 읽었는지 (노란 1)
      }
    };
    var acts = function (m) {   // 출결 카드 : 진짜 대화에서와 같은 일 (전화 걸기는 빼고)
      var a = m.att;
      if (a.state !== '신청') return [];
      var btn = function (cls, text, body, word) {
        var b = h('button.btn.small' + cls, { type: 'button', onclick: function () { UB.busy(b, call('att', Object.assign({ id: a.id }, body))).then(function () { UB.toast(word); }).catch(UB.oops); } }, text);
        return b;
      };
      return [a.by === '학부모' ? null : btn('', '전화로 확인함', { ok: true, how: '전화' }, '전화로 확인한 것으로 했습니다'), btn(a.by === '학부모' ? '' : '.ghost', '확인', { ok: true }, '확인했습니다'),
        btn('.gray', '돌려보내기', { ok: false }, '돌려보냈습니다')].filter(Boolean);
    };
    var drawTalk = function (st) {
      if (!st.chat) { box = null; talk.textContent = ''; talk.appendChild(h('p.empty', '대화를 받지 않는 중입니다. [설정]에서 켜면 대화도 연습할 수 있습니다.')); return; }
      if (box && talk.contains(box)) return box.update(st.chat);
      box = UB.chatView({
        teacher: true, list: st.chat.list, read: st.chat.read, placeholder: whoName + '에게 답장', attActs: acts,
        empty: '아직 온 말이 없습니다. ' + scr + '의 [대화]에서 보내 보세요.',
        send: function (t, rid) { return call('say', { text: t }, rid).then(function (r) { return r.msg; }); },
      });
      talk.textContent = '';
      talk.appendChild(box);
    };
    var drawCame = function (st) {
      var row = function (tag, cls, text, sub) { return h('li', h('div.row', h('div.t', h('div', h('span.tag' + cls, tag), ' ', text), sub ? h('span.small', sub) : null))); };
      var list = st.book.map(function (c) { return row('상담 예약', '.green', UB.md(c.date) + ' ' + c.time + ' · ' + c.by, c.topic ? '이야기할 것 : ' + c.topic : ''); })
        .concat(st.waits.map(function (w) { return row('상담 기다림', '.yel', w + '이 빈 시간을 기다립니다'); }))
        .concat(st.answers.map(function (a) { return row(a.answer === '읽음' ? '공지 읽음' : '공지 답', a.answer === '읽음' ? '.gray' : '.green', (a.answer === '읽음' ? '' : a.answer + ' · ') + a.title, a.who); }))
        .concat(st.cal.map(function (c) { return row('학급 달력', '', UB.md(c.date) + (c.time ? ' ' + c.time : '') + ' ' + c.title, '학생이 넣은 일정'); }));
      var prs = (st.praises || []).filter(function (p) { return p.state === '기다림'; }).map(function (p) {   // 쓴 칭찬 : 진짜처럼 올려 볼 수 있다
        var b = function (cls, text, ok, word) { var x = h('button.btn.small' + cls, { type: 'button', onclick: function () { UB.busy(x, call('praise', { id: p.id, ok: ok })).then(function () { UB.toast(word); }).catch(UB.oops); } }, text); return x; };
        return h('li', h('div.t', h('div', h('span.tag.yel', '칭찬'), ' ', h('b', p.toName + '에게')), UB.para(p.text), h('span.small', p.from + (p.anon ? ' (친구들에게는 익명)' : ''))), h('div.btns', b('', '보드에 올리기', true, '올렸습니다. ' + scr + '의 칭찬 보드를 보세요'), b('.gray', '올리지 않기', false, '올리지 않았습니다')));
      });
      list = prs.concat(list);
      var logs = st.log.slice(0, 8).map(function (l) { return row(l.r === 't' ? '선생님께' : l.r === 'p' ? '학부모께' : '학생에게', l.r === 't' ? '' : '.gray', l.body, l.at.slice(11, 16) + ' · ' + l.title); });
      came.textContent = '';
      if (list.length) { came.appendChild(h('h3', '들어온 것')); came.appendChild(h('ul.list', list)); }
      if (logs.length) { came.appendChild(h('h3', '이때 가는 알림')); came.appendChild(h('ul.list', logs)); came.appendChild(h('p.small', '연습이라 진짜로 보내지는 않았습니다.')); }
    };
    var noticeB = h('button.btn.small.ghost', { type: 'button', onclick: function () {
      UB.busy(noticeB, call('notice')).then(function () { UB.toast('연습 공지를 보냈습니다. ' + scr + '의 [' + (as === 'p' ? '가정통신문' : '공지') + ']에서 ' + (as === 'k' ? '열어' : '답해') + ' 보세요'); }).catch(UB.oops);
    } }, UB.icl('letter', '연습 공지 보내기'));
    var slotB = h('button.btn.small.ghost', { type: 'button', hidden: true, onclick: function () {
      UB.busy(slotB, call('slots')).then(function (r) { UB.toast('연습 상담 시간 ' + r.made + '개를 열었습니다 (' + UB.md(r.date) + ' 16:00부터)'); }).catch(UB.oops);
    } }, UB.icl('clock', '연습 상담 시간 열기'));
    var heartB = h('button.btn.small.ghost', { type: 'button', hidden: true, onclick: function () {
      UB.busy(heartB, call('praised')).then(function () { UB.toast('친구가 칭찬한 것으로 했습니다. ' + scr + '의 [전체 → 칭찬합니다]를 보세요'); }).catch(UB.oops);
    } }, UB.icl('heart', '칭찬받아 보기'));
    var clearB = h('button.btn.small.gray', { type: 'button', disabled: true, onclick: function () {
      UB.busy(clearB, call('clear')).then(function () { UB.toast('연습한 것을 모두 지웠습니다'); clearB.disabled = true; again(); }).catch(UB.oops);
    } }, '연습 지우기');
    el.appendChild(h('div.card.chatcard.trycard', h('div.head', h('h2', '선생님 쪽'), clearB),
      h('p.small', scr + '에서 보내면 선생님께 이렇게 옵니다. 답장하면 그 화면에 바로 보입니다.'), talk, h('div.btns.trybtns', noticeB, slotB, heartB), came));
    talk.appendChild(UB.wait());
    setTimeout(pull, 0);
    var timer = setInterval(function () {
      if (!document.body.contains(el)) { clearInterval(timer); return; }
      if (document.visibilityState === 'visible') pull();
    }, 15000);
    return { el: el, pull: pull };
  }

  /* ───────── 교과 업무 (학업 관리 · 수행평가) ─────────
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
  /** 숨겨 둔 교과 앱에 '다시 보였다'고 알린다 → 그 앱이 바뀐 자료만 새로 받는다 (구글 앱은 창 안에 창이 겹쳐 있어 안쪽까지 보낸다) */
  function poke(w, depth) {
    try {
      w.postMessage({ hub: 'shown' }, '*');
      for (var i = 0; i < w.length && depth < 4; i++) poke(w[i], depth + 1);
    } catch (e) { /* 다음에 */ }
  }
  /** 교과 앱을 띄울 틀. 크롬에 구글 계정이 여러 개 로그인되어 있으면 구글이 앱 주소를 다른 계정 것으로 바꿔
   *  "현재 파일을 열 수 없습니다"가 나온다 → 구글 로그인 정보를 보내지 않는 틀(credentialless)로 연다 (교과 앱은 서명 링크로 들어가므로 구글 로그인이 필요 없다) */
  function subjFrame(name) {
    var f = h('iframe', { title: name + ' (교과 앱)', referrerPolicy: 'no-referrer' });
    f.setAttribute('credentialless', '');
    return f;
  }
  /** 새 창에 줄 것 : 수행평가는 종류마다의 링크를 모두 (그 창 안에서 바꿀 수 있게). [{ id, name, url }] */
  function winLinks(id, role) {
    return function () {
      var ids = frameIds(id);
      if (role === 'test' && ids.length > 1) ids = ids.slice().sort(function (a, b) { return (b === kindNow) - (a === kindNow); });
      return Promise.all(ids.map(function (k) { return subjLink(k, role); })).then(function (urls) {
        if (urls.length === 1) return urls[0];
        return { now: kindNow, test: role === 'test', list: KINDS.map(function (k) { return { id: k[0], name: k[1], url: urls[ids.indexOf(k[0])] }; }) };
      });
    };
  }
  /** 새 창으로 열 때도 같은 틀 안에 (t/win.html). 창이 막히면 누를 링크를 돌려준다 */
  function openSubj(get, name, names) {
    var w = null;
    if (!(UB.isIOS && UB.standalone)) try { w = window.open('win.html', '_blank'); } catch (e) { w = null; }
    if (!w) return UB.openLink(function () { return Promise.resolve().then(get).then(function (u) { return typeof u === 'string' ? u : u.list.filter(function (x) { return x.id === u.now; })[0].url; }); }, name + ' 열기');
    return Promise.resolve().then(get).then(function (url) {
      return new Promise(function (ok, no) {
        var n = 0;
        (function wait() {
          if (w.closed) return ok(null);
          var show = null;
          try { show = w.ubShow; } catch (e) { /* 아직 */ }
          if (show) { show(url, name, names); return ok(null); }
          if (++n > 200) { try { w.close(); } catch (e) { /* 이미 닫힘 */ } return no(new Error('새 창을 열지 못했습니다. 다시 눌러 주세요.')); }
          setTimeout(wait, 50);
        })();
      });
    }, function (e) { try { w.close(); } catch (x) { /* 이미 닫힘 */ } throw e; });
  }
  /** 교과 업무를 뒤에서 미리 띄워 둔다 (PC · 태블릿, 들어올 때 한 번) : 누르면 기다림 없이 보이고, 그 뒤로는 바뀐 자료만 받는다 */
  var preloading = false;
  function preloadSubj() {
    if (preloading || !me || !me.school || !featOn('subj') || innerWidth < 768 || document.visibilityState === 'hidden') return;
    var all = [];
    SUBJ.forEach(function (x) { frameIds(x[0]).forEach(function (id) { all.push([id, x[2]]); }); });
    if (all.every(function (x) { return frames[x[0]]; })) return;
    preloading = true;
    var at = Date.now();
    UB.api('t.schoolAll').then(function (r) {
      if (Date.now() - at > LINK_OLD) { setTimeout(preloadSubj, 0); return; }   // 받는 사이 기기가 잠들었다 : 새 링크로
      var l = frameLayer();
      all.forEach(function (x) {
        var id = x[0];
        if (frames[id] || !r.links || !r.links[id]) return;
        var f = subjFrame(x[1]);
        f.hidden = true;
        f.src = r.links[id];
        f.usedAt = Date.now();
        frames[id] = f;
        l.appendChild(f);
      });
    }).catch(function () { /* 누를 때 연다 */ }).then(function () { preloading = false; });
  }
  /* 교과 앱 링크는 3분 안에 한 번만 쓴다. 아이패드가 잠들거나 다른 앱에 다녀오면 그사이 지나서 "이미 쓴 링크입니다"만 보이던 것 (2026-12-24 선생님 요청)
   *  → 교과 앱이 { hub:'again' } 으로 알리면 새 링크를 받아 저절로 다시 연다. 2분에 세 번까지 (계속 안 되면 안내가 남는다) */
  var LINK_OLD = 60000;
  function fillFrame(id, tries) {
    var f = frames[id], at = Date.now();
    return subjLink(id).then(function (url) {
      if (!f || frames[id] !== f) return;
      if (Date.now() - at > LINK_OLD && !(tries > 2)) return fillFrame(id, (tries || 0) + 1);
      f.old = false;
      f.inW = null;
      f.src = url;
      f.usedAt = Date.now();
    });
  }
  /** 이 알림을 보낸 창이 들어 있는 교과 앱 (구글 앱은 창 안에 창이 겹쳐 있어 위로 올라가며 찾는다) */
  function frameOf(w) {
    for (var i = 0; w && i < 8; i++) {
      for (var k in frames) if (frames[k].contentWindow === w) return k;
      if (w === w.parent) return '';
      w = w.parent;
    }
    return '';
  }
  function reopenFrame(id) {
    var f = frames[id], now = Date.now();
    if (!f) return;
    if (document.visibilityState === 'hidden') { f.old = true; return; }   // 다시 볼 때 연다
    f.again = (f.again || []).filter(function (t) { return now - t < 120000; });
    if (f.again.length >= 3) return;
    f.again.push(now);
    fillFrame(id).catch(function () { f.old = true; });   // 누를 때 다시
  }
  /* 이름 보호를 켠 학년 : 교과 앱 화면은 토큰만 받으므로, 이름표를 이 창에서 그 창으로 바로 건넨다 (서버를 거치지 않는다).
   *  우리가 띄운 틀 안에서, 구글이 앱 화면을 주는 주소로 온 부탁에만 답한다 */
  var GAS_VIEW = /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/;
  function giveNames(f) { try { f.askW.postMessage(UB.names.share(), f.askO); } catch (e) { /* 이미 닫힘 */ } }
  UB.names.changed = function () { Object.keys(frames).forEach(function (k) { if (frames[k].askW) giveNames(frames[k]); }); };
  window.addEventListener('message', function (e) {
    if (!e.data || !me || ['again', 'names?', 'kind', 'ready'].indexOf(e.data.hub) < 0) return;
    var id = frameOf(e.source);
    if (!id) return;
    if (e.data.hub === 'again') return reopenFrame(id);
    if (e.data.hub === 'ready') { if (GAS_VIEW.test(e.origin)) { frames[id].inW = e.source; frames[id].inO = e.origin; pickNow(id); } return; }
    if (e.data.hub === 'kind') {   // 수행평가 화면의 왼쪽 메뉴에서 다른 종류를 눌렀다
      if (!isKind(id) || !isKind(e.data.kind) || (location.hash || '').indexOf('#subj/assess') !== 0) return;
      setKind(e.data.kind);
      picks[e.data.kind] = String(e.data.key || '').slice(0, 60);
      subjPage('assess', true);
      return pickNow(e.data.kind);
    }
    if (!UB.names.on() || !GAS_VIEW.test(e.origin)) return;
    frames[id].askW = e.source; frames[id].askO = e.origin;
    giveNames(frames[id]);
  });
  /** 그 종류의 창이 다 열렸으면 고른 평가를 알려 준다 (아직이면 열린 뒤에) */
  var picks = {};
  function pickNow(id) {
    var f = frames[id];
    if (!f || !f.inW || !picks[id]) return;
    var key = picks[id];
    delete picks[id];
    try { f.inW.postMessage({ hub: 'pick', key: key }, f.inO); } catch (e) { /* 그 창의 처음 평가가 보인다 */ }
  }
  /** 다시 볼 때 : 링크가 지났던 앱, 오래(5시간) 덮어 두어 로그인이 끝났을 앱을 새로 연다 */
  function wakeFrames(away) {
    Object.keys(frames).forEach(function (k) { if (frames[k].old || (away > 5 * 3600e3 && !frames[k].hidden)) reopenFrame(k); });
  }
  function subjLink(id, role) { return UB.api('t.school', { app: id, role: role || 'teacher' }).then(function (r) { return r.url; }); }
  function subjPage(id, moved) {
    var a = SUBJ.filter(function (x) { return x[0] === id; })[0] || SUBJ[0];
    var app = a[0];
    id = app === 'assess' ? kindNow : app;
    if (!moved && frames[id]) return;   // 다시 그리기(돌아오기 · 새로 고침)에서는 띄운 앱을 건드리지 않는다
    var slot = h('div.subjslot');
    var win = function (role, label, cls) {
      var b = h('button.btn.small' + (cls || ''), { type: 'button', onclick: function () {
        UB.busy(b, openSubj(winLinks(app, role), a[2] + (role === 'test' ? ' · 테스트 학생' : ''), role !== 'test' && UB.names.on() ? UB.names.share() : null)).then(function (link) {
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
      status.textContent = '여는 중…';
      return fillFrame(id).then(function () { status.textContent = ''; }).catch(function (e) { status.textContent = ''; slot.textContent = ''; slot.appendChild(h('p.err', e.message)); });
    };
    var reload = h('button.btn.small.gray', { type: 'button', title: '이 화면을 새로 엽니다', onclick: load }, '새로 고침');
    page(h('div.shead.subjhead', h('h2.sr', a[2]), status, h('span.sp'), reload, win('test', '테스트 학생', '.gray'), win('teacher', '새 창', '.gray')), slot);
    var l = frameLayer();
    Object.keys(frames).forEach(function (k) { if (k !== id && !frames[k].hidden) { frames[k].hidden = true; frames[k].usedAt = Date.now(); } });
    document.body.classList.add('subj');
    l.hidden = false;
    var f = frames[id];
    if (!f) {
      frames[id] = subjFrame(a[2]);
      l.appendChild(frames[id]);
      load();
    } else if (f.old || Date.now() - (f.usedAt || 0) > 5 * 3600e3) {
      f.hidden = false;   // 오래 안 썼다 : 교과 앱 로그인이 끝났을 수 있어 새로 연다
      load();
    } else {
      f.hidden = false;
      f.usedAt = Date.now();
      status.textContent = '';
      if (f.contentWindow) poke(f.contentWindow, 0);
    }
  }

  function enter() {
    showName();
    drawMenus();
    UB.save('me', { me: me });
    var st = UB.saved('t.students');
    if (st) roster = st.data.list;
    window.onhashchange = route;
    route();
    setTimeout(prefetchAll, 600);
    setTimeout(inboxPull, 2500);
    UB.push.sync().catch(function () {});
    var hiddenAt = 0;
    document.onvisibilitychange = function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      var away = hiddenAt ? Date.now() - hiddenAt : 0;
      wakeFrames(away);
      if (me && away > 60000) { soft(); prefetchAll(); }
      inboxPull();
    };
  }
  /** 빨간 숫자 : c 안 읽은 대화 · a 확인 기다리는 출결 알림 (숫자가 아니면 그대로 둔다) */
  var dotVals = { c: 0, a: 0 };
  function dots(c, a, p) {
    if (typeof p === 'number') dotVals.p = p;
    if (typeof c === 'number') dotVals.c = c;
    if (typeof a === 'number') dotVals.a = a;
    [['dotC', dotVals.c], ['dotNC', dotVals.c], ['dotA', dotVals.a], ['dotNA', dotVals.a], ['dotP', dotVals.p || 0], ['dotT', dotVals.c + dotVals.a]].forEach(function (x) { var d = $(x[0]); if (d) { d.textContent = x[1]; d.hidden = !x[1]; } });
  }
  function route() {
    if (leaveHook) { leaveHook(); leaveHook = null; }   // 쓰던 메모는 저장하고 옮긴다
    closeModals();
    delete main.dataset.note;
    foldOpen = {};
    if (foldAsk) foldOpen[foldAsk] = true;
    foldAsk = '';
    if (!UB.lessons.keep()) window.scrollTo(0, 0);
    soft(true);
  }
  /** 지금 화면을 다시 (자리는 그대로) */
  function soft(moved) {
    if (!me) return;
    UB.gen++;
    var hash = location.hash || '#home';
    var parts = hash.slice(1).split('/');
    var top = '#' + parts[0];
    var key = top === '#subj' ? '#subj/' + (parts[1] || 'academic') : top, tab = top === '#push' || top === '#collect' ? '#n' : top === '#one' ? '#students' : key;
    Array.prototype.forEach.call(document.querySelectorAll('#side a, #tnav a'), function (a) {
      var on = a.getAttribute('data-k') === tab;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var on = document.querySelector('#side a.on');
    if (moved && on && on.scrollIntoView && wide.matches) on.scrollIntoView({ block: 'nearest' });
    topName();
    if (top !== '#view') viewMsg = null;
    if (top !== '#subj') hideFrames();
    var id = decodeURIComponent(parts.slice(1).join('/'));
    if (!hrefOn(key)) {
      hideFrames();
      return page(card(null, null, UB.state('empty', '숨겨 둔 기능입니다', '[설정 → 기능 켜고 끄기]에서 다시 켤 수 있습니다. 숨긴 기능은 학생 · 학부모 화면에도 보이지 않습니다.'),
        h('div.btns', h('a.btn', { href: '#settings/feat' }, '설정 열기'), h('a.btn.gray', { href: '#home' }, '홈으로'))));
    }
    ({ '#home': home, '#n': function () { return id ? noticeStatus(id) : notices(); }, '#push': pushPage, '#att': attendance,
      '#chat': function () { return chatPage(parts[1] || '', parts[2] || ''); }, '#contacts': function () { return chatPage('', ''); }, '#counsel': function () { return parts[1] === 'rec' ? recsPage(parts[2] || '') : counselPage(); },
      '#one': function () { return onePage(id); }, '#collect': function () { return collectPage(id); }, '#praise': praisePage,
      '#cal': classCal, '#todos': todos, '#students': students, '#settings': settings,
      '#past': function () { return UB.past({ list: me.past, parts: parts.map(decodeURIComponent), page: page }); },
      '#view': function () { return viewAs(parts.slice(1).join('/')); },
      '#lessons': function () { return UB.lessons.view({ parts: parts, page: page, note: '학생 앱에도 같은 [수업 자료]가 있습니다. 듣는 과목이 먼저 보이고, [설정 → 기능 켜고 끄기]에서 끌 수 있습니다.' }); },
      '#subj': function () {
        if (parts[1] === 'accounts') { location.replace('#students/acc'); return; }
        if (isKind(parts[1])) { setKind(parts[1]); location.replace('#subj/assess'); return; }   // 합치기 전의 주소
        return subjPage(parts[1] || 'academic', moved);
      },
    }[top] || home)();
  }

  /* ───────── 홈 ───────── */

  /*
   * 홈 (2026-12-22 선생님 요청) : 달력 + 옆에 메모 (고른 날 칸 · 빠른 추가는 없앰 : 날을 누르면 넣는 창, 일정을 누르면 고치기 · 완료 · 지우기)
   * 칸은 [설정 → 홈 꾸미기]에서 보일 것과 차례를 고른다 (설정 '홈 칸'). 숨긴 기능의 칸(급식 · 교과 업무)은 저절로 빠진다.
   */
  var HOME_CARDS = [['cal', '달력'], ['memo', '메모'], ['link', '링크'], ['meal', '급식'], ['today', '오늘의 업무'], ['soon', '다가오는 일정'], ['quick', '빠른 실행'], ['cls', '담임반 현황'], ['notices', '최근 공지'], ['subj', '교과 업무']];
  function homeCardsOn(id) { return id === 'meal' ? featOn('meal') : id === 'subj' ? subjTiles().length > 0 : true; }
  /** 홈 [교과 업무]의 큰 단추 : [주소, 그림, 이름, 작은 글] (2026-12-24 선생님 요청) */
  function subjTiles() {
    return [['#lessons', 'screen', '수업 자료', '수업 때 쓰는 화면']].concat(SUBJ.map(function (a) { return ['#subj/' + a[0], a[1], a[2], a[3]]; })).filter(function (t) { return hrefOn(t[0]); });
  }
  function homeName(id) { return HOME_CARDS.filter(function (x) { return x[0] === id; })[0][1]; }
  /** 빠른 실행에 넣을 수 있는 것 : [이름, 주소, 그림]. 앞의 여섯이 기본 (설정 '빠른 실행') */
  var QUICKS = [['새 공지', '#n', 'notice'], ['알림 보내기', '#push', 'send'], ['출결 적기', '#att', 'att'], ['화면 보기', '#view', 'eye'], ['상담 열기', '#counsel', 'clock'], ['학생 명단', '#students', 'person'],
    ['상담 기록', '#counsel/rec', 'note'], ['제출함', '#collect', 'task'], ['학생 모아 보기', '#one', 'class'],
    ['대화', '#chat', 'talk'], ['학급 달력', '#cal', 'cal'], ['교무수첩', '#todos', 'note'], ['메모', '#todos/notes', 'note'], ['완료한 일', '#todos/done', 'ok'],
    ['수업 자료', '#lessons', 'screen'], ['학업 관리', '#subj/academic', 'book'], ['수행평가', '#subj/assess', 'task'], ['학생 앱 QR코드', '#settings/link', 'qr']];
  function quickOrder(pick) {
    pick = pick || (me && me.quick ? splitList(me.quick).map(function (n) { return n === '걷을 것' ? '제출함' : /^(에세이|실험) 수행평가$/.test(n) ? '수행평가' : n; }) : null);   // 예전 이름으로 저장해 둔 것
    var on = QUICKS.filter(function (q) { return hrefOn(q[1].split('/').length > 1 && q[1].indexOf('#subj') !== 0 ? q[1].split('/')[0] : q[1]); });
    if (!pick || !pick.length) return on.filter(function (q) { return QUICKS.indexOf(q) < 6; });
    return on.filter(function (q) { return pick.indexOf(q[0]) >= 0; }).sort(function (a, b) { return pick.indexOf(a[0]) - pick.indexOf(b[0]); });
  }
  /** 보일 홈 칸 id 차례. 아이패드(mid · two)는 차례를 따로 정할 수 있고, 안 정했으면 PC 와 같되 교과 업무가 맨 앞 (2026-12-24 : 아이패드는 수업 · 수행평가용)
   *  저장된 이름 앞에 '-' 가 있으면 일부러 뺀 칸. 그 표시가 없는 새 칸은 저절로 넣는다 */
  function homeOrder(dev) {
    var pad = dev === 'mid' || dev === 'two', one = dev === 'one', own = pad && me && me.homePad ? splitList(me.homePad) : one && me && me.homePhone ? splitList(me.homePhone) : null;
    var saved = own || (me && me.homeCards ? splitList(me.homeCards) : []);
    var known = function (n) { return HOME_CARDS.some(function (c) { return c[1] === n; }); };
    var pick = saved.filter(known);
    if (!pick.length) pick = HOME_CARDS.map(function (c) { return c[1]; }).filter(function (n) { return saved.indexOf('-' + n) < 0; });
    var add = function (n, at) { if (pick.indexOf(n) < 0 && saved.indexOf('-' + n) < 0) pick.splice(at, 0, n); };
    if (pick.indexOf('오늘의 업무') >= 0) add('다가오는 일정', pick.indexOf('오늘의 업무') + 1);   // 예전에는 한 칸이었다
    add('링크', pick.indexOf('메모') >= 0 ? pick.indexOf('메모') + 1 : pick.length);   // 2026-12-24 : 메모에서 따로 뺐다
    add('교과 업무', pick.length);
    if (pad && !own) pick = padFirst(pick);
    if (one && !own) pick = phoneFirst(pick);
    return pick.map(homeId).filter(homeCardsOn);
  }
  function homeId(name) { return HOME_CARDS.filter(function (x) { return x[1] === name; })[0][0]; }
  /** 휴대폰은 한 줄이라 길다 : 바로 볼 것 넷을 앞으로 (2026-12-31). 휴대폰에서 홈을 꾸미면 그 차례대로 */
  function phoneFirst(names) { var a = ['달력', '오늘의 업무', '다가오는 일정', '빠른 실행'].filter(function (n) { return names.indexOf(n) >= 0; }); return a.concat(names.filter(function (n) { return a.indexOf(n) < 0; })); }
  function padFirst(names) { return names.filter(function (n) { return n === '교과 업무'; }).concat(names.filter(function (n) { return n !== '교과 업무'; })); }
  /** 다가오는 일정에 보일 개수 · 휴일 빼기 (설정 '다가오는 일정' : '7개, 휴일 빼기') */
  function soonOpt() {
    var v = String((me && me.soon) || ''), m = /\d+/.exec(v);
    return { n: m ? between(+m[0], 1, 30) : 7, off: !/휴일\s*(넣기|보이기)/.test(v) };
  }
  /* 홈 칸 크기 (2026-12-22 선생님 요청) : 설정 '홈 크기' = "달력:8x520, 메모:4 | 달력:7, 메모:5" — 앞은 PC, | 뒤는 아이패드(가로). 너비는 12칸 가운데 몇 칸, 높이는 px (없으면 내용만큼) */
  function between(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function homeSizes(v) {
    var parts = String(v === undefined ? (me && me.homeSize) || '' : v).split('|'), out = { pc: {}, mid: {} };
    ['pc', 'mid'].forEach(function (k, i) {
      splitList(parts[i]).forEach(function (t) {
        var m = /^(.+?)\s*:\s*(\d{1,2})(?:x(\d{2,4}))?$/.exec(t);
        var c = m && HOME_CARDS.filter(function (x) { return x[1] === m[1]; })[0];
        if (c) out[k][c[0]] = { w: between(+m[2], k === 'pc' ? 3 : 4, 12), h: m[3] ? between(+m[3], 160, 1600) : 0 };
      });
      // 예전에 정한 크기 : 오늘의 업무에 다가오는 일정이 함께 있던 때 → 너비는 같이, 높이는 내용만큼
      var o = out[k];
      if (o.today && !o.soon) { o.soon = { w: o.today.w, h: 0 }; o.today = { w: o.today.w, h: 0 }; }
    });
    return out;
  }
  function sizeText(z) {
    var one = function (o) { return HOME_CARDS.filter(function (c) { return o[c[0]]; }).map(function (c) { var x = o[c[0]]; return c[1] + ':' + x.w + (x.h ? 'x' + x.h : ''); }).join(', '); };
    var a = one(z.pc), b = one(z.mid);
    return b ? a + ' | ' + b : a;
  }
  /** 이 화면에서 홈을 어떻게 놓나 : pc(12칸) · mid(아이패드 가로, 12칸) · two(두 줄) · one(휴대폰 한 줄) */
  function homeDev() { var w = innerWidth; return w < 768 ? 'one' : w < 1024 ? 'two' : UB.pad || w < 1280 ? 'mid' : 'pc'; }   // 13형 아이패드는 가로가 1366 이다
  /** 칸마다 { w, h }. 아이패드 크기를 따로 정하지 않았으면 PC 것을 좁은 화면에 맞게 바꿔 쓴다 */
  function homeSpans(ids, z, dev) {
    var under = ids.indexOf('link');   // 메모 바로 뒤의 링크 : 크기를 안 정했으면 메모와 같은 너비 (달력 옆에 위아래로 놓이게)
    if (under < 1 || ids[under - 1] !== 'memo') under = -1;
    var pc = ids.map(function (id, i) { return z.pc[id] || { w: !id || id === 'subj' ? 12 : id === 'cal' ? 8 : i === under && z.pc.memo ? z.pc.memo.w : 4, h: 0 }; });
    if (dev === 'pc') return pc;
    if (dev === 'two') return (Object.keys(z.mid).length ? homeSpans(ids, z, 'mid') : pc).map(function (x) { return { w: x.w >= 7 ? 12 : 6, h: 0 }; });   // 세로로 들면 두 줄 (아이패드에서 정한 크기를 따른다)
    var mid = [], row = [];
    var close = function () {
      var sum = row.reduce(function (n, x) { return n + x.w; }, 0);
      row.forEach(function (x) {
        var w = 6;
        if (row.length === 1) w = Math.max(6, x.w);
        else if (row.length === 2 && sum === 12) { var small = Math.max(5, Math.min(row[0].w, row[1].w)); w = x.w >= 6 ? 12 - small : small; if (row[0].w === row[1].w) w = 6; }
        mid.push({ w: w, h: 0 });
      });
      row = [];
    };
    var stack = under > 1 && ids[under - 2] === 'cal' ? under : -1;
    pc.forEach(function (x, i) { if (i === stack) return; if (row.reduce(function (n, y) { return n + y.w; }, 0) + x.w > 12) close(); row.push(x); });
    close();
    if (stack > 0) mid.splice(stack, 0, { w: (z.mid.memo || mid[stack - 1]).w, h: 0 });
    return ids.map(function (id, i) { return z.mid[id] || mid[i]; });
  }
  var hmMonth = null, hmDay = null, hmParts = null;
  function home() {
    hmMonth = UB.today().slice(0, 7); hmDay = UB.today(); hmParts = null;
    showMany([['t.home'], ['calendar', monthBody(hmMonth)], ['t.list', { tab: 'todos' }], ['t.list', { tab: 'notes' }]], function (r, cached) { drawHome(r[0], cached); });
  }
  /** 달력만 저장해 둔 것으로 다시 그린다 */
  function homeCal(P) {   // P : 미리보기에서 그릴 때만 (그달 달력)
    P = P || hmParts;
    if (!P || !P.cal) return;
    var ym = P.ym || hmMonth;
    var c = UB.saved(UB.keyOf('calendar', monthBody(ym))), t = UB.saved(TODO_KEY);
    var move = function (n) {
      hmMonth = addMonth(ym, n);
      hmDay = hmMonth === UB.today().slice(0, 7) ? UB.today() : null;
      homeCal();
      UB.get('calendar', monthBody(hmMonth), function () { if (hmParts === P) homeCal(); }).catch(UB.oops);
    };
    P.cal.textContent = '';
    P.cal.appendChild(calTitle(ym, move, function () { hmMonth = UB.today().slice(0, 7); hmDay = UB.today(); homeCal(); }));
    if (!c || !t) { P.cal.appendChild(UB.wait()); return; }
    var mode = calModeOk(calMode('home', 'all'));
    P.cal.appendChild(modeSeg(mode, function (v) { setCalMode('home', v); homeCal(); }));
    var g = monthGrid(c.data, t.data, { ym: ym, day: hmDay, mode: mode, pick: function (day) { hmDay = day; homeCal(); dayModal(day, g.byDay, mode); } });
    P.cal.appendChild(g.grid);
    P.cal.appendChild(legend('· 날을 누르면 넣고, 일정을 누르면 고치기 · 완료 · 지우기, ' + DRAG_WORD, mode, c.data.neisError ? '나이스 : ' + c.data.neisError : ''));
  }
  /** 홈 메모 : 적는 대로 저절로 저장 (교무수첩 메모의 '홈 메모' 한 장) */
  var HOME_MEMO = '홈 메모';
  function memoCard() {
    var find = function () { var sv = UB.saved(NOTE_KEY); return sv && sv.data.list.filter(function (x) { return x.title === HOME_MEMO && !x.url; })[0]; };
    var n = find();
    var id = n ? n.id : '', last = n ? n.body || '' : '';
    var stat = h('span.small', n && n.updated ? '저장함 · ' + UB.when(n.updated) : '적으면 저절로 저장됩니다');
    var ta = h('textarea.memopad', { 'aria-label': '메모', maxLength: 20000, placeholder: '생각나는 것을 바로 적어 두세요.\n적는 대로 저절로 저장되고, 교무수첩 [메모]에서도 보입니다.' });
    ta.value = last;
    var timer = null, busy = false;
    var save = function () {
      timer = null;
      if (leaveHook === flush) leaveHook = null;
      var body = ta.value;
      if (body === last) return;
      if (busy) { timer = setTimeout(save, 700); return; }
      busy = true;
      stat.textContent = '저장 중…';
      UB.api('t.save', { tab: 'notes', row: { id: id, title: HOME_MEMO, body: body, tag: '', pinned: true } }).then(function (r) {
        busy = false; id = r.row.id; last = body;
        ensureSaved(NOTE_KEY);
        UB.patchSaved(NOTE_KEY, function (d) { d.list = d.list.filter(function (x) { return x.id !== r.row.id; }); d.list.unshift(r.row); });
        stat.textContent = '저장함 · ' + new Date().toTimeString().slice(0, 5);
      }, function (e) { busy = false; stat.textContent = '저장하지 못했습니다 · 다시 적으면 또 저장해 봅니다'; UB.oops(e); });
    };
    var flush = function () { if (timer) { clearTimeout(timer); save(); } };
    ta.addEventListener('input', function () { stat.textContent = '…'; clearTimeout(timer); timer = setTimeout(save, 900); leaveHook = flush; });
    ta.addEventListener('blur', flush);
    var c = card('메모', h('a.small', { href: '#todos/notes' }, '메모 모두'), ta, h('div.memofoot', stat));
    c.classList.add('memocard');
    /** 서버에서 새 내용이 오면 : 적는 중이 아닐 때만 바꾼다 */
    c.sync = function () {
      if (timer || busy || document.activeElement === ta) return;
      var x = find();
      if (x && x.body !== last) { id = x.id; last = x.body || ''; ta.value = last; stat.textContent = '저장함 · ' + UB.when(x.updated); }
    };
    return c;
  }
  /* 저장한 링크 (2026-12-24 선생님 요청) : 제목을 누르면 바로 새 창으로 열린다. 메모 표의 '링크' 열에 있다. 차례는 끌어서 정하고, 새것은 뒤에 붙는다 */
  function linkNotes(d) {
    if (!d) { var sv = UB.saved(NOTE_KEY); d = sv ? sv.data : { list: [] }; }
    return d.list.filter(function (n) { return n.url; }).sort(function (a, b) { return (a.created || '9') < (b.created || '9') ? -1 : (a.created || '9') > (b.created || '9') ? 1 : 0; }).sort(UB.byOrd(d.ord, function (n) { return n.id; }));
  }
  /** 홈 [링크] 칸 : 누르면 열리는 단추로 촘촘히. [고치기]를 누르면 끌어서 차례를 바꾸고, 눌러서 고치거나 지운다 */
  function linksCard() {
    var edit = false, box = h('div'), eb = h('button.linkbtn', { type: 'button', onclick: function () { edit = !edit; draw(); } });
    var draw = function () {
      var l = linkNotes();
      if (!l.length) edit = false;
      eb.hidden = !l.length;
      eb.textContent = edit ? '다 됐어요' : '고치기';
      box.textContent = '';
      if (!l.length) { box.appendChild(h('p.empty', '자주 여는 주소를 모아 두는 칸입니다. [링크 더하기]를 누르고 주소를 붙여 넣으세요.')); return; }
      if (!edit) {
        box.appendChild(h('div.lktiles', l.map(function (n) {
          return h('a.lktile', { href: n.url, target: '_blank', rel: 'noopener', title: n.title + '\n' + n.url }, h('span.lkic', { 'aria-hidden': 'true' }, String(n.title).trim().charAt(0)), h('span.t', n.title));
        })));
        return;
      }
      var ul = sortable(l.map(function (n) {
        return [n.id, n.title, h('button.row.irow', { type: 'button', onclick: function () { linkModal(n); } }, h('div.t', h('b', n.title), h('span.small', hostOf(n.url))))];
      }), function (ids) { setOrd('links', ids); });
      box.appendChild(h('p.small', '끌어서 차례를 바꾸고, 눌러서 고치거나 지웁니다.'));
      box.appendChild(ul);
    };
    var c = card('링크', h('span.lkhead', eb, h('button.btn.small.ghost', { type: 'button', onclick: function () { linkModal(); } }, UB.icl('plus', '링크 더하기'))), box);
    c.classList.add('linkcard');
    draw();
    c.sync = function () { if (!box.querySelector('.sorting')) draw(); };
    return c;
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function linkRow(n) {
    return h('li.lnk', h('a.lnkgo', { href: n.url, target: '_blank', rel: 'noopener', title: n.url }, UB.icon('link'), h('span.t', h('b', n.title), n.title === hostOf(n.url) ? null : h('span.small', hostOf(n.url)))),
      h('button.btn.small.ghost', { type: 'button', 'aria-label': n.title + ' 고치기', onclick: function () { linkModal(n); } }, '고치기'));
  }
  /** 적은 주소를 다듬는다 : https:// 를 빠뜨렸으면 붙이고, 인터넷 주소가 아니면 '' */
  function cleanUrl(v) {
    v = String(v || '').trim();
    if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
    return /^https?:\/\/[^\s<>"]+$/i.test(v) && /[.:]/.test(hostOf(v)) ? v : '';
  }
  /** 링크 저장 · 고치기 창 */
  function linkModal(n) {
    var url = h('input', { type: 'text', inputMode: 'url', maxLength: 2000, placeholder: 'https://', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, value: n ? n.url : '' });
    var title = h('input', { type: 'text', maxLength: 100, placeholder: '예 : 나이스 · 수행평가 채점표', value: n ? n.title : '' });
    var btn = h('button.btn', { type: 'submit' }, '저장');
    var put = function (row, gone) {
      ensureSaved(NOTE_KEY);
      UB.patchSaved(NOTE_KEY, function (d) { d.list = d.list.filter(function (x) { return x.id !== gone; }); if (row) d.list.unshift(row); });
      redrawNotebook();
      if (hmParts && hmParts.link) hmParts.link.sync();
    };
    var del = n ? h('button.btn.danger', { type: 'button', onclick: function () {
      sure(del, '정말 지울까요?', function () {
        m.close(); put(null, n.id);
        UB.api('t.del', { tab: 'notes', id: n.id }).then(function () { UB.toast('링크를 지웠습니다'); }, function (e) { put(n, n.id); UB.oops(e); });
      });
    } }, '지우기') : null;
    var m = modal(n ? '링크 고치기' : '링크 저장', h('form.mform', { onsubmit: function (e) {
      e.preventDefault();
      var u = cleanUrl(url.value);
      if (!u) { UB.toast('링크 주소를 확인해 주세요 (https:// 로 시작하는 인터넷 주소)', true); url.focus(); return; }
      UB.busy(btn, UB.api('t.save', { tab: 'notes', row: { id: n ? n.id : undefined, title: title.value.trim() || hostOf(u), body: n ? n.body || '' : '', tag: n ? n.tag || '' : '', pinned: !!(n && n.pinned), url: u } })).then(function (r) {
        m.close(); put(r.row, r.row.id);
        UB.toast('링크를 저장했습니다. 제목을 누르면 열립니다');
      }).catch(UB.oops);
    } }, h('label.f', '주소'), url, h('label.f', '제목 (비우면 사이트 이름)'), title, h('div.btns', btn, del)), { focus: url });
  }
  /** 급식 : 오늘 (없으면 다음에 급식이 있는 날) */
  function mealCard(r) {
    var body;
    if (r.mealError) body = h('div', h('p.err', '급식을 불러오지 못했습니다 : ' + r.mealError), h('p.small', h('a', { href: '#settings/neis' }, '설정 → 나이스 연결 · 인증키'), '를 확인해 주세요.'));
    else if (r.meal && r.meal.length) body = mealBox(r.meal);
    else if (r.mealNext) body = h('div', h('p.small', '오늘은 급식이 없습니다. 다음 급식 : ' + UB.dayLabel(r.mealNext.date)), mealBox(r.mealNext.list));
    else if (r.meal) body = h('p.empty', '이번 주 급식 정보가 없습니다 (방학 · 휴일이거나 나이스에 아직 올라오지 않음)');
    else body = h('p.empty', '급식을 가져오지 않습니다. [설정 → 기능 켜고 끄기]에서 급식을 켜세요.');
    var c = card('오늘 급식', h('span.small', UB.dayLabel(r.today)), body);
    c.classList.add('mealcard');
    return c;
  }
  /* 홈 안내 (학생 명단 넣기 · 이 기기 알림 · 앱 설치) : 한 번 고르면 다시 안 뜬다 (2026-12-22 선생님 요청).
   * 서버 설정 '닫은 홈 안내'에 적으므로 다른 기기에서도 안 뜬다. [설정 → 홈 꾸미기]에서 다시 켠다 */
  var TIPS = [['명단', '학생 명단 넣기 안내', '명단이 비어 있을 때만 보입니다'], ['알림', '이 기기에서 알림 받기 안내', '이 기기의 알림이 꺼져 있을 때만 보입니다'], ['설치', '앱으로 설치하기 안내', '앱으로 설치하지 않았을 때만 보입니다']];
  function tipOn(k) { return splitList(me && me.tipsOff).indexOf(k) < 0; }
  function tipSet(k, on) {
    var l = splitList(me.tipsOff).filter(function (x) { return x !== k; });
    if (!on) l.push(k);
    me.tipsOff = l.join(',');
    UB.save('me', { me: me });
    return UB.api('t.settingsSave', { values: { '닫은 홈 안내': me.tipsOff } }).then(function () { UB.stale('t.settings', 'me'); }).catch(UB.oops);
  }
  function tipClose(k, el) {
    if (el) el.remove();
    tipSet(k, false);
    UB.toast('이제 홈에 안 뜹니다. [설정 → 홈 꾸미기]에서 다시 켤 수 있습니다');
  }
  function installTip() {
    var c = tipOn('설치') ? UB.installCard('알림') : null;
    if (c) c.appendChild(h('div.btns', h('button.btn.small.gray', { type: 'button', onclick: function () { tipClose('설치', c); } }, '다시 안 보기')));
    return c;
  }
  function drawHome(r, cached) {
    dots(r.chatNew || 0, r.attNew || 0, r.praiseNew || 0);
    if (!cached && r.me && me) Object.assign(me, r.me);   // 다른 기기에서 바꾼 홈 꾸미기를 바로 따른다
    var keep = hmParts && hmParts.memo && main.contains(hmParts.memo) ? hmParts.memo : null;
    hmParts = { cal: h('div'), memo: keep };
    var build = homeBuild(r, hmParts, quickOrder(), soonOpt()), dev = homeDev();
    hmParts.dev = dev;
    var cards = homeOrder(dev).map(function (k) { var c = build[k](); c.dataset.hc = k; return c; });
    var bento = h('div.bento', cards.length ? cards : card(null, null, h('p.empty', '홈에 보일 칸이 없습니다. '), h('a', { href: '#settings/home' }, '설정 → 홈 꾸미기')));
    // 학생 명단이 비어 있으면 : 가장 먼저 할 일
    var first = r.students || !tipOn('명단') ? null : h('div.card.primary.big#tipRoster', h('div.state', UB.icon('person'), h('div', h('b', '먼저 학생 명단을 넣어 주세요'), h('p', '명단이 있어야 학생이 로그인하고, 출결 · 상담 · 대화를 쓸 수 있습니다.'),
      h('div.btns', h('a.btn', { href: '#students', onclick: function () { tipSet('명단', false); } }, '학생 명단 넣기'), h('button.btn.ghost.nomore', { type: 'button', onclick: function () { tipClose('명단', first); } }, '다시 안 보기')))));
    page(first, bento, h('div.tips', myPushCard(), installTip()),
      h('div.homefoot', cached ? h('p.small.sys', UB.icon('info'), ' 저장해 둔 내용 · 새 내용을 받는 중') : h('p.small.sys', UB.icon('ok'), ' 서버 연결 정상 · ' + new Date().toTimeString().slice(0, 5) + ' 확인'), verLink(),
      h('p.small.homeedit', h('a', { href: '#settings/home' }, UB.icon('set'), ' 홈 꾸미기'))));
    homeCal();
    pack(bento, homeSizes());
  }
  /** 이 기기의 화면 번호 · 새 버전 확인 (2026-12-24 선생님 요청 : 고친 것을 바로 볼 수 있게) */
  function verLink() {
    var num = h('span'), b = h('button.linkbtn', { type: 'button', onclick: function () {
      b.disabled = true;
      UB.swCheck().then(function (more) {
        if (more) return UB.toast('새 버전을 받고 있습니다. 다 받으면 저절로 바뀝니다');
        b.disabled = false;
        UB.toast('지금이 가장 새 버전입니다');
      }, function () { b.disabled = false; UB.toast('확인하지 못했습니다. 인터넷 연결을 봐 주세요', true); });
    } }, '새 버전 확인');
    UB.swVer().then(function (v) { if (v) num.textContent = '화면 ' + v + ' · '; });
    return h('p.small.ver', num, b);
  }
  /** 다가오는 일정 (2026-12-22 선생님 요청) : 날이 지난 할 일 → 오늘 → 가까운 것부터. noOff : 휴일은 빼기 (2026-12-24) */
  function soonList(r, today, noOff) {
    var sv = UB.saved(TODO_KEY);   // 할 일은 저장해 둔 목록에서 (넣거나 끝내면 바로 바뀌게)
    var todos = sv && sv.data.list ? sv.data.list.filter(function (t) { return !t.done && t.due; }) : (r.todos || []).concat(r.soonTodos || []);
    return (r.week || []).concat(r.later || []).filter(function (e) { return (e.end || e.date) >= today && !(noOff && e.off); }).map(function (e) { return { d: e.date < today ? today : e.date, h: e.time || '', x: { e: e } }; })
      .concat(todos.map(function (t) { return { d: t.due, h: '', x: { t: t } }; }))
      .sort(function (a, b) { return a.d !== b.d ? (a.d < b.d ? -1 : 1) : (r.ord && r.ord[a.d] ? UB.byOrd(r.ord[a.d], itemKey)(a.x, b.x) : 0) || (a.h < b.h ? -1 : a.h > b.h ? 1 : 0); });
  }
  function soonRow(o) {
    var x = o.x, e = x.e, t = x.t, late = t && o.d < UB.today();
    return h('li', h('button.row.irow', { type: 'button', onclick: function () { openItem(x); } }, late ? h('span.dd.late', '지남') : UB.ddTag(o.d),
      h('div.t', h('b', star(t), (t || e).title), h('span.small', UB.md(t ? t.due : e.date), e && e.end ? ' ~ ' + UB.md(e.end) : '', e && e.time ? ' ' + timeWord(e.time) : '', ' ', e ? kindTag(e) : h('span.tag.yel', '나만')))));
  }
  /** 홈 칸 만들기 : { 칸 id : 만드는 함수 }. P = { cal, memo } 자리, quicks = 빠른 실행에 넣을 것, so = 다가오는 일정 설정 { n, off } */
  function homeBuild(r, P, quicks, so) {
    var sv = UB.saved('t.home');
    var asOf = '우리 반 · ' + (sv ? new Date(sv.at).toTimeString().slice(0, 5) : '지금') + ' 기준';
    var today = UB.today();
    return {
      cal: function () { var c = h('div.card.calcard', P.cal); c.classList.add('s8'); return c; },
      memo: function () { if (!P.memo) P.memo = memoCard(); else P.memo.sync(); P.memo.classList.add('s4'); return P.memo; },
      link: function () { if (!P.link) P.link = linksCard(); else P.link.sync(); P.link.classList.add('s4'); return P.link; },
      meal: function () { var c = mealCard(r); c.classList.add('s4'); return c; },
      today: function () {
        var rows = [
          featOn('chat') ? h('li', h('a.row', { href: '#chat' }, h('span.mic', UB.icon('talk')), h('div.t', h('b', '학생 · 학부모 대화')), h('span.tag' + (r.chatNew ? '.red' : '.gray'), '안 읽음 ' + (r.chatNew || 0)))) : null,
          featOn('att') ? h('li', h('a.row', { href: '#att' }, h('span.mic', UB.icon('att')), h('div.t', h('b', '알려 온 출결 (확인 전)')), h('span.tag' + (r.attNew ? '.red' : '.gray'), (r.attNew || 0) + '건'))) : null,
          featOn('counsel') ? h('li', h('a.row', { href: '#counsel' }, h('span.mic', UB.icon('clock')), h('div.t', h('b', '다음 상담'),
            h('span.small', r.counselNext && r.counselNext.length ? UB.md(r.counselNext[0].date) + ' ' + r.counselNext[0].time + ' · ' + stName(r.counselNext[0]) + (r.counselNext[0].by === '학부모' ? ' 학부모' : '') : '예약 없음')), r.counselWait ? h('span.tag.yel', '기다림 ' + r.counselWait + '명') : null)) : null,
          featOn('collect') && r.collects && (r.collects.n || r.collects.docs) ? h('li', h('a.row', { href: '#collect' + (r.collects.first ? '' : '/docs') }, h('span.mic', UB.icon('task')), h('div.t', h('b', '제출함'), h('span.small', collectWord(r.collects))),
            r.collects.first ? h('span.tag.yel', r.collects.first.left + '명 남음') : h('span.tag.yel', r.collects.docs + '명'))) : null,
          featOn('praise') && r.praiseNew ? h('li', h('a.row', { href: '#praise' }, h('span.mic', UB.icon('heart')), h('div.t', h('b', '올리기를 기다리는 칭찬')), h('span.tag.red', r.praiseNew + '개'))) : null,
        ].filter(Boolean);
        var c = card('오늘의 업무', null, h('p.sub', asOf), rows.length ? h('ul.list', rows) : h('p.empty', '챙길 업무가 없습니다'));
        c.classList.add('s4'); return c;
      },
      soon: function () {
        var slot = h('div');
        /** 서버에 묻지 않고 저장해 둔 것으로 다시 그린다 */
        P.soon = function (now) {
          var soon = soonList(now || r, today, so.off);
          slot.textContent = '';
          slot.appendChild(soon.length ? h('ul.list.soon', soon.slice(0, so.n).map(soonRow)) : h('p.empty', '다가오는 일정이 없습니다'));
          if (soon.length > so.n) slot.appendChild(h('p.small', h('a', { href: '#todos/cal' }, '이 뒤로 ' + (soon.length - so.n) + '개 더 · 달력에서 보기')));
        };
        P.soon();
        var c = card('다가오는 일정', h('a.small', { href: '#todos' }, '교무수첩'), slot);
        c.classList.add('s4'); return c;
      },
      subj: subjCard,
      quick: function () {
        var c = card('빠른 실행', null, quicks.length ? h('div.qacts', quicks.map(function (q) { return h('a.qact', { href: q[1], onclick: function () { foldAsk = q[1]; } }, h('span.mic', UB.icon(q[2])), q[0]); }))
          : h('p.empty', '넣은 것이 없습니다. [설정 → 홈 꾸미기]에서 고르세요.'));
        c.classList.add('s4', 'qrun'); return c;
      },
      cls: function () {
        var c = card('담임반 현황', h('a.small', { href: '#students' }, '명단'), h('p.sub', asOf),
          h('div.totals', h('div.tot', h('span.small', '학생'), h('b.stat', r.students)), h('div.tot', h('span.small', '학생 알림'), h('b.stat', r.devices.s)),
            h('div.tot', h('span.small', '학부모 알림'), h('b.stat', r.devices.p)), h('div.tot', h('span.small', '내 기기'), h('b.stat', r.devices.t))),
          r.students ? null : h('p.err', '학생 명단이 비어 있습니다.'));
        c.classList.add('s4'); return c;
      },
      notices: function () {
        var c = card('최근 공지', h('a.small', { href: '#n' }, '모두'), r.notices.length ? h('ul.list', r.notices.map(noticeRow)) : h('p.empty', '공지가 없습니다'));
        c.classList.add('s4'); return c;
      },
    };
  }
  /** 홈 [교과 업무] (2026-12-24 선생님 요청 : 아이패드는 수업 · 수행평가용) : 큰 바로가기 + 과목 바로 열기 + 최근에 연 수업 */
  function subjCard() {
    var c = card('교과 업무', null, h('div.stilebox', h('div.stiles', subjTiles().map(function (t) {
      return h('a.stile', { href: t[0] }, h('span.mic', UB.icon(t[1])), h('span.t', h('b', t[2]), h('span.small', t[3])));
    }))));
    c.classList.add('s4', 'subjcard');
    if (featOn('lesson')) {
      var pills = h('div.qpills'), seen = h('div.srecent'), more = h('div.smore', { hidden: true }, pills, seen);
      c.appendChild(more);
      var draw = function (d) {
        pills.textContent = ''; seen.textContent = '';
        if (!d) return;
        d.subjects.forEach(function (s) { pills.appendChild(h('a.qpill', { href: '#lessons/' + s.id }, s.name)); });
        UB.lessons.recent(d, 3).forEach(function (x) { seen.appendChild(h('a.row', { href: x.href }, h('span.small', '최근'), h('b', x.no + ' ' + x.title), h('span.small', x.sub))); });
        more.hidden = !pills.firstChild;
      };
      UB.lessons.load(draw);
    }
    return c;
  }
  /** 홈 칸을 빈틈없이 쌓는다 : 칸마다 제 높이만큼 줄을 차지하게 (휴대폰은 한 줄이라 그대로) */
  var packRO = null;
  /** z = homeSizes(), view = 미리보기일 때 { dev, after } (없으면 이 화면 크기대로) */
  function pack(box, z, view) {
    if (packRO) { packRO.disconnect(); packRO = null; }
    var fit = function () {
      var dev = view ? view.dev : homeDev(), many = dev !== 'one';
      var list = Array.prototype.slice.call(box.children);
      var sp = homeSpans(list.map(function (c) { return c.dataset.hc; }), z, dev === 'one' ? 'pc' : dev);
      if (!view && hmParts && hmParts.dev && hmParts.dev !== dev && main.contains(box)) {   // 아이패드를 돌리거나 창 크기가 바뀌면 그 화면의 차례로
        hmParts.dev = dev;
        homeOrder(dev).forEach(function (id) { var c = list.filter(function (x) { return x.dataset.hc === id; })[0]; if (c) box.appendChild(c); });
        list = Array.prototype.slice.call(box.children);
        sp = homeSpans(list.map(function (c) { return c.dataset.hc; }), z, dev === 'one' ? 'pc' : dev);
      }
      box.classList.toggle('pack', many);
      list.forEach(function (c, i) {
        var col = many ? 'span ' + sp[i].w : 'span 12', tall = many && sp[i].h ? sp[i].h + 'px' : '';
        if (c.style.gridColumnEnd !== col) { c.style.gridColumnStart = 'auto'; c.style.gridColumnEnd = col; }
        if (c.style.height !== tall) c.style.height = tall;
        c.classList.toggle('fixh', !!tall);
      });
      list.forEach(function (c, i) {
        // 아이패드 가로 : 달력 옆의 메모 · 링크는 달력 높이에 맞춘다 (옆이 비어 보이지 않게). 둘이 이어지면 위아래로 놓고 뒤의 것이 남는 높이를 채운다
        var side = function (j) { return j > 0 && list[j] && !sp[j].h && (list[j].dataset.hc === 'memo' || list[j].dataset.hc === 'link'); };
        var after = i, high = function (x) { return Math.ceil((x.offsetHeight + 16) / 4); };
        while (side(after)) after--;
        var cal = dev === 'mid' && side(i) && !side(i + 1) && list[after].dataset.hc === 'cal' && list.slice(after + 1, i + 1).every(function (x, j) { return sp[after + 1 + j].w + sp[after].w <= 12 && sp[after + 1 + j].w === sp[i].w; }) ? list[after] : null;
        c.classList.remove('fill');
        var want = high(c), room = cal ? high(cal) - list.slice(after + 1, i).reduce(function (n, x) { return n + high(x); }, 0) : 0;
        var beside = room > want;
        c.classList.toggle('fill', beside);
        var span = many ? 'span ' + (beside ? room : want) : '';
        if (c.style.gridRowEnd !== span) c.style.gridRowEnd = span;
      });
      if (view && view.after) view.after();
    };
    box.fit = fit;
    fit();
    if (!window.ResizeObserver) return;
    packRO = new ResizeObserver(fit);
    packRO.observe(box);
    Array.prototype.forEach.call(box.children, function (c) { packRO.observe(c); });
  }
  function myPushCard() {
    var st = UB.push.state();
    if (st === 'granted' || st === 'unsupported' || st === 'off' || !tipOn('알림')) return null;
    var b = h('button.btn', { onclick: function () { UB.busy(b, UB.push.enable()).then(function () { UB.toast('이 기기에서 알림을 받습니다. 다른 기기는 그 기기의 [설정 → 이 기기 알림]에서 켜세요'); c.remove(); tipSet('알림', false); }).catch(UB.oops); } }, UB.icl('bell', '이 기기에서 알림 받기'));
    var no = h('button.btn.gray', { type: 'button', onclick: function () { tipClose('알림', c); } }, st === 'denied' ? '다시 안 보기' : '받지 않기');
    var c = card(null, null, h('p', '학생 · 학부모 대화와 출결 알림 · 상담 예약이 오면 이 기기로 알려 드립니다 (이름 · 내용은 숨김).'), st === 'denied' ? h('p.err', '이 기기의 알림이 막혀 있습니다 (브라우저 설정).') : null, h('div.btns', st === 'denied' ? null : b, no));
    c.id = 'tipPush';
    return c;
  }
  var mealBox = UB.meals;

  /* ───────── 공지 ───────── */

  /** 과목마다 단추 하나 (여러 과목을 함께 골라도 된다). picked : 고른 과목 이름 목록 (바로 고쳐진다) */
  function subjPills(subjects, picked, note) {
    if (!subjects.length) return h('p.small', '과목이 없습니다. [학생 명단 · 계정]의 교과 계정에 수강 과목을 넣으면 나옵니다.');
    return h('div', h('div.qpills.subjp', { role: 'group', 'aria-label': '과목 고르기' }, subjects.map(function (x) {
      var on = function () { return picked.indexOf(x.name) >= 0; };
      var b = h('button.qpill' + (on() ? '.on' : ''), { type: 'button', 'aria-pressed': String(on()), onclick: function () {
        if (on()) picked.splice(picked.indexOf(x.name), 1); else picked.push(x.name);
        b.classList.toggle('on', on()); b.setAttribute('aria-pressed', String(on()));
        main.dataset.dirty = '1';
      } }, x.name, h('span.small', ' ' + x.n + '명'));
      return b;
    })), h('p.small', note || '고른 과목을 듣는 학생에게만 갑니다. 우리 반이 아닌 학생도 받고, 학부모에게는 보이지 않습니다.'));
  }
  /** 고를 수 있는 학생 무리 : 우리 반, 그리고 다른 반 학생도 있으면 과목마다 듣는 학생 → [{ name, list : [{ sid, label, k }] }] */
  function peopleGroups() {
    var mine = {}, out = [], any = false, by = {}, sv = me.school && UB.saved('t.accounts');
    roster.forEach(function (s) { mine[s.sid] = { sid: s.sid, label: stName(s), k: false }; });
    if (roster.length) out.push({ name: '우리 반', list: roster.map(function (s) { return mine[s.sid]; }) });
    (sv && sv.data.list || []).forEach(function (x) {
      if (x.left || (x.cls && (!mine[x.sid] || x.other))) return;   // 전출 · 자퇴, 우리 반과 학번만 같은 지난 계정은 뺀다
      var p = mine[x.sid] || { sid: x.sid, label: x.sid + ' ' + x.name, k: true };
      if (p.k) any = true;
      (x.subjects.length ? x.subjects : ['과목 없음']).forEach(function (n) { (by[n] = by[n] || []).push(p); });
    });
    if (any) (sv.data.subjects || []).concat('과목 없음').forEach(function (n) { if (by[n]) out.push({ name: n, list: by[n].sort(function (a, b) { return a.sid < b.sid ? -1 : 1; }) }); });
    return out;
  }
  /** 학번 20301 → '2학년 3반' (다섯 자리 학번만) */
  function classWord(sid) { return /^\d{5}$/.test(sid) ? +sid[0] + '학년 ' + +sid.slice(1, 3) + '반' : ''; }
  /** 학생마다 단추 하나. picked : 고른 학번 목록 (바로 고쳐진다), who() : 받는 쪽 s · p · sp, note(sid) : 이름 옆 작은 글 */
  function peoplePills(picked, who, note) {
    var groups = peopleGroups(), all = {}, cur = null, q = '';
    if (!groups.length) return h('div', h('p.small', '고를 학생이 없습니다. 우리 반 명단이나 교과 계정을 먼저 넣어 주세요.'), h('div.btns', h('a.btn.small', { href: '#students' }, '학생 명단 · 계정 열기')));
    groups.forEach(function (g) { g.list.forEach(function (p) { all[p.sid] = p; }); });
    var count = h('span.small'), names = h('p.small.picked'), tabs = h('div.calmode.pgroups', { role: 'group', 'aria-label': '학생 무리' }), list = h('div.peoplep', { role: 'group', 'aria-label': '학생 고르기' }), hint = h('p.small');
    var find = h('input.pfind', { type: 'search', placeholder: '이름 · 학번으로 찾기', 'aria-label': '학생 찾기', autocomplete: 'off', oninput: function () { q = find.value.replace(/\s+/g, ''); draw(); } });
    var usable = function () { var p = who && who() === 'p'; return groups.map(function (g) { return { name: g.name, list: p ? g.list.filter(function (x) { return !x.k; }) : g.list }; }).filter(function (g) { return g.list.length && (!p || g.name === '우리 반'); }); };
    var shown = function () {
      var gs = usable(), seen = {};
      if (!gs.length) return [];
      if (!q) return (gs.filter(function (g) { return g.name === cur; })[0] || gs[0]).list;
      var out = [];
      gs.forEach(function (g) { g.list.forEach(function (p) { if (!seen[p.sid] && (p.sid + p.label).replace(/\s+/g, '').indexOf(q) >= 0) { seen[p.sid] = 1; out.push(p); } }); });
      return out;
    };
    var sync = function () {
      Array.prototype.forEach.call(list.querySelectorAll('.qpill'), function (b) { var on = picked.indexOf(b.sid) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      count.textContent = picked.length ? picked.length + '명 고름' : '받을 학생을 눌러 주세요';
      names.hidden = !picked.length || groups.length < 2;   // 다른 무리에서 고른 사람도 한눈에
      names.textContent = '고른 학생 : ' + picked.slice(0, 12).map(function (s) { return all[s] ? all[s].label : s; }).join(', ') + (picked.length > 12 ? ' 외 ' + (picked.length - 12) + '명' : '');
    };
    var draw = function () {
      var gs = usable(), l = shown(), last = '';
      if (!gs.some(function (g) { return g.name === cur; })) cur = gs.length ? gs[0].name : null;
      tabs.textContent = ''; tabs.hidden = gs.length < 2;
      gs.forEach(function (g) {
        var on = g.name === cur && !q;
        tabs.appendChild(h('button' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), onclick: function () { cur = g.name; q = find.value = ''; draw(); } }, g.name + ' ' + g.list.length));
      });
      find.hidden = groups.length < 2;
      list.textContent = '';
      var box = null, heads = l.some(function (p) { return p.k; });
      l.forEach(function (p) {
        var c = heads ? classWord(p.sid) : '';
        if (!box || c !== last) { last = c; if (c) list.appendChild(h('div.phead', c)); box = list.appendChild(h('div.qpills')); }
        var b = h('button.qpill', { type: 'button', onclick: function () { var i = picked.indexOf(p.sid); if (i >= 0) picked.splice(i, 1); else picked.push(p.sid); main.dataset.dirty = '1'; sync(); } }, p.label, note ? h('span.small', ' ' + note(p)) : null);
        b.sid = p.sid;
        box.appendChild(b);
      });
      if (!l.length) list.appendChild(h('p.small', q ? '찾는 학생이 없습니다.' : '우리 반 명단이 비어 있어 학부모에게 보낼 수 없습니다.'));
      var w = who ? who() : 's', others = groups.length > 1;
      hint.textContent = !others || w === 's' ? '' : w === 'p' ? '학부모에게는 우리 반만 보낼 수 있습니다. 다른 반 학생은 학부모 연결이 없습니다.' : '다른 반 학생은 학생에게만 갑니다 (학부모 연결이 없습니다).';
      hint.hidden = !hint.textContent;
      sync();
    };
    var box = h('div', h('div.pickbar', count, h('button.btn.small.ghost', { type: 'button', onclick: function () { shown().forEach(function (p) { if (picked.indexOf(p.sid) < 0) picked.push(p.sid); }); main.dataset.dirty = '1'; sync(); } }, '모두'),
      h('button.btn.small.ghost', { type: 'button', onclick: function () { picked.splice(0, picked.length); sync(); } }, '모두 빼기'), find), tabs, names, list, hint);
    /** 받는 쪽이 바뀌면 : 학부모에게만이면 다른 반 학생은 뺀다 */
    box.again = function () { if (who && who() === 'p') for (var i = picked.length - 1; i >= 0; i--) if (all[picked[i]] && all[picked[i]].k) picked.splice(i, 1); draw(); };
    var first = picked.length && groups.filter(function (g) { return g.list.some(function (p) { return p.sid === picked[0]; }); })[0];
    cur = first ? first.name : groups[0].name;
    draw();
    return box;
  }
  /** 학생 고르기에 쓸 교과 계정 (연결해 두었을 때만) */
  function acctCall() { return me.school ? [['t.accounts']] : []; }
  /** 이 공지를 받는 쪽 : s 학생 · p 학부모 · sp 둘 다 (예전에 저장해 둔 목록에는 roles 가 없다) */
  function rolesOf(n) { return n.roles || (n.target === '학생' ? 's' : n.target === '학부모' ? 'p' : 'sp'); }
  function noticeRow(n) {
    var ro = rolesOf(n), who = ro === 'p' ? n.pRead : n.sRead;
    var stat = ro === 'sp' ? '학생 ' + n.sRead + ' · 학부모 ' + n.pRead + ' / ' + n.students : '읽음 ' + who + ' / ' + n.students;
    if (n.ack) stat += ' · 답 ' + (n.sAns + n.pAns);
    if (n.col) stat += ' · 종이 ' + (n.col.all - n.col.left) + ' / ' + n.col.all + '명 냄';
    return h('li', h('a.row', { href: '#n/' + n.id }, h('div.t', h('b', n.title),
      h('span.small', UB.when(n.at), ' · ', n.to || n.target, ' · ', stat, ' '),
      n.kind === '가정통신문' ? h('span.tag.yel', '가정통신문') : null, ' ',
      n.due ? h('span.tag' + (n.due < UB.today() ? '.gray' : ''), UB.md(n.due) + '까지') : null, ' ',
      n.state === '숨김' ? h('span.tag.gray', '숨김') : !n.live ? h('span.tag.yel', '예약 ' + UB.when(n.at)) : null, ' ',
      n.important ? h('span.tag' + (n.pushed ? '.green' : '.gray'), n.pushed ? '알림 보냄' : '알림 예정') : null)));
  }
  /** 공지 · 알림 메뉴 안의 세 칸 : 공지(가정통신문) / 제출함 (누가 냈나) / 글 없이 알림만 보내기 (2026-12-24 선생님 요청 : 걷을 것을 여기로, 이름은 제출함) */
  function noticeTabs(on) {
    var tabs = [['#n', 'notice', '공지 · 가정통신문'], ['#collect', 'task', '제출함'], ['#push', 'send', '알림만 보내기']].filter(function (x) { return hrefOn(x[0]); });
    if (tabs.length < 2) return null;
    return UB.subnav('공지 · 알림', tabs, on);
  }
  function notices(edit) {
    var ask = !!noticeAsk || !!edit;
    showMany([['t.notices'], ['t.students']].concat(acctCall()), function (rr) {
      var r = rr[0];
      roster = rr[1].list;
      page(noticeTabs('#n'), h('div.cols', fold('#n', 'notice', '새 공지 쓰기', noticeForm(edit), ask), card('공지 목록', null, r.list.length ? h('ul.list', r.list.map(noticeRow)) : h('p.empty', '아직 공지가 없습니다'))));
    });
  }
  var noticeAsk = '';   // [제출함]에서 [공지로 알리고 받기]를 누르고 온 것
  function noticeForm(n) {
    n = n || { kind: noticeAsk ? '가정통신문' : '공지', target: '전체', ack: '', paper: !!noticeAsk, important: true };
    noticeAsk = '';
    var files = (n.fileList || []).slice();
    var kind = seg('kind', ['공지', '가정통신문'], n.kind, function () {});
    // 누구에게 : 모두 · 학생 · 학부모 · 과목 듣는 학생 (과목마다) · 학생 골라서 (12-22 선생님 요청)
    var sn = UB.saved('t.notices'), subjects = (sn && sn.data.subjects) || [];
    var subs = String(n.target || '').indexOf('수업:') === 0 ? splitList(n.target.slice(3)) : [], sids = n.pick ? n.pick.sids.slice() : [], pickWho = n.pick ? n.pick.who : 's';
    var mode = n.pick ? 'pick' : subs.length ? 'subj' : n.target || '전체';
    var modes = [['전체', '학생 · 학부모'], ['학생', '학생만'], ['학부모', '학부모만']].concat(subjects.length || subs.length ? [['subj', '과목별 학생']] : [], [['pick', '학생 골라서']]);
    var whoBox = h('div.whobox');
    var drawWho = function () {
      whoBox.textContent = '';
      if (mode === 'subj') whoBox.appendChild(subjPills(subjects, subs));
      if (mode === 'pick') {
        var pills = peoplePills(sids, function () { return pickWho; });
        whoBox.appendChild(seg('pickwho', [['s', '학생에게'], ['p', '학부모에게'], ['sp', '둘 다']], pickWho, function (v) { pickWho = v; if (pills.again) pills.again(); }));
        whoBox.appendChild(pills);
        whoBox.appendChild(h('p.small', '고른 사람에게만 보입니다. 다른 학생은 이 공지가 있는지도, 누가 받았는지도 알 수 없습니다.'));
      }
      whoBox.hidden = !whoBox.firstChild;
    };
    var target = seg('target', modes, mode, function (v) { mode = v; main.dataset.dirty = '1'; drawWho(); });
    drawWho();
    // 받을 것 : 앱에서 답을 받거나(확인 · 동의) 종이로 받는다. 어느 쪽이든 [제출함]에 함께 모인다 (2026-12-24 선생님 요청)
    var askNow = n.ack || (n.paper ? '종이' : ''), askNote = h('p.small'), due = h('input', { type: 'date', value: n.due || '', 'aria-label': '언제까지 (선택)' });
    var dueBox = h('div', h('label.f', '언제까지 (선택)'), due, askNote);
    var askWord = function () {
      dueBox.hidden = !askNow;
      askNote.textContent = askNow === '종이' ? '[제출함]에 저절로 들어갑니다. 낸 사람의 이름을 누르면 되고, 안 낸 사람의 홈에는 [낼 것]으로 보입니다.'
        : '받는 사람이 앱에서 눌러 답합니다 (종이 필요 없음).' + (featOn('collect') ? ' 아직 답 안 한 사람 수가 [제출함]에 보입니다.' : '');
    };
    var ack = seg('ack', [['', '없음'], ['확인', '"확인했습니다" 받기'], ['동의', '동의 · 미동의 받기']].concat(featOn('collect') ? [['종이', '종이로 받기']] : []), askNow, function (v) { askNow = v; askWord(); });
    askWord();
    var title = h('input', { type: 'text', maxLength: 80, value: n.title || '' });
    var body = h('textarea', { maxLength: 6000, value: n.body || '', style: { minHeight: '160px' } });
    var ring = n.important !== false;
    var imp = seg('imp', [['O', '알림 보내기'], ['', '알림 안 보내기']], ring ? 'O' : '', function (v) { ring = v === 'O'; word(); });
    imp.classList.add('bigseg');
    var when = h('input', { type: 'datetime-local', value: n.publishAt ? n.publishAt.replace(' ', 'T') : '' });
    var fileList = h('div.files');
    var drawFiles = function () {
      fileList.textContent = '';
      files.forEach(function (f, i) { fileList.appendChild(h('a', { href: '#', onclick: function (e) { e.preventDefault(); files.splice(i, 1); drawFiles(); } }, UB.icon('clip'), h('span', { style: { flex: 1 } }, f.name), h('span.small', UB.size(f.size) + ' · 빼기 ✕'))); });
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
    var btn = h('button.btn', { type: 'submit' });
    var ringNote = h('p.small');
    var word = function () {
      btn.textContent = n.pushed ? '고친 내용 저장' : (n.id ? '저장' : '올리기') + (ring ? ' · 알림 보내기' : ' (알림 없이)');
      ringNote.textContent = n.pushed ? '이 공지의 알림은 이미 보냈습니다 (' + UB.when(String(n.pushed).slice(2)) + '). 고쳐도 다시 보내지 않습니다.'
        : ring ? '올리면 받는 사람의 휴대폰에 알림이 갑니다. 게시 시각을 정했으면 그때 갑니다.' : '앱에만 조용히 올라갑니다. 나중에 공지를 열어 알림을 보낼 수 있습니다.';
    };
    word();
    var result = h('div');
    return card(n.id ? '공지 고치기' : '새 공지', n.id ? h('a.small', { href: '#n' }, '새로 쓰기') : null, h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) return UB.toast('제목을 적어 주세요', true);
      if (mode === 'subj' && !subs.length) return UB.toast('과목을 하나 이상 골라 주세요', true);
      if (mode === 'pick' && !sids.length) return UB.toast('받을 학생을 골라 주세요', true);
      var data = { id: n.id, kind: segValue(kind), target: mode === 'subj' ? '수업:' + subs.join(',') : mode, pick: mode === 'pick' ? { who: pickWho, sids: sids } : undefined, ack: askNow === '종이' ? '' : askNow, paper: askNow === '종이', due: askNow ? due.value : '', title: title.value, body: body.value,
        important: ring, publishAt: when.value ? when.value.replace('T', ' ') : '', files: files };
      UB.busy(btn, UB.api('t.noticeSave', { notice: data })).then(function (r) {
        UB.toast(r.push && r.push.late ? '올렸지만 알림은 보내지 못했습니다. 공지를 열어 알림을 다시 보내 주세요' : r.push ? '올렸습니다 · 알림 ' + r.push.sent + '대' : '올렸습니다' + (ring && !n.pushed ? ' · 게시 시각에 알림이 갑니다' : n.pushed ? '' : ' (알림은 보내지 않음)'));
        UB.stale('t.notices', 't.home', 't.noticeStatus', 't.sends', 't.collects');
        if (r.push && r.push.failed) { result.textContent = ''; result.appendChild(pushResult(r.push)); return; }
        go('#n/' + r.notice.id);
      }).catch(UB.oops);
    } }, h('label.f', '종류'), kind, h('label.f', '누구에게'), target, whoBox, h('label.f', '제목'), title, h('label.f', '내용'), body,
      h('label.f', '첨부 (PDF 를 권합니다. 한글 파일은 휴대폰에서 잘 안 열립니다)'), fileList, pick,
      h('label.f', '받을 것 (답 · 종이)'), ack, dueBox,
      h('label.f', '게시 시각 (비워 두면 바로. 정하면 그때 보입니다)'), when,
      h('div.ringbox', h('label.f', UB.icl('bell', '휴대폰 알림')), n.pushed ? null : imp, ringNote),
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
      var ro = rolesOf(n), showS = ro.indexOf('s') >= 0, showP = ro.indexOf('p') >= 0;
      var cellOf = function (x, dev) {
        if (x) return h('td', h('span.tag' + (x.answer === '동의 안 함' ? '.red' : '.green'), x.answer), h('div.small', UB.when(x.at)));
        return h('td', h('span.tag.gray', '아직'), dev ? null : h('div.small', '알림 기기 없음'));
      };
      var table = h('div.scroll', h('table.t', h('thead', h('tr', h('th', '번호'), h('th', '이름'), showS ? h('th', '학생') : null, showP ? h('th', '학부모') : null)),
        h('tbody', r.people.map(function (p) { return h('tr', h('td', p.k ? h('span.tag.gray', '수업') : p.no), h('td', p.name), showS ? cellOf(p.s, p.sDev) : null, showP ? (p.k ? h('td', '–') : cellOf(p.p, p.pDev)) : null); }))));
      var res = h('div');
      var remind = h('button.btn', { onclick: function () {
        UB.busy(remind, UB.api('t.remind', { id: id })).then(function (x) { UB.toast('다시 알림 ' + x.sent + '대'); UB.stale('t.sends'); res.textContent = ''; res.appendChild(pushResult(x)); }).catch(UB.oops);
      } }, '아직 ' + (n.ack ? '답 안 한' : '안 읽은') + ' 사람에게 ' + (n.pushed ? '다시 알림' : '알림 보내기'));
      var state = function (st, label, cls) {
        var b = h('button.btn.small' + (cls || '.gray'), { onclick: function () {
          var run = function () { UB.busy(b, UB.api('t.noticeState', { id: id, state: st })).then(function () { UB.toast(label + ' 했습니다'); UB.stale('t.notices', 't.home', 't.noticeStatus', 't.collects'); if (st === '지움') go('#n'); else again(soft); }).catch(UB.oops); };
          if (st === '지움') sure(b, '정말 지울까요?', run); else run();
        } }, label);
        return b;
      };
      var edit = h('button.btn.small.ghost', { onclick: function () {
        UB.busy(edit, Promise.all([UB.api('notice', { id: id }), UB.prefetch([['t.notices'], ['t.students']], 600000)])).then(function (y) {
          var full = y[0].notice, st = UB.saved('t.students');
          if (st) roster = st.data.list;
          full.body = r.body; full.due = n.due; full.paper = n.paper; full.important = n.important; full.pushed = n.pushed; full.pick = n.pick;
          page(h('p', h('a', { href: '#n/' + id }, '← 돌아가기')), noticeForm(full));
        }).catch(UB.oops);
      } }, '고치기');
      // 종이로 받는 공지 : 누가 냈는지 여기서 바로 표시한다 ([제출함]에서도 같다)
      var hands = n.paper && featOn('collect') ? h('div', card('누가 냈나', null, UB.wait())) : null;
      if (hands) UB.get('t.collects', null, function (x) {
        var c = x.list.filter(function (y) { return y.nid === id; })[0];
        if (!document.body.contains(hands) && hands.parentNode) return;
        if (Object.keys(colPend).length || colSend) return;   // 표시하는 중에는 그대로
        hands.textContent = '';
        if (c) hands.appendChild(collectCard(c, x.groups[c.target] || [], function () {}, true));
      }).catch(UB.oops);
      var reads = card('누가 ' + (n.ack ? '답했나' : '읽었나'), null, table);
      page(h('p', h('a', { href: '#n' }, '← 공지 목록')),
        h('div.cols', card(n.title, null, h('p.small', n.kind, ' · ', n.to || n.target, ' · ', UB.when(n.at), n.ack ? ' · ' + n.ack + ' 받기' : n.paper ? ' · 종이로 받기' : '', n.due ? ' (' + UB.dayLabel(n.due) + '까지)' : '', n.pushed ? ' · 알림 보냄 ' + UB.when(String(n.pushed).slice(2)) : n.important ? ' · 알림 예정' : ' · 알림 안 보냄'),
          h('div.notice-body', UB.para(r.body)), h('div.btns', remind, edit, state('숨김', '숨기기'), state('보임', '다시 보이기'), state('지움', '지우기', '.danger')), res),
        hands ? h('div', hands, h('details.readbox', h('summary', '누가 읽었나'), reads)) : reads));
    }, { fresh: 10000 });
  }

  /* ───────── 알림 보내기 ───────── */

  function pushPage() {
    showMany([['t.students'], ['t.devices'], ['t.sends'], ['t.notices']].concat(acctCall()), function (r) {
      roster = r[0].list;
      var subs = [], subjects = r[3].subjects || [], subBox = h('div', { hidden: true }, subjPills(subjects, subs));
      var devs = r[1].devices;
      var count = function (role, sid) { return devs.filter(function (d) { return d.r === role && d.u === sid; }).length; };
      var to = 'all';
      var who = 's', sids = [];
      var pills = peoplePills(sids, function () { return who; }, function (p) { return p.k ? '기기 ' + count('k', p.sid) : '학생 ' + count('s', p.sid) + ' · 학부모 ' + count('p', p.sid); });
      var whoSeg = seg('who', [['s', '학생'], ['p', '학부모'], ['sp', '학생 + 학부모']], who, function (v) { who = v; if (pills.again) pills.again(); });
      var pickBox = h('div.whobox', { hidden: true }, h('label.f', '누구의 기기로'), whoSeg, h('label.f', '학생 고르기 (숫자는 알림 받는 기기 수)'), pills);
      var toSeg = seg('to', [['all', '학생 · 학부모 모두'], ['students', '학생 모두'], ['parents', '학부모 모두']].concat(subjects.length ? [['subj', '과목별 학생']] : [], [['pick', '골라서']]), to, function (v) { to = v; pickBox.hidden = v !== 'pick'; subBox.hidden = v !== 'subj'; });
      var text = h('textarea', { maxLength: 120, style: { minHeight: '80px' }, placeholder: '예 : 내일 체육복 챙겨 오세요.' });
      var res = h('div');
      var btn = h('button.btn', { type: 'submit' }, '보내기');
      var form = h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!text.value.trim()) return UB.toast('알림 글을 적어 주세요', true);
        if (to === 'pick' && !sids.length) return UB.toast('학생을 골라 주세요', true);
        if (to === 'subj' && !subs.length) return UB.toast('과목을 하나 이상 골라 주세요', true);
        UB.busy(btn, UB.api('t.send', { to: to, sids: sids, who: who, subjects: subs, body: text.value })).then(function (x) {
          res.textContent = ''; res.appendChild(pushResult(x)); UB.toast('보냄 ' + x.sent + '대'); UB.stale('t.sends', 't.devices');
        }).catch(UB.oops);
      } }, h('label.f', '받는 사람'), toSeg, subBox, pickBox, h('label.f', '알림 글 (120자)'), text, h('div.btns', btn), res,
        h('p.small', '공지를 올릴 때 [알림 보내기]를 고르면 여기서 따로 보내지 않아도 됩니다. 휴대폰이 꺼져 있었으면 켜질 때 받습니다 (7일 동안).'));
      var devList = h('div.scroll', h('table.t', h('thead', h('tr', h('th', '누구'), h('th', '기기'), h('th', '등록'), h('th', '마지막으로 받음'))),
        h('tbody', devs.map(function (d) { return h('tr', h('td', d.who), h('td', d.label, h('div.small', d.kind)), h('td', UB.when(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '))), h('td', d.last ? UB.when(new Date(d.last.at + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')) : '-')); }))));
      var log = h('ul.list', r[2].list.map(function (s) {
        return h('li', h('div.row', h('div.t', h('b', s.body), h('span.small', UB.when(s.at), ' · ', s.to, ' · 보냄 ', s.sent, ' · 못 보냄 ', s.failed), s.why ? h('div.small', s.why) : null)));
      }));
      page(noticeTabs('#push'), h('div.cols', card('알림만 보내기', null, form), h('div', card('알림 받는 기기 ' + devs.length + '대', null, devs.length ? devList : h('p.empty', '아직 없습니다')),
        card('보낸 기록', null, r[2].list.length ? log : h('p.empty', '아직 없습니다')))));
    });
  }

  /* ───────── 출결 ───────── */

  var attMonth = null;
  var ATT_CLS = { '결석': 'a1', '지각': 'a2', '조퇴': 'a3', '결과': 'a4' };
  function offDays(cal) { var o = {}; ((cal && cal.events) || []).forEach(function (e) { if (e.off) o[e.date] = (o[e.date] ? o[e.date] + ', ' : '') + e.title; }); return function (d) { return o[d] || false; }; }
  function attendance() {
    attMonth = attMonth || UB.today().slice(0, 7);
    var ym = attMonth, y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    showMany([['t.students'], ['t.list', attBody(ym)], ['t.attReqs'], ['calendar', monthBody(ym)]], function (r) {
      roster = r[0].list;
      var list = r[1].list;
      dots(null, r[2].waiting);
      var byDay = {}, reqDay = {};
      list.slice().sort(function (a, b) { return a.no - b.no; }).forEach(function (a) { (byDay[a.date] = byDay[a.date] || []).push(a); });
      var wait = {};   // 출결 줄 ID → 확인 기다리는 알림
      r[2].list.forEach(function (a) { if (a.state !== '신청') return; if (a.attId) wait[a.attId] = a; else (reqDay[a.date] = reqDay[a.date] || []).push(a); });
      var go2 = function (v) { attMonth = v; again(attendance); };
      var grid = monthCells(ym, { people: true, off: offDays(r[3]), word: '눌러서 보기 · 적기', pick: function (d) { attDay(d, byDay[d] || [], reqDay[d] || [], wait); }, items: function (d) {
        return (reqDay[d] || []).map(function (a) { return { label: a.name + ' ' + a.type + ' 확인 전', cls: 'aq', open: function () { attDay(d, byDay[d] || [], reqDay[d] || [], wait); } }; })
          .concat((byDay[d] || []).map(function (a) { var w = wait[a.id]; return { label: a.name + ' ' + a.type, title: a.no + '번 ' + a.name + ' · ' + a.reason + ' ' + a.type + (a.period ? ' · ' + a.period + '교시' : '') + (w ? ' · 확인 전' : ''), cls: w ? 'aq' : ATT_CLS[a.type] || 'a4', open: function () { if (w) attDay(d, byDay[d] || [], reqDay[d] || [], wait); else attEdit(a); } }; }));
      } });
      var calCard = h('div.card.calcard', calTitle(ym, function (n) { go2(addMonth(ym, n)); }, function () { go2(UB.today().slice(0, 7)); }), grid,
        h('p.small.legend', ['결석', '지각', '조퇴', '결과'].map(function (t) { return h('span.it.' + ATT_CLS[t], t); }), h('span.it.aq', '확인 전'), h('span.lgw', ' · 날을 누르면 그날 출결을 보고 적습니다. 이름을 누르면 고칩니다.')));
      var rows = list.map(function (a) {
        return h('tr', h('td', UB.md(a.date)), h('td', a.no + ' ' + a.name), h('td', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.reason, chkTag(a)),
          h('td', a.period, a.doc ? h('div.small', '서류 ' + a.doc) : null), h('td', a.memo),
          h('td', h('button.btn.small.ghost', { onclick: function () { attEdit(a); } }, '고치기')));
      });
      page(r[2].waiting ? reqCard(r[2]) : null, h('div.cols.calcols', calCard, fold('#att', 'att', '출결 적기', card('출결 적기', null, attForm({})))),
        card(y + '년 ' + m + '월 출결 ' + (list.length ? list.length + '건' : ''), null,
          list.length && phone.matches ? h('ul.list', list.map(function (a) {
            return h('li', h('button.row', { type: 'button', onclick: function () { attEdit(a); } }, h('div.t', h('b', a.no + '번 ' + a.name), ' ', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.check ? h('span.tag' + (a.check === '확인 전' ? '.red' : '.gray'), a.check === '확인' ? '확인함' : a.check) : null,
              h('span.small', [UB.md(a.date), a.reason, a.period ? a.period + '교시' : '', a.doc ? '서류 ' + a.doc : '', a.memo].filter(Boolean).join(' · '))), UB.icon('right')));
          })) : list.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '날짜'), h('th', '학생'), h('th', '구분'), h('th', '교시 · 서류'), h('th', '메모 (선생님만)'), h('th', ''))), h('tbody', rows)))
            : h('p.empty', '이 달 기록이 없습니다 (모두 출석)'),
          h('p.small', '학생 · 학부모는 자기 기록만 봅니다 (메모는 선생님만).')), r[2].waiting ? null : reqCard(r[2]), neisCard(list, ym));
    });
  }
  /** 학생 · 학부모가 알려서 적힌 줄 : 확인했는지 */
  function chkTag(a) {
    return a.check ? h('div', h('span.tag' + (a.check === '확인 전' ? '.red' : a.check === '학부모 알림' ? '.yel' : '.green'), a.check === '확인' ? '확인함' : a.check)) : null;
  }
  /** 달력에서 날을 누르면 : 그날 알림 · 기록 + 바로 적기 */
  function attDay(day, recs, reqs, wait) {
    var w = wait || {};
    reqs = recs.map(function (a) { return w[a.id]; }).filter(Boolean).concat(reqs);
    recs = recs.filter(function (a) { return !w[a.id]; });
    modal(UB.dayLabel(day) + ' 출결', h('div',
      reqs.length ? h('ul.list', reqs.map(reqRow)) : null,
      recs.length ? h('ul.list', recs.map(function (a) {
        return h('li', h('div.row', h('div.t', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', h('b', a.no + '번 ' + a.name), h('span.small', a.reason, a.period ? ' · ' + a.period + '교시' : '', a.doc ? ' · 서류 ' + a.doc : ''), a.memo ? h('div.small', a.memo) : null, chkTag(a)),
          h('button.btn.small.gray', { type: 'button', onclick: function () { closeModals(); attEdit(a); } }, '고치기')));
      })) : reqs.length ? null : h('p.small', '적은 기록이 없습니다 (모두 출석)'),
      h('h3.dayadd', '이날 출결 적기'), attForm({ date: day })));
  }
  function attEdit(a) { modal(a.no + '번 ' + a.name + ' · 출결 고치기', attForm(a)); }
  function attForm(a) {
    var date = h('input', { type: 'date', value: a.date || UB.today() });
    var who = h('select', h('option', { value: '' }, '학생 고르기'), roster.map(function (s) { return h('option', { value: s.sid, selected: s.sid === a.sid }, stName(s)); }));
    var type = seg('type', ['결석', '지각', '조퇴', '결과'], a.type || '결석', function () {});
    var reason = seg('reason', ['질병', '미인정', '기타', '출석인정'], a.reason || '질병', function () {});
    var period = h('input', { type: 'text', maxLength: 20, placeholder: '예 : 1~3', value: a.period || '' });
    var doc = h('select', ['', '제출', '미제출', '필요 없음'].map(function (d) { return h('option', { value: d, selected: d === (a.doc || '') }, d || '서류 (고르기)'); }));
    var memo = h('input', { type: 'text', maxLength: 300, value: a.memo || '' });
    var btn = h('button.btn', { type: 'submit' }, a.id ? '고친 것 저장' : '적기');
    var fin = function (text) { closeModals(); UB.toast(text); UB.stale('t.list', 't.home', 't.one', 't.collects'); soft(); };
    var del = a.id ? h('button.btn.danger', { type: 'button', onclick: function () {
      sure(del, '정말 지울까요?', function () { UB.busy(del, UB.api('t.del', { tab: 'attendance', id: a.id })).then(function () { fin('지웠습니다'); }).catch(UB.oops); });
    } }, '지우기') : null;
    return h('form.attform', { onsubmit: function (e) {
      e.preventDefault();
      if (!who.value) return UB.toast('학생을 골라 주세요', true);
      UB.busy(btn, UB.api('t.save', { tab: 'attendance', row: { id: a.id, date: date.value, sid: who.value, type: segValue(type), reason: segValue(reason), period: period.value, doc: doc.value, memo: memo.value } }))
        .then(function () { attMonth = date.value.slice(0, 7); fin(a.id ? '고쳤습니다' : '적었습니다'); }).catch(UB.oops);
    } }, h('label.f', '날짜'), date, h('label.f', '학생'), who, h('label.f', '구분'), type, h('label.f', '사유'), reason,
      h('label.f', '교시'), period, h('label.f', '서류'), doc, h('label.f', '메모 (선생님만 봄)'), memo, h('div.btns', btn, del));
  }

  /* ───────── 학부모 전화 (2026-12-24 선생님 요청) ─────────
   * 번호는 이 창의 메모리에만 둔다 (기기에 저장하지 않음). 휴대폰에서 누르면 전화 앱에 번호가 들어간 채로 열린다 */
  var telBook = null, telWait = null, called = {};
  function telWhere() { return UB.names.on() ? '이름표와 함께 이 기기에만 잠가서 저장합니다 (서버에는 보내지 않음).' : '이 기기에는 저장하지 않습니다.'; }
  function tels() {
    if (telBook) return Promise.resolve(telBook);
    if (!telWait) telWait = UB.api('t.tels').then(function (r) { telBook = r.tels; telWait = null; return telBook; }, function (e) { telWait = null; throw e; });
    return telWait;
  }
  /** [어머니께 전화 010-…] 단추들. after : 누른 뒤 */
  function callBox(sid, name, after, small) {
    var box = h('div.calls');
    var draw = function (t) {
      var l = t[sid] || [];
      box.textContent = '';
      l.forEach(function (x) {
        box.appendChild(h('a.btn.call' + (small ? '.small.ghost' : ''), { href: 'tel:' + x.tel.replace(/[^0-9]/g, ''), onclick: function () { called[sid] = true; if (after) setTimeout(after, 400); } },
          UB.icon('call'), h('span', (x.who || '학부모') + '께 전화'), h('span.small', x.tel)));
      });
      if (!l.length) box.appendChild(h('button.btn.small.gray', { type: 'button', onclick: function () { telOne(sid, name, function () { draw(telBook || {}); }); } }, UB.icl('call', '학부모 전화번호 넣기')));
    };
    if (telBook) draw(telBook); else tels().then(draw).catch(function () { /* 전화 단추만 안 나온다 */ });
    return box;
  }
  function telInputs(l) {
    l = l || [];
    return [0, 1].map(function (i) {
      var x = l[i] || {};
      return { who: h('input', { type: 'text', maxLength: 10, value: x.who || '', placeholder: i ? '예 : 아버지' : '예 : 어머니', 'aria-label': '누구 ' + (i + 1) }),
        tel: h('input', { type: 'tel', inputMode: 'tel', maxLength: 20, value: x.tel || '', placeholder: '010-0000-0000', autocomplete: 'off', 'aria-label': '전화번호 ' + (i + 1) }) };
    });
  }
  function telVals(l) { return l.map(function (x) { return { who: x.who.value.trim(), tel: x.tel.value.trim() }; }).filter(function (x) { return x.tel; }); }
  function telForm(sid, done) {
    var box = h('div', UB.wait());
    tels().then(function (t) {
      var l = telInputs(t[sid]), btn = h('button.btn.small', { type: 'submit' }, '전화번호 저장');
      box.textContent = '';
      box.appendChild(h('form.telform', { onsubmit: function (e) {
        e.preventDefault();
        UB.busy(btn, UB.api('t.telSave', { list: [{ sid: sid, tels: telVals(l) }] })).then(function (r) { telBook = r.tels; UB.toast('학부모 전화번호를 저장했습니다'); if (done) done(); }).catch(UB.oops);
      } }, l.map(function (x) { return h('div.telrow', x.who, x.tel); }), h('div.btns', btn)));
    }).catch(function (e) { box.textContent = ''; box.appendChild(h('p.err', (e && e.message) || String(e))); });
    return box;
  }
  function telOne(sid, name, done) {
    var m = modal(name + ' 학부모 전화', h('div', h('p.small', '선생님만 봅니다. 학생 · 학부모 화면에는 나오지 않고, ' + telWhere()), telForm(sid, function () { m.close(); if (done) done(); })));
  }
  /** 우리 반 전체 : 한 표에서. 엑셀에서 번호 줄을 복사해 첫 칸에 붙이면 아래로 채워진다 */
  function telAll() {
    var box = h('div', UB.wait());
    var m = modal('학부모 전화 넣기', box);
    tels().then(function (t) {
      var rows = roster.map(function (s) { return { s: s, l: telInputs(t[s.sid]) }; }), was = JSON.stringify(rows.map(function (r) { return telVals(r.l); }));
      var btn = h('button.btn', { type: 'submit' }, '저장');
      var fill = function (i, col) {
        return function (e) {
          var text = (e.clipboardData && e.clipboardData.getData('text')) || '', lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
          if (lines.length < 2 && text.indexOf('\t') < 0) return;
          e.preventDefault();
          lines.forEach(function (line, n) {
            var r = rows[i + n];
            if (!r) return;
            line.split('\t').forEach(function (v, c) { var x = r.l[col + c]; if (x) x.tel.value = v.trim(); });
          });
          UB.toast(Math.min(lines.length, rows.length - i) + '줄을 채웠습니다. 이름과 맞는지 보고 저장하세요');
        };
      };
      rows.forEach(function (r, i) { r.l.forEach(function (x, c) { x.tel.addEventListener('paste', fill(i, c)); }); });
      box.textContent = '';
      box.appendChild(h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (JSON.stringify(rows.map(function (r) { return telVals(r.l); })) === was) return m.close();
        UB.busy(btn, UB.api('t.telSave', { list: rows.map(function (r) { return { sid: r.s.sid, tels: telVals(r.l) }; }) })).then(function (x) { telBook = x.tels; m.close(); UB.toast('전화번호를 저장했습니다 · ' + Object.keys(telBook).length + '명'); }).catch(UB.oops);
      } }, h('p.small', '학생마다 둘까지 넣습니다. 엑셀에서 번호 한 줄(세로)을 복사해 첫 칸에 붙이면 아래로 채워집니다. 선생님만 보고, ' + telWhere()),
        h('div.scroll', h('table.t.telt', h('thead', h('tr', h('th', '학생'), h('th', '누구'), h('th', '전화번호'), h('th', '누구'), h('th', '전화번호'))), h('tbody', rows.map(function (r) {
          return h('tr', h('td', h('b', stName(r.s))), h('td', r.l[0].who), h('td', r.l[0].tel), h('td', r.l[1].who), h('td', r.l[1].tel));
        })))), roster.length ? h('div.btns', btn) : h('p.empty', '학생 명단이 비어 있습니다')));
    }).catch(function (e) { box.textContent = ''; box.appendChild(h('p.err', (e && e.message) || String(e))); });
  }

  /* ───────── 학생 · 학부모가 알린 출결 (2026-12-24 선생님 요청) : 표에는 이미 적혀 있고, 학부모께 확인한 뒤 누른다 ───────── */

  /** 확인 단추들 (대화 속 카드 · 출결 화면이 같이 씀). a = 알림, done(바뀐 알림), reply() = 한마디 */
  function attActs(a, sid, name, done, reply) {
    if (a.state !== '신청') return [];
    var box = h('div.aacts'), fam = a.by === '학부모' || a.check === '학부모 알림';
    var act = function (b, body, word) {
      UB.busy(b, UB.api('t.attReqDo', Object.assign({ id: a.id, reply: reply ? reply() : '' }, body))).then(function (r) {
        delete called[sid];
        UB.stale('t.attReqs', 't.list', 't.home', 't.one', 't.chat', 't.rooms');
        UB.toast(word + ' · ' + (a.by || '학생') + '에게 알림');
        done(r.req);
      }).catch(UB.oops);
    };
    var draw = function () {
      box.textContent = '';
      box.appendChild(callBox(sid, name, draw, fam));
      var telB = fam ? null : h('button.btn.small' + (called[sid] ? '' : '.ghost'), { type: 'button', onclick: function () { act(telB, { ok: true, how: '전화' }, '전화로 확인했습니다'); } }, '전화로 확인함');
      var okB = h('button.btn.small' + (fam ? '' : '.ghost'), { type: 'button', onclick: function () { act(okB, { ok: true }, '확인했습니다'); } }, fam ? '확인' : '그냥 확인');
      var fixB = h('button.btn.small.gray', { type: 'button', onclick: function () { reqFix(a, sid, name, act); } }, '고치기');
      var noB = h('button.btn.small.gray', { type: 'button', onclick: function () { sure(noB, '표에서 빼고 돌려보낼까요?', function () { act(noB, { ok: false }, '돌려보냈습니다'); }); } }, '돌려보내기');
      [telB, okB, fixB, noB].forEach(function (b) { if (b) box.appendChild(b); });
    };
    draw();
    return [box];
  }
  /** 다르게 적어야 할 때 : 고쳐서 확인 */
  function reqFix(a, sid, name, act) {
    var type = seg('fixtype', ['결석', '지각', '조퇴', '결과'], a.type, function () {}), reason = seg('fixreason', ['질병', '미인정', '기타', '출석인정'], a.why === '아파서' ? '질병' : '기타', function () {});
    var period = h('input', { type: 'text', maxLength: 20, placeholder: '예 : 1~3', value: a.period || '' });
    var doc = h('select', ['', '제출', '미제출', '필요 없음'].map(function (d) { return h('option', { value: d }, d || '서류 (고르기)'); }));
    var btn = h('button.btn', { type: 'submit' }, '고쳐서 확인');
    var m = modal(name + ' · ' + UB.dayLabel(a.date), h('form', { onsubmit: function (e) {
      e.preventDefault();
      var x = { type: segValue(type), reason: segValue(reason), period: period.value, doc: doc.value };
      m.close();
      act(btn, { ok: true, how: called[sid] ? '전화' : '', att: x }, '고쳐서 확인했습니다');
    } }, h('label.f', '구분'), type, h('label.f', '사유'), reason, h('label.f', '교시'), period, h('label.f', '서류'), doc, h('div.btns', btn)));
  }
  var REQ_TAG = { '신청': '.red', '확인': '.green', '반려': '.gray' };
  function reqRow(a) {
    var reply = h('input', { type: 'text', maxLength: 300, placeholder: '한마디 (선택 · ' + (a.by || '학생') + '에게 보임)', value: a.reply || '', 'aria-label': '한마디' });
    var fam = a.by !== '학부모' && a.check === '학부모 알림';
    return h('li', h('div.req',
      h('div', h('b', stName(a) + (a.by === '학부모' ? ' 학부모' : '')), ' ', h('span.tag' + (REQ_TAG[a.state] || ''), a.state === '반려' ? '돌려보냄' : a.state === '신청' ? '확인 전' : a.check === '전화 확인' ? '전화로 확인' : '확인함'), ' ',
        h('b', UB.dayLabel(a.date)), ' · ', a.type, a.period ? ' ' + a.period + '교시' : '', ' · ', a.why),
      a.text ? UB.para(a.text) : null,
      h('div.small', '알린 때 ' + UB.when(a.at), fam ? ' · 학부모님도 알렸습니다' : ''),
      a.state === '신청' ? h('div.reqact', attActs(a, a.sid, stName(a), function () { closeModals(); again(attendance); }, function () { return reply.value; }), reply) : a.reply ? h('div.small', '한마디 : ' + a.reply) : null));
  }
  function reqCard(r) {
    var row = reqRow;
    var wait = r.list.filter(function (a) { return a.state === '신청'; });
    var done = r.list.filter(function (a) { return a.state !== '신청'; }).slice(0, 15);
    return card('학생 · 학부모가 알린 출결', h('span.tag' + (wait.length ? '.red' : '.gray'), '확인 전 ' + wait.length),
      h('p.small', '학생 · 학부모가 대화창이나 홈에서 알린 것은 아래 출결 표에 저절로 적힙니다 (오늘 · 내일 것만). 학부모님께 확인한 뒤 눌러 주세요. 잘못 온 것은 [돌려보내기]를 누르면 표에서도 빠집니다.'),
      wait.length ? h('ul.list', wait.map(row)) : h('p.empty', '확인할 것이 없습니다'),
      done.length ? h('details.reqdone', h('summary', '확인한 것 ' + done.length + '개'), h('ul.list', done.map(row))) : null);
  }

  /* 나이스와 맞춰 보기 : 나이스 출결 화면의 표를 복사해 붙여 넣으면, 이 기기 안에서만 비교한다 (어디로도 보내지 않음) */
  var ATT_WORDS = ['결석', '지각', '조퇴', '결과'];
  function neisRows(text, ym) {
    var y = ym.slice(0, 4), out = [], bad = 0;
    String(text || '').split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var d = /(20\d\d)[.\-\/년]\s*(\d{1,2})[.\-\/월]\s*(\d{1,2})/.exec(line) || /(^|\D)(\d{1,2})\s*[.\/월]\s*(\d{1,2})(?!\d)/.exec(line);
      var type = ATT_WORDS.filter(function (w) { return line.indexOf(w) >= 0; })[0];
      var st = roster.filter(function (s) { return line.indexOf(s.sid) >= 0; })[0] ||
        roster.slice().sort(function (a, b) { return b.name.length - a.name.length; }).filter(function (s) { return line.indexOf(s.name) >= 0; })[0];
      if (!d || !type || !st) { bad++; return; }
      var yy = /^20\d\d$/.test(d[1]) ? d[1] : y;
      var date = yy + '-' + ('0' + d[2]).slice(-2) + '-' + ('0' + d[3]).slice(-2);
      if (date.slice(0, 7) === ym) out.push({ date: date, sid: st.sid, no: st.no, name: st.name, type: type });
    });
    return { list: out, bad: bad };
  }
  function neisCard(list, ym) {
    var paste = h('textarea', { placeholder: '나이스 출결 표를 복사해 여기에 붙여 넣기 (날짜 · 학생 · 결석/지각/조퇴/결과가 한 줄에)', style: { minHeight: '100px' }, 'aria-label': '나이스 출결 붙여 넣기' });
    var out = h('div');
    var run = function () {
      var n = neisRows(paste.value, ym);
      var key = function (a) { return a.date + '|' + a.sid + '|' + a.type; };
      var inNeis = {}, inApp = {};
      n.list.forEach(function (a) { inNeis[key(a)] = 1; });
      list.forEach(function (a) { inApp[key(a)] = 1; });
      var onlyApp = list.filter(function (a) { return !inNeis[key(a)]; });
      var onlyNeis = n.list.filter(function (a) { return !inApp[key(a)]; });
      var line = function (a) { return h('li', UB.md(a.date) + ' · ' + a.no + '번 ' + a.name + ' · ' + a.type, a.check === '확인 전' ? [' ', h('span.tag.red', '확인 전')] : null); };
      out.textContent = '';
      if (!n.list.length) { out.appendChild(h('p.err', '이 달(' + +ym.slice(5, 7) + '월) 줄을 하나도 읽지 못했습니다. 날짜 · 학생 이름(또는 학번) · 결석/지각/조퇴/결과가 한 줄에 있어야 합니다.')); return; }
      out.appendChild(h('p', '나이스 ' + n.list.length + '줄 · 앱 ' + list.length + '줄을 맞춰 봤습니다' + (n.bad ? ' (못 읽은 줄 ' + n.bad + ')' : '') + '.'));
      if (!onlyApp.length && !onlyNeis.length) { out.appendChild(h('p', '✓ 다른 것이 없습니다')); return; }
      if (onlyApp.length) out.appendChild(h('div', h('b', '앱에만 있음 (나이스에 넣을 것) ' + onlyApp.length), h('ul', onlyApp.map(line))));
      if (onlyNeis.length) out.appendChild(h('div', h('b', '나이스에만 있음 (앱에 없는 것) ' + onlyNeis.length), h('ul', onlyNeis.map(line))));
    };
    return h('details.card.neis', h('summary', h('b', '나이스와 맞춰 보기'), h('span.small', ' · 이 달 기록과 비교 (붙여 넣은 글은 이 기기 밖으로 나가지 않음)')),
      paste, h('div.btns', h('button.btn.small', { type: 'button', onclick: run }, '맞춰 보기')), out);
  }

  /* ───────── 대화 : 학생 · 학부모와 1:1 (카톡방처럼, 선생님하고만) ───────── */

  var chatParts = null;
  function shortWhen(at) { at = String(at || ''); return at.slice(0, 10) === UB.today() ? at.slice(11, 16) : UB.md(at.slice(0, 10)); }
  function chatPage(sid, who) {
    who = who === 'p' ? 'p' : 's';
    var key = sid ? sid + '/' + who : '';
    show('t.rooms', null, function (r) {
      dots(r.unread, null);
      var side = roomList(r, key);
      // 같은 방을 다시 그릴 때는 목록만 바꾼다 (치던 말 · 대화 자리는 그대로)
      if (chatParts && chatParts.key === key && main.contains(chatParts.wrap)) {
        if (chatParts.side && main.contains(chatParts.side)) chatParts.side.replaceWith(side);
        chatParts.side = chatParts.side ? side : null;
        return;
      }
      var showSide = !key || wide.matches;
      var right = key ? h('div.card.chatcard', UB.wait()) : wide.matches ? h('div.card.chatcard', UB.state('empty', '왼쪽에서 대화를 고르세요', '학생 · 학부모 · 수업 학생이 보낸 말은 선생님만 봅니다.')) : null;
      var wrap = h('div.chatwrap' + (key ? '.inroom' : ''), showSide ? side : null, right);
      page(wrap);
      chatParts = { key: key, wrap: wrap, side: showSide ? side : null };
      if (key) openRoom(right, sid, who, key);
    });
  }
  function roomList(r, key) {
    var pick = h('button.btn.wide.ghost.newchat', { type: 'button', onclick: newChat }, UB.icl('plus', '새 대화'));
    // 수업만 듣는 학생과의 대화가 있으면 : 나누어 볼 수 있게
    var many = r.rooms.some(function (x) { return x.k; }) && r.rooms.some(function (x) { return !x.k; });
    var f = many ? chatKind : '';
    var kinds = many ? h('div.calmode', { role: 'group', 'aria-label': '대화 나누어 보기' }, [['', '모두'], ['cls', '우리 반'], ['k', '수업 학생']].map(function (o) {
      return h('button' + (f === o[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(f === o[0]), onclick: function () {
        chatKind = o[0];
        if (!chatParts || !chatParts.side) return;
        var ns = roomList(r, key);
        chatParts.side.replaceWith(ns);
        chatParts.side = ns;
      } }, o[1]);
    })) : null;
    var shown = r.rooms.filter(function (x) { return !f || (f === 'k') === !!x.k; });
    var list = h('ul.list.rooms', shown.map(function (x) {
      var k = x.sid + '/' + x.who;
      return h('li', h('a.row.room' + (k === key ? '.on' : ''), { href: '#chat/' + k, 'aria-current': k === key ? 'true' : null },
        h('span.av' + (x.who === 'p' ? '.par' : ''), x.k ? x.name.slice(0, 1) : String(x.no || '·')),
        h('div.t', h('b', x.name + (x.who === 'p' ? ' 학부모' : ''), x.k ? [' ', h('span.tag.gray', '수업')] : null, x.left ? [' ', h('span.tag.yel', x.left)] : null), h('span.small.last', (x.last.t ? '나 : ' : '') + x.last.text)),
        h('div.rmeta', h('span.small', shortWhen(x.last.at)), x.unread ? h('span.tag.red', String(x.unread)) : null)));
    }));
    return h('div.card.roomcard', h('div.head', h('h2', '대화'), r.unread ? h('span.tag.red', '안 읽음 ' + r.unread) : null),
      r.on ? null : h('p.err', '설정 "연락 받기"가 꺼져 있어 학생 · 학부모가 보낼 수 없습니다.'),
      pick, kinds, r.rooms.length ? list : h('p.empty', '아직 대화가 없습니다'));
  }
  var chatKind = '';
  /** 새 대화 : 우리 반 학생 · 학부모 · 수업만 듣는 학생 가운데 찾아서 고르기 */
  function newChat() {
    var kind = 's', ks = null;
    var q = h('input', { type: 'search', placeholder: '이름 · 학번 찾기', 'aria-label': '이름이나 학번으로 찾기', oninput: function () { draw(); } });
    var box = h('div.pickwho');
    var draw = function () {
      var w = q.value.trim(), hit = function (s) { return !w || s.name.indexOf(w) >= 0 || s.sid.indexOf(w) >= 0; };
      var list = (kind === 'k' ? ks || [] : roster).filter(hit);
      box.textContent = '';
      if (kind === 'k' && !ks) { box.appendChild(UB.wait()); return; }
      box.appendChild(list.length ? h('ul.list', list.map(function (s) {
        return h('li', h('a.row', { href: '#chat/' + s.sid + '/' + (kind === 'p' ? 'p' : 's'), onclick: closeModals }, h('div.t', h('b', (kind === 'k' ? s.name : stName(s)) + (kind === 'p' ? ' 학부모' : '')),
          h('span.small', s.sid, kind === 'k' && s.subjects.length ? ' · ' + s.subjects.join(', ') : '', kind === 'k' && s.fresh ? ' · 아직 처음 비밀번호(1234)라 대화를 볼 수 없음' : ''))));
      })) : h('p.empty', w ? '찾는 사람이 없습니다' : kind === 'k' ? '수업만 듣는 학생이 없습니다. [학생 명단 · 계정]의 교과 앱 계정에 넣으면 나옵니다.' : '학생 명단이 비어 있습니다'));
    };
    var who = seg('newwho', [['s', '우리 반 학생'], ['p', '우리 반 학부모']].concat(me.school ? [['k', '수업 학생']] : []), kind, function (v) { kind = v; draw(); });
    draw();
    modal('새 대화', h('div', who, q, box), { focus: q });
    if (me.school) UB.get('t.accounts', null, function (a) { ks = (a.list || []).filter(function (x) { return !x.cls && !x.left; }); if (kind === 'k') draw(); }).catch(function () { ks = ks || []; if (kind === 'k') draw(); });
  }
  function openRoom(slot, sid, who, roomKey) {
    var body = { sid: sid, who: who };
    var key = UB.keyOf('t.chat', body);
    var box = null;
    UB.get('t.chat', body, function (r) {
      if (!main.contains(slot)) return;
      if (box && slot.contains(box)) return box.update(r);
      var whoName = (r.k ? r.name : stName(r)) + (r.who === 'p' ? ' 학부모' : '');
      box = UB.chatView({
        teacher: true, list: r.list, read: r.read, off: !!r.left, offText: r.left ? r.left + '한 학생입니다. 예전 대화만 볼 수 있습니다.' : '', placeholder: wide.matches ? whoName + '에게 보낼 말' : '보낼 말',
        empty: '아직 주고받은 말이 없습니다. 먼저 말을 걸어 보세요.',
        send: function (t, rid) {
          return UB.api('t.chatSend', { sid: sid, who: who, text: t, rid: rid }).then(function (x) {
            UB.stale('t.rooms', key);
            if (!x.sent) UB.toast('상대 기기에 알림이 꺼져 있어 앱을 열어야 봅니다');
            return x.msg;
          });
        },
        load: function () { return UB.api('t.chat', body).then(function (x) { UB.save(key, x); return x; }); },
        // 출결 알림 카드 : 누르면 학부모께 전화, 확인하면 표의 표시가 바뀐다 (2026-12-24 선생님 요청)
        attActs: featOn('att') && !r.left ? function (m) { return attActs(m.att, sid, whoName.replace(/ 학부모$/, ''), function (q) { box.put({ id: m.id, att: Object.assign({}, m.att, { state: q.state, type: q.type }) }); dots(null, Math.max(0, dotVals.a - 1)); }); } : null,
        // 말로만 알린 것 : 눌러서 표에 적기
        extra: featOn('att') && !r.k && !r.left ? function (m) {
          var g = !m.t && String(m.at).slice(0, 10) >= UB.addDays(UB.today(), -7) ? UB.attGuess(m.text, String(m.at).slice(0, 10)) : null;
          return g ? h('button.linkatt', { type: 'button', onclick: function () { modal(whoName + ' · 출결 적기', attForm({ sid: sid, date: g.date, type: g.type, reason: g.why === '아파서' ? '질병' : '기타', period: g.period, memo: (r.who === 'p' ? '학부모' : '학생') + ' 대화 · ' + m.text.slice(0, 80) })); } }, '출결에 적기 (' + UB.md(g.date) + ' ' + g.type + ')') : null;
        } : null,
      });
      slot.textContent = '';
      slot.appendChild(h('div.head', wide.matches ? null : h('a.btn.small.gray', { href: '#chat', 'aria-label': '대화 목록으로' }, UB.icon('left')),
        h('h2', whoName, r.k ? [' ', h('span.tag.gray', '수업')] : null), h('a.btn.small.gray', { href: '#one/' + sid }, '모아 보기')));
      slot.appendChild(h('p.small', UB.icon('lock'), ' 선생님과 ' + (r.who === 'p' ? '이 학부모' : '이 학생') + '만 봅니다 · ' + (r.left ? r.left + '한 학생' : r.devices ? '알림 받는 기기 ' + r.devices + '대' : '알림 받는 기기 없음') + '.', r.k && r.subjects && r.subjects.length ? ' 수강 과목 : ' + r.subjects.join(', ') : ''));
      slot.appendChild(box);
      UB.stale('t.rooms', 't.home');
      // 열어서 읽었으니 왼쪽 목록의 안 읽음 숫자도 새로
      UB.get('t.rooms', null, function (rr) {
        if (!chatParts || chatParts.key !== roomKey || !chatParts.side || !main.contains(chatParts.side)) return;
        var ns = roomList(rr, roomKey);
        chatParts.side.replaceWith(ns);
        chatParts.side = ns;
        dots(rr.unread, null);
      }).catch(function () {});
    }).catch(function (e) {
      if (e && e.login) return;
      if (main.contains(slot)) { slot.textContent = ''; slot.appendChild(h('p.err', (e && e.message) || String(e))); }
    });
  }

  /* ───────── 달력 공통 : 보기 고르기 · 날을 누르면 바로 넣기 · 일정을 누르면 자세히 ───────── */

  var MODES = [['all', '모두'], ['nb', '교무수첩'], ['cls', '학급 달력']];
  function calMode(where, def) { try { return localStorage.getItem('uriban:t:cal:' + where) || def; } catch (e) { return def; } }
  function setCalMode(where, v) { try { localStorage.setItem('uriban:t:cal:' + where, v); } catch (e) { /* 이번만 */ } }
  /** 보기에 맞는 것만 : nb = 교무수첩 (나만 · 상담 · 할 일 · 학교), cls = 학생 · 학부모가 보는 것 (학급 · 학교) */
  function showIn(mode, x) {
    if (mode === 'cls') return !!x.e && (x.e.kind === '학급' || x.e.kind === '학교');
    if (mode === 'nb') return !x.e || x.e.kind !== '학급';
    return true;
  }
  /** 학급 달력을 숨기면 '학급 달력' 보기는 없다 */
  function calModeOk(mode) { return mode === 'cls' && !featOn('classcal') ? 'all' : mode; }
  function modeSeg(mode, pick) {
    return h('div.calmode', { role: 'group', 'aria-label': '달력 보기' }, MODES.filter(function (m) { return m[0] !== 'cls' || featOn('classcal'); }).map(function (m) {
      return h('button' + (mode === m[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(mode === m[0]), onclick: function () { pick(m[0]); } }, m[1]);
    }));
  }
  /** 창 (넓은 화면은 가운데, 폰은 아래에서). 바깥 · Esc · ✕ 로 닫는다 */
  function modal(title, body, opt) {
    opt = opt || {};
    var opener = document.activeElement;
    var esc = function (e) {
      if (!document.body.contains(box)) { document.removeEventListener('keydown', esc, true); return; }
      var all = document.querySelectorAll('.modal');
      if (e.key !== 'Escape' || all[all.length - 1] !== box) return;
      e.preventDefault(); e.stopPropagation(); close();
    };
    var close = function () {
      box.remove();
      document.removeEventListener('keydown', esc, true);
      if (!document.querySelector('.modal')) document.body.classList.remove('modalopen');
      if (opener && opener.focus && document.body.contains(opener)) opener.focus();
    };
    var panel = h('div.mbox', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
      h('div.mhead', h('h2', title), h('button.iconbtn', { type: 'button', onclick: function () { close(); } }, UB.icon('x', '닫기'))), body);
    var box = h('div.modal', { onclick: function (e) { if (e.target === box) close(); } }, panel);
    document.body.appendChild(box);
    document.body.classList.add('modalopen');
    document.addEventListener('keydown', esc, true);
    setTimeout(function () { if (!panel.contains(document.activeElement)) (opt.focus && !UB.coarse ? opt.focus : panel).focus(); }, 30);   // 그 사이 다른 칸을 눌렀으면 커서를 빼앗지 않는다
    return { close: close, panel: panel };
  }
  function closeModals() {
    Array.prototype.forEach.call(document.querySelectorAll('.modal'), function (m) { m.remove(); });
    document.body.classList.remove('modalopen');
  }
  /** 학생 · 학부모와 공유 : 켜고 끄는 스위치. 새 일정은 늘 꺼진 채로 시작한다. 학급 달력 기능을 숨겼으면 켤 수 없다 */
  function shareRow(was, note) {
    var can = featOn('classcal'), on = can && !!was;
    var word = h('span.small');
    var sw = h('button.switch', { type: 'button', role: 'switch', 'aria-label': '학생 · 학부모와 공유', disabled: !can, onclick: function () { on = !on; draw(); } }, h('span.knob'));
    var draw = function () {
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', String(on));
      word.textContent = !can ? '학급 달력 기능이 꺼져 있어 공유할 수 없습니다 (설정 → 기능 켜고 끄기)' : on ? '켜짐 : 학생 · 학부모 달력에도 보입니다' : '꺼짐 : 나만 봅니다' + (note || '');
    };
    var box = h('div.share', UB.icon('class'), h('div.t', h('b', '학생 · 학부모와 공유'), word), sw);
    box.target = function () { return can ? (on ? '모두' : '선생님') : (was ? '모두' : '선생님'); };
    draw();
    return box;
  }
  /* 하루 안의 차례 (2026-12-24 선생님 요청) : 달력 칸 안에서 위아래로 끌거나, 날을 눌러 나온 목록에서 끈다. 학생 · 학부모 달력에도 같은 차례로 보인다 */
  function itemKey(x) { return x.t ? (/^tmp/.test(x.t.id) ? '' : 't:' + x.t.id) : x.e.id ? 'e:' + x.e.id : x.e.nk ? 'n:' + x.e.nk : x.e.cid ? 'c:' + x.e.cid : ''; }
  function dayOrd(day) {
    var got = null;
    [UB.keyOf('calendar', monthBody(day.slice(0, 7))), 't.home', UB.keyOf('calendar', agendaBody())].forEach(function (k) { var s = UB.saved(k); if (!got && s && s.data.ord) got = s.data.ord[day] || null; });
    return got || [];
  }
  /** 보이는 것(shown)의 새 차례(next)를, 지금 안 보이는 것의 자리는 그대로 두고 끼워 넣는다 */
  function mergeOrd(day, next) {
    var had = dayOrd(day), all = had.concat(next.filter(function (k) { return had.indexOf(k) < 0; })), i = 0;
    return all.map(function (k) { return next.indexOf(k) >= 0 ? next[i++] : k; });
  }
  var ordJobs = {};
  /** 차례 저장 : 화면은 바로 바뀌고 뒤에서 보낸다. 잇달아 바꾸면 마지막 것만 한 번 더 보낸다. ids 가 비면 원래 차례(시각 차례)로 */
  function setOrd(key, ids) {
    var links = key === 'links', keys = links ? [NOTE_KEY] : [UB.keyOf('calendar', monthBody(key.slice(0, 7))), 't.home', UB.keyOf('calendar', agendaBody())];
    var before = links ? ((UB.saved(NOTE_KEY) || { data: {} }).data.ord || []) : dayOrd(key);
    var put = function (v) {
      keys.forEach(function (k) { UB.patchSaved(k, function (d) { if (links) d.ord = v; else { d.ord = d.ord || {}; if (v.length) d.ord[key] = v; else delete d.ord[key]; } }); });
      redrawNotebook();
    };
    put(ids);
    var job = ordJobs[key];
    if (job) { job.next = ids; return; }
    job = ordJobs[key] = { was: before, next: ids };
    (function send() {
      var now = job.next;
      job.next = null;
      UB.api('t.order', { key: key, ids: now }).then(function () {
        if (job.next) { job.was = now; return send(); }
        delete ordJobs[key];
        if (!links) UB.stale('home');
      }, function (e) { delete ordJobs[key]; put(job.was); UB.oops(e); });
    })();
  }
  /** 끌어서 차례를 바꾸는 목록. rows = [[열쇠, 이름, 줄]], onDone(열쇠들). 마우스는 줄 어디든, 손가락 · 펜슬은 손잡이(또는 꾹 눌러서), 키보드는 손잡이에서 ↑ ↓ */
  function sortable(rows, onDone) {
    var ul = h('ul.list.olist.slist'), start = rows.map(function (r) { return r[0]; }).join();
    var done = function () { var k = Array.prototype.map.call(ul.children, function (li) { return li.k; }); if (k.join() === start) return; start = k.join(); onDone(k.filter(String)); };
    rows.forEach(function (r) {
      var grip = h('button.grip', { type: 'button', title: '끌어서 차례 바꾸기', 'aria-label': r[1] + ' 차례 옮기기 (위아래 화살표 키로도 됩니다)', onkeydown: function (e) {
        var d = e.key === 'ArrowUp' ? li.previousSibling : e.key === 'ArrowDown' ? li.nextSibling : null;
        if (!d) return;
        e.preventDefault();
        ul.insertBefore(d, e.key === 'ArrowUp' ? li.nextSibling : li);
        done();
      } }, UB.icon('grip'));
      var li = h('li.srt', grip, r[2]);
      li.k = r[0];
      li.addEventListener('pointerdown', function (ev) { sortStart(ev, li, ul, done); });
      ul.appendChild(li);
    });
    ul.addEventListener('touchmove', function (ev) { if (ul.classList.contains('sorting')) ev.preventDefault(); }, { passive: false });
    ul.addEventListener('contextmenu', function (ev) { if (ul.classList.contains('sorting')) ev.preventDefault(); });
    return ul;
  }
  /** 날을 누르면 : 그날 것 + 바로 넣기 (일정 · 할 일 구분 없이 '일정' 하나) */
  function dayModal(day, byDay, mode) {
    var items = (byDay[day] || []).filter(function (x) { return showIn(mode, x); });
    var cls = mode === 'cls';
    var title = h('input', { type: 'text', maxLength: 60, placeholder: cls ? '예 : 체육복 가져오기 · 수행평가' : '예 : 학부모 상담 · 생기부 마감', 'aria-label': '제목' });
    var time = h('input', { type: 'time', 'aria-label': '시각 (선택)' });
    var end = h('input', { type: 'date', min: day, 'aria-label': '끝나는 날 (선택)' });
    var body = h('textarea', { maxLength: 3000, rows: 3, placeholder: '자세히 (선택) · https:// 주소를 적으면 누를 수 있습니다', 'aria-label': '자세히' });
    var share = shareRow(false, cls ? ' (이 달력에는 안 나오고 교무수첩에 있음)' : '');
    var btn = h('button.btn', { type: 'submit' }, '넣기');
    var form = h('form.mform', { onsubmit: function (e) {
      e.preventDefault();
      var t = title.value.trim();
      if (!t) { UB.toast('제목을 적어 주세요', true); title.focus(); return; }
      m.close();
      addEvent({ date: day, end: end.value > day ? end.value : '', time: time.value, title: t, body: body.value, target: share.target() }).catch(UB.oops);
    } }, h('label.f', '제목'), title, h('div.two', h('label.f', '시각 (선택)', time), h('label.f', '끝나는 날 (여러 날이면)', end)),
      share, h('label.f', '자세히 (선택)'), body, h('div.btns', btn));
    var list = h('p.empty', '이날은 비어 있습니다.');
    if (items.length === 1) list = h('ul.list.mlist', h('li', itemRow(items[0])));
    else if (items.length) {
      var reset = h('button.linkbtn', { type: 'button', onclick: function () { m.close(); setOrd(day, []); UB.toast('시각 차례로 되돌렸습니다'); } }, '시각 차례로');
      reset.hidden = !dayOrd(day).length;
      list = h('div', sortable(items.map(function (x) { return [itemKey(x), (x.t || x.e).title, itemRow(x)]; }), function (ids) { setOrd(day, mergeOrd(day, ids)); reset.hidden = false; }),
        h('p.small.sorthint', UB.icon('grip'), ' 끌어서 차례를 바꿉니다 ', reset));
      list.firstChild.classList.add('mlist');
    }
    var m = modal(UB.dayLabel(day), h('div', list, h('h3.madd', '＋ 이날 넣기'), form), { focus: title });
  }
  /** 중요 표시 */
  function star(t) { return t && t.important ? h('span.star', UB.icon('star', '중요')) : ''; }
  /** 줄 앞의 시각 : 휴대폰은 자리가 좁아 16:30 처럼 */
  function whenWord(t) { return phone.matches ? t : timeWord(t); }
  function itemRow(x) {
    if (x.t) {
      return h('button.row.irow', { type: 'button', onclick: function () { openItem(x); } }, h('span.when', x.t.due ? '종일' : ''),
        h('div.t', h('b', star(x.t), x.t.title), x.t.memo ? h('span.small', '자세히 있음') : null));
    }
    var e = x.e;
    return h('button.row.irow', { type: 'button', onclick: function () { openItem(x); } }, h('span.when', e.time ? whenWord(e.time) : '종일'),
      h('div.t', h('b', e.title), h('span.small', kindTag(e), e.by ? ' · ' + e.by : '', e.body && e.kind !== '학교' ? ' · 자세히 있음' : '')));
  }
  /** 일정을 누르면 : 자세히 (주소는 누르면 열림) · [고치기] [✓ 완료] [지우기]
   *  완료 = 달력에서만 빠지고 자료는 남음 (교무수첩 [완료한 일]) · 지우기 = 자료까지 지움 (두 번 눌러 확인) */
  function openItem(x) {
    if (x.t) return openTodo(x.t);
    var e = x.e;
    var box = h('div');
    var m;
    var view = function () {
      box.textContent = '';
      box.appendChild(h('p.mmeta', kindTag(e), ' ', UB.dayLabel(e.date) + (e.end ? ' ~ ' + UB.dayLabel(e.end) : '') + (e.time ? ' · ' + timeWord(e.time) : ''),
        e.by ? h('span.small', ' · 넣은 학생 : ' + e.by) : null));
      box.appendChild(e.body ? h('div.mbody', UB.para(e.body)) : h('p.small', '자세한 내용이 없습니다.'));
      if (e.kind === '학교') neisView(e, box, view, function () { m.close(); });
      if (e.kind === '상담') box.appendChild(h('div.btns', h('a.btn.small', { href: '#counsel' }, '상담 화면 열기')));
      if (e.id && !e.tmp) box.appendChild(itemBtns(function () { m.close(); }, edit, function () { completeItem({ e: e }); }, function () { delEvent(e); }));
    };
    var edit = function () {
      var date = h('input', { type: 'date', value: e.date });
      var end = h('input', { type: 'date', value: e.end || '' });
      var time = h('input', { type: 'time', value: e.time || '' });
      var title = h('input', { type: 'text', maxLength: 60, value: e.title });
      var body = h('textarea', { maxLength: 3000, rows: 4, value: e.body || '' });
      var share = shareRow(e.kind !== '선생님만');
      box.textContent = '';
      box.appendChild(h('form.mform', { onsubmit: function (ev) {
        ev.preventDefault();
        if (!title.value.trim()) return UB.toast('제목을 적어 주세요', true);
        if (!date.value) return UB.toast('날짜를 골라 주세요', true);
        m.close();
        saveEvent(e, { date: date.value, end: end.value > date.value ? end.value : '', time: time.value, title: title.value.trim(), body: body.value, target: share.target() });
      } }, h('label.f', '제목'), title, h('div.two', h('label.f', '날짜', date), h('label.f', '끝나는 날', end)), h('label.f', '시각 (선택)', time),
        h('label.f', '자세히'), body, share,
        h('div.btns', h('button.btn.small', { type: 'submit' }, '저장'), h('button.btn.small.gray', { type: 'button', onclick: view }, '그만'))));
      title.focus();
    };
    view();
    m = modal(e.title, box);
  }
  /* 나이스 학사일정 (2026-12-22 선생님 요청) : 고치기 · 달력에서 빼기 · 원래대로. 나이스 자료는 그대로, 우리 앱에서 보이는 것만 바뀐다 */
  function rmNk(nk) { return function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].nk === nk) l.splice(i, 1); return l; }; }
  function neisView(e, box, back, close) {
    box.appendChild(h('p.small', (e.fixed ? '나이스 학사일정을 선생님이 고친 것입니다.' : '나이스 학사일정에서 가져온 것입니다.') + ' 고치거나 빼면 학생 · 학부모 달력도 똑같이 바뀝니다.'));
    if (!e.nk) return;
    var edit = function () {
      var date = h('input', { type: 'date', value: e.date });
      var title = h('input', { type: 'text', maxLength: 60, value: e.title });
      var off = h('input', { type: 'checkbox', checked: !!e.off });
      var body = h('textarea', { maxLength: 3000, rows: 3, value: e.body || '' });
      box.textContent = '';
      box.appendChild(h('form.mform', { onsubmit: function (ev) {
        ev.preventDefault();
        if (!title.value.trim()) return UB.toast('제목을 적어 주세요', true);
        if (!date.value) return UB.toast('날짜를 골라 주세요', true);
        close();
        var next = Object.assign({}, e, { date: date.value, title: title.value.trim(), body: body.value, off: off.checked, fixed: true });
        neisSend(e, { date: next.date, title: next.title, body: next.body, off: next.off }, next).then(function (ok) { if (ok) UB.toast('고쳤습니다'); });
      } }, h('label.f', '제목'), title, h('label.f', '날짜', date), h('label.check', off, h('span', '쉬는 날 (달력에서 날짜가 빨간색)')), h('label.f', '자세히'), body,
        h('div.btns', h('button.btn.small', { type: 'submit' }, '저장'), h('button.btn.small.gray', { type: 'button', onclick: back }, '그만'))));
      title.focus();
    };
    var hide = function () {
      close();
      var p = neisSend(e, { hide: true }, null);
      UB.toast('달력에서 뺐습니다 · 교무수첩 [완료한 일]에서 되돌릴 수 있어요', false, { label: '되돌리기', fn: function () {
        p.then(function (ok) { if (ok) neisSend(null, { nk: e.nk, hide: false }, e).then(function (ok2) { if (ok2) UB.toast('되돌렸습니다'); }); });
      } });
    };
    var reset = h('button.btn.small.gray', { type: 'button', title: '나이스에서 온 그대로 되돌립니다', onclick: function () {
      UB.busy(reset, UB.api('t.neisFix', { nk: e.nk, reset: true })).then(function () { close(); neisStale(); UB.toast('나이스에서 온 그대로 되돌렸습니다'); soft(); }).catch(UB.oops);
    } }, '원래대로');
    box.appendChild(h('div.btns.itembtns', h('button.btn.small.gray', { type: 'button', onclick: edit }, '고치기'), e.fixed ? reset : null, h('span.sp'),
      h('button.btn.small.danger', { type: 'button', onclick: hide }, '달력에서 빼기')));
  }
  function neisStale() { UB.stale('calendar', 't.home', 'home', 't.doneList'); }
  /** 화면에 먼저 바꿔 보이고 서버에 보낸다 (안 되면 되돌린다) : from = 지금 것(없으면 새로 보임), to = 바뀐 것(없으면 빠짐) → 됐는지 */
  function neisSend(from, body, to) {
    var nk = (from || to).nk;
    var put = function (a, b) {
      if (a) placeEvent(a, rmNk(nk));
      if (b) placeEvent(b, function (l) { rmNk(nk)(l); l.push(b); return l; });
      redrawNotebook();
    };
    put(from, to);
    return UB.api('t.neisFix', Object.assign({ nk: nk }, body)).then(function () { neisStale(); return true; }, function (err) { put(to, from); UB.oops(err); return false; });
  }

  /* 끌어서 날짜 옮기기 (2026-12-22 선생님 요청) : 내가 넣은 일정(나만 · 학급 달력)과 예전 할 일만.
     마우스는 바로 끌고, 손가락 · 펜슬은 꾹 눌렀다가 끈다 (화면 밀기와 헷갈리지 않게). ◀ ▶ 위에 잠깐 두면 달이 넘어간다. Esc = 그만 */
  var drag = null;
  function canMove(x) { return x.t ? !/^tmp/.test(x.t.id) : !!(x.e.id && !x.e.tmp && (x.e.kind === '선생님만' || x.e.kind === '학급')); }
  function dragStart(ev, btn, x, day, keys) {
    if (drag || ev.button || ev.isPrimary === false) return;
    var mouse = ev.pointerType === 'mouse';
    var d = drag = { on: false }, x0 = ev.clientX, y0 = ev.clientY, over = null, ghost = null, navBtn = null, navTimer = null, ins = null;
    /** 같은 날 안에서 위아래로 끌 때 : 들어갈 자리에 줄을 긋는다. ins = { b : 옆 단추, after : 그 아래인지 } */
    function line(cell, py) {
      if (ins) ins.b.classList.remove('ins-b', 'ins-a');
      ins = null;
      if (!cell || cell.getAttribute('data-day') !== day) return;
      var bs = Array.prototype.filter.call(cell.querySelectorAll('.it[data-k]'), function (b) { return b !== btn && b.offsetHeight; });
      if (!bs.length) return;
      var next = bs.filter(function (b) { var r = b.getBoundingClientRect(); return py < r.top + r.height / 2; })[0];
      ins = next ? { b: next } : { b: bs[bs.length - 1], after: true };
      ins.b.classList.add(ins.after ? 'ins-a' : 'ins-b');
    }
    var hold = mouse ? null : setTimeout(function () { lift(x0, y0); }, 350);
    function lift(px, py) {
      d.on = true;
      ghost = document.body.appendChild(h('div.dragtag.' + btn.className.split(' ').filter(function (c) { return c !== 'mv'; }).join('.') + (mouse ? '' : '.up'), btn.textContent));
      btn.classList.add('lift');
      document.body.classList.add('dragging');
      if (!mouse && navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* 없어도 된다 */ }
      at(px, py);
    }
    function mark(cell) {
      if (cell === over) return;
      if (over) over.classList.remove('drop');
      over = cell;
      if (over) over.classList.add('drop');
    }
    function nav(b) {   // 달 넘기기 단추 위에 머물면
      if (b === navBtn && (b === null || navTimer)) return;
      clearTimeout(navTimer); navTimer = null; navBtn = b;
      if (b) navTimer = setTimeout(function () { navTimer = null; navBtn = null; if (drag === d) { b.click(); mark(null); } }, 650);
    }
    function at(px, py) {
      ghost.style.left = px + 'px'; ghost.style.top = py + 'px';
      var el = document.elementFromPoint(px, py);
      mark(el && el.closest ? el.closest('.cell[data-day]') : null);
      line(over, py);
      nav(el && el.closest ? el.closest('.calhead button[data-mv]') : null);
    }
    function move(e) {
      if (e.pointerId !== ev.pointerId) return;
      if (d.on) { at(e.clientX, e.clientY); return; }
      if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) < 6) return;
      if (mouse) lift(e.clientX, e.clientY); else end();   // 손가락이 먼저 움직이면 화면 밀기
    }
    function up(e) {
      if (e.pointerId !== ev.pointerId) return;
      var to = d.on && over ? over.getAttribute('data-day') : null, was = d.on, me1 = itemKey(x), near = ins && { k: ins.b.getAttribute('data-k'), after: ins.after };
      end();
      if (was) eatClick();
      if (to && to !== day) moveItem(x, day, to);
      else if (to && near && me1) {
        var next = keys.filter(function (k) { return k !== me1; });
        next.splice(next.indexOf(near.k) + (near.after ? 1 : 0), 0, me1);
        if (next.join() !== keys.join()) setOrd(day, mergeOrd(day, next));
      }
    }
    function cancel(e) { if (e.pointerId === ev.pointerId) end(); }
    function esc(e) { if (e.key === 'Escape' && d.on) { e.preventDefault(); e.stopPropagation(); end(); eatClick(); } }
    function end() {
      clearTimeout(hold); clearTimeout(navTimer);
      mark(null); line(null);
      if (ghost) ghost.remove();
      btn.classList.remove('lift');
      document.body.classList.remove('dragging');
      document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true); document.removeEventListener('keydown', esc, true);
      if (drag === d) drag = null;
    }
    document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true); document.addEventListener('keydown', esc, true);
  }
  /** 끌고 놓은 뒤에 따라오는 누름은 버린다 (일정 창 · 넣기 창이 열리지 않게) */
  function eatClick() {
    var eat = function (e) { e.stopPropagation(); e.preventDefault(); };
    var stop = function () { document.removeEventListener('click', eat, true); document.removeEventListener('pointerdown', stop, true); clearTimeout(timer); };
    document.addEventListener('click', eat, true);
    document.addEventListener('pointerdown', stop, true);   // 새로 누르기 시작하면 바로 푼다 ([되돌리기]를 곧바로 눌러도 되게)
    var timer = setTimeout(stop, 300);
  }
  function rowOf(e) { return { date: e.date, end: e.end || '', time: e.time || '', title: e.title, body: e.body || '', target: e.kind === '선생님만' ? '선생님' : '모두' }; }
  /** 잡은 날에서 놓은 날까지만큼 옮긴다 (여러 날 일정은 길이 그대로) */
  function moveItem(x, from, to) {
    var said = function (undo) { return { text: UB.dayLabel(to) + '로 옮겼습니다', act: { label: '되돌리기', fn: undo } }; };
    if (x.t) {
      var t = x.t, s = said(function () { saveTodo(Object.assign({}, t, { due: to }), { due: t.due }); UB.toast('되돌렸습니다'); });
      saveTodo(t, { due: to });
      UB.toast(s.text, false, s.act);
      return;
    }
    var e = x.e, n = Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
    var row = Object.assign(rowOf(e), { date: UB.addDays(e.date, n), end: e.end ? UB.addDays(e.end, n) : '' });
    saveEvent(e, row, said(function () { saveEvent(Object.assign({}, e, { date: row.date, end: row.end }), rowOf(e), { text: '되돌렸습니다' }); }));
  }

  /** 일정 창 아래 단추 : [고치기] [✓ 완료] … [지우기] */
  function itemBtns(close, edit, done, del) {
    var d = h('button.btn.small.danger', { type: 'button', title: '자료까지 지웁니다', onclick: function () { sure(d, '한 번 더 누르면 지움', function () { close(); del(); }); } }, '지우기');
    return h('div.btns.itembtns', h('button.btn.small.gray', { type: 'button', onclick: edit }, '고치기'),
      h('button.btn.small', { type: 'button', title: '달력에서만 빠지고 교무수첩 [완료한 일]에 남습니다', onclick: function () { close(); done(); } }, '✓ 완료'),
      h('span.sp'), d);
  }
  /** 예전에 넣은 할 일 (지금은 일정과 같이 보인다) */
  function openTodo(t) {
    var box = h('div');
    var m;
    var view = function () {
      box.textContent = '';
      box.appendChild(h('p.mmeta', h('span.tag.yel', '나만'), ' ', t.due ? UB.dayLabel(t.due) : '날짜 없음', t.tag ? ' · #' + t.tag : '', t.important ? ' · 중요' : ''));
      box.appendChild(t.memo ? h('div.mbody', UB.para(t.memo)) : h('p.small', '자세한 내용이 없습니다.'));
      if (!/^tmp/.test(t.id)) box.appendChild(itemBtns(function () { m.close(); }, function () { box.textContent = ''; box.appendChild(todoEditor(t, function () { m.close(); })); },
        function () { completeItem({ t: t }); }, function () { delTodo(t); }));
    };
    view();
    m = modal(t.title, box);
  }
  /** 일정 고치기 : 화면에 먼저 바꿔 보이고 서버에 보낸다 (안 되면 되돌린다) */
  var evQ = {}, evSeq = {};   // 일정마다 : 저장 줄 세우기 · 마지막 고침 번호
  function saveEvent(e, row, said) {
    var next = Object.assign({}, e, { date: row.date, end: row.end || '', time: row.time || '', title: row.title, body: row.body || '', kind: row.target === '선생님' ? '선생님만' : '학급' });
    var rm = function (id) { return function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].id === id) l.splice(i, 1); return l; }; };
    var add = function (ev) { return function (l) { l.push(ev); return l; }; };
    var swap = function (a, b) { placeEvent(a, rm(e.id)); placeEvent(b, rm(e.id)); placeEvent(b, add(b)); redrawNotebook(); };
    var seq = evSeq[e.id] = (evSeq[e.id] || 0) + 1;
    swap(e, next);
    if (said) UB.toast(said.text, false, said.act);
    var send = function () { return UB.api('t.save', { tab: 'events', row: Object.assign({ id: e.id }, row) }); };
    var p = evQ[e.id] ? evQ[e.id].then(send, send) : send();
    evQ[e.id] = p;
    return p.then(function () {
      if (evSeq[e.id] === seq) { swap(e, next); delete evQ[e.id]; }   // 저장하는 동안 옛 달력을 새로 받았을 수 있다
      UB.stale('calendar', 't.home', 'home');
      if (!said) UB.toast('고쳤습니다');
    }, function (err) {
      if (evSeq[e.id] === seq) { swap(next, e); delete evQ[e.id]; }
      UB.oops(err);
    });
  }

  /* ───────── 학급 달력 : 학생 · 학부모가 보는 달력 (선생님 · 지정인이 넣음) ───────── */

  var ccMonth = null, ccParts = null;
  function classCal() {
    ccMonth = ccMonth || UB.today().slice(0, 7);
    showMany([['calendar', monthBody(ccMonth)], ['t.students']], function (r) {
      roster = r[1].list;
      var eds = roster.filter(function (s) { return s.calEdit; });
      ccParts = { box: h('div') };
      page(h('div.card.calcard.ccal', ccParts.box),
        card('학급 달력에 넣을 수 있는 학생 (지정인)', h('a.small', { href: '#students' }, '학생 명단에서 고르기'),
          eds.length ? h('p', eds.map(stName).join(' · ')) : h('p.empty', '아직 없습니다. 지금은 선생님만 넣습니다.'),
          h('p.small', '지정인은 학생 앱 [캘린더]에서 학급 달력에 일정을 넣고, 자기가 넣은 것만 고칩니다. 넣으면 선생님께 알림이 옵니다. 다음 날 학급 일정이 있으면 저녁 7시에 학생 · 학부모에게 알림이 갑니다 (설정에서 끌 수 있음).')));
      drawClassCal(r[0]);
    });
  }
  function drawClassCal(data) {
    var P = ccParts;
    if (!P || !main.contains(P.box)) return;
    var c = data || (UB.saved(UB.keyOf('calendar', monthBody(ccMonth))) || {}).data;
    var ym = ccMonth;
    P.box.textContent = '';
    P.box.appendChild(calTitle(ym, function (n) { ccMonth = addMonth(ym, n); again(classCal); }, function () { ccMonth = UB.today().slice(0, 7); again(classCal); }));
    P.box.appendChild(h('p.small.ccnote', UB.icon('eye'), ' 학생 · 학부모가 보는 달력입니다 (나만 보기 · 상담 · 할 일은 빠짐). 날을 누르면 바로 넣고, 일정을 누르면 자세히 봅니다.'));
    if (!c) { P.box.appendChild(UB.wait()); return; }
    var g = monthGrid(c, { list: [] }, { ym: ym, mode: 'cls', day: null, pick: function (day) { dayModal(day, g.byDay, 'cls'); } });
    P.box.appendChild(g.grid);
    P.box.appendChild(legend(c.neisError ? '· 나이스 : ' + c.neisError : '', 'cls'));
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

  /** 빠른 추가 : "내일 3시 학부모 상담" 처럼 한 줄로 치면 날짜 · 시각을 알아서 나눈다. 날짜를 안 적으면 오늘 (달력에서 고른 날) */
  function quickBar(opt) {
    opt = opt || {};
    var kind = 'event';   // event 일정 · note 메모
    var mine = true;      // 일정 : 나만 보기 (공유는 늘 꺼진 채로 시작)
    var input = h('input.qinput', { type: 'text', maxLength: 200, enterKeyHint: 'done', autocomplete: 'off',
      placeholder: '예 : 내일 3시 학부모 상담' });
    var pills = h('div.qpills');
    var chips = h('div.qchips');
    var now = function () {
      var q = UB.quick(input.value, UB.today());
      if (!q.date) q.date = (opt.day && opt.day()) || UB.today();
      if (q.tag) q.title = (q.title + ' #' + q.tag).trim();   // 분류는 제목에 남긴다 (찾기 쉽게)
      return q;
    };
    var draw = function () {
      var q = now();
      var has = !!input.value.trim();
      pills.textContent = '';
      [['event', UB.icl('cal', '일정')], ['note', UB.icl('note', '메모')]].forEach(function (x) {
        pills.appendChild(h('button.qpill' + (kind === x[0] ? '.on' : ''), { type: 'button', onclick: function () { kind = x[0]; draw(); input.focus(); } }, x[1]));
      });
      if (kind === 'event' && featOn('classcal')) pills.appendChild(h('button.qpill.lock', { type: 'button', 'aria-pressed': String(!mine), title: '학생 · 학부모와 공유', onclick: function () { mine = !mine; draw(); } }, mine ? UB.icl('lock', '공유 꺼짐 · 나만') : UB.icl('class', '공유 켜짐 · 학생 · 학부모')));
      chips.textContent = '';
      if (kind === 'note') { if (has) chips.appendChild(h('span.chip', '새 메모를 열어 이어 씁니다')); return; }
      if (has) chips.appendChild(h('span.chip', (q.date === UB.today() ? '오늘' : UB.md(q.date)) + (q.end ? ' ~ ' + UB.md(q.end) : '')));
      if (q.time) chips.appendChild(h('span.chip', timeWord(q.time)));
      if (!has) chips.appendChild(h('span.small', '날짜(내일 · 금요일 · 12/24) · 시각(3시 · 15:30)을 같이 적으면 알아서 나눕니다. 날짜가 없으면 오늘로 들어갑니다'));
    };
    input.addEventListener('input', draw);
    var btn = h('button.btn', { type: 'submit' }, '넣기');
    var form = h('form.quick', { 'data-free': opt.free ? '1' : null, onsubmit: function (e) {
      e.preventDefault();
      var text = input.value;
      var q = now();
      if (kind !== 'note' && !q.title) return UB.toast('무엇을 할지 적어 주세요', true);
      var k = kind, to = mine || !featOn('classcal') ? '선생님' : '모두';
      input.value = ''; kind = 'event'; mine = true; draw();
      var back = function (err) { if (!input.value) input.value = text; draw(); UB.oops(err); };
      if (k === 'event') addEvent({ date: q.date, end: q.end, time: q.time, title: q.title, target: to }).catch(back);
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
  /** 완료 (2026-12-22 선생님 요청) : 달력에서만 빠지고 자료는 남는다 → 교무수첩 [완료한 일]. 6초 안에 [되돌리기] */
  var DONE_KEY = UB.keyOf('t.doneList');
  function rmId(id) { return function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].id === id) l.splice(i, 1); return l; }; }
  function completeItem(x) {
    var tab = x.t ? 'todos' : 'events', it = x.t || x.e;
    var hide = function () {
      if (x.t) UB.patchSaved(TODO_KEY, function (d) { d.list = d.list.filter(function (t) { return t.id !== it.id; }); });
      else placeEvent(it, rmId(it.id));
      redrawNotebook();
    };
    var show = function () {
      if (x.t) UB.patchSaved(TODO_KEY, function (d) { if (!d.list.some(function (t) { return t.id === it.id; })) d.list.unshift(it); });
      else placeEvent(it, function (l) { if (!l.some(function (e) { return e.id === it.id; })) l.push(it); return l; });
      redrawNotebook();
    };
    hide();
    var p = UB.api('t.done', { tab: tab, id: it.id, done: true }).then(function () { UB.stale('t.home', 'calendar', 't.doneList'); }, function (e) { show(); throw e; });
    p.catch(UB.oops);
    UB.toast('완료했습니다 · 교무수첩 [완료한 일]에 남아요', false, { label: '되돌리기', fn: function () {
      show();
      p.then(function () { return UB.api('t.done', { tab: tab, id: it.id, done: false }); }).then(function () { UB.stale('t.home', 'calendar', 't.doneList'); UB.toast('되돌렸습니다'); })
        .catch(function (e) { hide(); UB.oops(e); });
    } });
    return p;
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
  /** 일정 : 다가오는 일정 (홈, 한 달) · 그 달 달력에 바로 넣어 보인다 */
  function placeEvent(ev, fn) {
    var today = UB.today();
    UB.patchSaved('t.home', function (d) { var l = ev.date <= UB.addDays(today, 30) ? d.week : d.later; if (l && (ev.end || ev.date) >= today) sortEvents(fn(l)); });
    [ev.date.slice(0, 7), (ev.end || ev.date).slice(0, 7)].filter(function (m, i, a) { return a.indexOf(m) === i; })
      .forEach(function (m) { UB.patchSaved(UB.keyOf('calendar', monthBody(m)), function (d) { sortEvents(fn(d.events)); }); });
    var ab = agendaBody();
    if ((ev.end || ev.date) >= ab.from && ev.date <= ab.to) UB.patchSaved(UB.keyOf('calendar', ab), function (d) { sortEvents(fn(d.events)); });
  }
  function addEvent(row) {
    var mark = 'e' + Date.now();
    var ev = { id: '', date: row.date, end: row.end || '', time: row.time || '', title: row.title, body: row.body || '', kind: row.target === '선생님' ? '선생님만' : '학급', tmp: mark };
    placeEvent(ev, function (l) { l.push(ev); return l; });
    redrawNotebook();
    return UB.api('t.save', { tab: 'events', row: row }).then(function (r) {
      // 그사이 서버의 새 목록이 와서 임시 줄이 사라졌으면 저장한 줄을 다시 넣는다
      placeEvent(ev, function (l) {
        var hit = false;
        l.forEach(function (x) { if (x.tmp === mark) { x.id = r.row.id; delete x.tmp; hit = true; } });
        if (!hit && !l.some(function (x) { return x.id === r.row.id; })) { ev.id = r.row.id; delete ev.tmp; l.push(ev); }
        return l;
      });
      UB.stale('calendar', 't.home', 'home');
      redrawNotebook();
      UB.toast('일정을 넣었습니다 · ' + UB.md(row.date) + (row.time ? ' ' + timeWord(row.time) : '') + (row.target === '선생님' ? ' (나만 보기)' : ' (학생 · 학부모와 공유)'));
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

  /** 교무수첩 [일정] : 지난 30일 ~ 앞으로 1년, 학교 일정 없이 내 것만 (먼 날짜에 넣은 것도 여기에 보이게 2026-12-24) */
  function agendaBody() { var t = UB.today(); return { from: UB.addDays(t, -30), to: UB.addDays(t, 365), own: true }; }
  function nbCalls(sub) {
    if (sub === 'cal') { nbMonth = nbMonth || UB.today().slice(0, 7); return [['calendar', monthBody(nbMonth)], ['t.list', { tab: 'todos' }]]; }
    if (sub === 'notes') return [['t.list', { tab: 'notes' }]];
    if (sub === 'done') return [['t.doneList']];
    return [['t.list', { tab: 'todos' }], ['calendar', agendaBody()]];
  }
  function nbSub() { var p = (location.hash || '').slice(1).split('/'); return p[0] === 'todos' ? p[1] || '' : null; }

  function todos() {
    var parts = location.hash.slice(1).split('/');
    var sub = parts[1] || '';
    if (sub === 'note') return noteEditor(decodeURIComponent(parts.slice(2).join('/')));
    if (sub !== 'cal') nbDay = null;
    showMany(nbCalls(sub), function (r) { drawNotebook(sub, r); });
  }
  /** 바꾼 것을 저장해 둔 내용으로 바로 다시 그린다 (서버를 기다리지 않음) */
  function redrawNotebook() {
    if (hmParts && hmParts.cal && main.contains(hmParts.cal)) {
      homeCal();
      var hs = UB.saved('t.home');
      if (hmParts.soon && hs) hmParts.soon(hs.data);
      if (hmParts.memo) hmParts.memo.sync();
      if (hmParts.link) hmParts.link.sync();
      return;
    }
    if (ccParts && main.contains(ccParts.box)) return drawClassCal();
    var sub = nbSub();
    if (sub === null || sub === 'note') return;
    var saved = nbCalls(sub).map(function (c) { return UB.saved(UB.keyOf(c[0], c[1])); });
    if (saved.every(Boolean)) drawNotebook(sub, saved.map(function (s) { return s.data; }));
  }
  function drawNotebook(sub, r) {
    var seg = UB.subnav('교무수첩', [['#todos', 'task', '일정'], ['#todos/cal', 'cal', '달력'], ['#todos/notes', 'note', '메모'], ['#todos/done', 'ok', '완료한 일']], '#todos' + (sub ? '/' + sub : ''));
    var body = sub === 'cal' ? calView(r[0], r[1]) : sub === 'notes' ? notesView(r[0]) : sub === 'done' ? doneView(r[0]) : agendaView(r[0], r[1]);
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
    page(seg, h('div.card.nbquick', quick), body);
    main.dataset.view = 'nb';
    nbParts = { quick: quick, seg: seg, body: body };
  }

  function findBox(onChange) {
    return h('div.find', { 'data-free': '1' }, h('input', { type: 'search', placeholder: '찾기', 'aria-label': '교무수첩에서 찾기', value: nbFind, oninput: function (e) { nbFind = e.target.value; onChange(); } }));
  }
  function hit(t) {
    var f = nbFind.trim().toLowerCase();
    return !f || [t.title, t.tag, t.memo, t.body, t.url].join(' ').toLowerCase().indexOf(f) >= 0;
  }
  /** 예전 할 일 고치기 (일정 창의 [고치기]) */
  function todoEditor(t, close) {
    var title = h('input', { type: 'text', maxLength: 100, value: t.title });
    var due = h('input', { type: 'date', value: t.due || '' });
    var tag = h('input', { type: 'text', maxLength: 20, value: t.tag || '', placeholder: '분류' });
    var imp = h('input', { type: 'checkbox', checked: t.important });
    var memo = h('textarea', { maxLength: 2000, placeholder: '자세히', value: t.memo || '' });
    return h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) return UB.toast('제목을 적어 주세요', true);
      close();
      saveTodo(t, { title: title.value.trim(), due: due.value, tag: tag.value.replace(/^#/, '').trim(), important: imp.checked, memo: memo.value });
    } }, h('label.f', '제목'), title, h('div.two', h('label.f', '날짜', due), h('label.f', '분류', tag)), h('label.check', imp, '중요'), h('label.f', '자세히'), memo,
      h('div.btns', h('button.btn.small', { type: 'submit' }, '저장'), h('button.btn.small.gray', { type: 'button', onclick: close }, '그만')));
  }
  function kindTag(e) {
    return e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학교' ? h('span.tag.gray', '학교') : e.kind === '학급' ? h('span.tag', '공유') : e.kind === '상담' ? h('span.tag.green', '상담') : h('span.tag.yel', '나만');
  }
  /** 교무수첩 목록의 한 줄 : 네모 = 완료 (달력에서 빠지고 [완료한 일]에 남음), 줄을 누르면 자세히 · 고치기 · 지우기 */
  function agendaRow(x) {
    var it = x.t || x.e;
    var mine = x.t || (x.e.id && x.e.kind !== '학교' && x.e.kind !== '상담');
    var tmp = x.t ? /^tmp/.test(x.t.id) : !!x.e.tmp;
    var box = mine ? h('input.todo-box', { type: 'checkbox', checked: false, disabled: tmp, 'aria-label': '완료', title: '완료 : 달력에서 빠지고 [완료한 일]에 남습니다', onchange: function () { completeItem(x); } }) : h('span.todo-gap');
    var when = x.t ? (x.t.due ? '종일' : '') : x.e.time ? whenWord(x.e.time) : '종일';
    var date = x.t ? x.t.due : x.e.date;
    var late = mine && date && (x.t ? date : (x.e.end || x.e.date)) < UB.today();
    var meta = [late ? h('span.late', UB.md(date) + ' 지남') : null, x.e ? kindTag(x.e) : h('span.tag.yel', '나만'), x.e && x.e.end ? '~ ' + UB.md(x.e.end) : null,
      (x.t ? x.t.memo : x.e.body) ? '자세히 있음' : null, tmp ? '저장 중…' : null].filter(Boolean).reduce(function (a, y) { if (a.length) a.push(' '); a.push(y); return a; }, []);
    return h('li.todo', h('div.row', box, h('span.when', when),
      h('div.t', { style: { cursor: tmp ? 'default' : 'pointer' }, onclick: function () { if (!tmp) openItem(x); } }, h('b', star(x.t), it.title), h('span.small', meta))));
  }

  /** 교무수첩 [일정] : 지난 일(완료 안 한 것) · 오늘 · 내일 · 이번 주 · 다음에 · 날짜 없음. 일정 · 할 일 구분 없이 한 목록 */
  function agendaView(td, cal) {
    var box = h('div.nbbody');
    var listBox = h('div.agenda');
    var draw = function () {
      var today = UB.today(), tmr = UB.addDays(today, 1), wk = UB.addDays(today, 6);
      var items = (cal.events || []).filter(function (e) { return e.kind !== '학교' && hit(e); }).map(function (e) { return { e: e, d: e.date, z: e.end || e.date }; })
        .concat(td.list.filter(function (t) { return !t.done && hit(t); }).map(function (t) { return { t: t, d: t.due || '', z: t.due || '' }; }));
      var groups = [
        ['지난 일 (완료 안 함)', function (x) { return x.d && x.z < today && (x.t || x.e.kind !== '상담'); }, '.late'],
        ['오늘 · ' + UB.md(today), function (x) { return x.d && x.d <= today && x.z >= today; }],
        ['내일 · ' + UB.md(tmr), function (x) { return x.d === tmr; }],
        ['이번 주', function (x) { return x.d > tmr && x.d <= wk; }],
        ['다음에', function (x) { return x.d > wk; }],
        ['날짜 없음', function (x) { return !x.d; }],
      ];
      listBox.textContent = '';
      var any = false;
      groups.forEach(function (g) {
        var list = items.filter(g[1]).sort(function (a, b) {
          if (a.d !== b.d) return a.d < b.d ? -1 : 1;
          var o = cal.ord && cal.ord[a.d] ? UB.byOrd(cal.ord[a.d], itemKey)(a, b) : 0;
          if (o) return o;
          return ((a.e && a.e.time) || '') < ((b.e && b.e.time) || '') ? -1 : 1;
        });
        if (!list.length) return;
        any = true;
        var rows = [];
        if (g[0] === '이번 주' || g[0] === '다음에') {
          var last = '';
          list.forEach(function (x) { if (x.d !== last) { last = x.d; rows.push(h('li.dayhead', UB.dayLabel(x.d))); } rows.push(agendaRow(x)); });
        } else list.forEach(function (x) { rows.push(agendaRow(x)); });
        listBox.appendChild(h('div.card.grp' + (g[2] || ''), h('div.head', h('h3', g[0]), h('span.small', list.length + '개')), h('ul.list', rows)));
      });
      if (!any) listBox.appendChild(h('div.card', h('p.empty', nbFind ? '찾는 것이 없습니다' : '일정이 없습니다. 위 칸에 한 줄로 적거나, 달력에서 날을 눌러 넣으세요.')));
    };
    box.appendChild(findBox(draw));
    box.appendChild(listBox);
    box.appendChild(h('p.small', '네모를 누르면 완료 : 달력에서 빠지고 [✓ 완료한 일]에 남습니다 (6초 안에 되돌리기). 줄을 누르면 자세히 보고 고치거나 지웁니다. 오늘 일정은 아침 7시 30분에 알림이 옵니다.'));
    draw();
    return box;
  }

  /** 교무수첩 [완료한 일] : 완료한 일정 (예전 할 일 포함). [되돌리기]면 달력에 다시, [지우기]면 자료까지 지움 */
  function doneView(r) {
    var box = h('div.nbbody');
    var listBox = h('div');
    var undo = function (x, btn) {
      UB.busy(btn, x.tab === 'neis' ? UB.api('t.neisFix', { nk: x.id, hide: false }) : UB.api('t.done', { tab: x.tab, id: x.id, done: false })).then(function () {
        UB.patchSaved(DONE_KEY, function (d) { d.list = d.list.filter(function (y) { return !(y.id === x.id && y.tab === x.tab); }); });
        UB.stale('t.home', 'calendar', 't.list');
        UB.toast('달력에 다시 넣었습니다');
        redrawNotebook();
      }).catch(UB.oops);
    };
    var del = function (x, btn) {
      sure(btn, '한 번 더 누르면 지움', function () {
        UB.busy(btn, UB.api('t.del', { tab: x.tab, id: x.id })).then(function () {
          UB.patchSaved(DONE_KEY, function (d) { d.list = d.list.filter(function (y) { return !(y.id === x.id && y.tab === x.tab); }); });
          UB.toast('지웠습니다');
          redrawNotebook();
        }).catch(UB.oops);
      });
    };
    var draw = function () {
      var list = r.list.filter(hit);
      listBox.textContent = '';
      if (!list.length) { listBox.appendChild(h('div.card', h('p.empty', nbFind ? '찾는 것이 없습니다' : '완료한 일이 없습니다. 달력에서 일정을 누르고 [✓ 완료]를 누르면 여기에 남습니다.'))); return; }
      listBox.appendChild(h('div.card', h('ul.list', list.map(function (x) {
        var b1 = h('button.btn.small.gray', { type: 'button', onclick: function () { undo(x, b1); } }, '되돌리기');
        var nei = x.tab === 'neis';
        var b2 = nei ? null : h('button.btn.small.danger', { type: 'button', onclick: function () { del(x, b2); } }, '지우기');
        return h('li', h('div.row', h('div.t', h('b', x.title), h('span.small', x.date ? UB.dayLabel(x.date) + (x.time ? ' ' + timeWord(x.time) : '') : '날짜 없음', ' · ',
          nei ? h('span.tag.gray', '학교') : x.kind === '학급' ? h('span.tag', '학급 달력') : h('span.tag.yel', '나만'), (nei ? ' · 뺌 ' : ' · 완료 ') + UB.when(x.doneAt), x.body ? h('div.small.donebody', String(x.body).slice(0, 120)) : null)),
          h('div.btns.rowbtns', b1, b2)));
      }))));
    };
    box.appendChild(findBox(draw));
    box.appendChild(listBox);
    box.appendChild(h('p.small', '완료한 것은 달력에서만 빠지고 여기에 남습니다. [되돌리기]를 누르면 달력에 다시 나오고, [지우기]는 자료까지 지웁니다.'));
    draw();
    return box;
  }

  /** 달력 : 한 달 칸에 일정 · 할 일. 날을 누르면 그날 것이 아래에 */
  var addMonth = UB.addMonth;
  /** 한 달 달력 칸 (교무수첩 · 홈이 함께 씀). ctx = { ym, day(고른 날), pick(날) } → { grid, byDay } */
  function monthGrid(cal, td, ctx) {
    var ym = ctx.ym;
    var mode = ctx.mode || 'all';
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var first = ym + '-01';
    var last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    var byDay = {};
    var put = function (d, item) { (byDay[d] = byDay[d] || []).push(item); };
    cal.events.forEach(function (e) {
      if (!showIn(mode, { e: e })) return;
      var end = e.end && e.end > e.date ? e.end : e.date;
      for (var d = e.date < first ? first : e.date; d <= end && d <= last; d = UB.addDays(d, 1)) put(d, { e: e });
    });
    if (mode !== 'cls') td.list.forEach(function (t) { if (!t.done && t.due && t.due >= first && t.due <= last) put(t.due, { t: t }); });   // 완료한 것은 달력에서 빠진다
    Object.keys(cal.ord || {}).forEach(function (d) { if (byDay[d]) byDay[d].sort(UB.byOrd(cal.ord[d], itemKey)); });
    var g = monthCells(ym, { day: ctx.day, pick: ctx.pick, off: offDays(cal), items: function (d) {
      return (byDay[d] || []).map(function (x) {
        return {
          label: x.e ? (x.e.time ? x.e.time.replace(/^0/, '') + ' ' : '') + x.e.title : x.t.title,
          cls: x.e ? (x.e.kind === '학교' ? 'sch' : x.e.kind === '학급' ? 'cls' : x.e.kind === '상담' ? 'cns' : 'me') : 'me',
          off: !!(x.e && x.e.off),   // 휴일 이름은 날짜 옆에
          open: function () { openItem(x); },
          key: itemKey(x),
          drag: canMove(x) ? function (ev, b) { dragStart(ev, b, x, d, byDay[d].map(itemKey).filter(String)); } : null,
        };
      });
    } });
    return { grid: g, byDay: byDay };
  }
  /** 한 달 칸 (UB.monthCells) + 끌어서 날짜 옮기기 */
  function monthCells(ym, o) {
    o.tapDay = function () { return phone.matches; };   // 휴대폰은 일정 한 줄이 손가락보다 작다 : 누르면 그날 것을 모두 보인다
    var grid = UB.monthCells(ym, o);
    grid.addEventListener('touchmove', function (ev) { if (drag && drag.on) ev.preventDefault(); }, { passive: false });   // 끄는 동안 화면이 같이 밀리지 않게
    grid.addEventListener('contextmenu', function (ev) { if (drag) ev.preventDefault(); });
    return grid;
  }
  var calTitle = UB.calTitle;
  var DRAG_WORD = UB.coarse ? '내 일정을 꾹 눌러 끌면 날짜 옮기기' : '내 일정을 끌면 날짜 옮기기';
  function legend(text, mode, err) {
    mode = mode || 'all';
    return h('p.small.legend', mode !== 'cls' ? h('span.it.me', '나만') : null, mode !== 'nb' && featOn('classcal') ? h('span.it.cls', '학급 달력') : null, mode !== 'cls' && featOn('counsel') ? h('span.it.cns', '상담') : null,
      h('span.it.sch', '학교'), err ? ' · ' + err : null, text ? h('span.lgw', ' ' + text) : null);
  }
  function calView(cal, td) {
    var box = h('div.nbbody');
    var ym = nbMonth;
    var mode = calModeOk(calMode('nb', 'nb'));
    var g = monthGrid(cal, td, { ym: ym, day: nbDay, mode: mode, pick: function (day) { nbDay = day; redrawNotebook(); dayModal(day, g.byDay, mode); } });
    box.appendChild(h('div.card.calcard', calTitle(ym, function (n) { nbMonth = addMonth(ym, n); nbDay = null; again(todos); },
      function () { nbMonth = UB.today().slice(0, 7); nbDay = UB.today(); again(todos); }), modeSeg(mode, function (v) { setCalMode('nb', v); redrawNotebook(); }), g.grid,
      legend('날을 누르면 그날 것이 보이고 바로 넣을 수 있습니다. 일정을 누르면 자세히, ' + DRAG_WORD, mode),
      cal.neisError ? h('p.small', '나이스 : ' + cal.neisError) : null));
    if (nbDay && nbDay.slice(0, 7) === ym) {
      var it = g.byDay[nbDay] || [];
      box.appendChild(h('div.card.grp', h('div.head', h('h3', UB.md(nbDay)), h('a.small', { href: '#', onclick: function (e) { e.preventDefault(); nbDay = null; redrawNotebook(); } }, '닫기')),
        it.length ? h('ul.list', it.map(function (x) { return h('li', itemRow(x)); })) : h('p.empty', '이날은 비어 있습니다. 위 칸에 적으면 이날로 들어갑니다.')));
    }
    return box;
  }

  /** 메모 : 고정한 것 먼저, 최근에 고친 것 순 */
  function notesView(nd) {
    var box = h('div.nbbody');
    var listBox = h('div.notes'), linkBox = h('div');
    var draw = function () {
      var list = nd.list.filter(function (n) { return !n.url && hit(n); }), links = linkNotes(nd).filter(hit);
      listBox.textContent = ''; linkBox.textContent = '';
      if (links.length) linkBox.appendChild(card('저장한 링크', h('span.small', links.length + '개 · 제목을 누르면 열립니다'), h('ul.list.linkgrid', links.map(linkRow))));
      if (!list.length && !(nbFind && links.length)) listBox.appendChild(h('div.card', h('p.empty', nbFind ? '찾는 메모가 없습니다' : '메모가 없습니다. [새 메모]를 누르거나, 위 칸에 적고 [메모]를 골라 보세요.')));
      list.forEach(function (n) {
        var first = String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 90);
        listBox.appendChild(h('a.card.note-card', { href: '#todos/note/' + encodeURIComponent(n.id) },
          h('b', n.pinned ? h('span.star', UB.icon('pin', '고정')) : '', n.title || '제목 없음'), first ? h('p.small', first) : null,
          h('span.small', n.tag ? h('span.tag', '#' + n.tag) : null, ' ', UB.when(n.updated))));
      });
    };
    box.appendChild(h('div.nbtools', findBox(draw), h('button.btn', { type: 'button', onclick: function () { newNote = { title: '', tag: '' }; location.hash = '#todos/note/new'; } }, '＋ 새 메모'), h('button.btn.gray', { type: 'button', onclick: function () { linkModal(); } }, '＋ 링크 저장')));
    box.appendChild(linkBox);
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
    var pin = h('button.btn.small.gray', { type: 'button', onclick: function () { note.pinned = !note.pinned; pin.textContent = note.pinned ? '고정함' : '고정'; later(0); } }, note.pinned ? '고정함' : '고정');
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

  /* ───────── 상담 : 선생님이 시간을 열고, 학생이 그 가운데 하나를 고른다 ───────── */

  var lastPlace = '';
  function hmText(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
  var cnsMonth = null;
  function counselPage() {
    cnsMonth = cnsMonth || UB.today().slice(0, 7);
    var ym = cnsMonth;
    showMany([['t.counsel'], ['calendar', monthBody(ym)], ['t.crecs']], function (rr) {
      var r = rr[0], today = UB.today();
      var byDay = {};
      r.list.forEach(function (c) { (byDay[c.date] = byDay[c.date] || []).push(c); });
      var recDay = {};   // 예약 없이 적은 상담 기록
      rr[2].list.forEach(function (x) { if (!x.slot) (recDay[x.date] = recDay[x.date] || []).push(x); });
      var go2 = function (v) { cnsMonth = v; again(counselPage); };
      var openDay = function (d) {
        var l = byDay[d] || [], n = l.filter(function (c) { return c.sid; }).length;
        modal(UB.dayLabel(d) + ' 상담', h('div', l.length ? h('div', h('p.small', '예약 ' + n + ' / ' + l.length + '칸'), h('ul.list', l.map(slotRow))) : h('p.small', '열어 둔 상담 시간이 없습니다.'),
          recDay[d] ? h('div', h('h3.dayadd', '이날 쓴 상담 기록'), h('ul.list', recDay[d].map(recRow))) : null,
          d <= today ? h('div.btns', h('button.btn.gray', { type: 'button', onclick: function () { closeModals(); recModal({ date: d }); } }, UB.icl('note', '이날 상담 기록 쓰기'))) : null,
          d >= today ? [h('h3.dayadd', '이날 상담 시간 열기'), counselForm(d)] : null));
      };
      var grid = monthCells(ym, { people: true, off: offDays(rr[1]), word: '눌러서 보기 · 상담 시간 열기', pick: openDay, items: function (d) {
        return (byDay[d] || []).map(function (c) {
          return { label: c.time.replace(/^0/, '') + ' ' + (c.sid ? c.name : '빈칸'), title: c.time + ' ~ ' + c.end + ' ' + (c.sid ? c.no + '번 ' + c.name + (c.topic ? ' · ' + c.topic : '') : '비어 있음'), cls: c.sid ? 'cns' : 'free',
            open: function () { modal(UB.dayLabel(c.date) + ' ' + c.time + ' 상담', h('ul.list', slotRow(c))); } };
        }).concat((recDay[d] || []).map(function (x) { return { label: '기록 ' + x.name, title: '상담 기록 · ' + recName(x) + (x.topic ? ' · ' + x.topic : ''), cls: 'rec', open: function () { recModal(x); } }; }));
      } });
      var up = r.list.filter(function (c) { return c.date >= today; });
      var past = r.list.filter(function (c) { return c.date < today && c.date >= UB.addDays(today, -30); });
      var byDate = function (list) {
        var g = {};
        list.forEach(function (c) { (g[c.date] = g[c.date] || []).push(c); });
        return Object.keys(g).sort().map(function (d) {
          var n = g[d].filter(function (c) { return c.sid; }).length;
          return h('div.sday', h('h3', UB.dayLabel(d), ' ', h('span.small', '예약 ' + n + ' / ' + g[d].length + '칸')), h('ul.list', g[d].map(slotRow)));
        });
      };
      var booked = up.filter(function (c) { return c.sid; }).length;
      page(cnsTabs('#counsel'), h('div.cols.calcols',
        h('div.card.calcard', calTitle(ym, function (n) { go2(addMonth(ym, n)); }, function () { go2(today.slice(0, 7)); }), grid,
          h('p.small.legend', h('span.it.cns', '예약됨'), h('span.it.free', '빈칸'), h('span.it.rec', '상담 기록'), h('span.lgw', ' · 날을 누르면 그날 상담을 보고 시간을 엽니다. 이름을 누르면 상담 기록을 적습니다.'))),
        fold('#counsel', 'clock', '상담 시간 열기', card('상담 시간 열기', null, counselForm(''),
          r.on ? h('p.small', '학생은 홈 [상담 예약]에서 빈 시간을 고릅니다. 먼저 예약한 사람이 쓰고, 상담 시각 전까지 바꾸거나 취소할 수 있습니다. 한꺼번에 몰리면 선생님 알림은 모아서 보냅니다.')
            : h('p.err', '설정 "상담 예약"이 꺼져 있어 학생이 예약할 수 없습니다.')))),
        counselWaits(r.waits),
        card('다가오는 상담', h('span.tag' + (booked ? '' : '.gray'), '예약 ' + booked + ' · 빈 시간 ' + (up.length - booked)),
          counselStarts(up),
          up.length ? h('div.sdays', byDate(up)) : h('p.empty', '열어 둔 상담 시간이 없습니다. 달력에서 날을 누르거나 [상담 시간 열기]에서 열어 주세요.'),
          past.length ? h('details', h('summary', '지난 상담 (30일) ' + past.length + '칸'), h('div.sdays', byDate(past))) : null,
          h('p.small', '예약된 상담은 교무수첩 · 홈 달력에 "상담"으로 보입니다 (학생 · 학부모 캘린더에는 자기가 예약한 상담만 보임).')));
    });
  }
  /** 상담 시간 열기 (고른 날이 있으면 그날로) */
  /** 예약 받기 시작 칸의 처음 값 : 가까운 저녁 7시 */
  function eve7() { return (UB.nowSec().slice(11, 16) < '18:50' ? UB.today() : UB.addDays(UB.today(), 1)) + 'T19:00'; }
  function counselForm(day) {
    var date = h('input', { type: 'date', value: day || UB.addDays(UB.today(), 1), min: UB.today() });
    var time = h('input', { type: 'time', value: '16:30', step: 300 });
    var len = h('select', [10, 15, 20, 30, 40, 60].map(function (n) { return h('option', { value: n, selected: n === 20 }, n + '분'); }));
    var count = h('select', [1, 2, 3, 4, 5, 6, 8, 10, 12].map(function (n) { return h('option', { value: n, selected: n === 3 }, n + '칸'); }));
    var place = h('input', { type: 'text', maxLength: 40, placeholder: '예 : 교실 · 상담실', value: lastPlace });
    // 예약 받기 : 바로 또는 정한 때부터 (모두에게 알린 다음 한꺼번에 시작하려고)
    var when = h('input', { type: 'datetime-local', 'aria-label': '예약 받기 시작', value: eve7() });
    var whenBox = h('div', { hidden: true }, when, h('p.small', '그 전에는 누구도 예약할 수 없고, 학생 화면에 남은 시간이 보입니다. 공지로 시작 시각을 알려 주세요.'));
    var start = seg('cstart' + (day || ''), [['now', '바로 받기'], ['at', '시작 시각 정하기']], 'now', function (v) { whenBox.hidden = v !== 'at'; });
    var preview = h('p.small.cpre');
    var pv = function () {
      var t = time.value;
      if (!/^\d\d:\d\d$/.test(t)) { preview.textContent = ''; return; }
      var st = +t.slice(0, 2) * 60 + +t.slice(3, 5), n = +count.value, l = +len.value;
      preview.textContent = '→ ' + hmText(st) + ' ~ ' + hmText(st + n * l) + ' · ' + l + '분씩 ' + n + '칸';
    };
    [time, len, count].forEach(function (el) { el.addEventListener('input', pv); el.addEventListener('change', pv); });
    pv();
    var btn = h('button.btn', { type: 'submit' }, '상담 시간 열기');
    return h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!date.value) return UB.toast('날짜를 골라 주세요', true);
      var at = segValue(start) === 'at' ? when.value.replace('T', ' ') : '';
      if (segValue(start) === 'at' && !at) return UB.toast('예약 받기 시작 시각을 골라 주세요', true);
      if (at && at <= UB.nowSec().slice(0, 16)) return UB.toast('예약 받기 시작 시각이 이미 지났습니다. 뒤의 시각을 골라 주세요', true);
      lastPlace = place.value;
      UB.busy(btn, UB.api('t.counselOpen', { date: date.value, time: time.value, len: +len.value, count: +count.value, place: place.value, openAt: at })).then(function (x) {
        cnsMonth = date.value.slice(0, 7);
        counselRedo((x.made ? x.made + '칸을 열었습니다' : '새로 연 칸이 없습니다') + (x.skipped ? ' (이미 연 시간과 겹치는 ' + x.skipped + '칸은 건너뜀)' : '') + (x.told ? ' · 기다리는 ' + x.told + '명에게 알림' : ''));
      }).catch(UB.oops);
    } }, h('label.f', '날짜'), date, h('div.two', h('label.f', '시작', time), h('label.f', '한 사람', len)), h('div.two', h('label.f', '몇 칸 이어서', count), h('label.f', '장소 (선택)', place)),
      preview, h('label.f', '예약 받기'), start, whenBox, h('div.btns', btn));
  }
  /** 예약 받기 : 빈 칸이 언제부터 예약되는지 · 지금부터 받기 · 시각 바꾸기 */
  function counselStarts(list) {
    var by = {}, now = UB.nowSec().slice(0, 16);
    list.filter(function (c) { return !c.sid && c.date + ' ' + c.time > now; }).forEach(function (c) { by[c.openAt] = (by[c.openAt] || 0) + 1; });
    var keys = Object.keys(by).sort();
    if (!keys.length) return null;
    return h('ul.list.cstarts', keys.map(function (was) {
      var send = function (b, at, word) {
        UB.busy(b, UB.api('t.counselStart', { was: was, openAt: at })).then(function (x) { counselRedo(word + ' (' + x.n + '칸)' + (x.told ? ' · 기다리는 ' + x.told + '명에게 알림' : '')); }).catch(function (e) { UB.oops(e); if (!e.net && !e.login) soft(); });
      };
      var nowB = was ? h('button.btn.small', { type: 'button', onclick: function () { sure(nowB, '한 번 더 누르면 시작', function () { send(nowB, '', '지금부터 예약을 받습니다'); }); } }, '지금부터 받기') : null;
      var edit = h('button.btn.small.gray', { type: 'button', onclick: function () {
        var when = h('input', { type: 'datetime-local', 'aria-label': '예약 받기 시작', value: was ? was.replace(' ', 'T') : eve7() });
        var ok = h('button.btn', { type: 'button', onclick: function () {
          var at = when.value.replace('T', ' ');
          if (!at || at <= UB.nowSec().slice(0, 16)) return UB.toast('지금보다 뒤의 시각을 골라 주세요', true);
          send(ok, at, UB.when(at) + '부터 예약을 받습니다');
        } }, '저장');
        modal('예약 받기 시작 시각', h('div', h('p.small', '비어 있는 ' + by[was] + '칸에 적용됩니다. 이미 예약한 사람은 그대로입니다.'), when, h('div.btns', ok)));
      } }, was ? '시각 바꾸기' : '시작 시각 정하기');
      return h('li', h('div.row', h('span.mic', UB.icon('clock')), h('div.t.wrap', h('b', was ? UB.md(was.slice(0, 10)) + ' ' + was.slice(11, 16) + '부터 예약 받기' : '지금 예약 받는 중'), h('span.small', '빈 시간 ' + by[was] + '칸')), h('div.sact', nowB, edit)));
    }));
  }
  /** 빈 시간을 기다리는 사람 (먼저 누른 차례) */
  function counselWaits(waits) {
    if (!waits || !waits.length) return null;
    return card('빈 시간을 기다리는 사람', h('span.tag.yel', waits.length + '명'), h('ul.list', waits.map(function (w) {
      var out = h('button.btn.small.gray', { type: 'button', onclick: function () {
        sure(out, '뺄까요?', function () { UB.busy(out, UB.api('t.counselUnwait', { id: w.id })).then(function () { counselRedo('목록에서 뺐습니다'); }).catch(UB.oops); });
      } }, '빼기');
      return h('li', h('div.row', h('div.t', h('b', stName(w) + (w.by === '학부모' ? ' 학부모' : '')), h('span.small', UB.when(w.at) + '부터')), w.dev ? null : h('span.tag.gray', '알림 꺼짐'), out));
    })), h('p.small', '시간을 더 열거나 예약이 취소되면 이분들에게 저절로 알림이 갑니다 (알림 꺼짐인 분은 앱을 열어야 압니다). 그때 먼저 예약한 사람이 씁니다.'));
  }
  function counselRedo(msg) { closeModals(); UB.toast(msg); UB.stale('t.counsel', 't.home', 'calendar', 't.crecs', 't.one'); soft(); }
  function slotRow(c) {
    // 보고 있는 사이에 다른 학생이 예약했거나 취소했으면 : 하지 않고 새 목록을 보여 준다
    var changed = function (e) { UB.oops(e); if (e.data && e.data.changed) { closeModals(); UB.stale('t.counsel'); UB.cleared(); soft(); } };
    var del = h('button.btn.small.danger.ghost', { type: 'button', onclick: function () {
      sure(del, c.sid ? (c.by || '학생') + '에게 취소 알림 · 지울까요?' : '지울까요?', function () { UB.busy(del, UB.api('t.counselDel', { id: c.id, sid: c.sid })).then(function () { counselRedo('지웠습니다'); }).catch(changed); });
    } }, '지우기');
    var free = c.sid ? h('button.btn.small.gray', { type: 'button', onclick: function () {
      sure(free, '예약만 풀까요? (' + (c.by || '학생') + '에게 알림)', function () { UB.busy(free, UB.api('t.counselDel', { id: c.id, sid: c.sid, keep: true })).then(function () { counselRedo('예약을 풀었습니다 (시간은 그대로)'); }).catch(changed); });
    } }, '예약 풀기') : null;
    var memo = null;
    if (c.sid) {
      var ta = h('textarea', { maxLength: 5000, rows: 3, value: c.memo || '', placeholder: '상담 기록 (선생님만 봄)', 'aria-label': '상담 기록' });
      var mb = h('button.btn.small', { type: 'button', onclick: function () {
        UB.busy(mb, UB.api('t.counselMemo', { id: c.id, sid: c.sid, memo: ta.value })).then(function () {
          c.memo = ta.value;
          UB.patchSaved('t.counsel', function (d) { d.list.forEach(function (x) { if (x.id === c.id) x.memo = ta.value; }); });
          UB.toast('상담 기록을 저장했습니다'); UB.stale('t.counsel', 't.crecs', 't.one');
        }).catch(UB.oops);   // 예약이 바뀌었으면 알리기만 (적던 글은 그대로 두어 옮겨 적을 수 있게)
      } }, '기록 저장');
      memo = h('details.cmemo', h('summary', c.memo ? '상담 기록 있음' : '상담 기록 적기'), ta, h('div.btns', mb));
    }
    return h('li', h('div.slot' + (c.sid ? '.booked' : ''),
      h('div.stime', h('b', c.time), h('span.small', '~ ' + c.end)),
      h('div.t', c.sid ? h('a.nm', { href: '#one/' + c.sid, title: '모아 보기' }, h('b', stName(c) + (c.by === '학부모' ? ' 학부모' : ''))) : h('span.tag.gray', '비어 있음'), c.openAt ? h('span.small', ' ' + UB.when(c.openAt) + '부터 예약') : null,
        c.topic ? h('div', '주제 : ' + c.topic) : null, c.place ? h('div.small', '장소 : ' + c.place) : null),
      h('div.sact', free, del)), memo);
  }

  /* ───────── 상담 기록 (2026-12-22 선생님 요청) : 예약과 상관없이 학생 · 학부모와 이야기한 것을 적어 둔다. 선생님만 본다 ───────── */

  function cnsTabs(on) {
    return UB.subnav('상담', [['#counsel', 'clock', '상담 예약'], ['#counsel/rec', 'note', '상담 기록']], on);
  }
  function recName(x) { return (x.no ? x.no + '번 ' : '') + x.name + (x.with === '학부모' ? ' 학부모' : x.with === '학생 · 학부모' ? ' · 학부모' : ''); }
  /** 수업만 듣는 학생 (교과 계정에 있고 우리 반이 아닌) */
  function subjOnly() { var s = me.school && UB.saved('t.accounts'); return s ? (s.data.list || []).filter(function (x) { return !x.cls && !x.left; }) : []; }
  function personPick(sid, name) {
    var ks = subjOnly(), known = roster.concat(ks).some(function (s) { return s.sid === sid; });
    var opt = function (s, text) { return h('option', { value: s.sid, selected: s.sid === sid }, text); };
    return h('select', { 'aria-label': '학생' }, h('option', { value: '' }, '학생 고르기'), sid && !known ? opt({ sid: sid }, name || sid) : null, roster.map(function (s) { return opt(s, stName(s)); }),
      ks.length ? h('optgroup', { label: '수업 학생' }, ks.map(function (s) { return opt(s, s.name + ' (' + s.sid + ')'); })) : null);
  }
  /** 쓰다 만 글 : 창을 닫아도 남는다 (앱을 닫으면 사라짐 · 기기에 적어 두지 않는다) */
  var recDraft = {};
  /** 상담 기록 쓰기 · 고치기. x : 고칠 기록 또는 { sid, date } */
  function recForm(x, done) {
    var key = x.id || '새|' + (x.sid || ''), d = recDraft[key], v = Object.assign({ with: '학생', way: '만나서', date: UB.today() }, x, d || {});
    var who = personPick(v.sid, v.name);
    var date = h('input', { type: 'date', value: v.date, max: UB.today() });
    var time = h('input', { type: 'time', value: v.time || '', step: 300 });
    var withS = seg('recwith', ['학생', '학부모', '학생 · 학부모'], v.with, function () { keep(); });
    var wayS = seg('recway', ['만나서', '전화', '온라인'], v.way, function () { keep(); });
    var topic = h('input', { type: 'text', maxLength: 100, value: v.topic || '', placeholder: '예 : 진로 · 교우 관계 · 성적' });
    var text = h('textarea.rectext', { maxLength: 5000, value: v.text || '', placeholder: '이야기한 내용, 약속한 것, 다음에 살펴볼 것' });
    var btn = h('button.btn', { type: 'submit' }, x.id ? '고친 것 저장' : '상담 기록 저장');
    var now = function () { return x.slot ? { text: text.value } : { sid: who.value, date: date.value, time: time.value, with: segValue(withS), way: segValue(wayS), topic: topic.value, text: text.value }; };
    var keep = function () { if (topic.value.trim() || text.value.trim()) recDraft[key] = now(); else delete recDraft[key]; };
    var fin = function (word) { delete recDraft[key]; UB.stale('t.crecs', 't.one', 't.counsel'); closeModals(); UB.toast(word); if (done) done(); soft(); };
    var del = x.id ? h('button.btn.danger.ghost', { type: 'button', onclick: function () {
      sure(del, '한 번 더 누르면 지움', function () {
        UB.busy(del, x.slot ? UB.api('t.counselMemo', { id: x.id, memo: '' }) : UB.api('t.crecDel', { id: x.id })).then(function () {
          UB.patchSaved('t.crecs', function (r) { r.list = r.list.filter(function (y) { return y.id !== x.id; }); });
          fin('상담 기록을 지웠습니다');
        }).catch(UB.oops);
      });
    } }, '지우기') : null;
    var fresh = d ? h('p.small.draft', '쓰다 만 글을 이어서 열었습니다. ', h('button.btn.small.ghost', { type: 'button', onclick: function () { delete recDraft[key]; f.replaceWith(recForm(x, done)); } }, x.id ? '저장된 글로' : '새로 쓰기')) : null;
    var f = h('form.recform', { oninput: keep, onchange: keep, onsubmit: function (e) {
      e.preventDefault();
      if (x.slot) {
        UB.busy(btn, UB.api('t.counselMemo', { id: x.id, memo: text.value })).then(function () {
          UB.patchSaved('t.crecs', function (r) { r.list.forEach(function (y) { if (y.id === x.id) y.text = text.value; }); });
          UB.patchSaved('t.counsel', function (r) { r.list.forEach(function (y) { if (y.id === x.id) y.memo = text.value; }); });
          fin('상담 기록을 저장했습니다');
        }).catch(UB.oops);
        return;
      }
      if (!who.value) return UB.toast('학생을 골라 주세요', true);
      if (!topic.value.trim() && !text.value.trim()) return UB.toast('상담한 내용을 적어 주세요', true);
      UB.busy(btn, UB.api('t.crecSave', { row: Object.assign({ id: x.id }, now()) })).then(function (r) {
        UB.patchSaved('t.crecs', function (y) {
          y.list = y.list.filter(function (z) { return z.id !== r.row.id; }).concat([r.row]);
          y.list.sort(function (a, b) { return a.date + (a.time || '24') < b.date + (b.time || '24') ? 1 : -1; });
        });
        fin('상담 기록을 저장했습니다');
      }).catch(UB.oops);
    } }, fresh, x.slot ? h('p', h('b', recName(x)), ' · ' + UB.dayLabel(x.date) + ' ' + x.time + ' 예약 상담' + (x.topic ? ' · ' + x.topic : ''))
      : [h('label.f', '학생'), who, h('div.two', h('label.f', '날짜', date), h('label.f', '시각 (선택)', time)), h('label.f', '누구와'), withS, h('label.f', '어떻게'), wayS, h('label.f', '주제 (선택)'), topic],
      h('label.f', '상담한 내용'), text, h('p.small', UB.icon('lock'), ' 선생님만 봅니다. 학생 · 학부모 화면에는 나오지 않습니다.'), h('div.btns', btn, del));
    return f;
  }
  function recModal(x, done) {
    var f = recForm(x, done);
    modal(x.id ? '상담 기록' : (x.name ? x.name + ' · ' : '') + '상담 기록 쓰기', f, { focus: f.querySelector('.rectext') });
  }
  /** 기록 한 줄. one : 한 명 모아 보기 안 (이름은 빼고) */
  function recRow(x, i, l, one) {
    var tags = [x.with !== '학생' ? h('span.tag', x.with) : null, x.way !== '만나서' ? h('span.tag.gray', x.way) : null, x.k ? h('span.tag.gray', '수업') : null];
    return h('li', h('div.rec', h('div.rhead', one || !x.sid ? null : h('a.nm', { href: '#one/' + x.sid, title: '모아 보기', onclick: closeModals }, h('b', (x.no ? x.no + '번 ' : '') + x.name)), !one && !x.sid ? h('b', x.name) : null,
      h('span.small', UB.dayLabel(x.date) + (x.time ? ' ' + x.time : '')), tags, h('button.btn.small.gray', { type: 'button', 'aria-label': x.name + ' ' + UB.md(x.date) + ' 상담 기록 고치기', onclick: function () { closeModals(); recModal(x); } }, x.text ? '고치기' : '내용 적기')),
      x.topic ? h('div.rtopic', x.topic) : null, x.text ? h('div.rtext', UB.para(x.text)) : h('p.small', '적은 내용이 없습니다')));
  }
  var recQ = '';
  function recsPage(sid) {
    showMany([['t.crecs'], ['t.students']].concat(me.school ? [['t.accounts']] : []), function (rr) {
      var r = rr[0];
      roster = rr[1].list;
      var mine = sid ? r.list.filter(function (x) { return x.sid === sid; }) : r.list;
      var one = sid ? roster.concat(subjOnly()).filter(function (s) { return s.sid === sid; })[0] || mine[0] : null;
      var box = h('ul.list.recs'), count = h('span.small'), more = 30;
      var rest = h('button.btn.wide.gray', { type: 'button', onclick: function () { more += 50; draw(); } }, '더 보기');
      var draw = function () {
        var q = recQ.trim().toLowerCase();
        var l = mine.filter(function (x) { return !q || (x.name + ' ' + x.sid + ' ' + x.topic + ' ' + x.text).toLowerCase().indexOf(q) >= 0; });
        box.textContent = '';
        l.slice(0, more).forEach(function (x) { box.appendChild(recRow(x)); });
        if (!l.length) box.appendChild(h('li', h('p.empty', mine.length ? '찾는 기록이 없습니다' : '아직 상담 기록이 없습니다. 상담한 뒤에 짧게라도 적어 두면 나중에 한 학생씩 모아 볼 수 있습니다.')));
        count.textContent = q ? l.length + '개 찾음' : '';
        rest.hidden = l.length <= more;
      };
      draw();
      var find = h('div.find', { 'data-free': '1' }, h('input', { type: 'search', placeholder: '이름 · 주제 · 내용 찾기', 'aria-label': '상담 기록에서 찾기', value: recQ, oninput: function (e) { recQ = e.target.value; more = 30; draw(); } }));
      page(cnsTabs('#counsel/rec'), phone.matches ? h('div.btns', h('button.btn.wide', { type: 'button', onclick: function () { recModal({ sid: sid || '', name: one ? one.name : '' }); } }, UB.icl('note', '상담 기록 쓰기'))) : null, h('div.cols.calcols',
        card('상담 기록 ' + (sid ? '· ' + (one ? one.name : sid) + ' ' + mine.length : r.total) + '개', sid ? h('a.small', { href: '#counsel/rec' }, '모두 보기') : null, find, count, box, rest,
          r.total > r.list.length ? h('p.small', '최근 ' + r.list.length + '개까지 보입니다. 더 예전 것은 구글 시트의 [상담 기록] 탭에 있습니다.') : null),
        phone.matches ? null : card('상담 기록 쓰기', null, recForm({ sid: sid || '' }))));
    });
  }

  /* ───────── 학생 한 명 모아 보기 (2026-12-22 선생님 요청) ───────── */

  function onePage(sid) {
    if (!sid) return onePick();
    show('t.one', { sid: sid }, function (r) {
      var w = r.who, title = (w.no ? w.no + '번 ' : '') + w.name;
      var pick = personPick(sid, w.name);
      pick.firstChild.textContent = '다른 학생 보기';
      pick.value = '';
      pick.onchange = function () { if (pick.value) go('#one/' + pick.value); };
      pick.setAttribute('aria-label', '다른 학생 보기');
      var head = h('div.card.onehead', h('div.oneh', h('div.t', h('h2', title, w.k ? [' ', h('span.tag.gray', '수업 학생')] : null, w.left ? [' ', h('span.tag.yel', w.left)] : null),
        h('p.small', '학번 ' + UB.names.hak(w.sid), w.subjects.length ? ' · ' + w.subjects.join(', ') : '', ' · 알림 기기 학생 ' + w.sDev + '대' + (w.k ? '' : ' · 학부모 ' + w.pDev + '대'))), h('div.onepick', { 'data-free': '1' }, pick)),
      w.memo ? h('p', UB.para(w.memo)) : null,
      h('div.btns', featOn('counsel') ? h('button.btn', { type: 'button', onclick: function () { recModal({ sid: sid, name: w.name }); } }, UB.icl('note', '상담 기록 쓰기')) : null,
        featOn('chat') && !w.left ? h('a.btn.gray', { href: '#chat/' + sid + '/s' }, UB.icl('talk', '대화')) : null,
        !w.k && !w.left && featOn('att') ? h('button.btn.gray', { type: 'button', onclick: function () { modal(title + ' · 출결 적기', attForm({ sid: sid })); } }, UB.icl('att', '출결 적기')) : null,
        !w.k && !w.left && featOn('view') ? h('a.btn.gray', { href: '#view/' + sid + '/s' }, UB.icl('eye', '화면 보기')) : null), !w.k && !w.left ? callBox(sid, w.name, null, true) : null);
      var left = [], right = [];
      if (r.recs) {
        if (r.next && r.next.length) left.push(card('예약된 상담', h('a.small', { href: '#counsel' }, '상담 달력'), h('ul.list', r.next.map(function (c) { return h('li', h('div.row', h('div.t', h('b', UB.dayLabel(c.date) + ' ' + c.time), h('span.small', (c.by || '학생') + (c.topic ? ' · ' + c.topic : '') + (c.place ? ' · ' + c.place : ''))))); }))));
        left.push(card('상담 기록 ' + r.recs.length + '개', r.recs.length > 5 ? h('a.small', { href: '#counsel/rec/' + sid }, '모두 보기') : null,
          r.recs.length ? h('ul.list.recs', r.recs.slice(0, 5).map(function (x, i, l) { return recRow(x, i, l, true); })) : h('p.empty', '아직 상담 기록이 없습니다')));
      }
      if (r.chat) r.chat.forEach(function (c) {
        left.push(card((c.who === 'p' ? '학부모와' : '학생과') + ' 대화', h('a.small', { href: '#chat/' + sid + '/' + c.who }, c.total ? '모두 ' + c.total + '개' : '말 걸기'),
          c.unread ? h('p', h('span.tag.red', '안 읽음 ' + c.unread)) : null,
          c.list.length ? h('ul.list.onechat', c.list.map(function (m) { return h('li', h('b', m.t ? '나' : c.who === 'p' ? '학부모' : '학생'), h('span', m.text), h('span.small', shortWhen(m.at))); })) : h('p.empty', '주고받은 말이 없습니다')));
      });
      if (r.att) {
        var n = function (t) { return r.att.filter(function (a) { return a.type === t; }).length; }, why = {};
        r.att.forEach(function (a) { var k = a.reason + ' ' + a.type; why[k] = (why[k] || 0) + 1; });
        var row = function (a) { return h('li', h('div.row', h('div.t', h('b', UB.dayLabel(a.date)), h('span.small', a.reason + ' ' + a.type + (a.period ? ' · ' + a.period + '교시' : '') + (a.memo ? ' · ' + a.memo : '')), chkTag(a)), a.doc ? h('span.tag' + (a.doc === '미제출' ? '.red' : '.gray'), '서류 ' + a.doc) : null)); };
        right.push(card('출결', h('a.small', { href: '#att' }, '출결 달력'), h('div.totals.four', ['결석', '지각', '조퇴', '결과'].map(function (t) { return h('div.tot', h('span.small', t), h('span.stat', String(n(t)))); })),
          r.attWait ? h('p', h('a', { href: '#att' }, h('span.tag.red', '확인 기다리는 출결 ' + r.attWait))) : null,
          r.att.length ? [h('p.small', Object.keys(why).map(function (k) { return k + ' ' + why[k]; }).join(' · ')), h('ul.list', r.att.slice(0, 5).map(row)),
            r.att.length > 5 ? h('details', h('summary', '예전 것 ' + (r.att.length - 5) + '건'), h('ul.list', r.att.slice(5).map(row))) : null] : h('p.empty', '기록이 없습니다 (모두 출석)')));
      }
      if (r.hand) right.push(card('아직 안 낸 것', featOn('collect') ? h('a.small', { href: '#collect' }, '제출함') : null, r.hand.length ? h('ul.list', r.hand.map(function (x) {
        return h('li', h('a.row', { href: x.nid ? '#n/' + x.nid : '#collect/' + (x.doc ? 'docs' : x.id) }, h('div.t', h('b', x.title), x.note ? h('span.small', x.note) : null), x.due ? UB.ddTag(x.due) : null));
      })) : h('p.empty', '모두 냈습니다')));
      if (r.praise) right.push(card('받은 칭찬 ' + r.praise.got.length + '개', h('a.small', { href: '#praise' }, '칭찬 보드'), r.praise.sent ? h('p.small', '친구를 칭찬한 글 ' + r.praise.sent + '개') : null,
        r.praise.got.length ? h('ul.list', r.praise.got.slice(0, 20).map(function (p) { return h('li', h('div.t', UB.para(p.text), h('span.small', p.from + (p.anon ? ' (익명)' : '') + ' · ' + UB.md(p.shownAt.slice(0, 10))))); })) : h('p.empty', '아직 없습니다')));
      var asks = [];   // 학생도 학부모도 답을 안 한 공지는 한 줄로
      (r.asks || []).forEach(function (x) {
        var same = asks.filter(function (a) { return a.id === x.id; })[0];
        if (same) same.whos.push(x.who); else asks.push({ id: x.id, title: x.title, ack: x.ack, at: x.at, whos: [x.who] });
      });
      if (r.asks) right.push(card('답을 기다리는 공지', h('a.small', { href: '#n' }, '공지'), asks.length ? h('ul.list', asks.map(function (x) {
        return h('li', h('a.row', { href: '#n/' + x.id }, h('div.t', h('b', x.title), h('span.small', x.whos.join(' · ') + ' · ' + (x.ack === '동의' ? '동의 여부' : '확인') + ' · ' + UB.when(x.at)))));
      })) : h('p.empty', '모두 답했습니다')));
      page(h('p', h('a', { href: '#students' }, '← 학생 명단')), head, h('div.cols.onecols', h('div', left), h('div', right)));
    });
  }
  /** 누구를 볼지 고르기 */
  function onePick() {
    showMany([['t.students']].concat(me.school ? [['t.accounts']] : []), function (r) {
      roster = r[0].list;
      var ks = subjOnly();
      var pills = function (l, name) { return h('div.qpills.peoplep', l.map(function (s) { return h('a.qpill', { href: '#one/' + s.sid }, name(s)); })); };
      page(h('p', h('a', { href: '#students' }, '← 학생 명단')), card('학생 모아 보기', null, h('p.small', '학생을 누르면 출결 · 상담 기록 · 대화 · 안 낸 것을 한 번에 봅니다.'),
        roster.length ? pills(roster, stName) : h('p.empty', '학생 명단이 비어 있습니다')),
      ks.length ? card('수업 학생 ' + ks.length + '명', null, pills(ks, function (s) { return s.name; })) : null);
    });
  }

  /* ───────── 제출함 (2026-12-22 선생님 요청, 12-24 이름을 '걷을 것'에서 바꿈) : 누가 냈는지 이름을 눌러 표시하고, 안 낸 사람에게만 알린다 ───────── */

  /** 홈의 한 줄 */
  function collectWord(c) {
    var f = c.first;
    return [f ? f.title + (c.n > 1 ? ' 외 ' + (c.n - 1) + '개' : '') + (f.due ? ' · ' + UB.md(f.due) + '까지' : '') : '', c.docs ? '출결 서류 안 낸 학생 ' + c.docs + '명' : ''].filter(String).join(' · ');
  }
  function targetName(t) { return String(t).indexOf('수업:') === 0 ? splitList(t.slice(3)).join(' · ') + ' 듣는 학생' : t; }
  /* 누를 때마다 보내지 않고 모아서 하나씩 차례로 보낸다 (누르는 대로 화면은 바로 바뀐다) */
  var colPend = {}, colSend = null, colTimer = 0, colWord = null, colMode = 'O', colCur = null;   // colCur : 지금 보이는 것
  function colMark(c, sid) {
    var p = colPend[c.id], s = colSend && colSend.id === c.id ? colSend.m : null;
    if (p && p[sid] !== undefined) return p[sid];
    if (s && s[sid] !== undefined) return s[sid];
    return c.done[sid] !== undefined ? 'O' : c.skip[sid] !== undefined ? '-' : '';
  }
  function colSay(text, bad) { if (colWord) { colWord.textContent = text; colWord.className = 'saved' + (bad ? ' bad' : ''); } }
  function colSave() {
    clearTimeout(colTimer); colTimer = 0;
    if (colSend) return colSend.p;
    var id = Object.keys(colPend)[0];
    if (!id) { if (leaveHook === colSave) leaveHook = null; return Promise.resolve(true); }
    var job = { id: id, m: colPend[id] };
    delete colPend[id];
    colSay('저장 중…');
    colSend = job;
    job.p = UB.api('t.collectMark', { id: id, marks: job.m }).then(function (r) {
      colSend = null;
      UB.patchSaved('t.collects', function (d) { d.list = d.list.map(function (c) { return c.id === id ? r.row : c; }); });
      if (colCur && colCur.id === id) { colCur.done = r.row.done; colCur.skip = r.row.skip; }
      UB.stale('t.home', 't.one');
      if (!Object.keys(colPend).length) colSay('저장됨 ✓');
      return colSave();
    }, function (e) {
      colSend = null;
      if (/^없는 것/.test(e.message)) { delete colPend[id]; UB.stale('t.collects'); UB.oops(e); soft(); return false; }   // 다른 기기에서 지운 것
      colPend[id] = Object.assign({}, job.m, colPend[id] || {});
      colSay('저장 못 함 · 눌러서 다시', true);
      if (!e.login) UB.toast('표시를 저장하지 못했습니다 : ' + e.message, true);
      return false;
    });
    return job.p;
  }
  function colSet(c, sids, v) {
    var p = colPend[c.id] = colPend[c.id] || {};
    sids.forEach(function (sid) { p[sid] = v; });
    leaveHook = colSave;
    colSay('…');
    clearTimeout(colTimer);
    colTimer = setTimeout(colSave, 700);
  }
  function colCount(c, people) {
    var o = { done: 0, skip: 0, left: [] };
    people.forEach(function (p) { var m = colMark(c, p.sid); if (m === 'O') o.done++; else if (m === '-') o.skip++; else o.left.push(p); });
    o.all = people.length - o.skip;
    return o;
  }
  function colChanged(row, word) {
    if (row) UB.patchSaved('t.collects', function (d) { var had = d.list.some(function (c) { return c.id === row.id; }); d.list = had ? d.list.map(function (c) { return c.id === row.id ? row : c; }) : [row].concat(d.list); });
    UB.stale('t.collects', 't.home', 't.one');
    closeModals();
    UB.toast(word);
  }
  function collectForm(c) {
    c = c || { target: '우리 반' };
    var sv = UB.saved('t.collects'), subjects = (sv && sv.data.subjects) || [];
    var subs = String(c.target).indexOf('수업:') === 0 ? splitList(c.target.slice(3)) : [], share = !!c.share;
    var title = h('input', { type: 'text', maxLength: 60, value: c.title || '', placeholder: '예 : 현장체험학습 동의서' });
    var due = h('input', { type: 'date', value: c.due || '' });
    var note = h('input', { type: 'text', maxLength: 300, value: c.note || '', placeholder: '예 : 학부모 서명 꼭' });
    var mode = subs.length ? 'subj' : '';
    var subBox = h('div', { hidden: !mode }, subjPills(subjects, subs, '고른 과목을 듣는 학생에게서 받습니다. 우리 반이 아닌 학생도 들어갑니다.'));
    var to = seg('colto', [['', '우리 반'], ['subj', '과목별 학생']], mode, function (v) { mode = v; subBox.hidden = !v; });
    var word = h('span.small');
    var sw = h('button.switch', { type: 'button', role: 'switch', 'aria-label': '학생 · 학부모 화면에 보이기', onclick: function () { share = !share; drawS(); } }, h('span.knob'));
    var drawS = function () { sw.classList.toggle('on', share); sw.setAttribute('aria-checked', String(share)); word.textContent = share ? '켜짐 : 안 낸 학생의 홈 [낼 것]에 보입니다' : '꺼짐 : 나만 봅니다'; };
    drawS();
    var btn = h('button.btn', { type: 'submit' }, c.id ? '저장' : '만들기');
    return h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) return UB.toast('무엇을 받을지 적어 주세요', true);
      if (mode && !subs.length) return UB.toast('과목을 하나 이상 골라 주세요', true);
      UB.busy(btn, UB.api('t.collectSave', { row: { id: c.id, title: title.value, due: due.value, note: note.value, target: mode ? '수업:' + subs.join(',') : '우리 반', share: share } })).then(function (r) {
        colChanged(r.row, c.id ? '저장했습니다' : '만들었습니다. 낸 사람의 이름을 누르세요');
        go('#collect/' + r.row.id);
      }).catch(UB.oops);
    } }, h('label.f', '무엇을'), title, h('label.f', '언제까지 (선택)'), due, subjects.length || subs.length ? [h('label.f', '누구에게서'), to, subBox] : null, h('label.f', '덧붙일 말 (선택)'), note,
      h('div.share', UB.icon('person'), h('div.t', h('b', '학생 · 학부모 화면에 보이기'), word), sw), h('div.btns', btn));
  }
  function collectNew(c) { var f = collectForm(c); modal(c ? '고치기' : '새로 받기', f, { focus: f.querySelector('input') }); }
  function collectPage(id) {
    show('t.collects', null, function (r) {
      var open = r.list.filter(function (c) { return !c.closed; }), closed = r.list.filter(function (c) { return c.closed; });
      var peopleOf = function (c) { return r.groups[c.target] || []; };
      var cur = r.list.filter(function (c) { return c.id === id; })[0];
      if (!cur && id !== 'docs' && !phone.matches) { cur = open[0]; if (!cur && r.docs.length) id = 'docs'; }
      var live = null;   // 고른 것의 왼쪽 줄 : 누르는 대로 숫자가 바뀐다
      var row = function (c) {
        var n = colCount(c, peopleOf(c));
        var word = function (n) { return n.done + ' / ' + n.all + '명 냄' + (c.nid ? ' · 공지로 알림' : c.target !== '우리 반' ? ' · ' + targetName(c.target) : '') + (c.closed ? ' · 끝낸 날 ' + UB.md(c.closedAt.slice(0, 10)) : ''); };
        var pct = function (n) { return (n.all ? Math.round(n.done / n.all * 100) : 100) + '%'; };
        var say = h('span.small', word(n)), bar = h('i', { style: { width: pct(n) } });
        if (cur === c) live = function (n) { say.textContent = word(n); bar.style.width = pct(n); };
        return h('li', h('a.row' + (cur === c ? '.sel' : ''), { href: '#collect/' + c.id, 'aria-current': cur === c ? 'true' : null }, h('div.t', h('b', c.title),
          say, h('span.pbar', bar)),
          c.closed ? null : c.due ? UB.ddTag(c.due) : null));
      };
      var asks = (r.asks || []).map(function (a) {   // 앱에서 답을 받는 공지 : 누르면 그 공지로
        return h('li', h('a.row', { href: '#n/' + a.nid }, h('div.t', h('b', a.title), h('span.small', (a.all - a.left) + ' / ' + a.all + '명 답함 · ' + (a.ack === '동의' ? '동의 여부' : '확인') + ' · ' + a.to),
          h('span.pbar', h('i', { style: { width: Math.round((a.all - a.left) / (a.all || 1) * 100) + '%' } }))), a.due ? UB.ddTag(a.due) : null));
      });
      var list = card('제출함', null,
        h('div.btns.colnew', h('button.btn.small', { type: 'button', onclick: function () { noticeAsk = '종이'; go('#n'); } }, UB.icl('notice', '공지로 알리고 받기')),
          h('button.btn.small.gray', { type: 'button', onclick: function () { collectNew(); } }, UB.icl('plus', '알림 없이 표만'))),
        asks.length ? h('h3.colh', '앱에서 답 받는 중') : null, asks.length ? h('ul.list.collist', asks) : null,
        asks.length && (open.length || r.docs.length) ? h('h3.colh', '종이로 받는 중') : null,
        open.length || r.docs.length ? h('ul.list.collist', open.map(row), r.docs.length ? h('li', h('a.row' + (id === 'docs' ? '.sel' : ''), { href: '#collect/docs' }, h('div.t', h('b', '출결 서류'), h('span.small', '서류를 [미제출]로 적은 출결 ' + r.docs.length + '건')), h('span.tag.yel', r.docs.length + '건'))) : null)
          : asks.length ? null : h('p.empty', '지금 받고 있는 것이 없습니다. 동의서나 신청서를 받을 때 위 단추를 누르세요.'),
        closed.length ? h('details', { open: !!(cur && cur.closed) }, h('summary', '끝낸 것 ' + closed.length + '개'), h('ul.list.collist', closed.slice(0, 60).map(row))) : null);
      var side = id === 'docs' ? docsCard(r.docs) : cur ? collectCard(cur, peopleOf(cur), function (n) { if (live) live(n); }) : null;
      if (phone.matches && side) page(h('p', h('a', { href: '#collect' }, '← 제출함')), side);
      else if (phone.matches || !side) page(noticeTabs('#collect'), list);
      else page(noticeTabs('#collect'), h('div.cols.colcols', list, side));
    });
  }
  /* ───────── 학급 특색 활동 : 칭찬합니다 (2026-12-31 선생님 요청) ─────────
   * 학생이 쓴 칭찬은 여기서 [보드에 올리기]를 눌러야 학생들에게 보인다. 익명이어도 선생님은 누가 썼는지 본다 */
  function praisePage() {
    show('t.praises', null, function (r) {
      var put = function (x, word) { closeModals(); UB.toast(word); UB.save('t.praises', x); UB.stale('t.home', 't.one'); dots(null, null, x.wait.length); if (location.hash === '#praise') soft(); };
      var act = function (btn, ids, kind, word, why) { return UB.busy(btn, UB.api('t.praiseDo', { ids: ids, act: kind, why: why || '' })).then(function (x) { put(x, word); }).catch(function (e) { UB.stale('t.praises'); UB.oops(e); }); };
      var B = function (cls, text, fn) { var b = h('button.btn.small' + cls, { type: 'button', onclick: function () { fn(b); } }, text); return b; };
      var head = function (p) { return h('div.prhead', h('b', p.toName + '에게'), h('span.small', p.from + ' 씀'), p.anon ? h('span.tag.gray', '익명으로 보임') : null); };
      var back = function (p) {
        var why = h('input', { type: 'text', maxLength: 100, placeholder: '예 : 친구가 부끄러워할 수 있어요' });
        var ok = h('button.btn', { type: 'submit' }, '올리지 않기');
        modal('올리지 않기', h('form', { onsubmit: function (e) { e.preventDefault(); act(ok, [p.id], 'back', '올리지 않았습니다', why.value); } }, h('p', p.toName + '에게 쓴 칭찬을 올리지 않습니다. 칭찬받은 학생은 알지 못합니다.'), h('label.f', '쓴 학생에게 보일 말 (선택)'), why, h('div.btns', ok)), { focus: why });
      };
      var wait = card('올리기를 기다리는 칭찬' + (r.wait.length ? ' ' + r.wait.length : ''), r.wait.length > 1 ? B('.ghost', '모두 올리기', function (b) { sure(b, '한 번 더 누르면 ' + r.wait.length + '개 올리기', function () { act(b, r.wait.map(function (p) { return p.id; }), 'show', '모두 올렸습니다'); }); }) : null,
        r.wait.length ? h('ul.list.prwait', r.wait.map(function (p) {
          return h('li', head(p), h('div.prtext', UB.para(p.text)), h('div.btns', B('', '보드에 올리기', function (b) { act(b, [p.id], 'show', '보드에 올렸습니다. 칭찬받은 학생에게 알림이 갑니다.'); }), B('.gray', '올리지 않기', function () { back(p); }), h('span.small', UB.when(p.at))));
        })) : h('p.empty', r.list.length ? '모두 확인했습니다' : '학생이 앱의 [전체 → 칭찬합니다]에서 친구를 칭찬하면 여기에 옵니다. 올리기 전에는 아무에게도 보이지 않습니다.'));
      var more = 24, grid = h('div.prboard'), rest = B('.gray', '더 보기', function () { more += 48; draw(); });
      var draw = function () {
        grid.textContent = '';
        r.list.slice(0, more).forEach(function (p) {
          grid.appendChild(h('div.prcard', h('div.prto', UB.icon('heart'), h('b', p.toName + '에게')), h('div.prtext', UB.para(p.text)), h('div.prfoot', h('span.small', p.from + (p.anon ? ' (익명)' : '') + ' · ' + UB.md(p.shownAt.slice(0, 10))),
            B('.ghost', '내리기', function (b) { sure(b, '한 번 더', function () { act(b, [p.id], 'hide', '보드에서 내렸습니다'); }); }))));
        });
        rest.hidden = r.list.length <= more;
      };
      draw();
      var board = card('칭찬 보드' + (r.list.length ? ' ' + r.list.length : ''), null, r.list.length ? [grid, rest] : h('p.empty', '아직 올린 칭찬이 없습니다'));
      var none = r.students ? card('아직 칭찬을 받지 못한 학생' + (r.none.length ? ' ' + r.none.length + '명' : ''), null, r.none.length ? h('div.qpills.peoplep', r.none.map(function (s) { return h('a.qpill', { href: '#one/' + s.sid }, s.name); })) : h('p.empty', '모두 한 번 이상 받았습니다')) : null;
      var off = r.off.length ? card(null, null, h('details', h('summary', '내린 것 · 올리지 않은 것 ' + r.off.length + '개'), h('ul.list', r.off.map(function (p) {
        return h('li', head(p), h('div.prtext', UB.para(p.text)), p.why ? h('p.small', '학생에게 보인 말 : ' + p.why) : null, h('div.btns', B('.ghost', '보드에 올리기', function (b) { act(b, [p.id], 'show', '보드에 올렸습니다'); }),
          B('.danger.ghost', '지우기', function (b) { sure(b, '한 번 더 누르면 지웁니다', function () { UB.busy(b, UB.api('t.praiseDel', { id: p.id })).then(function (x) { put(x, '지웠습니다'); }).catch(UB.oops); }); })));
      })))) : null;
      if (phone.matches) return page(wait, board, none, off);
      page(h('div.cols.prcols', h('div', wait, none, off), board));
    });
  }
  /** inNotice : 공지 화면 안에서 (제목 · 고치기는 공지에 있다) */
  function collectCard(c, people, onCount, inNotice) {
    colCur = c;
    colWord = h('span.saved', '');
    colWord.onclick = function () { if (colWord.classList.contains('bad')) colSave(); };
    var top = h('div.colsum'), who = c.roles === 'p' ? 'p' : 's', subj = c.nid ? c.roles !== 'sp' : c.target !== '우리 반';
    var pills = people.map(function (p) {
      var b = h('button.qpill.hand', { type: 'button', disabled: c.closed, onclick: function () { var now = colMark(c, p.sid); colSet(c, [p.sid], now === colMode ? '' : colMode); draw(); } });
      b.p = p;
      return b;
    });
    var ask = h('button.btn', { type: 'button', onclick: function () {
      var n = colCount(c, people).left.length;
      sure(ask, '한 번 더 누르면 ' + n + '명' + (who === 'sp' ? '과 학부모' : who === 'p' ? '의 학부모' : '') + '에게 보냄', function () {
        UB.busy(ask, colSave().then(function (ok) { if (ok === false) throw new Error('표시를 먼저 저장해야 합니다. 다시 눌러 주세요.'); return UB.api('t.collectRemind', { id: c.id, who: who }); }))
          .then(function (x) { UB.toast('알림을 보냈습니다 · ' + x.sent + '대'); UB.stale('t.sends'); res.textContent = ''; res.appendChild(pushResult(x)); draw(); }).catch(UB.oops);
      });
    } });
    var res = h('div');
    var draw = function () {
      var n = colCount(c, people);
      pills.forEach(function (b) {
        var m = colMark(c, b.p.sid);
        b.className = 'qpill hand' + (m === 'O' ? ' on' : m === '-' ? ' skip' : '');
        b.setAttribute('aria-pressed', String(m === 'O'));
        b.setAttribute('aria-label', stName(b.p) + (m === 'O' ? ' 냄' : m === '-' ? ' 해당 없음' : ' 아직'));
        b.textContent = '';
        if (m === 'O') b.appendChild(UB.icon('ok'));
        b.appendChild(document.createTextNode(b.p.k ? b.p.name : stName(b.p)));
        if (b.p.k) b.appendChild(h('span.small', ' ' + b.p.sid));
      });
      top.textContent = '';
      top.appendChild(h('div.totals.three', h('div.tot', h('span.small', '냄'), h('span.stat', n.done + ' ', h('small', '/ ' + n.all))), h('div.tot', h('span.small', '아직'), h('span.stat', String(n.left.length))), h('div.tot', h('span.small', '해당 없음'), h('span.stat', String(n.skip)))));
      top.appendChild(n.left.length ? h('p.small', '아직 안 낸 사람 : ' + n.left.map(function (p) { return p.k ? p.name : stName(p); }).join(', ')) : h('p', h('span.tag.green', '모두 냈습니다')));
      if (!ask.dataset.sure) ask.textContent = '안 낸 ' + n.left.length + '명에게 알림 보내기';
      ask.disabled = !n.left.length;
      onCount(n);
    };
    var all = function (v, label) { var b = h('button.btn.small.ghost', { type: 'button', onclick: function () { sure(b, '한 번 더 누르면 바꿈', function () { colSet(c, people.map(function (p) { return p.sid; }).filter(function (s) { return colMark(c, s) !== '-'; }), v); b.textContent = label; draw(); }); } }, label); return b; };
    var state = h('button.btn.small.gray', { type: 'button', onclick: function () {
      UB.busy(state, colSave().then(function () { return UB.api('t.collectState', { id: c.id, closed: !c.closed }); })).then(function (r) { colChanged(r.row, c.closed ? '다시 열었습니다' : '끝냈습니다. [끝낸 것]에 남아 있습니다'); if (c.closed) soft(); else go('#collect'); }).catch(UB.oops);
    } }, c.closed ? '다시 열기' : '끝내기');
    var del = h('button.btn.small.danger.ghost', { type: 'button', onclick: function () {
      sure(del, '한 번 더 누르면 지움', function () {
        delete colPend[c.id];
        UB.busy(del, UB.api('t.collectDel', { id: c.id })).then(function () { UB.patchSaved('t.collects', function (d) { d.list = d.list.filter(function (x) { return x.id !== c.id; }); }); colChanged(null, '지웠습니다'); go('#collect'); }).catch(UB.oops);
      });
    } }, c.nid ? '제출함에서만 지우기' : '지우기');
    draw();
    return card(inNotice ? '누가 냈나' : c.title, c.due ? UB.ddTag(c.due) : null, h('p.small', (c.nid ? c.to : targetName(c.target)) + ' ' + people.length + '명', c.due ? ' · ' + UB.dayLabel(c.due) + '까지' : '', c.note ? ' · ' + c.note : '', c.share ? ' · 학생 · 학부모 화면에 보임' : ' · 나만 봄'),
      top, c.closed ? h('p.small', '끝낸 것이라 표시를 바꿀 수 없습니다. 바꾸려면 [다시 열기]를 누르세요.') : h('div.pickbar', seg('colmode', [['O', '낸 사람 누르기'], ['-', '해당 없는 사람 누르기']], colMode, function (v) { colMode = v; }), colWord),
      people.length ? h('div.qpills.peoplep.hands', pills) : h('p.empty', '학생이 없습니다'),
      c.closed ? null : h('div.pickbar', all('O', '모두 낸 것으로'), all('', '모두 안 낸 것으로')),
      c.closed ? null : h('div.ringbox', h('label.f', UB.icl('bell', '안 낸 사람에게만 알림')), subj ? null : seg('colwho', [['s', '학생에게'], ['p', '학부모에게'], ['sp', '둘 다']], who, function (v) { who = v; }), h('div.btns', ask), res),
      h('div.btns', c.nid ? (inNotice ? null : h('a.btn.small.gray', { href: '#n/' + c.nid }, '공지 보기 · 고치기')) : h('button.btn.small.gray', { type: 'button', onclick: function () { collectNew(c); } }, '고치기'), state, del));
  }
  /** 출결 서류를 [미제출]로 적은 것 : 여기서 바로 바꾼다 */
  function docsCard(docs) {
    var who = 's', res = h('div'), n = {};
    docs.forEach(function (d) { n[d.sid] = 1; });
    n = Object.keys(n).length;
    var ask = h('button.btn', { type: 'button', onclick: function () {
      sure(ask, '한 번 더 누르면 ' + n + '명' + (who === 'sp' ? '과 학부모' : who === 'p' ? '의 학부모' : '') + '에게 보냄', function () {
        UB.busy(ask, UB.api('t.collectRemind', { docs: true, who: who })).then(function (x) { UB.toast('알림을 보냈습니다 · ' + x.sent + '대'); UB.stale('t.sends'); res.textContent = ''; res.appendChild(pushResult(x)); }).catch(UB.oops);
      });
    } }, '안 낸 ' + n + '명에게 알림 보내기');
    return card('출결 서류 안 낸 학생', h('a.small', { href: '#att' }, '출결'), h('p.small', '출결에서 서류를 [미제출]로 적은 것이 저절로 모입니다. 학생 · 학부모 홈의 [낼 것]에도 보입니다.'),
      docs.length ? h('ul.list', docs.map(function (d) {
        var b = function (doc, cls) {
          var x = h('button.btn.small' + cls, { type: 'button', onclick: function () {
            UB.busy(x, UB.api('t.attDoc', { id: d.id, doc: doc })).then(function () {
              UB.patchSaved('t.collects', function (y) { y.docs = y.docs.filter(function (z) { return z.id !== d.id; }); });
              UB.stale('t.collects', 't.home', 't.one', 't.list'); UB.toast(d.name + ' : 서류 ' + doc); soft();
            }).catch(UB.oops);
          } }, doc);
          return x;
        };
        return h('li', h('div.row', h('div.t', h('a.nm', { href: '#one/' + d.sid }, h('b', d.no + '번 ' + d.name)), h('span.small', UB.dayLabel(d.date) + ' · ' + d.reason + ' ' + d.type)), b('제출', ''), b('필요 없음', '.gray')));
      })) : h('p.empty', '모두 냈습니다'),
      docs.length ? h('div.ringbox', h('label.f', UB.icl('bell', '안 낸 사람에게만 알림')), seg('docwho', [['s', '학생에게'], ['p', '학부모에게'], ['sp', '둘 다']], who, function (v) { who = v; }), h('div.btns', ask), res) : null);
  }

  /* ───────── 학생 ───────── */

  /* ───────── 학생 명단 · 계정 (한 화면, 2026-12-22) ─────────
   * 위 : 우리 반 명단 — 우리 반 앱 로그인 · 학부모 링크 · 학급 달력 지정인, 그리고 그 학생의 교과 계정(수강 과목)
   * 아래 : 교과 앱 계정 — 학업 관리 · 수행평가이 함께 쓰는 계정. 수강 과목 · 1234 로 되돌리기 · 더하기 · 지우기
   * 두 명단은 따로 둔다 (합치지 않음). 한 화면에서 모두 고친다. */
  var accQ = '', accSub = '', accSel = {};
  function students() {
    showMany([['t.students'], ['t.accounts']], function (r) { drawStudents(r[0], r[1]); });
  }
  function subjChips(list) {
    return list && list.length ? h('span.chips', list.map(function (x) { return h('span.chip', x); })) : h('span.small', '과목 없음');
  }
  /** 계정을 고친 뒤 : 서버가 돌려준 새 목록으로 바로 다시 그린다 (예전 목록이 잠깐 보이지 않게) */
  function accChanged(text, x) {
    if (text) UB.toast(text);
    if (x && x.accounts) UB.save(UB.keyOf('t.accounts'), x.accounts); else UB.stale('t.accounts');
    again(students);
  }
  function checks(subjects, on) {
    return h('div.checks', subjects.map(function (x) { return h('label.check', h('input', { type: 'checkbox', value: x, checked: !!on && on.indexOf(x) >= 0 }), h('span', x)); }));
  }
  function checked(box) { return Array.prototype.map.call(box.querySelectorAll('input:checked'), function (i) { return i.value; }); }
  /** 학생을 고친 뒤 : 서버가 돌려준 두 명단으로 바로 다시 그린다 */
  function peopleChanged(text, x) {
    UB.toast(text);
    if (x.students) UB.save('t.students', x.students);
    if (x.accounts) UB.save('t.accounts', x.accounts);
    UB.stale('t.home', 't.rooms', 't.chat', 't.devices', 't.settings');
    again(students);
  }
  /** 학생 한 명 관리 (2026-12-22 선생님 요청) : 고치기 · 전출 · 자퇴 · 지우기. s = 우리 반 명단의 줄 (수업만 듣는 학생은 없음), acc = 교과 계정 (없을 수 있음) */
  function studentModal(s, acc, subjects) {
    var sid = (s || acc).sid, name0 = (s || acc).name;
    var no = s ? h('input', { type: 'text', inputMode: 'numeric', maxLength: 2, value: s.no || '', 'aria-label': '번호' }) : null;
    var name = h('input', { type: 'text', value: name0, maxLength: 20, required: true });
    var box = acc ? checks(subjects, acc.subjects) : null;
    var save = h('button.btn', { type: 'submit' }, '저장');
    var form = h('form', { onsubmit: function (e) {
      e.preventDefault();
      var body = { sid: sid, name: name.value };
      if (no) body.no = no.value;
      if (box) body.subjects = checked(box);
      UB.busy(save, UB.api('t.studentSave', body)).then(function (x) { m.close(); peopleChanged('저장했습니다', x); }).catch(UB.oops);
    } }, h('div.two', no ? h('label.f', '번호', no) : null, h('label.f', '이름', name)),
      box ? [h('label.f', '수강 과목'), subjects.length ? box : h('p.small', '과목이 없습니다.')] : null,
      h('p.small', '학번 ' + sid + ' · 학번은 출결 · 성적 · 대화 기록과 이어져 있어 바꿀 수 없습니다.'), h('div.btns', save));
    var telPart = s ? [h('h3', '학부모 전화'), h('p.small', '선생님만 봅니다. 출결을 확인할 때 휴대폰에서 누르면 바로 걸립니다.'), telForm(sid)] : null;
    var state = function (w) {
      var b = h('button.btn.gray', { type: 'button', onclick: function () {
        sure(b, name0 + ' 학생을 ' + w + '로 바꿀까요?', function () { UB.busy(b, UB.api('t.studentState', { sid: sid, state: w })).then(function (x) { m.close(); peopleChanged(name0 + ' : ' + w + '로 바꿨습니다', x); }).catch(UB.oops); });
      } }, w);
      return b;
    };
    var del = function (label, ask, body) {
      var b = h('button.btn.danger.ghost', { type: 'button', onclick: function () {
        sure(b, ask, function () { UB.busy(b, UB.api('t.studentDel', Object.assign({ sid: sid }, body))).then(function (x) { m.close(); peopleChanged(name0 + ' : 지웠습니다', x); }).catch(UB.oops); });
      } }, label);
      return b;
    };
    var dels = s && acc ? [del('우리 반 명단에서만 지우기', '한 번 더 누르면 명단에서 지움', { cls: true }), del('교과 계정까지 모두 지우기', '한 번 더 누르면 모두 지움', { cls: true, acc: true })]
      : [del('지우기', '한 번 더 누르면 지움', s ? { cls: true } : { acc: true })];
    var m = modal(name0 + ' 학생 관리', h('div.stm', h('h3', '수정'), form, telPart,
      h('h3', '전출 · 자퇴'), h('p.small', '명단 · 로그인 · 알림에서 빠지고, 학업 관리의 등수 계산에서도 빠집니다. 출결 · 성적 · 대화 기록은 그대로 남고, 아래 [전출 · 자퇴한 학생]에서 되돌릴 수 있습니다.'),
      h('div.btns', state('전출'), state('자퇴')),
      h('h3', '삭제'), h('p.small', '잘못 넣은 학생을 지울 때만 쓰세요. 학교를 떠난 학생은 [전출] · [자퇴]를 누르세요.'), h('div.btns', dels)));
  }
  /** 전출 · 자퇴한 학생 : 되돌리기 · 지우기 */
  function leftCard(list) {
    if (!list.length) return null;
    var c = card('전출 · 자퇴한 학생 ' + list.length + '명', null, h('p.small', '로그인할 수 없고, 등수 계산에서 빠져 있습니다. 기록은 그대로 있습니다.'), h('ul.list', list.map(function (x) {
      var back = h('button.btn.small.gray', { type: 'button', onclick: function () {
        UB.busy(back, UB.api('t.studentState', { sid: x.sid, state: '' })).then(function (y) { peopleChanged(x.name + ' : 되돌렸습니다', y); }).catch(UB.oops);
      } }, '되돌리기');
      var del = h('button.btn.small.danger.ghost', { type: 'button', onclick: function () {
        sure(del, '한 번 더 누르면 지움', function () { UB.busy(del, UB.api('t.studentDel', { sid: x.sid, cls: !!x.cls, acc: !!x.acc })).then(function (y) { peopleChanged(x.name + ' : 지웠습니다', y); }).catch(UB.oops); });
      } }, '삭제');
      return h('li', h('div.row', h('div.t', h('b', x.name), ' ', h('span.tag.yel', x.state), h('div.small', x.sid + (x.cls ? ' · 우리 반' : ' · 수업 학생') + (x.at ? ' · ' + UB.md(x.at) : ''))), back, del));
    })));
    c.id = 'left';
    return c;
  }
  /** 교과 계정 만들기 (처음 비밀번호 1234). 있는 계정은 [관리]에서 고친다 */
  function accNew(who, subjects) {
    var name = h('input', { type: 'text', value: who.name || '', maxLength: 20, required: true });
    var box = checks(subjects, []);
    var save = h('button.btn', { type: 'submit' }, '계정 만들기');
    var m = modal(who.name + ' · 교과 계정', h('form', { onsubmit: function (e) {
      e.preventDefault();
      UB.busy(save, UB.api('t.accountsSave', { how: 'set', list: [{ sid: who.sid, name: name.value, subjects: checked(box) }] })).then(function (x) {
        m.close();
        accChanged('계정을 만들었습니다 (처음 비밀번호 1234)', x);
      }).catch(UB.oops);
    } }, h('p.small', '학번 ' + who.sid + ' · 새 계정의 처음 비밀번호는 1234'),
      h('label.f', '이름'), name, h('label.f', '수강 과목'), subjects.length ? box : h('p.small', '과목이 없습니다 (학업 관리의 Subjects.gs).'), h('div.btns', save)), { focus: name });
  }
  /** 붙여 넣은 줄 : 학번 · 이름 · 수강 과목(쉼표로). 엑셀에서 복사(칸 사이가 탭)해도, 띄어 써도 된다 */
  function accLines(text, known) {
    var out = [], bad = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var sid = '', name = '', subs = '';
      if (line.indexOf('\t') >= 0) {
        var cols = line.split('\t').map(function (c) { return c.trim(); }), at = -1;
        cols.forEach(function (c, i) { if (at < 0 && /^\d{4,10}$/.test(c)) at = i; });
        if (at >= 0) {
          sid = cols[at];
          var rest = cols.filter(function (c, i) { return i !== at && c; });
          name = rest[0] || ''; subs = rest.slice(1).join(',');
        }
      } else {
        var m = /^(\d{4,10})\s+(\S+)(?:\s+(.+))?$/.exec(line), n = /^(\S+)\s+(\d{4,10})(?:\s+(.+))?$/.exec(line);
        if (m) { sid = m[1]; name = m[2]; subs = m[3] || ''; } else if (n) { sid = n[2]; name = n[1]; subs = n[3] || ''; } else if (/^\d{4,10}$/.test(line)) sid = line;
      }
      if (!sid) { bad.push(line + ' (학번 없음)'); return; }
      var list = subs.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
      var unknown = list.filter(function (x) { return known.indexOf(x) < 0; });
      if (unknown.length) { bad.push(line + ' (없는 과목 : ' + unknown.join(', ') + ')'); return; }
      out.push({ sid: sid, name: name.replace(/[^가-힣A-Za-z\s·]/g, ''), subjects: list });
    });
    return { list: out, bad: bad };
  }
  function drawStudents(r, a) {
    roster = r.list;
    // 전출 · 자퇴한 학생은 아래에 따로 (우리 반 명단에 없고 계정만 있는 학생도)
    var left = (r.left || []).map(function (x) { return { sid: x.sid, name: x.name, state: x.state, at: x.at, cls: true, acc: (a.list || []).some(function (y) { return y.sid === x.sid; }) }; });
    (a.list || []).forEach(function (x) { if (x.left && !left.some(function (y) { return y.sid === x.sid; })) left.push({ sid: x.sid, name: x.name, state: x.left, at: '', cls: false, acc: true }); });
    a = Object.assign({}, a, { list: (a.list || []).filter(function (x) { return !x.left; }) });
    var accBy = {};
    (a.list || []).forEach(function (x) { accBy[x.sid] = x; });
    var subjects = a.subjects || [];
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
        sure(reset, '초기화할까요? (1234)', function () { UB.busy(reset, UB.api('t.resetPw', { sid: s.sid })).then(function () { UB.toast(s.name + ' : 비밀번호를 초기화했습니다 (1234)'); UB.stale('t.students'); again(students); }).catch(UB.oops); });
      } }, '비밀번호 초기화');
      var newP = h('button.btn.small.gray', { onclick: function () {
        sure(newP, '예전 링크를 끊을까요?', function () { UB.busy(newP, UB.api('t.newParent', { sid: s.sid })).then(function () { UB.toast('새 링크를 만들었습니다'); UB.stale('t.students'); again(students); }).catch(UB.oops); });
      } }, '새 링크');
      var calBtn = h('button.btn.small' + (s.calEdit ? '' : '.gray'), { 'aria-pressed': String(!!s.calEdit), title: '학급 달력에 일정을 넣을 수 있게', onclick: function () {
        UB.busy(calBtn, UB.api('t.calEditor', { sid: s.sid, on: !s.calEdit })).then(function () {
          UB.toast(s.name + (s.calEdit ? ' : 지정인에서 뺐습니다' : ' : 학급 달력 지정인이 되었습니다'));
          UB.stale('t.students', 't.settings');
          again(students);
        }).catch(UB.oops);
      } }, s.calEdit ? '✓ 지정인' : '지정');
      var acc = accBy[s.sid];
      var accTd = !a.on ? h('td', { 'data-l': '교과 계정' }, '-') : acc
        ? h('td', { 'data-l': '교과 계정' }, subjChips(acc.subjects))
        : h('td', { 'data-l': '교과 계정' }, h('button.btn.small.gray', { onclick: function () { accNew(s, subjects); } }, '계정 만들기'));
      var more = h('button.iconbtn', { type: 'button', 'aria-expanded': 'false', 'aria-label': s.name + ' 자세히', onclick: function () {
        var on = tr.classList.toggle('open');
        more.setAttribute('aria-expanded', String(on));
      } }, UB.icon('down'));
      var first = /^처음/.test(s.pw);
      var tr = h('tr', h('td', s.no || '-'), h('td', { onclick: function () { if (phone.matches) more.click(); } }, h('b', s.name), h('div.small', s.sid)),
        h('td', h('span.tag' + (first ? '.yel' : '.green'), s.pw), first ? null : [' ', reset]),
        h('td.tgl', more),
        h('td', { 'data-l': '알림 기기' }, '학생 ' + s.sDev + ' · 학부모 ' + s.pDev),
        h('td', { 'data-l': '학부모' }, s.parentLink ? h('button.btn.small.ghost', { onclick: copy(s.parentLink) }, '링크 복사') : '-', ' ', newP),
        h('td', { 'data-l': '학급 달력' }, calBtn), accTd,
        h('td', { 'data-l': '화면 보기' }, h('a.btn.small.gray', { href: '#view/' + s.sid + '/s' }, '학생'), ' ', h('a.btn.small.gray', { href: '#view/' + s.sid + '/p' }, '학부모')),
        h('td', { 'data-l': '관리' }, h('a.btn.small.gray', { href: '#one/' + s.sid, 'aria-label': s.name + ' 모아 보기' }, '모아 보기'), ' ', h('button.btn.small.ghost', { type: 'button', 'aria-label': s.name + ' 관리', onclick: function () { studentModal(s, acc, subjects); } }, '관리')));
      return tr;
    });
    var classCard = card('우리 반 학생 ' + r.list.length + '명', r.list.length ? h('button.btn.small.gray', { type: 'button', onclick: telAll }, UB.icl('call', '학부모 전화 넣기')) : null,
      r.list.length ? h('div.scroll', h('table.t.clst', h('thead', h('tr', h('th', '번호'), h('th', '이름 · 학번'), h('th', '우리 반 비밀번호'), h('th.tgl'), h('th', '알림 기기'), h('th', '학부모'), h('th', '학급 달력'), h('th', '교과 계정 (수강 과목)'), h('th', '화면 보기'), h('th', '관리'))), h('tbody', rows))) : h('p.empty', '명단이 비어 있습니다'),
      h('p.small', '학생은 학번과 처음 비밀번호 1234 로 들어와 바꿉니다. ', h('a', { href: '#settings/link' }, '학생 앱 주소 · QR코드'), h('br'), '학부모는 이 링크로만 들어옵니다 (학생과 다른 주소). 학생마다 다르니 그 학부모께만 보내 주세요.'),
      h('p.small', h('b', '[관리]'), ' : 번호 · 이름 · 수강 과목 · 학부모 전화 수정, 전출 · 자퇴, 삭제.'),
      h('p.small', '학급 달력 [지정] : 그 학생이 학급 달력에 일정을 넣을 수 있습니다 (자기가 넣은 것만 고침). 우리 반 비밀번호와 교과 계정 비밀번호는 따로입니다. [비밀번호 초기화]는 비밀번호를 바꾼 학생에게만 보입니다.'));
    classCard.id = 'cls';

    /* 교과 앱 계정 */
    var accCard;
    if (!a.on) {
      accCard = card('교과 앱 계정', null, h('p.empty', a.error || '교과 앱 연결이 아직 설정되지 않았습니다 (서버를 다시 올리면 켜집니다).'));
    } else {
      var listBox = h('div'), bulk = h('div.accbulk', { hidden: true }), countEl = h('span.small');
      var q = h('input', { type: 'search', placeholder: '학번 · 이름 찾기', value: accQ, 'aria-label': '학번이나 이름으로 찾기', oninput: function () { accQ = q.value; drawAcc(); } });
      var filt = seg('accsub', [['', '전체'], ['@cls', '우리 반']].concat(subjects.map(function (x) { return [x, x]; })), accSub, function (v) { accSub = v; drawAcc(); });
      var shown = function () {
        var k = accQ.trim();
        return a.list.filter(function (x) {
          if (accSub === '@cls' && !x.cls) return false;
          if (accSub && accSub !== '@cls' && x.subjects.indexOf(accSub) < 0) return false;
          return !k || x.sid.indexOf(k) >= 0 || x.name.indexOf(k) >= 0;
        });
      };
      var drawBulk = function () {
        var sids = Object.keys(accSel).filter(function (k) { return accSel[k] && accBy[k]; });
        bulk.textContent = '';
        bulk.hidden = !sids.length;
        if (!sids.length) return;
        var pick = h('select', { 'aria-label': '과목' }, subjects.map(function (x) { return h('option', { value: x }, x); }));
        var run = function (btn, how) {
          UB.busy(btn, UB.api('t.accountsSave', { how: how, list: sids.map(function (sid) { return { sid: sid, subjects: [pick.value] }; }) })).then(function (x) {
            accChanged(sids.length + '명 · ' + pick.value + (how === 'add' ? ' 더함' : ' 뺌') + ' (바뀐 학생 ' + x.updated + '명)', x);
          }).catch(UB.oops);
        };
        var addB = h('button.btn.small', { type: 'button', onclick: function () { run(addB, 'add'); } }, '과목 더하기');
        var remB = h('button.btn.small.gray', { type: 'button', onclick: function () { run(remB, 'remove'); } }, '과목 빼기');
        var delB = h('button.btn.small.danger', { type: 'button', onclick: function () {
          sure(delB, sids.length + '명 계정을 지울까요?', function () {
            UB.busy(delB, UB.api('t.accountsDel', { sids: sids })).then(function (x) { accSel = {}; accChanged(x.deleted + '명 계정을 지웠습니다 (쓴 글 · 점수는 교과 앱 시트에 남음)', x); }).catch(UB.oops);
          });
        } }, '계정 지우기');
        var clr = h('button.btn.small.ghost', { type: 'button', onclick: function () { accSel = {}; drawAcc(); } }, '고르기 풀기');
        [h('b', sids.length + '명 고름'), subjects.length ? pick : null, subjects.length ? addB : null, subjects.length ? remB : null, delB, clr].forEach(function (x) { if (x) bulk.appendChild(x); });
      };
      var drawAcc = function () {
        var list = shown();
        countEl.textContent = list.length === a.list.length ? '' : list.length + '명 보임';
        listBox.textContent = '';
        if (!list.length) { listBox.appendChild(h('p.empty', a.list.length ? '찾는 학생이 없습니다' : '교과 계정이 없습니다. 위 [명단 넣기 · 고치기]에서 넣으세요.')); drawBulk(); return; }
        var all = h('input', { type: 'checkbox', 'aria-label': '보이는 학생 모두 고르기', checked: list.every(function (x) { return accSel[x.sid]; }),
          onchange: function () { list.forEach(function (x) { accSel[x.sid] = all.checked; }); drawAcc(); } });
        listBox.appendChild(h('div.scroll', h('table.t.acct', h('thead', h('tr', h('th', all), h('th', '학번 · 이름'), h('th', '수강 과목'), h('th', '교과 비밀번호'), h('th', '관리'))),
          h('tbody', list.map(function (x) {
            var pick = h('input', { type: 'checkbox', 'aria-label': x.name + ' 고르기', checked: !!accSel[x.sid], onchange: function () { accSel[x.sid] = pick.checked; drawBulk(); } });
            var reset = h('button.btn.small.gray', { type: 'button', onclick: function () {
              sure(reset, '초기화할까요? (1234)', function () { UB.busy(reset, UB.api('t.accountReset', { sid: x.sid })).then(function (y) { accChanged(x.name + ' : 교과 비밀번호를 초기화했습니다 (1234)', y); }).catch(UB.oops); });
            } }, '비밀번호 초기화');
            return h('tr', h('td', pick), h('td', h('b', x.name), ' ', x.cls ? h('span.tag', '우리 반 ' + x.cls + '번') : null, x.other ? [' ', h('span.tag.red', { title: '같은 학번의 우리 반 학생은 ' + x.other }, '이름 다름')] : null, h('div.small', x.sid, x.other ? ' · 우리 반 명단은 ' + x.other : '')),
              h('td', subjChips(x.subjects)),
              h('td', h('span.tag' + (x.fresh ? '.yel' : '.green'), x.fresh ? '처음 1234' : '바꿈'), x.fresh ? null : ' ', x.fresh ? null : reset),
              h('td', h('button.btn.small.ghost', { type: 'button', 'aria-label': x.name + ' 관리', onclick: function () { studentModal(r.list.filter(function (s) { return s.sid === x.sid; })[0] || null, x, subjects); } }, '관리')));
          })))));
        drawBulk();
      };
      var copyAll = h('button.btn.small.ghost', { type: 'button', onclick: function () {
        var text = ['학번\t이름\t수강과목'].concat(shown().map(function (x) { return x.sid + '\t' + x.name + '\t' + x.subjects.join(','); })).join('\n');
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { UB.toast('복사했습니다. 엑셀에 붙여 넣으세요.'); }, function () { UB.toast('복사하지 못했습니다', true); });
      } }, '목록 복사 (엑셀)');
      accCard = card('교과 앱 계정 ' + a.list.length + '명', copyAll,
        h('p.small', '학업 관리 · 수행평가이 함께 쓰는 계정입니다. 수강 과목에 있는 과목의 수행평가 · 과제 명단에 들어갑니다. [관리]에서 이름 · 과목 수정, 전출 · 자퇴, 삭제를 합니다.'),
        h('div.accbar', filt, q, countEl), bulk, listBox);
      accCard.id = 'acc';
      drawAcc();
    }

    /* 명단 넣기 · 고치기 : 엑셀 양식을 받아 채우거나, 나이스에서 저장한 명단 파일을 그대로 (2026-12-22 선생님 요청) */
    var classBox = h('div', xlsRoster(r.list, a), h('details.oldpaste', h('summary', '엑셀 없이 붙여 넣기'), h('form', { onsubmit: function (e) {
      e.preventDefault();
      UB.busy(pb, UB.api('t.studentsPaste', { text: paste.value })).then(rosterDone).catch(UB.oops);
    } }, h('p.small', '한 줄에 [번호 · 이름 · 학번]. 학번이 같으면 번호 · 이름을 고칩니다.'), paste, h('div.btns', pb))));
    var accBox2 = null;
    if (a.on) {
      var accPaste = h('textarea', { placeholder: '20301\t김하나\n20302\t이두리\t역학과 에너지', style: { minHeight: '120px' } });
      var accBox = checks(subjects, []);
      var apb = h('button.btn', { type: 'submit' }, '계정 넣기');
      accBox2 = h('div', { hidden: true }, xlsAccounts(a, r.list), h('details.oldpaste', h('summary', '엑셀 없이 붙여 넣기'), h('form', { onsubmit: function (e) {
        e.preventDefault();
        var p = accLines(accPaste.value, subjects), extra = checked(accBox);
        if (p.bad.length) return alertBox('못 읽은 줄 : ' + p.bad.join(' / '));
        if (!p.list.length) return UB.toast('넣을 줄이 없습니다', true);
        p.list.forEach(function (x) { extra.forEach(function (y) { if (x.subjects.indexOf(y) < 0) x.subjects.push(y); }); });
        UB.busy(apb, UB.api('t.accountsSave', { how: 'add', list: p.list })).then(function (x) {
          accPaste.value = '';
          accDone(x);
        }).catch(UB.oops);
      } }, h('p.small', '한 줄에 [학번 · 이름 · 수강 과목]. 과목은 쉼표로 나누고, 빼도 됩니다. 이미 있는 학번은 과목만 더합니다 (비밀번호는 그대로).'),
        accPaste, h('label.f', '모든 줄에 더할 과목'), subjects.length ? accBox : h('p.small', '과목이 없습니다.'), h('div.btns', apb))));
    }
    var which = seg('pastewhich', [['cls', '우리 반 명단'], ['acc', '교과 계정']], xlsWhich, function (v) { xlsWhich = v; showWhich(); });
    var showWhich = function () { classBox.hidden = !!accBox2 && xlsWhich === 'acc'; if (accBox2) accBox2.hidden = xlsWhich !== 'acc'; };
    showWhich();
    var pasteCard = card('명단 넣기 · 고치기', null, r.list.length ? null : h('p.first', h('b', '가장 먼저 할 일입니다. '), '학생 명단을 넣어야 학생이 로그인하고, 출결 · 상담 · 대화를 쓸 수 있습니다.'), accBox2 ? which : null, classBox, accBox2);

    pasteCard.id = 'xls';
    if (!r.list.length) pasteCard.classList.add('todo1');
    var jump = function (el, icon, text) { return h('button.qpill', { type: 'button', onclick: function () { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, UB.icl(icon, text)); };
    var leftC = leftCard(left);
    page(namesCard(r.list.concat(a.list)), r.list.length ? fold('#students', 'person', '명단 넣기 · 고치기', pasteCard, location.hash.split('/')[1] === 'xls' || (UB.names.on() && r.list.concat(a.list).some(function (s) { return UB.names.blank(s.sid); }))) : pasteCard, r.list.length ? h('div.jump', jump(classCard, 'class', '우리 반 ' + r.list.length + '명'), jump(accCard, 'book', '교과 계정' + (a.on ? ' ' + a.list.length + '명' : '')), leftC ? jump(leftC, 'person', '전출 · 자퇴 ' + left.length + '명') : null) : null, classCard, accCard, leftC);
    var to = { acc: accCard, xls: pasteCard }[(location.hash.split('/')[1] || '')];
    if (to && to.scrollIntoView) setTimeout(function () { to.scrollIntoView({ block: 'start' }); }, 50);
  }
  /** 이름 보호 (names.js) : 켠 학년에만 나온다. 이 기기에 이름표가 있는지 */
  function namesCard(list) {
    if (!UB.names.on()) return null;
    var st = UB.names.state(), lost = list.filter(function (s) { return UB.names.blank(s.sid); }).length;
    if (lost) return card('이 기기에는 이름표가 ' + (st.n ? '일부만 있습니다' : '없습니다'), h('span.tag.yel', '토큰으로 보임 ' + lost + '명'),
      h('p', st.locked ? '선생님 비밀번호를 다른 기기에서 바꿔서 이 기기의 이름표를 열지 못했습니다. ' : '', '아래에서 ', h('b', '명단 엑셀 파일을 한 번 고르면'), ' 이 기기에서 이름이 보입니다. [우리 반 명단]과 [교과 계정] 어느 쪽 파일이든 됩니다.'),
      h('p.small', '파일에 있는 이름은 서버로 보내지 않고 이 기기에만 잠가서 저장합니다. 학생들의 기록과 비밀번호는 그대로입니다.'));
    var del = h('button.btn.small.gray', { type: 'button', onclick: function () { sure(del, '한 번 더 누르면 이 기기에서 지움', function () { UB.names.clear(); telBook = null; UB.toast('이 기기의 이름표를 지웠습니다'); again(students); }); } }, '이 기기에서 이름 지우기');
    return card('이름 보호 켜짐', del, h('p', '서버에는 이름 대신 토큰만 있습니다. 이름' + (st.n ? ' ' + st.n + '명' : '') + '과 학부모 전화는 ', h('b', '이 기기에만'), ' 있습니다.'),
      h('p.small', st.kept ? '다른 기기에서 보거나 이름표가 지워졌을 때는 명단 엑셀 파일을 한 번 더 고르면 됩니다. 그 파일을 꼭 보관해 두세요. 학업 관리 · 수행평가도 이 앱 안에서 열면 이름이 보입니다.' : '지금은 이 창에만 있습니다. 로그아웃하고 다시 로그인한 뒤 명단 파일을 고르면 이 기기에 저장됩니다.'));
  }
  var xlsWhich = 'cls';
  function rosterDone(x) {
    UB.toast('새로 ' + x.added + '명 · 고침 ' + x.updated + '명');
    UB.stale('t.students', 't.home');
    if (x.skipped.length) alertBox('못 읽은 줄 : ' + x.skipped.join(' / ')); else again(students);
  }
  function accDone(x) {
    if (x.skipped.length) alertBox('만들지 못한 학생 (이름이 없음) : ' + x.skipped.join(', '));
    accChanged('새 계정 ' + x.added + '명 · 고침 ' + x.updated + '명', x);
  }
  /** 우리 학교 학번이 몇 자리인지 (이미 있는 학생을 보고) */
  function sidLen(list) {
    var n = {}, best = 0;
    list.forEach(function (x) { if (UB.names.blank(x.sid)) return; var k = String(x.sid).length; n[k] = (n[k] || 0) + 1; if (!best || n[k] > n[best]) best = k; });
    return +best;
  }
  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob), l = h('a', { href: url, download: name });
    document.body.appendChild(l); l.click(); l.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  /** ① 양식 받기 ② 파일 고르기(끌어다 놓기) → ③ 무엇이 바뀌는지 보고 넣기 */
  function xlsBox(opt) {
    var out = h('div.xout', { role: 'status' });
    var file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv', 'aria-label': '엑셀 파일 고르기', onchange: function () { if (file.files[0]) take(file.files[0]); } });
    var take = function (f) {
      out.textContent = '';
      out.appendChild(h('p.small', '읽는 중…'));
      UBX.read(f).then(function (sheets) {
        out.textContent = '';
        return (opt.back ? opt.back(sheets) : Promise.resolve(false)).then(function (done) { if (!done) opt.read(sheets, out, function () { out.textContent = ''; }); });
      }).catch(function (e) { out.textContent = ''; out.appendChild(h('p.err', e.message)); }).then(function () { file.value = ''; });
    };
    var drop = h('label.xdrop', { ondragover: function (e) { e.preventDefault(); drop.classList.add('over'); }, ondragleave: function () { drop.classList.remove('over'); },
      ondrop: function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); } },
    file, h('b', '엑셀 파일 고르기'), h('span.small', UB.coarse ? '채운 양식이나 나이스에서 저장한 명단' : '채운 양식이나 나이스에서 저장한 명단 · 여기에 끌어다 놓아도 됩니다'));
    return h('div.xls', h('div.xtop', h('ol.steps', h('li', '양식을 받아 채우고 저장합니다. ', h('button.btn.small.gray', { type: 'button', onclick: opt.form }, UB.icon('download'), ' 엑셀 양식 받기')),
      h('li', '채운 파일을 고릅니다. 나이스에서 엑셀로 저장한 명단은 양식 없이 그대로 골라도 됩니다.')), drop), out, opt.note);
  }
  function peopleTable(rows, head) {
    return h('div.scroll.xprev', h('table.t', h('thead', h('tr', head.map(function (x) { return h('th', x); }))), h('tbody', rows)));
  }
  function gone(p) {
    return [p.gone.length ? h('p.small', '전출 · 휴학 등으로 적혀 있어 뺀 학생 ' + p.gone.length + '명 : ' + p.gone.join(', ')) : null,
      p.bad.length ? h('p.err', '읽지 못한 줄 ' + p.bad.length + '개 : ' + p.bad.slice(0, 10).join(' / ') + (p.bad.length > 10 ? ' …' : '')) : null];
  }
  /** 이름 보호를 켠 학년에 이름표가 없는 기기 : 고른 파일로 이름표부터 되살리고 화면을 다시 그린다 (서버의 명단 · 과목은 그대로) */
  function nameBack(list, a, opt) {
    return function (sheets) {
      if (!UB.names.on()) return Promise.resolve(false);
      var sids = function (l) { return (l || []).map(function (x) { return x.sid; }); }, p = UBX.students(sheets, opt());
      return UB.names.restore(p.list, sids(list), sids(a.list)).then(function (n) {
        if (!n) return false;
        var more = p.list.length - n;
        UB.toast('이름표를 되살렸습니다 (' + n + '명)' + (more > 0 && n < list.length + (a.list || []).length ? '. 바꿀 것이 있으면 파일을 한 번 더 고르세요' : ''));
        telBook = null; again(students);
        return true;
      });
    };
  }
  var NO_ROWS = '학생을 찾지 못했습니다. 제목 줄에 "번호"와 "이름"(또는 성명)이 있어야 합니다. 학번이 없으면 학년 · 반 · 번호로 만듭니다.';
  /** 우리 반 명단 */
  function xlsRoster(list, a) {
    var m = /(\d)\D+(\d{1,2})/.exec(me.cls || ''), g = m ? +m[1] : 0, c = m ? +m[2] : 0;
    return xlsBox({
      back: nameBack(list, a, function () { return { grade: g, cls: c, tel: true, sidLen: sidLen(list.concat(a.list || [])) }; }),
      form: function () {
        saveBlob(UBX.write([{ name: '우리 반 명단', head: true, widths: [8, 14, 12, 34], rows: [['번호', '이름', '학번', '학부모 전화']].concat(list.filter(function (s) { return !UB.names.blank(s.sid); }).map(function (s) { return [+s.no || '', s.name, /^[1-9]\d*$/.test(s.sid) ? +s.sid : s.sid, '']; })) },
          { name: '설명', widths: [90], rows: [['[우리 반 명단] 시트에 한 줄에 한 명씩 적습니다. 제목 줄(번호 · 이름 · 학번 · 학부모 전화)은 그대로 두세요.'], ['학부모 전화는 적은 학생만 바뀝니다. 비워 두면 앱에 있는 번호를 그대로 둡니다. 예 : 어머니 010-0000-0000, 아버지 010-0000-0000'], ['학번이 같은 학생은 번호 · 이름을 고치고, 없던 학번은 새로 넣습니다.'], ['학번 칸을 비우면 학년 · 반 · 번호로 만듭니다. (예 : 2학년 3반 1번 → 20301)'], ['파일에 없는 학생은 지우지 않고 그대로 둡니다.']] }]), '우리반_명단_양식.xlsx');
      },
      read: function (sheets, out, clear) {
        var p = UBX.students(sheets, { grade: g, cls: c, tel: true, sidLen: sidLen(list.concat(a.list || [])) });
        var other = g && c ? p.list.filter(function (x) { return x.grade && x.cls && (x.grade !== g || x.cls !== c); }) : [];
        var mine = p.list.filter(function (x) { return other.indexOf(x) < 0; });
        var kinds = {};
        if (!g) mine.forEach(function (x) { if (x.cls) kinds[x.grade + '-' + x.cls] = 1; });
        if (!mine.length) { out.appendChild(h('p.err', p.list.length ? '이 파일에는 ' + g + '학년 ' + c + '반 학생이 없습니다. (다른 반 ' + other.length + '명)' : NO_ROWS)); gone(p).forEach(function (x) { if (x) out.appendChild(x); }); return; }
        if (Object.keys(kinds).length > 1) { out.appendChild(h('p.err', '여러 반이 들어 있습니다. [설정 → 학급 정보]에 학년과 반을 먼저 적어 주세요.')); return; }
        var have = {}, inFile = {};
        list.forEach(function (s) { have[s.sid] = s; });
        var rows = mine.map(function (x) {
          var o = have[x.sid]; inFile[x.sid] = 1;
          var what = !o ? 'new' : o.name !== x.name || (x.no && +o.no !== x.no) ? 'fix' : 'same';
          return { x: x, what: what, was: what === 'fix' ? o.no + '번 ' + o.name : '' };
        });
        var n = function (k) { return rows.filter(function (y) { return y.what === k; }).length; };
        var todo = rows.filter(function (y) { return y.what !== 'same'; });
        var left = list.filter(function (s) { return !inFile[s.sid] && !UB.names.blank(s.sid); });
        var calls = mine.filter(function (x) { return x.tels; }), telOn = h('input', { type: 'checkbox', checked: true, onchange: function () { word(); } });
        var btn = h('button.btn', { type: 'button', onclick: function () {
          var none = { added: 0, updated: 0, skipped: [] };
          UB.busy(btn, (todo.length ? UB.api('t.studentsPaste', { text: todo.map(function (y) { return [y.x.no || '', y.x.name, y.x.sid].join('\t'); }).join('\n') }) : Promise.resolve(none)).then(function (x) {
            if (!calls.length || !telOn.checked) return x;
            return UB.api('t.telSave', { list: calls.map(function (y) { return { sid: y.sid, tels: y.tels }; }) }).then(function (t) { telBook = t.tels; return x; });
          })).then(rosterDone).catch(UB.oops);
        } });
        var word = function () { var n = calls.length && telOn.checked ? calls.length : 0; btn.disabled = !todo.length && !n; btn.textContent = [todo.length ? todo.length + '명 넣기' : '', n ? '학부모 전화 ' + n + '명 넣기' : ''].filter(Boolean).join(' · ') || '바뀐 것 없음'; };
        word();
        [h('p', h('b', '읽은 학생 ' + rows.length + '명'), ' : 새로 ' + n('new') + ' · 고침 ' + n('fix') + ' · 그대로 ' + n('same')),
          peopleTable(rows.map(function (y) {
            return h('tr', h('td', y.x.no || '-'), h('td', h('b', y.x.name)), h('td', y.x.sid), h('td', y.what === 'new' ? h('span.tag.green', '새로') : y.what === 'fix' ? [h('span.tag.yel', '고침'), h('span.small', ' 지금 ' + y.was)] : h('span.small', '그대로')), calls.length ? h('td', (y.x.tels || []).map(function (t) { return h('div.small', (t.who ? t.who + ' ' : '') + t.tel); })) : null);
          }), ['번호', '이름', '학번', ''].concat(calls.length ? ['학부모 전화'] : [])),
          calls.length ? h('label.check', telOn, h('span', '학부모 전화 ' + calls.length + '명도 넣기 (선생님만 봅니다)')) : null,
          other.length ? h('p.small', '다른 반 학생 ' + other.length + '명은 뺐습니다.') : null].concat(gone(p), [
          left.length ? h('p.small', '우리 반 명단에는 있는데 파일에 없는 학생 ' + left.length + '명 (지우지 않고 그대로 둡니다) : ' + left.map(function (s) { return s.name; }).join(', ')) : null,
          h('div.btns', btn, h('button.btn.gray', { type: 'button', onclick: clear }, '그만두기'))]).forEach(function (x) { if (x) out.appendChild(x); });
      },
      note: h('p.small', UB.names.on() ? '이름과 전화는 이 기기에만 저장하고, 서버에는 학번을 토큰으로 바꾸는 데만 씁니다. ' : '', '파일은 이 기기 안에서만 읽습니다. 번호 · 이름 · 학번과 [학부모 전화](보호자 연락처) 칸만 꺼내 쓰고, 생년월일이나 주소 같은 나머지 칸은 읽지도 보내지도 않습니다. 전화는 넣기 전에 보여 드립니다. 학생을 빼려면 아래 명단의 [관리]에서 전출 · 자퇴 · 삭제를 고르세요.'),
    });
  }
  /** 교과 계정 : 과목마다 한 칸 (O 표시) */
  function xlsAccounts(a, cls) {
    var subjects = a.subjects || [];
    return xlsBox({
      back: nameBack(cls, a, function () { return { subjects: subjects, sidLen: sidLen(a.list.concat(cls)) }; }),
      form: function () {
        saveBlob(UBX.write([{ name: '교과 계정', head: true, widths: [12, 14].concat(subjects.map(function (s) { return Math.max(10, s.length * 2 + 2); })),
          rows: [['학번', '이름'].concat(subjects)].concat(a.list.map(function (x) { return [/^[1-9]\d*$/.test(x.sid) ? +x.sid : x.sid, x.name].concat(subjects.map(function (s) { return x.subjects.indexOf(s) >= 0 ? 'O' : ''; })); })) },
        { name: '설명', widths: [90], rows: [['[교과 계정] 시트에 한 줄에 한 명씩 적습니다. 듣는 과목 칸에 O 를 적습니다.'], ['이미 있는 학생은 수강 과목이 이 표대로 바뀝니다 (O 를 지우면 그 과목에서 빠짐). 비밀번호는 그대로입니다.'], ['없던 학번은 새 계정을 만듭니다. 처음 비밀번호는 1234 입니다.'], ['파일에 없는 학생은 그대로 둡니다.']] }]), '교과계정_양식.xlsx');
      },
      read: function (sheets, out, clear) {
        var p = UBX.students(sheets, { subjects: subjects, sidLen: sidLen(a.list.concat(cls)) });
        if (!p.list.length) { out.appendChild(h('p.err', NO_ROWS)); gone(p).forEach(function (x) { if (x) out.appendChild(x); }); return; }
        var have = {};
        a.list.forEach(function (x) { have[x.sid] = x; });
        var pick = checks(subjects, []), body = h('div'), btn = h('button.btn', { type: 'button' });
        var plan = [];
        var draw = function () {
          var extra = p.hasSubjects ? [] : checked(pick);
          plan = p.list.map(function (x) {
            var o = have[x.sid], want = p.hasSubjects ? x.subjects : extra;
            var add = want.filter(function (s) { return !o || o.subjects.indexOf(s) < 0; }), cut = o && p.hasSubjects ? o.subjects.filter(function (s) { return want.indexOf(s) < 0; }) : [];
            return { x: x, o: o, add: add, cut: cut, name: !!o && o.name !== x.name, send: { sid: x.sid, name: x.name, subjects: want }, on: !o || add.length || cut.length || o.name !== x.name };
          });
          var todo = plan.filter(function (y) { return y.on; });
          var fresh = todo.filter(function (y) { return !y.o; }).length;
          body.textContent = '';
          body.appendChild(h('p', h('b', '읽은 학생 ' + plan.length + '명'), ' : 새 계정 ' + fresh + ' · 고침 ' + (todo.length - fresh) + ' · 그대로 ' + (plan.length - todo.length)));
          if (todo.length) body.appendChild(peopleTable(todo.slice(0, 400).map(function (y) {
            return h('tr', h('td', y.x.sid), h('td', h('b', y.x.name), y.name ? h('div.small', '지금 ' + y.o.name) : null), h('td', y.o ? h('span.tag.yel', '고침') : h('span.tag.green', '새 계정')),
              h('td', y.add.length ? h('div', '더함 : ' + y.add.join(', ')) : null, y.cut.length ? h('div.err', '뺌 : ' + y.cut.join(', ')) : null, !y.add.length && !y.cut.length ? h('span.small', y.o ? '이름만' : '과목 없음') : null));
          }), ['학번', '이름', '', '수강 과목']));
          btn.disabled = !todo.length;
          btn.textContent = todo.length ? todo.length + '명 넣기' : '바뀐 것 없음';
        };
        pick.addEventListener('change', draw);
        btn.onclick = function () {
          var list = plan.filter(function (y) { return y.on; }).map(function (y) { return y.send; }), sum = { added: 0, updated: 0, skipped: [] };
          var next = function (i) {   // 한 번에 300명까지
            if (i >= list.length) return Promise.resolve(sum);
            return UB.api('t.accountsSave', { how: p.hasSubjects ? 'set' : 'add', list: list.slice(i, i + 300) }).then(function (x) {
              sum.added += x.added; sum.updated += x.updated; sum.skipped = sum.skipped.concat(x.skipped); sum.accounts = x.accounts;
              return next(i + 300);
            });
          };
          UB.busy(btn, next(0)).then(accDone).catch(UB.oops);
        };
        draw();
        [p.hasSubjects ? null : h('div', h('label.f', '이 학생들이 듣는 과목 (파일에 과목이 없습니다)'), subjects.length ? pick : h('p.small', '과목이 없습니다.')), body].concat(gone(p), [
          h('div.btns', btn, h('button.btn.gray', { type: 'button', onclick: clear }, '그만두기'))]).forEach(function (x) { if (x) out.appendChild(x); });
      },
      note: h('p.small', '파일은 이 기기 안에서만 읽습니다. ' + (UB.names.on() ? '이름은 이 기기에만 저장하고, 서버에는 학번(토큰으로 바꾸는 데만 씀)과 수강 과목만 보냅니다.' : '학번 · 이름 · 수강 과목만 보냅니다.') + ' 새 계정의 처음 비밀번호는 1234 이고, 이미 있는 학생의 비밀번호는 그대로입니다.'),
    });
  }
  function alertBox(text) { main.insertBefore(h('div.card.warn', text), main.firstChild); window.scrollTo(0, 0); }

  /* ───────── 설정 ───────── */

  /** 설정을 저장하고 화면(메뉴 · 홈)을 바로 다시 그린다 */
  function saveLook(values, btn, done) {
    return UB.busy(btn, UB.api('t.settingsSave', { values: values })).then(function (x) {
      if (x.me) { me = Object.assign(me || {}, x.me); UB.save('me', { me: me }); }
      UB.patchSaved('t.settings', function (d) { (d.list || []).forEach(function (y) { if (values[y.key] !== undefined) y.value = values[y.key]; }); });   // 스위치가 옛 모양으로 깜빡이지 않게
      UB.stale('t.settings', 't.home', 'me');
      if (!featOn('subj')) dropFrames();
      drawMenus();
      soft();
      if (done) done();
    }).catch(UB.oops);
  }
  /** 끌어서 차례를 바꾸고 보이기를 고르는 목록 (홈 칸 · 옆 메뉴). items = [[이름, 보임]]
   *  마우스는 줄 어디든 잡고 끌고, 손가락 · 펜슬은 왼쪽 손잡이를 잡거나 줄을 꾹 눌러서. 키보드는 손잡이에서 ↑ ↓ */
  function orderList(items, onChange) {
    var box = h('ul.list.olist');
    var label = function (li, i) { li.grip.setAttribute('aria-label', li.it[0] + ' 차례 옮기기 (지금 ' + (i + 1) + '번째, 위아래 화살표 키로도 됩니다)'); };
    var sync = function () {
      var lis = Array.prototype.slice.call(box.children), now = lis.map(function (li) { return li.it; });
      lis.forEach(label);
      if (now.every(function (it, i) { return it === items[i]; })) return;
      items.splice.apply(items, [0, items.length].concat(now));
      onChange();
    };
    items.forEach(function (it, i) {
      var cb = h('input', { type: 'checkbox', checked: it[1], 'aria-label': it[0] + ' 보이기', onchange: function () { it[1] = cb.checked; row.classList.toggle('off', !it[1]); onChange(); } });
      var grip = h('button.grip', { type: 'button', title: '끌어서 차례 바꾸기', onkeydown: function (e) {
        var d = e.key === 'ArrowUp' ? li.previousSibling : e.key === 'ArrowDown' ? li.nextSibling : null;
        if (!d) return;
        e.preventDefault();
        box.insertBefore(d, e.key === 'ArrowUp' ? li.nextSibling : li);   // 옆 줄을 옮긴다 (손잡이에 있던 초점이 풀리지 않게)
        sync();
      } }, UB.icon('grip'));
      var row = h('div.row.orow' + (it[1] ? '' : '.off'), grip, h('label.check', cb, h('span', it[0])));
      var li = h('li', row);
      li.it = it; li.grip = grip;
      label(li, i);
      li.addEventListener('pointerdown', function (ev) { sortStart(ev, li, box, sync); });
      box.appendChild(li);
    });
    box.addEventListener('touchmove', function (ev) { if (box.classList.contains('sorting')) ev.preventDefault(); }, { passive: false });
    box.addEventListener('contextmenu', function (ev) { if (box.classList.contains('sorting')) ev.preventDefault(); });
    return box;
  }
  /** 목록의 한 줄 끌기 : 줄이 손을 따라오고, 지나간 줄이 자리를 비켜 준다 */
  function sortStart(ev, li, box, done) {
    if (ev.button || ev.isPrimary === false || box.classList.contains('sorting')) return;
    var mouse = ev.pointerType === 'mouse', onGrip = !!(ev.target.closest && ev.target.closest('.grip'));
    var on = false, x0 = ev.clientX, y0 = ev.clientY, cy = y0, top0 = 0, scroll0 = 0, tick = null;
    var hold = mouse || onGrip ? null : setTimeout(lift, 300);
    var sy = function () { return window.scrollY; };
    function lift() {
      on = true;
      top0 = li.offsetTop; scroll0 = sy();
      box.classList.add('sorting'); li.classList.add('up');
      document.body.classList.add('dragging');
      if (!mouse && navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* 없어도 된다 */ }
      tick = setInterval(function () {   // 화면 위아래 끝에 가면 저절로 밀린다
        var top = 90, bot = innerHeight - (document.getElementById('tnav') && document.getElementById('tnav').offsetHeight || 0) - 50;
        if (cy < top) window.scrollBy(0, -10); else if (cy > bot) window.scrollBy(0, 10); else return;
        place();
      }, 16);
    }
    function place() {
      var want = top0 + cy - y0 + sy() - scroll0, max = box.lastElementChild.offsetTop + box.lastElementChild.offsetHeight - li.offsetHeight, min = box.firstElementChild.offsetTop;
      want = Math.max(min - 8, Math.min(max + 8, want));
      for (var p = li.previousElementSibling; p && want < p.offsetTop + p.offsetHeight / 2; p = li.previousElementSibling) box.insertBefore(p, li.nextSibling);
      for (var n = li.nextElementSibling; n && want + li.offsetHeight > n.offsetTop + n.offsetHeight / 2; n = li.nextElementSibling) box.insertBefore(n, li);
      li.style.transform = 'translateY(' + (want - li.offsetTop) + 'px)';
    }
    function move(e) {
      if (e.pointerId !== ev.pointerId) return;
      cy = e.clientY;
      if (!on) {
        if (Math.abs(e.clientX - x0) + Math.abs(cy - y0) < 5) return;
        if (!mouse && !onGrip) return end();   // 손가락이 먼저 움직이면 화면 밀기
        lift();
      }
      place();
    }
    function up(e) { if (e.pointerId !== ev.pointerId) return; var was = on; end(); if (was) { eatClick(); done(); } }
    function cancel(e) { if (e.pointerId === ev.pointerId) { var was = on; end(); if (was) done(); } }
    function end() {
      clearTimeout(hold); clearInterval(tick);
      if (on) { li.style.transform = ''; li.classList.remove('up'); box.classList.remove('sorting'); document.body.classList.remove('dragging'); }
      on = false;
      document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', cancel, true);
    }
    document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', cancel, true);
  }
  /* Claude 로 일정 넣기 (2026-12-22 선생님 요청) : 드라이브의 「우리 반 일정함」 시트에 적힌 줄을 일정으로 옮긴다 */
  var inboxAt = 0;
  /** 앱을 열 때 · 다시 볼 때 (1분에 한 번까지) : 새 줄이 있으면 달력에 */
  function inboxPull(btn) {
    if (!me || !me.inbox || document.visibilityState === 'hidden') return Promise.resolve();
    if (!btn && Date.now() - inboxAt < 60000) return Promise.resolve();
    inboxAt = Date.now();
    var p = UB.api('t.inboxPull');
    return (btn ? UB.busy(btn, p) : p).then(function (r) {
      if (r.n) { UB.stale('calendar', 't.home', 'home', TODO_KEY); if (!document.querySelector('.modal') && !UB.dirty()) soft(); }
      if (r.n) UB.toast('Claude 로 넣은 일정 ' + r.n + '개가 교무수첩에 들어왔습니다' + (r.ask ? ' · ' + r.ask + '개는 날짜 · 시각을 확인해 주세요' : ''));
      if (r.more) { inboxAt = 0; return inboxPull(); }   // 많이 적혀 있으면 이어서
      if (!r.n && btn) UB.toast('새로 적힌 일정이 없습니다');
    }, function (e) { if (btn || !e.login) UB.toast(e.message || '일정함을 읽지 못했습니다', true); });
  }
  function inboxWord(x) {
    return '구글 시트 「' + x.name + '」(' + x.url + ')은 내 학급 앱의 일정함이야.\n'
      + '내가 일정을 넣어 달라고 하면 이 시트의 [' + x.tab + '] 탭 맨 아래에 한 줄을 더해 줘.\n'
      + '칸 차례 : 날짜(2026-12-23처럼) | 시각(15:00처럼, 없으면 비움) | 제목(60자까지) | 자세히(없으면 비움) | 끝나는 날(여러 날일 때만) | 처리(늘 비움)\n'
      + '- 내가 말한 일정은 무조건 이 시트에 적어. 여기에 적으면 내 앱의 교무수첩에 들어가. 구글 캘린더 · 노션 · 미리 알림 같은 다른 곳에는 넣지 마.\n'
      + '- "내일", "다음 주 금요일" 같은 말은 한국 시간 오늘을 기준으로 날짜로 바꿔. 날짜를 알 수 없으면 날짜 칸을 비우고 적어도 돼 (교무수첩의 [날짜 없음]에 들어가).\n'
      + '- 이 시트에만 적고, 다른 시트(「우리 반 데이터」 등 학생 자료)는 열지 마. 이미 있는 줄은 고치거나 지우지 마.\n'
      + '- 학생 이름 · 연락처 · 상담 내용은 적지 말고, 필요하면 번호로 적어.\n'
      + '- 적은 뒤에는 넣은 날짜 · 시각 · 제목을 짧게 알려 줘.';
  }
  function inboxCard() {
    var body = h('div', UB.wait());
    var draw = function (x) {
      body.textContent = '';
      var sw = h('button.switch' + (x.on ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(x.on), 'aria-label': '클로드로 일정 넣기', onclick: function () {
        UB.busy(sw, UB.api('t.inboxSet', { on: !x.on })).then(function (r) {
          me.inbox = r.on; UB.save('me', { me: me }); draw(r);
          UB.toast(r.on ? (x.made ? '다시 켰습니다' : '드라이브에 「' + r.name + '」 시트를 만들었습니다') : '껐습니다. 이제 일정함을 읽지 않습니다');
        }).catch(UB.oops);
      } }, h('span.knob'));
      body.appendChild(h('div.row.frow2', h('div.t', h('b', x.on ? '켜짐' : '꺼짐'), h('span.small', x.on ? 'Claude 가 일정함에 적으면, 앱을 열 때(늦어도 15분 안에) 교무수첩에 들어옵니다.' : '켜면 선생님 드라이브에 「' + x.name + '」 시트를 하나 만듭니다.')), sw));
      if (!x.on) return;
      var word = inboxWord(x);
      var ta = h('textarea', { rows: 9, readOnly: true, 'aria-label': 'Claude에게 줄 설명' }); ta.value = word;
      var pull = h('button.btn.small.gray', { type: 'button', onclick: function () { inboxPull(pull); } }, '지금 가져오기');
      body.appendChild(h('ol.steps', h('li', 'Claude 의 [설정 → 커넥터]에서 구글 시트가 이어져 있는지 봅니다.'), h('li', '아래 설명을 복사해 Claude 의 프로젝트 지침(또는 개인 맞춤 지침)에 붙여 넣습니다. 한 번만 하면 됩니다.'),
        h('li', '그다음부터 Claude 에게 "내일 3시 학부모 상담 넣어 줘"처럼 말하면 됩니다.')));
      body.appendChild(ta);
      body.appendChild(h('div.btns', h('button.btn.small', { type: 'button', onclick: function () {
        (navigator.clipboard ? navigator.clipboard.writeText(word) : Promise.reject()).then(function () { UB.toast('복사했습니다. Claude 에 붙여 넣으세요'); }, function () { ta.focus(); ta.select(); UB.toast('글을 골라 두었습니다. 직접 복사해 주세요'); });
      } }, '설명 복사'), h('a.btn.small.gray', { href: x.url, target: '_blank', rel: 'noopener' }, '일정함 열기'), pull));
    };
    var c = card('클로드로 일정 넣기', null, h('p.small', 'Claude 대화창에 말로 쓴 일정을 늘 교무수첩에 넣습니다 (나만 보기 · 홈과 교무수첩 달력에도 보임). 날짜를 알아볼 수 없는 것도 버리지 않고 교무수첩의 [날짜 없음]에 넣습니다. 학생 · 학부모에게는 보이지 않습니다.'), body);
    c.id = 'claude';
    UB.api('t.inbox').then(draw, function (e) { body.textContent = ''; body.appendChild(h('p.small', e.message || '불러오지 못했습니다')); });
    return c;
  }
  var ACAD = [['materials', '수업 자료실', '올려 둔 수업 자료 내려받기'], ['assignments', '과제물 제출', '과제 올리기 · 학생 제출 · 제출 확인'],
    ['scores', '성적', '시험 · 수행평가 점수와 학생 성적표'], ['records', '생활기록부', '세부능력 및 특기사항 적기 · 학생 보기']];
  function featCard() {
    var off = (me.off || []).slice();
    var rows = FEATS.map(function (f) {
      var on = off.indexOf(f[0]) < 0;
      var sw = h('button.switch' + (on ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': f[1], onclick: function () {
        var now = off.indexOf(f[0]) < 0;
        if (now) off.push(f[0]); else off.splice(off.indexOf(f[0]), 1);
        var names = FEATS.filter(function (x) { return off.indexOf(x[0]) >= 0; }).map(function (x) { return x[1]; });
        var v = { '숨긴 기능': names.join(', ') };
        if (f[0] === 'chat' && now === false) v['연락 받기'] = '켬';   // 다시 켜면 예전 설정(연락 받기)도 켠다
        if (f[0] === 'meal' && now === false) v['급식 보이기'] = '켬';
        saveLook(v, sw, function () { UB.toast(f[1] + (now ? ' 기능을 숨겼습니다 (학생 · 학부모 화면에서도)' : ' 기능을 다시 켰습니다')); });
      } }, h('span.knob'));
      return h('li', h('div.row.frow2', h('div.t', h('b', f[1]), h('span.small', f[2])), sw));
    });
    /* 학업 관리 안의 기능 (12-22 선생님 요청) : 끄면 학업 관리의 선생님 · 학생 화면에서 그 칸이 없어진다 */
    var acad = null;
    if (featOn('subj') && me.school) {
      acad = h('div', h('h3.olh', '학업 관리 안의 기능'), h('p.small', '끄면 학업 관리의 선생님 · 학생 화면에서 그 칸이 사라집니다. 올려 둔 자료와 점수는 그대로 있고, 다시 켜면 나옵니다.'), h('ul.list', ACAD.map(function (f) {
        var isOn = function () { return (me.acadOff || []).indexOf(f[0]) < 0; };
        var sw = h('button.switch' + (isOn() ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(isOn()), 'aria-label': f[1], onclick: function () {
          var next = (me.acadOff || []).filter(function (k) { return k !== f[0]; });
          if (isOn()) next.push(f[0]);
          UB.busy(sw, UB.api('t.acadFeats', { off: next })).then(function (x) {
            me.acadOff = x.off;
            UB.save('me', { me: me });
            UB.stale('me');
            dropFrames();   // 띄워 둔 학업 관리는 다음에 열 때 새로
            again(settings);
            UB.toast(f[1] + (isOn() ? ' 기능을 다시 켰습니다' : ' 기능을 껐습니다 (학생 화면에서도)'));
          }).catch(UB.oops);
        } }, h('span.knob'));
        return h('li', h('div.row.frow2', h('div.t', h('b', f[1]), h('span.small', f[2])), sw));
      })));
      acad.id = 'acadfeat';
    }
    var c = card('기능 켜고 끄기', null, h('p.small', '끄면 선생님 메뉴 · 홈과 학생 · 학부모 화면에서 모두 사라집니다 (없는 기능처럼). 쓰던 자료는 지우지 않고, 다시 켜면 그대로 나옵니다. 공지 · 가정통신문은 늘 있습니다.'), h('ul.list', rows), acad);
    c.id = 'feat';
    return c;
  }
  var SORT_WORD = UB.coarse ? '왼쪽 손잡이를 잡고 위아래로 끌면 차례가 바뀝니다.' : '줄을 잡고 위아래로 끌면 차례가 바뀝니다.';
  /* 홈 꾸미기 (2026-12-22 선생님 요청) : 진짜 홈을 줄여서 보여 주는 미리보기에서 끌어서 자리를 바꾸고, 오른쪽 · 아래 손잡이로 크기를 바꾼다.
   *  [홈 저장]을 눌러야 홈이 바뀐다. 크기는 PC 와 아이패드(가로)를 따로 정할 수 있다. 휴대폰은 늘 한 줄. */
  function homeLookCard() {
    var here = homeDev(), listOf = function (dev) {
      var order = homeOrder(dev);
      return order.map(function (k) { return [homeName(k), true]; })
        .concat(HOME_CARDS.filter(function (x) { return homeCardsOn(x[0]) && order.indexOf(x[0]) < 0; }).map(function (x) { return [x[1], false]; }));
    };
    /* 아이패드는 칸과 차례를 따로 정한다 (2026-12-24). 아이패드 쪽을 손대기 전까지는 PC 를 따라간다 (교과 업무만 맨 앞) */
    var lists = { pc: listOf('pc'), mid: listOf('mid'), one: listOf('one') }, padOwn = !!me.homePad, phoneOwn = !!me.homePhone, items;
    var so = soonOpt();
    /** 저장할 글 : 뺀 칸은 앞에 '-' (다음에 새 칸이 생겨도 뺀 것이 되살아나지 않게) */
    var listText = function (l) { return l.map(function (x) { return (x[1] ? '' : '-') + x[0]; }).join(', '); };
    var picked = quickOrder(), able = quickOrder(QUICKS.map(function (q) { return q[0]; }));
    var quicks = picked.map(function (q) { return [q[0], true]; }).concat(able.filter(function (q) { return picked.indexOf(q) < 0; }).map(function (q) { return [q[0], false]; }));
    var z = homeSizes(), view = { dev: here === 'mid' || here === 'two' ? 'mid' : here }, can = here !== 'one';
    items = lists[view.dev];
    var names = function (l) { return l.filter(function (x) { return x[1]; }).map(function (x) { return x[0]; }); };
    var idOf = homeId;
    var sel = null, bento = null, scale = 1;

    var save = h('button.btn', { type: 'button', disabled: true, onclick: function () {
      if (!names(lists.pc).length || !names(lists.mid).length || !names(lists.one).length) return UB.toast('칸을 하나는 남겨 주세요', true);
      saveLook({ '홈 칸': listText(lists.pc), '홈 칸 아이패드': padOwn ? listText(lists.mid) : '', '홈 칸 휴대폰': phoneOwn ? listText(lists.one) : '', '홈 크기': sizeText(z), '빠른 실행': names(quicks).join(', '), '다가오는 일정': so.n + '개, 휴일 ' + (so.off ? '빼기' : '넣기') }, save, function () { UB.toast('홈을 바꿨습니다'); });
    } }, '홈 저장');
    var reset = h('button.btn.gray', { type: 'button', onclick: function () { saveLook({ '홈 칸': '', '홈 칸 아이패드': '', '홈 칸 휴대폰': '', '홈 크기': '', '빠른 실행': '', '다가오는 일정': '' }, reset, function () { UB.toast('홈을 처음대로 되돌렸습니다'); }); } }, '처음대로');
    var changed = function () { save.disabled = false; main.dataset.dirty = '1'; };
    /** 칸 · 차례를 바꿨다 */
    var moved = function () {
      if (items === lists.mid) padOwn = true;
      else if (items === lists.one) phoneOwn = true;
      else if (!padOwn) { var on = padFirst(names(lists.pc)); lists.mid = on.map(function (n) { return [n, true]; }).concat(lists.pc.filter(function (x) { return !x[1]; }).map(function (x) { return [x[0], false]; })); }
      changed();
    };

    var bar = h('div.pvbar', { role: 'group', 'aria-label': '고른 칸 크기' });
    var sheet = h('div.pvsheet'), wrap = h('div.pvwrap', sheet), listBox = h('div'), quickBox = h('div');
    var spanOf = function (id) { var ids = shownIds(); return homeSpans(ids, z, view.dev)[ids.indexOf(id)]; };
    var shownIds = function () { return names(items).map(idOf); };
    /** 크기 바꾸기. 아이패드 크기를 처음 바꿀 때는 지금 보이는 모양을 그대로 적어 두고 시작한다 */
    var setSize = function (id, w, tall) {
      var o = z[view.dev];
      if (view.dev === 'mid' && !Object.keys(o).length) { var ids = shownIds(); homeSpans(ids, z, 'mid').forEach(function (x, i) { o[ids[i]] = { w: x.w, h: x.h }; }); }
      if (id === 'today' && !o.soon) { var sw = shownIds().indexOf('soon') >= 0 ? spanOf('soon') : { w: 4, h: 0 }; o.soon = { w: sw.w, h: sw.h }; }   // 다가오는 일정 크기도 함께 적어 둔다 (homeSizes 의 예전 크기 풀이와 헷갈리지 않게)
      o[id] = { w: between(w, view.dev === 'pc' ? 3 : 4, 12), h: tall ? between(tall, 160, 1600) : 0 };
      changed(); fitAll(); drawBar();
    };
    var drawBar = function () {
      bar.textContent = '';
      if (!can) { bar.appendChild(h('p.small', '휴대폰 홈의 차례만 바뀝니다 (PC · 아이패드는 그대로). 휴대폰에서는 모두 한 줄로 보입니다.')); return; }
      var x = sel && shownIds().indexOf(sel) >= 0 ? spanOf(sel) : null;
      if (!x) { bar.appendChild(h('p.small', UB.coarse ? '칸을 꾹 눌러 끌면 자리가 바뀌고, 오른쪽 · 아래 보라색 손잡이를 끌면 크기가 바뀝니다. 칸을 누르면 단추로도 바꿀 수 있습니다.' : '칸을 끌면 자리가 바뀌고, 오른쪽 · 아래 보라색 손잡이를 끌면 크기가 바뀝니다. 칸을 누르면 단추로도 바꿀 수 있습니다.')); return; }
      var card = bento.querySelector('[data-hc="' + sel + '"]'), tall = x.h || card.offsetHeight;
      var b = function (text, label, fn, off) { return h('button.btn.small.gray', { type: 'button', 'aria-label': homeName(sel) + ' ' + label, disabled: !!off, onclick: fn }, text); };
      [h('b.pvsel', homeName(sel)),
        h('span.pvg', h('span.small', '너비'), b('−', '너비 줄이기', function () { setSize(sel, x.w - 1, x.h); }, x.w <= (view.dev === 'pc' ? 3 : 4)), h('span.pvn', x.w + '/12'), b('+', '너비 늘리기', function () { setSize(sel, x.w + 1, x.h); }, x.w >= 12)),
        h('span.pvg', h('span.small', '높이'), b('−', '높이 줄이기', function () { setSize(sel, x.w, Math.round((tall - 40) / 20) * 20); }, x.h === 160), h('span.pvn', x.h || '자동'), b('+', '높이 늘리기', function () { setSize(sel, x.w, Math.round((tall + 40) / 20) * 20); }), x.h ? b('자동', '높이 내용만큼', function () { setSize(sel, x.w, 0); }) : null),
        b('홈에서 빼기', '홈에서 빼기', function () { items.forEach(function (it) { if (it[0] === homeName(sel)) it[1] = false; }); sel = null; moved(); drawList(); drawView(); })].forEach(function (e) { bar.appendChild(e); });
    };
    var pick = function (id) {
      sel = id;
      Array.prototype.forEach.call(bento.children, function (c) { c.classList.toggle('pvon', c.dataset.hc === sel); });
      drawBar();
    };
    /** 줄인 만큼 자리도 줄인다 */
    var fitAll = function () {
      if (!bento) return;
      var room = wrap.clientWidth, main0 = innerWidth - (wide.matches ? $('side').offsetWidth : 0) - 2 * (parseFloat(getComputedStyle(main).paddingLeft) || 0);
      var full = !can ? innerWidth - 32 : view.dev === homeDev() ? main0 : view.dev === 'pc' ? 1400 : 868;
      scale = Math.min(can ? 1 : 0.6, room / full);
      sheet.style.width = full + 'px';
      sheet.style.transform = 'scale(' + scale + ')';
      sheet.style.marginLeft = Math.max(0, (room - full * scale) / 2) + 'px';
      sheet.style.setProperty('--inv', String(1 / scale));
      if (bento.fit) bento.fit(); else tall();
    };
    var tall = function () { wrap.style.height = Math.ceil(sheet.offsetHeight * scale) + 'px'; };
    view.after = tall;
    var drawView = function () {
      var sv = UB.saved('t.home');
      sheet.textContent = '';
      bento = h('div.bento.pv');
      if (!sv) { sheet.appendChild(UB.wait()); return; }
      var P = { cal: h('div'), memo: null, ym: UB.today().slice(0, 7) };
      hmDay = UB.today();
      var qs = names(quicks), build = homeBuild(sv.data, P, able.filter(function (q) { return qs.indexOf(q[0]) >= 0; }).sort(function (a, b) { return qs.indexOf(a[0]) - qs.indexOf(b[0]); }), so);
      shownIds().forEach(function (id) {
        var c = build[id]();
        c.dataset.hc = id;
        Array.prototype.forEach.call(c.children, function (x) { x.inert = true; });
        var ov = h('div.pvov', { role: 'button', tabindex: '0', 'aria-label': homeName(id) + ' 칸 고르기', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(id); } } },
          h('span.pvname', homeName(id)), can ? [h('span.pvh.r', { title: '끌어서 너비 바꾸기' }), h('span.pvh.b', { title: '끌어서 높이 바꾸기' }), h('span.pvh.c', { title: '끌어서 크기 바꾸기' })] : null);
        ov.addEventListener('pointerdown', function (e) {
          var g = e.target.closest('.pvh');
          if (g) resize(e, c, g); else grab(e, c);
        });
        c.appendChild(ov);
        c.classList.toggle('pvon', id === sel);
        bento.appendChild(c);
      });
      sheet.appendChild(bento);
      homeCal(P);
      if (!can) view.dev = 'one';
      pack(bento, z, view);
      fitAll();
    };
    /** 손잡이를 끌어 크기 바꾸기 */
    var resize = function (ev, c, g) {
      if (ev.button || ev.isPrimary === false) return;
      ev.preventDefault();
      var id = c.dataset.hc, was = spanOf(id), x0 = ev.clientX, y0 = ev.clientY, h0 = c.offsetHeight, unit = (bento.offsetWidth + 16) / 12 * scale;
      var hor = !g.classList.contains('b'), ver = !g.classList.contains('r'), last = '';
      pick(id);
      document.body.classList.add('sizing');
      var move = function (e) {
        if (e.pointerId !== ev.pointerId) return;
        var w = hor ? between(was.w + Math.round((e.clientX - x0) / unit), view.dev === 'pc' ? 3 : 4, 12) : was.w, dy = (e.clientY - y0) / scale;
        var tall = !ver || (!was.h && Math.abs(dy) < 12) ? was.h : between(Math.round((h0 + dy) / 20) * 20, 160, 1600);
        if (w + 'x' + tall === last) return;
        last = w + 'x' + tall;
        setSize(id, w, tall);
      };
      var end = function (e) {
        if (e.pointerId !== ev.pointerId) return;
        document.body.classList.remove('sizing');
        document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', end, true); document.removeEventListener('pointercancel', end, true);
      };
      document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
    };
    /** 칸을 끌어 자리 바꾸기 (마우스는 바로, 손가락 · 펜슬은 꾹 눌러서). 끌지 않고 누르면 고르기 */
    var grab = function (ev, c) {
      if (ev.button || ev.isPrimary === false) return;
      var mouse = ev.pointerType === 'mouse', on = false, x0 = ev.clientX, y0 = ev.clientY, x = x0, y = y0, last = null, tag = null, tick = null, gave = false;
      var hold = mouse ? null : setTimeout(function () { lift(); }, 300);
      var at = function () { var l = document.elementsFromPoint(x, y); for (var i = 0; i < l.length; i++) { var k = l[i].closest && l[i].closest('.pv > .card'); if (k) return k; } return null; };
      var lift = function () {
        on = true;
        c.classList.add('pvup');
        document.body.classList.add('dragging');
        tag = h('div.dragtag' + (mouse ? '' : '.up'), homeName(c.dataset.hc));
        document.body.appendChild(tag);
        if (!mouse && navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* 없어도 된다 */ }
        tick = setInterval(function () { if (y < 110) window.scrollBy(0, -10); else if (y > innerHeight - 60) window.scrollBy(0, 10); else return; place(); }, 16);
        place();
      };
      var place = function () {
        tag.style.left = x + 'px'; tag.style.top = y + 'px';
        var t = at();
        if (!t || t === c) { last = null; return; }
        if (t === last) return;
        bento.insertBefore(c, c.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? t.nextSibling : t);
        fitAll();
        last = at();   // 자리가 바뀐 뒤 손 밑에 있는 칸 : 벗어날 때까지 다시 바꾸지 않는다
        if (last === c) last = null;
      };
      var move = function (e) {
        if (e.pointerId !== ev.pointerId) return;
        x = e.clientX; y = e.clientY;
        if (!on) {
          if (Math.abs(x - x0) + Math.abs(y - y0) < 6) return;
          if (!mouse) { gave = true; return end(); }   // 손가락이 먼저 움직이면 화면 밀기
          lift();
        }
        place();
      };
      var end = function () {
        clearTimeout(hold); clearInterval(tick);
        if (tag) tag.remove();
        c.classList.remove('pvup');
        document.body.classList.remove('dragging');
        document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', stop, true);
      };
      var up = function (e) { if (e.pointerId === ev.pointerId) stop(e, true); };
      var stop = function (e, tap) {
        if (e.pointerId !== ev.pointerId) return;
        var was = on;
        end(); on = false;
        if (!was) { if (tap === true && !gave) pick(c.dataset.hc); return; }
        eatClick();
        var now = Array.prototype.map.call(bento.children, function (k) { return homeName(k.dataset.hc); });
        var before = names(items).join();
        items.splice.apply(items, [0, items.length].concat(now.map(function (n) { return items.filter(function (it) { return it[0] === n; })[0]; }), items.filter(function (it) { return !it[1]; })));
        if (now.join() !== before) moved();
        drawList(); pick(c.dataset.hc);
      };
      document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', stop, true);
    };
    wrap.addEventListener('touchmove', function (e) { if (document.body.classList.contains('dragging')) e.preventDefault(); }, { passive: false });
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    var drawList = function () {
      listBox.textContent = '';
      listBox.appendChild(orderList(items, function () { moved(); drawView(); drawBar(); showQuick(); }));
      showQuick();
    };
    var showQuick = function () { quickBox.hidden = names(items).indexOf('빠른 실행') < 0; soonBox.hidden = names(items).indexOf('다가오는 일정') < 0; };
    /* 다가오는 일정 : 몇 개 보일지 · 휴일 빼기 (2026-12-24 선생님 요청) */
    var soonBox = h('div#soonset', h('h3.olh', '다가오는 일정'));
    var nums = [3, 5, 7, 10, 15, 20];
    if (nums.indexOf(so.n) < 0) nums = nums.concat(so.n).sort(function (a, b) { return a - b; });
    var numBox = h('div.calmode', { role: 'group', 'aria-label': '보일 개수' }, nums.map(function (n) {
      var b = h('button' + (n === so.n ? '.on' : ''), { type: 'button', 'aria-pressed': String(n === so.n), onclick: function () {
        so.n = n;
        Array.prototype.forEach.call(numBox.children, function (y) { y.classList.toggle('on', y === b); y.setAttribute('aria-pressed', String(y === b)); });
        changed(); drawView(); drawBar();
      } }, n + '개');
      return b;
    }));
    var offSw = h('button.switch' + (so.off ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(so.off), 'aria-label': '휴일 빼기', onclick: function () {
      so.off = !so.off;
      offSw.classList.toggle('on', so.off); offSw.setAttribute('aria-checked', String(so.off));
      changed(); drawView(); drawBar();
    } }, h('span.knob'));
    soonBox.appendChild(h('ul.list', h('li', h('div.row.frow2.soonn', h('div.t', h('b', '보일 개수')), numBox)),
      h('li', h('div.row.frow2', h('div.t', h('b', '휴일 빼기'), h('span.small', '켜면 성탄절 · 신정 같은 쉬는 날은 목록에 안 나옵니다 (달력에는 날짜 옆에 나옵니다)')), offSw))));
    quickBox.appendChild(h('h3.olh', '빠른 실행에 넣을 것'));
    quickBox.appendChild(orderList(quicks, function () { changed(); drawView(); }));

    var devs = can ? h('div.calmode', { role: 'group', 'aria-label': '미리보기 화면' }, [['pc', 'PC'], ['mid', '아이패드']].map(function (d) {
      var b = h('button' + (view.dev === d[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(view.dev === d[0]), onclick: function () {
        view.dev = d[0];
        items = lists[view.dev]; sel = null;
        Array.prototype.forEach.call(devs.children, function (y) { y.classList.toggle('on', y === b); y.setAttribute('aria-pressed', String(y === b)); });
        drawList(); drawView(); drawBar();
      } }, d[1]);
      return b;
    })) : null;
    var c = card('홈 꾸미기', h('div.pvact', reset, save), h('div', h('div.pvtop', devs, bar), wrap),
      h('div.lookcols', h('div', h('h3.olh', '홈에 보일 칸'), h('p.small', '네모를 끄면 홈에서 빠지고, ' + SORT_WORD + (can ? ' 칸과 차례는 위에서 고른 화면(PC · 아이패드)마다 따로 정합니다.' : '')), listBox), h('div', soonBox, quickBox, tipSwitches())));
    c.id = 'home';
    drawList();
    drawBar();
    setTimeout(function () { if (main.contains(c)) { drawView(); drawBar(); } }, 0);   // 화면에 붙은 뒤에 (너비를 재야 한다)
    var need = [['t.home'], ['calendar', monthBody(UB.today().slice(0, 7))], ['t.list', { tab: 'todos' }], ['t.list', { tab: 'notes' }]];
    if (need.some(function (x) { return !UB.saved(UB.keyOf(x[0], x[1])); })) UB.getMany(need, function () { if (main.contains(c)) drawView(); }).catch(function () {});
    return c;
  }
  /** 홈 안내 다시 보이기 / 숨기기 */
  function tipSwitches() {
    return h('div.tipsw', h('h3.olh', '홈 안내'), h('p.small', '홈에서 닫은 안내를 다시 보이게 할 수 있습니다. 누르면 바로 바뀝니다.'), h('ul.list', TIPS.map(function (t) {
      var sw = h('button.switch' + (tipOn(t[0]) ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(tipOn(t[0])), 'aria-label': t[1], onclick: function () {
        var on = !tipOn(t[0]);
        sw.classList.toggle('on', on);
        sw.setAttribute('aria-checked', String(on));
        tipSet(t[0], on);
      } }, h('span.knob'));
      return h('li', h('div.row.frow2', h('div.t', h('b', t[1]), h('span.small', t[2])), sw));
    })));
  }
  function menuLookCard() {
    var pick = me.menuItems ? menuPick(me.menuItems) : null;
    var groups = MENU.filter(function (g) { return g[0] && g[0] !== '시스템'; }).map(function (g) {
      var all = g[1].filter(function (m) { return hrefOn(m[0]); });
      var shown = menuGroups(pick).filter(function (x) { return x[0] === g[0]; })[0];
      var vis = shown ? shown[1] : [];
      return [g[0], vis.map(function (m) { return [m[2], true]; }).concat(all.filter(function (m) { return vis.indexOf(m) < 0; }).map(function (m) { return [m[2], false]; }))];
    }).filter(function (g) { return g[1].length; });
    var save = h('button.btn', { type: 'button', disabled: true }, '메뉴 저장');
    var on = function () { save.disabled = false; };
    var lists = groups.map(function (g) { return h('div', h('h3.olh', g[0]), orderList(g[1], on)); });
    save.onclick = function () {
      var names = [];
      groups.forEach(function (g) { g[1].forEach(function (x) { if (x[1]) names.push(x[0]); else if (MENU_NEW.indexOf(x[0]) >= 0) names.push('-' + x[0]); }); });
      saveLook({ '메뉴 칸': names.join(', ') }, save, function () { UB.toast('옆 메뉴를 바꿨습니다'); });
    };
    var reset = h('button.btn.gray', { type: 'button', onclick: function () { saveLook({ '메뉴 칸': '' }, reset, function () { UB.toast('옆 메뉴를 처음대로 되돌렸습니다'); }); } }, '처음대로');
    var c = card('옆 메뉴 꾸미기', null, h('p.small', '네모를 끄면 옆 메뉴(휴대폰은 [메뉴])에서 빠지고, ' + SORT_WORD + ' 홈 · 설정은 늘 있습니다. 옆 메뉴의 묶음 제목(담임 업무 · 교과 업무 …)을 누르면 그 묶음을 접고 펼 수 있습니다. 휴대폰 아래 메뉴는 대화 · 출결 · 교무수첩(숨기면 옆 메뉴 차례대로)입니다.'),
      h('div', lists), h('div.btns', save, reset));
    c.id = 'menu';
    return c;
  }
  /* 설정 (2026-12-22 선생님 요청) : 설정을 열면 그 안에 또 옆 메뉴가 나오고, 고르면 옆에 그것만 보인다. 휴대폰은 목록 → 고른 것 */
  var SET_MENU = [
    ['기능', [['feat', 'task', '기능 켜고 끄기'], ['claude', 'cal', '클로드로 일정 넣기'], ['alert', 'bell', '알림과 예약']]],
    ['화면', [['home', 'home', '홈 꾸미기'], ['menu', 'side', '옆 메뉴 꾸미기'], ['look', 'sun', '화면 밝기']]],
    ['학급', [['class', 'class', '학급 정보'], ['neis', 'meal', '나이스 연결 · 인증키'], ['link', 'qr', '학생 앱 주소 · QR코드'], ['year', 'past', '새 학기 · 새 학년'], ['priv', 'info', '개인정보 처리방침']]],
    ['내 기기 · 계정', [['device', 'phone', '이 기기 알림'], ['me', 'lock', '비밀번호 · 로그아웃']]],
  ];
  function setSub() {
    var k = location.hash.split('/')[1] || '';
    return SET_MENU.some(function (g) { return g[1].some(function (x) { return x[0] === k; }); }) ? k : '';
  }
  function settings() {
    var k = setSub() || (phone.matches ? '' : 'feat');
    var draw = function (r) {
      var nav = h('nav.setnav', { 'aria-label': '설정 메뉴' }, SET_MENU.map(function (g) {
        return h('div', h('div.sgrp', g[0]), g[1].map(function (x) { return h('a' + (x[0] === k ? '.on' : ''), { href: '#settings/' + x[0], 'aria-current': x[0] === k ? 'page' : null }, UB.icon(x[1]), h('span', x[2]), UB.icon('right')); }));
      }));
      if (phone.matches) {
        if (k) page(h('a.setback', { href: '#settings' }, UB.icon('left'), '설정'), SET_DRAW[k](r));
        else page(h('div.card.setcard', nav));
        return;
      }
      page(h('div.setwrap', h('div.card.setcard', nav), h('div.setpane', SET_DRAW[k](r))));
    };
    if (k === 'year') show('t.year', null, draw);
    else if (/^(alert|class|neis|priv)$/.test(k)) show('t.settings', null, draw); else draw(null);
  }
  /** 켬 / 끔 하나 : 누르면 바로 바뀌고 저장된다 */
  function setSwitch(key, title, note, r, onWord, offWord) {
    var s = r.list.filter(function (x) { return x.key === key; })[0];
    if (!s) return null;
    var on = s.value === (onWord || '켬') || (!onWord && s.value !== '끔');
    var sw = h('button.switch' + (on ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': title, onclick: function () {
      var v = {}; v[key] = on ? offWord || '끔' : onWord || '켬';
      saveLook(v, sw, function () { UB.toast(title + (on ? ' : 껐습니다' : ' : 켰습니다')); });
    } }, h('span.knob'));
    return h('li', h('div.row.frow2', h('div.t', h('b', title), h('span.small', note)), sw));
  }
  /** 글로 적는 설정 : 이 칸들만 저장한다. rows = [[항목, 이름표, 도움말, 칸 모양]] */
  function setForm(r, rows, done) {
    var inputs = {};
    var save = h('button.btn', { type: 'submit' }, '저장');
    var val = function (k) { var s = r.list.filter(function (x) { return x.key === k; })[0]; return (s && s.value) || ''; };
    return h('form', { onsubmit: function (e) {
      e.preventDefault();
      var v = {};
      Object.keys(inputs).forEach(function (k) { v[k] = inputs[k].value.trim(); });
      UB.busy(save, UB.api('t.settingsSave', { values: v })).then(function (x) {
        if (x.me) me = Object.assign(me || {}, x.me);
        UB.toast('저장했습니다');
        UB.forgetSaved(); UB.save('me', { me: me });
        showName();
        prefetchAll().then(function () { if (done && setSub() && location.hash.indexOf('#settings') === 0) done(); });
      }).catch(UB.oops);
    } }, h('div.setform', rows.map(function (x) {
      inputs[x[0]] = h('input', Object.assign({ type: 'text', value: val(x[0]), autocomplete: 'off', 'aria-label': x[1] }, x[3] || {}));
      return h('div', h('label.f', x[1]), inputs[x[0]], x[2] ? h('div.small', x[2]) : null);
    })), h('div.btns', save));
  }
  /** 위 줄의 이름 : 휴대폰은 지금 보는 화면 이름 (아래 메뉴에 없는 화면도 어디인지 알게) */
  function topName() {
    var top = (location.hash || '#home').split('/'), k = top[0] === '#subj' ? top.slice(0, 2).join('/') : { '#push': '#n', '#collect': '#n', '#one': '#students' }[top[0]] || top[0], name = '';
    MENU.forEach(function (g) { g[1].forEach(function (m) { if (m[0] === k && k !== '#home') name = m[2]; }); });
    $('appname').textContent = phone.matches && name ? name : (me.app || '우리 반') + ' · 선생님';
  }
  if (phone.addEventListener) phone.addEventListener('change', function () { if (me) topName(); });
  function showName() {
    topName();
    $('who').textContent = me.cls && (me.app || '').indexOf(me.cls) < 0 ? me.cls : '';
  }
  /** 학생 · 학부모 앱 주소 (선생님 화면 주소의 바로 위) */
  function studentUrl() { return new URL('../', location.href.split(/[?#]/)[0]).href; }
  /** QR코드를 그린 그림판 (둘레 흰 여백 4칸). title · foot 이 있으면 위 · 아래에 글도 (저장해서 인쇄할 때) */
  function qrCanvas(text, px, title, foot) {
    var q;
    try { q = qrcode(0, 'M'); q.addData(text); q.make(); } catch (e) { return null; }
    var n = q.getModuleCount(), cell = Math.floor(px / (n + 8)), side = cell * (n + 8), top = title ? 90 : 0, bot = foot ? 70 : 0;
    var c = h('canvas'); c.width = side; c.height = side + top + bot;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#292535';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * cell, top + (y + 4) * cell, cell, cell);
    g.textAlign = 'center';
    if (title) { g.font = '700 44px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif'; g.fillText(title, side / 2, 70, side - 40); }
    if (foot) { g.font = '500 26px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif'; g.fillText(foot, side / 2, top + side + 22, side - 40); }
    return c;
  }
  function linkCard() {
    var url = studentUrl(), short = url.replace(/^https:\/\//, '');
    var qr = qrCanvas(url, 520);
    if (qr) { qr.setAttribute('role', 'img'); qr.setAttribute('aria-label', '학생 앱 주소 QR코드'); }
    var copy = h('button.btn.small.gray', { type: 'button', onclick: function () {
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { UB.toast('주소를 복사했습니다'); }, function () { UB.toast('복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요', true); });
    } }, '주소 복사');
    var c = card('학생 앱 주소 · QR코드', null, h('p.small', '학생이 쓰는 주소입니다. 학번과 비밀번호로 들어갑니다. 주소를 누르면 새 창에서 열립니다.'),
      h('a.applink', { href: url, target: '_blank', rel: 'noopener' }, UB.icon('open'), h('span', url)),
      h('div.btns', copy),
      qr ? h('div.qrbig', qr) : h('p.err', 'QR코드를 만들지 못했습니다. 인터넷 연결을 확인하고 이 화면을 새로 고쳐 주세요.'),
      qr ? h('div.btns.center', h('button.btn', { type: 'button', onclick: function () {
        var big = qrCanvas(url, 1200);
        modal((me.app || '우리 반') + ' 앱', h('div.qrfull', big, h('p', h('b', short)), h('p.small', '휴대폰 카메라로 찍으면 바로 열립니다. 학생은 학번과 비밀번호(처음 1234)로 들어갑니다.')));
      } }, '크게 보기 (교실 화면)'), h('button.btn.gray', { type: 'button', onclick: function () {
        qrCanvas(url, 900, (me.app || '우리 반') + ' 앱', short).toBlob(function (b) { saveBlob(b, '우리반_앱_QR코드.png'); });
      } }, UB.icon('download'), ' 그림으로 저장')) : null,
      h('div.why', h('h3', '학부모는 주소가 따로입니다'),
        h('p', '학부모는 학생마다 다른 링크로만 들어옵니다. ', h('a', { href: '#students' }, '학생 명단 · 계정'), '에서 [링크 복사]를 눌러 그 학부모께만 보내 주세요. 학번이나 이름으로는 들어올 수 없습니다.'),
        h('p.small', '학부모 앱 주소 : ', h('span.mono', url + 'p/'), ' (이 주소만으로는 들어올 수 없습니다)')));
    c.id = 'link';
    return c;
  }
  /* 개인정보 처리방침 (2026-12-29 학운위 점검표) : 빈칸 채우기 · 지난 학기 보관 기간 · 파기 기록 */
  var KEEP_WORD = [['학년 끝', '학년이 끝날 때까지'], ['1년', '학년이 끝나고 1년'], ['졸업까지', '졸업할 때까지']];
  function privSet(r) {
    var val = function (k) { return (r.list.filter(function (x) { return x.key === k; })[0] || {}).value || ''; };
    var need = [['개인정보 보호책임자', '보호책임자'], ['개인정보 담당자', '담당자'], ['처리방침 시행일', '시행일']].filter(function (x) { return !val(x[0]); });
    var url = new URL('../privacy/', location.href.split(/[?#]/)[0]).href;
    var keep = val('지난 학기 보관') || '1년';
    var seg = h('div.calmode', { role: 'group', 'aria-label': '지난 학기 보관 기간' }, KEEP_WORD.map(function (w) {
      var b = h('button' + (keep === w[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(keep === w[0]), onclick: function () {
        if (keep === w[0]) return;
        saveLook({ '지난 학기 보관': w[0] }, b, function () { UB.stale('t.year'); UB.toast('보관 기간 : ' + w[1]); });
      } }, w[1]);
      return b;
    }));
    var what = h('input', { type: 'text', maxLength: 60, placeholder: '예 : 학업 관리 · 2026학년도 3학년 과제와 점수', 'aria-label': '지운 것' });
    var add = h('button.btn.small', { type: 'submit' }, '적기');
    var logs = r.purges || [];
    var c = h('div', card('개인정보 처리방침', h('span.tag' + (need.length ? '.yel' : '.green'), need.length ? '빈칸 ' + need.length + '개' : '다 채움'),
      h('p', '학생 · 학부모 앱과 교과 앱의 로그인 화면에서 누구나 볼 수 있는 안내입니다. 학운위 필수기준이 이 안내를 근거로 봅니다.'),
      h('div.btns', h('a.btn.small.ghost', { href: url, target: '_blank', rel: 'noopener' }, '처리방침 보기')),
      setForm(r, [['개인정보 보호책임자', '개인정보 보호책임자', '학교 홈페이지의 처리방침에 있는 책임자를 그대로. 이름 대신 직위나 부서와 전화만 적어도 됩니다', { placeholder: '예 : 교감 · 031-000-0000' }],
        ['개인정보 담당자', '담당자 (요청을 받을 사람)', '개인 휴대폰 말고 교무실 전화를 적어 주세요', { placeholder: '예 : 과학과 교무실 · 031-000-0000' }],
        ['처리방침 시행일', '시행일', '학교의 확인을 받은 날. 비워 두면 맨 위에 [초안]이라고 보입니다', { type: 'date' }]], settings)),
    card('지난 학기 보관 기간', null, h('p', '우리 반 앱의 지난 학기 기록(출결 · 상담 · 대화 등)을 언제까지 둘지 정합니다. 처리방침에 그대로 보입니다.'), seg,
      h('p.small', '기간이 지나도 저절로 지우지 않습니다. ', h('a', { href: '#settings/year' }, '새 학기 · 새 학년'), '의 지난 학기 목록에 [기간 지남]이 보이면 그때 [지우기]를 누릅니다.')),
    card('파기 기록', null, h('p.small', '지난 학기를 지우면 저절로 적힙니다. 교과 앱의 시트나 종이를 지웠을 때는 여기에 적어 두세요. 학생 이름은 적지 않습니다.'),
      h('form.inline', { onsubmit: function (e) {
        e.preventDefault();
        if (!what.value.trim()) return UB.toast('무엇을 지웠는지 적어 주세요', true);
        UB.busy(add, UB.api('t.purgeAdd', { what: what.value })).then(function (x) {
          UB.cleared();
          UB.patchSaved('t.settings', function (d) { d.purges = x.purges; });
          UB.toast('적었습니다'); again(settings);
        }).catch(UB.oops);
      } }, what, add),
      logs.length ? h('ul.list', logs.map(function (x) { return h('li', h('div.row', h('div.t.wrap', h('b', x.what), h('span.small', dayWord(x.at) + ' · ' + x.why)))); })) : h('p.empty', '아직 지운 것이 없습니다')));
    c.id = 'priv';
    return c;
  }
  function neisSet(r) {
    var key = (r.list.filter(function (x) { return x.key === '나이스 인증키'; })[0] || {}).value;
    var c = card('나이스 연결 · 인증키', h('span.tag' + (key ? '.green' : '.yel'), key ? '인증키 넣음' : '인증키 없음'),
      h('p.small', '나이스에서 우리 학교 학사일정과 급식을 가져와 달력과 홈에 보여 줍니다.'),
      setForm(r, [['학교 이름', '학교 이름', '나이스에 있는 정식 이름'], ['나이스 인증키', '나이스 인증키', '받은 글자를 그대로 붙여 넣으세요', { type: 'password' }]], settings),
      h('div.why', h('h3', '인증키를 왜 넣나요?'),
        h('p', '나이스는 학사일정과 급식 자료를 공개하지만, 인증키가 없으면 맛보기로 ', h('b', '한 달에 5개까지만'), ' 줍니다. 인증키는 자료를 모두 받겠다고 신청한 사람에게 주는 번호입니다.'),
        h('div.scroll', h('table.t', h('thead', h('tr', h('th', ''), h('th', '인증키 없음'), h('th', '인증키 있음'))), h('tbody',
          h('tr', h('td', '학사일정'), h('td', '한 달에 5개까지만 (나머지는 빠짐)'), h('td', '모두 나옴')),
          h('tr', h('td', '방학'), h('td', '끝나는 날을 알 수 없음'), h('td', '시작과 끝이 나옴')),
          h('tr', h('td', '급식'), h('td', '한 달에 5번까지만'), h('td', '모두 나옴'))))),
        h('h3', '넣어도 안전한가요?'),
        h('p', '학교가 이미 공개한 일정과 급식만 읽는 번호입니다. 학생 이름 · 성적 같은 나이스 업무 자료와는 이어지지 않습니다. 인증키는 선생님 구글 시트에 저장하고, 학생 · 학부모 화면에는 보내지 않습니다.'),
        h('h3', '어디서 받나요?'),
        h('p', h('a', { href: 'https://open.neis.go.kr/', target: '_blank', rel: 'noopener' }, '나이스 교육정보 개방 포털'), ' → 로그인 → 마이페이지 → 인증키 신청 (무료)')));
    c.id = 'neis';
    return c;
  }
  /* ───────── 새 학기 · 새 학년 (2026-12-22 · 12-24 선생님 요청) : 사본을 만들고, 지금 시트는 통째로 보관하고, 새 시트로 시작한다. 지우는 것은 없다 ───────── */

  /** 학년이 바뀐 뒤 : 저장해 둔 것을 모두 버리고 새로 연다 */
  function yearDone(r, word) {
    UB.forgetSaved();
    dropFrames();
    recDraft = {}; colPend = {}; accSel = {}; telBook = null;
    roster = r.students.list;
    UB.save('t.students', r.students);
    UB.save('t.year', r.year);
    return UB.api('me').then(function (x) { if (me) delete me.past; me = Object.assign(me || {}, x.me); UB.save('me', { me: me }); }).catch(function () {}).then(function () { showName(); drawMenus(); UB.toast(word); prefetchAll(); });
  }
  /* 새 학기 · 새 학년 · 지난 학기 (2026-12-24 선생님 요청) */
  var yearMode = '';
  function yearCard(r) {
    var m = +UB.today().slice(5, 7);
    yearMode = yearMode || (m >= 5 && m <= 11 ? 'term' : 'year');
    var tile = function (id, icon, t, s) {
      return h('button.dotile' + (yearMode === id ? '.on' : ''), { type: 'button', 'aria-pressed': String(yearMode === id), onclick: function () { if (yearMode === id) return; yearMode = id; delete main.dataset.dirty; again(settings); } }, h('span.mic', UB.icon(icon)), h('b', t), h('span.small', s));
    };
    var c = h('div', card('새 학기 · 새 학년', null, h('p', '지금 기록은 ', h('b', '지우지 않고'), ' 사본을 만들어 둡니다. 언제든 [지난 학기]를 골라 들어가 볼 수 있고, 저장한 날짜도 그대로 남습니다. 비밀번호와 학부모 링크 같은 보안 정보는 남기지 않고 모두 지웁니다.'),
      h('div.dotiles', tile('term', 'past', '새 학기', '학생은 그대로 · 1학기 → 2학기'), tile('year', 'person', '새 학년', '새 반을 맡을 때 · 3월'))),
    r.acctCut ? card('지난 학년의 교과 계정', h('span.tag.yel', UB.md(r.acctCut) + ' 새벽에 지움'), h('p', '새 학년을 이름 보호로 시작해서 지난 학년의 교과 계정은 지금 쓸 수 없습니다. 이날까지는 아래 [되돌리기]로 살릴 수 있고, 지나면 지웁니다. 점수 · 글은 교과 앱 시트에 남습니다.')) : null,
    yearMode === 'term' ? termCard(r) : yearForm(r), pastCard(r));
    c.id = 'year';
    return c;
  }
  function yrItem(icon, t, s) { return h('li', h('div.row', h('span.mic', UB.icon(icon)), h('div.t.wrap', h('b', t), h('span.small', s)))); }
  function yrCheck(on, text, sub, changed) { var i = h('input', { type: 'checkbox', checked: on, onchange: changed }); var l = h('label.check.yrcheck', i, h('span', h('b', text), sub ? h('span.small', sub) : null)); l.input = i; return l; }
  function countWord(r) { return r.counts.filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ' ' + x[1]; }).join(' · '); }
  /** 학기가 바뀔 때마다 지우는 것 (2026-12-24 선생님 결정) */
  function yrWipe() { return yrItem('lock', '모두 지움', '학생 비밀번호 · 학부모 링크 · 로그인 · 알림 기기. 학생은 1234 로 다시 들어와 새 비밀번호를 정하고, 학부모께는 새 링크를 보내 드립니다. 사본에도 남기지 않습니다'); }
  function yrAcct(r, changed) { return r.accounts ? yrCheck(true, '교과 계정 ' + r.accounts + '명의 비밀번호도 1234 로', '학업 관리 · 수행평가에 쓰는 비밀번호입니다. 과제 · 점수 · 글은 그대로입니다', changed) : null; }
  /** 새 학기 : 학생은 그대로, 비밀번호와 학부모 링크는 새로 */
  function termCard(r) {
    var label = h('input', { type: 'text', maxLength: 40, value: r.term, 'aria-label': '끝나는 학기 이름' });
    var chat = yrCheck(true, '대화 이어서 보기', '끄면 대화창이 비워진 채로 시작합니다 (지난 대화는 [지난 학기]에서)');
    var recs = yrCheck(true, '상담 기록 이어서 보기', '한 명 모아 보기에 지난 상담도 계속 나옵니다');
    var att = yrCheck(false, '출결 이어서 세기', '끄면 새 학기 출결을 0부터 셉니다');
    var acct = yrAcct(r);
    var sureC = yrCheck(false, '위 내용을 읽었습니다. 새 학기로 바꿉니다.', '', function () { btn.disabled = !sureC.input.checked; });
    var btn = h('button.btn', { type: 'button', disabled: true, onclick: function () {
      if (!label.value.trim()) return UB.toast('끝나는 학기의 이름을 적어 주세요', true);
      sure(btn, '한 번 더 누르면 새 학기 시작', function () {
        UB.busy(btn, UB.api('t.termStart', { label: label.value, chat: chat.input.checked, recs: recs.input.checked, att: att.input.checked, accounts: !!acct && acct.input.checked }), '사본을 만들고 새 학기를 준비하는 중…', { block: true, wait: 0, sub: '1분쯤 걸립니다. 창을 닫지 마세요.' })
          .then(function (y) { delete main.dataset.dirty; return yearDone(y, '새 학기를 시작했습니다').then(function () { page(termNext(y)); }); }).catch(UB.oops);
      });
    } }, '새 학기 시작하기');
    return card('새 학기 시작', null,
      h('ul.list.yrlist', yrItem('past', '사본 만들기', '지금까지의 기록 전체 (' + countWord(r) + ')를 [우리 반 지난 학기] 폴더에 사본으로 저장합니다. 앱에서는 [지난 학기]에서 열어 봅니다'),
        yrItem('ok', '그대로 이어짐', '학생 명단 · 학부모 전화 · 메모와 링크 · 설정 · 선생님 비밀번호와 OTP'), yrWipe(),
        yrItem('task', '안 끝난 것도 이어짐', '앞으로의 일정과 상담 예약 · 안 한 일 · 아직 받고 있는 제출물 · 예약해 둔 공지 · 확인 전인 출결'),
        yrItem('note', '새로 시작', '지난 공지 · 지난 일정 · 다 받은 제출물 (지난 학기에서 볼 수 있습니다)')),
      h('label.f', '끝나는 학기의 이름'), label, h('h3.dayadd', '새 학기로 가져갈 것'), chat, recs, att, acct ? h('h3.dayadd', '비밀번호') : null, acct, h('h3.dayadd', '시작하기'), sureC, h('div.btns', btn),
      h('p.small', '사본이 한 칸도 다르지 않은지 확인한 뒤에만 바꿉니다. 도중에 멈춰도 지금 기록은 그대로이고, 잘못 눌렀으면 아래에서 되돌릴 수 있습니다.'));
  }
  function dayWord(s) { var p = String(s).split('-'); return +p[0] + '년 ' + +p[1] + '월 ' + +p[2] + '일'; }
  /** 지난 학기 : 열어 보기 · 사본 시트 · 되돌리기 · 지우기 */
  function pastCard(r) {
    return card('지난 학기', null, r.years.length ? h('ul.list', r.years.map(function (y) {
      var back = h('button.btn.small.gray', { type: 'button', onclick: function () {
        sure(back, '한 번 더 누르면 되돌림', function () {
          UB.busy(back, UB.api('t.yearBack', { id: y.id }), '되돌리는 중…', { block: true, wait: 0 }).then(function (x) { return yearDone(x, y.name + '(으)로 되돌렸습니다'); }).then(function () { again(settings); }).catch(UB.oops);
        });
      } }, '되돌리기');
      var del = h('button.btn.small.gray', { type: 'button', onclick: function () {
        sure(del, '한 번 더 누르면 지움', function () {
          UB.busy(del, UB.api('t.pastDel', { id: y.id }), '지우는 중…', { block: true, wait: 0 }).then(function (x) {
            UB.save('t.year', x.year); UB.stale('t.settings', 'me');
            UB.toast(y.name + ' 기록을 지웠습니다' + (x.missing ? '. 드라이브에서 못 찾은 시트가 있으니 [우리 반 지난 학기] 폴더를 한번 봐 주세요' : ''), !!x.missing);
            return UB.api('me').then(function (m) { delete me.past; me = Object.assign(me || {}, m.me); UB.save('me', { me: me }); drawMenus(); }).catch(function () {});
          }).then(function () { again(settings); }).catch(UB.oops);
        });
      } }, '지우기');
      return h('li', h('div.row.yrrow', h('div.t', h('b', y.name, y.over ? [' ', h('span.tag.red', '보관 기간 지남')] : null), h('span.small', '학생 ' + y.students + '명 · 저장한 날 ' + UB.past.when(y) + (y.until ? ' · ' + dayWord(y.until) + '까지 보관' : ''))),
        h('a.btn.small', { href: '#past/' + y.k }, '열어 보기'), h('a.btn.small.ghost', { href: y.url, target: '_blank', rel: 'noopener' }, y.copy ? '사본 시트' : '시트 열기'), back, del));
    })) : h('p.empty', '아직 지난 학기가 없습니다'), h('p.small', '[열어 보기]는 보기만 하므로 지금 기록이 바뀌지 않고, 선생님만 볼 수 있습니다. ',
      r.years.length ? '[지우기]를 누르면 앱에서 사라지고 시트는 드라이브 휴지통으로 갑니다 (30일 뒤 완전히 지워짐). [되돌리기]는 잘못 시작했을 때만 쓰세요. 앱 전체가 그때로 돌아가고, 지금 것은 이 목록으로 들어갑니다. 되돌려도 비밀번호는 1234 부터이고 학부모 링크는 새로 보내야 합니다.' : null));
  }
  function yearForm(r) {
    var now = /(\d)\D+(\d{1,2})/.exec(r.cls || '') || [];
    var label = h('input', { type: 'text', maxLength: 40, value: r.label });
    var grade = h('input', { type: 'text', inputMode: 'numeric', maxLength: 1, placeholder: now[1] ? '지금 ' + now[1] : '예 : 2', oninput: function () { reset(); } });
    var cls = h('input', { type: 'text', inputMode: 'numeric', maxLength: 2, placeholder: now[2] ? '지금 ' + now[2] : '예 : 3', oninput: function () { reset(); } });
    var list = null, got = h('div'), a = UB.saved('t.accounts');
    var reset = function () { if (list) { list = null; drawGot(); UB.toast('학년 · 반이 바뀌어 명단을 다시 골라야 합니다'); } word(); };
    var drawGot = function () {
      got.textContent = '';
      if (!list) return;
      got.appendChild(h('div.card.primary.yrgot', h('p', UB.icon('ok'), h('b', ' 새 명단 ' + list.length + '명'), ' : ' + list.slice(0, 4).map(function (x) { return x.name; }).join(', ') + (list.length > 4 ? ' …' : '')),
        h('button.btn.small.gray', { type: 'button', onclick: function () { list = null; drawGot(); word(); } }, '다시 고르기')));
    };
    var use = function (l) { list = l; main.dataset.dirty = '1'; drawGot(); word(); };
    var gc = function () { var g = +grade.value, c = +cls.value; if (!(g >= 1 && g <= 6) || !(c >= 1 && c <= 30)) { UB.toast('새 학년과 반을 먼저 적어 주세요', true); grade.focus(); return null; } return [g, c]; };
    var xls = xlsBox({
      form: function () { saveBlob(UBX.write([{ name: '우리 반 명단', head: true, widths: [8, 14, 12], rows: [['번호', '이름', '학번']] }]), '새학년_명단_양식.xlsx'); },
      read: function (sheets, out, clear) {
        var x = gc();
        if (!x) { out.appendChild(h('p.err', '새 학년과 반을 먼저 적고, 파일을 다시 골라 주세요.')); return; }
        var p = UBX.students(sheets, { grade: x[0], cls: x[1], sidLen: sidLen(roster.concat(a ? a.data.list || [] : [])) });
        var mine = p.list.filter(function (s) { return !s.grade || !s.cls || (s.grade === x[0] && s.cls === x[1]); }), other = p.list.length - mine.length;
        if (!mine.length) { out.appendChild(h('p.err', p.list.length ? '이 파일에는 ' + x[0] + '학년 ' + x[1] + '반 학생이 없습니다. (다른 반 ' + p.list.length + '명)' : NO_ROWS)); gone(p).forEach(function (y) { if (y) out.appendChild(y); }); return; }
        [h('p', h('b', '읽은 학생 ' + mine.length + '명')), peopleTable(mine.map(function (s) { return h('tr', h('td', s.no || '-'), h('td', h('b', s.name)), h('td', s.sid)); }), ['번호', '이름', '학번']),
          other ? h('p.small', '다른 반 학생 ' + other + '명은 뺐습니다.') : null].concat(gone(p), [h('div.btns', h('button.btn', { type: 'button', onclick: function () { clear(); use(mine); } }, '이 명단으로'), h('button.btn.gray', { type: 'button', onclick: clear }, '그만두기'))]).forEach(function (y) { if (y) out.appendChild(y); });
      },
    });
    var paste = h('textarea', { placeholder: '1\t김하나\t30301\n2\t이두리\t30302', style: { minHeight: '100px' } });
    var pasteB = h('button.btn.small', { type: 'button', onclick: function () {
      if (!gc()) return;
      var l = [], bad = [];
      paste.value.split(/\r?\n/).forEach(function (t) {
        t = t.trim();
        if (!t) return;
        var no = '', name = '', sid = '';
        t.split(/[\t ,]+/).forEach(function (w) { if (/^\d{4,10}$/.test(w)) sid = w; else if (/^\d{1,2}$/.test(w)) no = w; else name += (name ? ' ' : '') + w; });
        if (sid && name) l.push({ no: +no || '', name: name, sid: sid }); else bad.push(t);
      });
      if (bad.length) return alertBox('못 읽은 줄 : ' + bad.join(' / '));
      if (!l.length) return UB.toast('넣을 줄이 없습니다', true);
      use(l);
    } }, '이 명단으로');
    var check = function (on, text, sub) { return yrCheck(on, text, sub, function () { word(); }); };
    var fresh = function () { return !!r.accounts && ((!!tok && tok.input.checked) || !!r.tok); };   // 이름 보호를 켜거나 끄면 지난 학년의 교과 계정은 쓰지 않는다 (gas/School.js schoolClean_)
    var notes = check(true, '교무수첩의 메모와 아직 안 한 일', '완료한 일은 보관한 시트에만 남습니다');
    var events = check(true, '오늘 뒤의 일정', '지난 일정은 보관한 시트에만 남습니다');
    var acct = yrAcct(r, function () { word(); });
    var tok = r.tokAble ? check(true, '이름 보호 : 서버에 이름 대신 토큰만 저장', '학생 이름 · 번호 · 학번 · 학부모 전화는 명단을 넣은 이 기기에만 있습니다. 학생은 지금처럼 학번과 비밀번호로 들어옵니다') : null;
    var sureC = check(false, '위 내용을 읽었습니다. 새 학년으로 바꿉니다.');
    var btn = h('button.btn', { type: 'button', onclick: function () {
      var x = gc();
      if (!x) return;
      sure(btn, '한 번 더 누르면 새 학년으로 바꿈', function () {
        UB.busy(btn, UB.api('t.yearStart', { label: label.value, grade: x[0], cls: x[1], text: (list || []).map(function (s) { return [s.no || '', s.name, s.sid].join('\t'); }).join('\n'), notes: notes.input.checked, events: events.input.checked, tok: !!tok && tok.input.checked, accounts: !!acct && !fresh() && acct.input.checked }), '사본을 만들고 새 학년을 준비하는 중…', { block: true, wait: 0, sub: '1분쯤 걸립니다. 창을 닫지 마세요.' })
          .then(function (y) { return yearDone(y, '새 학년을 시작했습니다').then(function () { page(yearNext(y)); }); }).catch(UB.oops);
      });
    } });
    var word = function () {
      btn.disabled = !sureC.input.checked;
      if (acct) acct.hidden = fresh();
      bookOld.hidden = fresh(); bookNew.hidden = !fresh();
      if (!btn.dataset.sure) btn.textContent = (+grade.value && +cls.value ? grade.value + '학년 ' + cls.value + '반' : '새 학년') + ' 시작하기' + (list ? ' (학생 ' + list.length + '명)' : ' (명단은 나중에)');
    };
    var item = yrItem;
    var bookOld = item('book', '바꾸지 않음', '교과 앱 계정의 명단과 그 안의 점수 · 글. 새 학생의 계정은 바꾼 뒤 [학생 명단 · 계정]에서 넣습니다');
    var bookNew = item('book', '교과 앱 계정은 새로', '지난 학년 계정 ' + r.accounts + '개는 바로 쓸 수 없고 7일 뒤 새벽에 지웁니다 (그 안에 되돌리면 그대로 살아납니다). 점수 · 글은 교과 앱 시트에 남습니다. 새 학생의 계정은 바꾼 뒤 [학생 명단 · 계정]에서 넣습니다');
    word();
    return card('새 학년 시작', null,
      h('p', '3월에 새 반을 맡으면 여기서 한 번에 바꿉니다.'),
      h('ul.list.yrlist', item('past', '사본 만들기', '지금까지의 기록 전체 (' + countWord(r) + ')를 [우리 반 지난 학기] 폴더에 사본으로 저장합니다. 앱에서는 [지난 학기]에서 열어 봅니다'),
        item('person', '새로 시작', '학생 명단 · 출결 · 상담 · 대화 · 공지 · 제출함'), yrWipe(),
        item('set', '그대로 이어짐', '앱 주소 · 앱 이름 · 홈과 메뉴 꾸미기 · 나이스 인증키 · 선생님 비밀번호'),
        bookOld, bookNew),
      h('h3.dayadd', '① 새 학년과 반'), h('div.two', h('label.f', '학년', grade), h('label.f', '반', cls)),
      h('label.f', '지금 기록을 보관할 이름'), label,
      h('h3.dayadd', '② 새 명단 (나중에 넣어도 됩니다)'), got, xls, h('details.oldpaste', h('summary', '엑셀 없이 붙여 넣기'), h('p.small', '한 줄에 [번호 · 이름 · 학번]'), paste, h('div.btns', pasteB)),
      h('h3.dayadd', '③ 새 학년으로 가져갈 것'), notes, events, acct, tok ? h('h3.dayadd', '이름 보호') : null, tok,
      h('h3.dayadd', '④ 시작하기'), sureC, h('div.btns', btn), h('p.small', '잘못 눌러도 아래 [지난 학기]에서 되돌릴 수 있습니다. 새 시트를 다 만들고 확인한 뒤에 바꾸므로, 도중에 멈춰도 지금 기록은 그대로입니다.'));
  }
  /** 바꾼 바로 뒤 : 이어서 할 일 */
  function nextLi(href, icon, t, s) { return h('li', h('a.row', { href: href }, h('span.mic', UB.icon(icon)), h('div.t.wrap', h('b', t), h('span.small', s)))); }
  /** 교과 계정 비밀번호를 되돌린 결과. 안 되었으면 다시 하는 단추 */
  function acctLi(y) {
    if (y.accounts > 0) return yrItem('ok', '교과 계정 ' + y.accounts + '명도 1234 로', '학업 관리 · 수행평가 비밀번호를 되돌렸습니다');
    if (y.accounts !== -1) return null;
    var li, b = h('button.btn.small', { type: 'button', onclick: function () { UB.busy(b, UB.api('t.accountsReset', { all: true })).then(function (x) { li.replaceWith(acctLi(x)); }).catch(UB.oops); } }, '다시 하기');
    li = h('li', h('div.row', h('span.mic', UB.icon('info')), h('div.t.wrap', h('b', '교과 계정 비밀번호는 아직 그대로입니다'), h('span.small', '학업 관리 · 수행평가 비밀번호를 되돌리지 못했습니다')), b));
    return li;
  }
  function termNext(y) {
    var last = y.year.years[0];
    return card('새 학기를 시작했습니다', h('span.tag.green', '학생 그대로'), h('p', '비밀번호를 모두 지웠습니다. 학생은 학번과 1234 로 들어와 새 비밀번호를 정합니다. 첫 시간에 바로 바꾸게 해 주세요.'), h('ul.list', acctLi(y),
      y.students.list.length ? nextLi('#students', 'link', '학부모 링크 보내기', '링크가 모두 새로 바뀌었습니다. 학생마다 다르니 그 학부모께만 보내 주세요') : null,
      last ? nextLi('#past/' + last.k, 'past', '지난 학기 열어 보기', last.name + ' · 저장한 날 ' + UB.past.when(last)) : null,
      nextLi('#home', 'home', '새 학기 홈으로', '여기서부터 새로 적습니다')));
  }
  function yearNext(y) {
    var li = nextLi;
    return card('새 학년을 시작했습니다', h('span.tag.green', y.added ? '학생 ' + y.added + '명' : '명단 없음'), h('p', '지난 기록은 메뉴의 [지난 학기]에서 볼 수 있습니다. 이어서 이것을 해 주세요.'), h('ul.list', acctLi(y),
      y.added ? null : li('#students/xls', 'person', '학생 명단 넣기', '명단을 넣어야 학생이 들어올 수 있습니다'),
      li('#students', 'link', '학부모 링크 보내기', '링크가 모두 새로 바뀌었습니다. 학생마다 다르니 그 학부모께만 보내 주세요'),
      y.year.tok ? li('#students/acc', 'book', '교과 앱 계정 넣기', '수업을 듣는 학생의 학번 · 이름 · 과목을 엑셀로 넣습니다. 이름은 이 기기에만 저장됩니다') : li('#students/acc', 'book', '교과 앱 계정 정리', '떠난 학생의 계정을 지우고 새 학생을 넣습니다. 학번이 같은 지난 학생의 계정에는 [이름 다름]이 붙습니다'),
      li('#settings/class', 'class', '학급 정보 확인', '앱 이름 · 학년 · 반 · 담임 이름')));
  }

  var SET_DRAW = {
    year: yearCard,
    feat: featCard, claude: inboxCard, home: homeLookCard, menu: menuLookCard, link: linkCard, neis: neisSet, priv: privSet,
    alert: function (r) {
      var rows = [featOn('att') ? setSwitch('출결 신청', '대화창 출결 알림', '학생 · 학부모가 대화창이나 홈에서 결석 · 지각 · 조퇴 · 결과를 알리면 출결 표에 저절로 적힙니다 (오늘 · 내일 것만)', r) : null,
        featOn('counsel') ? setSwitch('상담 예약', '상담 예약', '선생님이 연 상담 시간에 학생 · 학부모가 예약합니다. 예약한 사람에게는 상담 전날 저녁 7시에 알립니다', r) : null,
        featOn('classcal') ? setSwitch('내일 일정 알림', '내일 일정 알림', '공유한 일정이 다음 날 있으면 저녁 7시에 학생 · 학부모에게 알립니다', r) : null,
        setSwitch('할 일 아침 알림', '아침 알림', '오늘 상담 · 일정 · 할 일을 아침 7시 30분에 짧게 적어 알립니다. 예 : 10:00 교무회의 / 15:30 김○○ 상담 / 생기부 점검', r),
        setSwitch('선생님 알림 내용', '알림에 이름 · 내용 보이기', '끄면 대화 · 출결 · 상담 알림에 학생 이름과 내용이 보이지 않습니다. 아침 알림은 할 일이 보이고 학생 이름만 김○○처럼 가립니다', r, '보임', '숨김')];
      var c = card('알림과 예약', null, h('p.small', '누르면 바로 바뀝니다.'), h('ul.list', rows));
      c.id = 'alert';
      return c;
    },
    look: function () { return card('화면 밝기', null, UB.theme.picker(), h('p.small', '기기 설정을 따르거나 밝게 · 어둡게로 고정합니다. 이 기기에만 적용됩니다.')); },
    class: function (r) {
      var refresh = h('button.btn.small.gray', { type: 'button', onclick: function () { UB.busy(refresh, UB.api('t.refresh')).then(function () { UB.forgetSaved(); UB.save('me', { me: me }); UB.toast('시트를 다시 읽었습니다'); prefetchAll(); }).catch(UB.oops); } }, '시트 다시 불러오기');
      var c = h('div', card('학급 정보', null,
        setForm(r, [['앱 이름', '앱 이름', '앱 맨 위와 알림에 보이는 이름'], ['학년', '학년', '숫자만 (예 : 2). 우리 학년 행사만 고를 때 씁니다', { inputMode: 'numeric' }], ['반', '반', '숫자만 (예 : 3)', { inputMode: 'numeric' }],
          ['담임 이름', '담임 이름', '학생 · 학부모 화면에 보입니다 (예 : 김○○ 선생님)']]),
        h('p.small', '학급 달력에 일정을 넣을 학생(지정인)은 ', h('a', { href: '#students' }, '학생 명단 · 계정'), '에서 고릅니다.')),
      card('구글 시트', null, h('p.small', '자료는 모두 선생님 구글 시트에 있습니다. 시트를 직접 고쳐도 되고, 고친 것이 앱에 안 보이면 [시트 다시 불러오기]를 누르세요.'),
        h('div.btns', h('a.btn.small', { href: r.sheet, target: '_blank', rel: 'noopener' }, '구글 시트 열기'), refresh), h('p.small', '우리 반 ' + r.version)));
      c.id = 'class';
      return c;
    },
    device: function () {
      var test = h('button.btn.ghost', { onclick: function () { UB.busy(test, UB.push.sync(true).then(UB.push.test)).then(function (x) { UB.toast(x.sent ? '시험 알림을 보냈습니다' : '보내지 못했습니다', !x.sent); }).catch(UB.oops); } }, '이 기기에 시험 알림');
      var on = h('button.btn', { onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('이 기기에서 알림을 받습니다'); again(settings); }).catch(UB.oops); } }, UB.icl('bell', '이 기기에서 알림 받기'));
      var ok = UB.push.state() === 'granted';
      var offB = h('button.btn.gray', { onclick: function () { UB.busy(offB, UB.push.turnOff()).then(function () { UB.toast('이 기기의 알림을 껐습니다'); again(settings); }).catch(UB.oops); } }, '이 기기 알림 끄기');
      return card('이 기기 알림', null, h('p', ok ? '이 기기는 대화 · 출결 · 상담 알림을 받습니다 ✓' : '이 기기는 알림을 받지 않습니다'), h('div.btns', ok ? [test, offB] : on),
        h('p.small', '알림은 기기마다 따로 켜고 끕니다. 휴대폰에서도 받으려면 휴대폰으로 이 화면을 열어 켜세요.'));
    },
    me: function () {
      var old = h('input', { type: 'password', autocomplete: 'current-password' });
      var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
      var pwBtn = h('button.btn', { type: 'submit' }, '비밀번호 바꾸기');
      var outAll = h('button.btn.gray', { onclick: function () { sure(outAll, '다른 기기를 모두 로그아웃할까요?', function () { UB.busy(outAll, UB.api('t.logoutAll')).then(function () { UB.toast('다른 기기의 선생님 로그인을 모두 풀었습니다'); }).catch(UB.oops); }); } }, '다른 기기 모두 로그아웃');
      var out = h('button.btn.danger', { onclick: function () { sure(out, '한 번 더 누르면 로그아웃', function () { UB.busy(out, UB.push.disable()).then(function () { UB.setToken(''); me = null; location.hash = ''; showLogin(); }); }); } }, '로그아웃');
      return h('div', card('비밀번호 바꾸기', null, h('form', { onfocusin: function () { if (!this.dataset.keys) { this.dataset.keys = 1; UB.formKeys(this, [old, pw1], { button: pwBtn }); } }, onsubmit: function (e) {
        e.preventDefault();
        var bad = UB.pwProblem(pw1.value, '', 10);
        if (bad) return UB.toast(bad, true);
        UB.busy(pwBtn, Promise.all([hashPw(old.value), hashPw(pw1.value)]).then(function (x) { return UB.api('t.password', { old: x[0], h: x[1] }); }))
          .then(function () { return UB.names.rekey(pw1.value); })
          .then(function () { UB.toast('비밀번호를 바꿨습니다 (다른 기기는 다시 로그인)'); old.value = pw1.value = ''; }).catch(UB.oops);
      } }, h('label.f', '지금 비밀번호'), old, h('label.f', '새 비밀번호 (10글자 이상)'), pw1, h('div.btns', pwBtn))),
      card('OTP · 로그아웃', null, h('div.btns', h('button.btn.gray', { onclick: otpSetup }, 'OTP 다시 등록 (휴대폰을 바꿨을 때)'), outAll, out)));
    },
  };

  start();
})();
