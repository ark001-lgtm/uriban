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
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) main.appendChild(arguments[i]);
  }
  function loading() { page(h('p.empty', '불러오는 중…')); }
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
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
      navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.go) location.hash = e.data.go.replace(/^[^#]*/, ''); });
    }
    UB.restoreToken().then(function (tok) {
      if (!tok) return showLogin();
      return UB.api('me').then(function (r) { me = r.me; if (!me.otp) return otpSetup(); enter(); });
    }).catch(function (e) {
      if (!e.login) page(h('div.card.warn', h('b', '서버에 닿지 못했습니다'), h('p', e.message), h('button.btn', { onclick: start }, '다시 해 보기')));
    });
  }

  function showLogin(msg) {
    $('tabs').hidden = true;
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
    $('tabs').hidden = true;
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

  /* ───────── 메뉴 ───────── */

  var TABS = [['#home', '홈'], ['#n', '공지'], ['#push', '알림 보내기'], ['#att', '출결'], ['#contacts', '연락'], ['#cal', '일정'], ['#todos', '교무수첩'],
    ['#board', '게시판'], ['#seats', '자리'], ['#students', '학생'], ['#settings', '설정']];
  function enter() {
    $('appname').textContent = (me.app || '우리 반') + ' · 선생님';
    $('who').textContent = me.cls || '';
    var tabs = $('tabs');
    tabs.textContent = '';
    TABS.forEach(function (t) { tabs.appendChild(h('a', { href: t[0], 'data-k': t[0] }, t[1], t[0] === '#contacts' ? h('span.dot#dotC', { hidden: true }) : t[0] === '#board' ? h('span.dot#dotB', { hidden: true }) : null)); });
    tabs.hidden = false;
    window.onhashchange = route;
    route();
    UB.push.sync().catch(function () {});
  }
  function dots(c, b) {
    if ($('dotC')) { $('dotC').textContent = c; $('dotC').hidden = !c; }
    if ($('dotB')) { $('dotB').textContent = b; $('dotB').hidden = !b; }
  }
  function route() {
    if (!me) return;
    UB.gen++;
    var hash = location.hash || '#home';
    var parts = hash.slice(1).split('/');
    var top = '#' + parts[0];
    Array.prototype.forEach.call(document.querySelectorAll('#tabs a'), function (a) { a.classList.toggle('on', a.getAttribute('data-k') === top); });
    var on = document.querySelector('#tabs a.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    window.scrollTo(0, 0);
    var id = decodeURIComponent(parts.slice(1).join('/'));
    ({ '#home': home, '#n': function () { return id ? noticeStatus(id) : notices(); }, '#push': pushPage, '#att': attendance, '#contacts': contacts,
      '#cal': calendar, '#todos': todos, '#board': function () { return board(id || '건의함'); }, '#seats': seats, '#students': students, '#settings': settings,
    }[top] || home)();
  }
  function needRoster() {
    if (roster.length) return Promise.resolve(roster);
    return UB.api('t.students').then(function (r) { roster = r.list; return roster; });
  }

  /* ───────── 홈 ───────── */

  function home() {
    loading();
    UB.api('t.home').then(function (r) {
      dots(r.contactsNew, r.postsNew);
      var todo = r.todos.length ? h('ul.list', r.todos.map(function (t) { return h('li', h('a.row', { href: '#todos' }, h('div.t', h('b', t.title), h('span.small', '마감 ' + UB.md(t.due))))); })) : null;
      var check = card('확인할 것', null, h('ul.list',
        h('li', h('a.row', { href: '#contacts' }, h('div.t', h('b', '학생 · 학부모 연락')), h('span.tag' + (r.contactsNew ? '.red' : '.gray'), '새 ' + r.contactsNew))),
        h('li', h('a.row', { href: '#board/건의함' }, h('div.t', h('b', '건의함 (답 안 한 글)')), h('span.tag' + (r.postsNew ? '.red' : '.gray'), r.postsNew + '개')))),
        todo ? h('h3', { style: { marginTop: '12px' } }, '오늘까지 할 일') : null, todo);
      var nts = card('최근 공지', h('a.small', { href: '#n' }, '모두'), r.notices.length ? h('ul.list', r.notices.map(noticeRow)) : h('p.empty', '공지가 없습니다'),
        h('div.btns', h('a.btn.small', { href: '#n' }, '✏️ 새 공지')));
      var dev = card('알림 받는 사람', h('a.small', { href: '#push' }, '알림 보내기'),
        h('p', '학생 ', h('b', r.devices.s + ' / ' + r.students), '명 · 학부모 ', h('b', r.devices.p + ' / ' + r.students), '명 · 선생님 기기 ', h('b', r.devices.t), '대'),
        r.students ? null : h('p.err', '학생 명단이 비어 있습니다. [학생] 메뉴에서 명단을 붙여 넣으세요.'));
      var week = card('이번 주 일정', h('a.small', { href: '#cal' }, '일정'), dayList(r.week), r.meal ? h('div', h('h3', { style: { marginTop: '10px' } }, '오늘 급식'), mealBox(r.meal)) : null);
      page(myPushCard(), h('div.cols', check, nts, dev, week), UB.installCard('알림'));
    }).catch(failed);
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
        return h('div', e.off ? h('span.tag.red', '쉬는 날') : e.kind === '학급' ? h('span.tag', '우리 반') : e.kind === '선생님만' ? h('span.tag.yel', '선생님만') : null, ' ', e.title,
          e.end ? h('span.small', ' ~ ' + UB.md(e.end)) : null, e.id ? h('button.btn.small.danger', { style: { marginLeft: '8px' }, onclick: function (ev) {
            var b = ev.currentTarget;
            sure(b, '정말 지울까요?', function () { UB.busy(b, UB.api('t.del', { tab: 'events', id: e.id })).then(function () { UB.toast('지웠습니다'); route(); }).catch(UB.oops); });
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
    loading();
    UB.api('t.notices').then(function (r) {
      page(h('div.cols', noticeForm(edit), card('공지 목록', null, r.list.length ? h('ul.list', r.list.map(noticeRow)) : h('p.empty', '아직 공지가 없습니다'))));
    }).catch(failed);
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
    loading();
    UB.api('t.noticeStatus', { id: id }).then(function (r) {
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
        UB.busy(remind, UB.api('t.remind', { id: id })).then(function (x) { UB.toast('다시 알림 ' + x.sent + '대'); res.textContent = ''; res.appendChild(pushResult(x)); }).catch(UB.oops);
      } }, '🔔 아직 ' + (n.ack ? '답 안 한' : '안 읽은') + ' 사람에게 다시 알림');
      var state = function (st, label, cls) {
        var b = h('button.btn.small' + (cls || '.gray'), { onclick: function () {
          var run = function () { UB.busy(b, UB.api('t.noticeState', { id: id, state: st })).then(function () { UB.toast(label + ' 했습니다'); go(st === '지움' ? '#n' : '#n/' + id); }).catch(UB.oops); };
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
    }).catch(failed);
  }

  /* ───────── 알림 보내기 ───────── */

  function pushPage() {
    loading();
    Promise.all([needRoster(), UB.api('t.devices'), UB.api('t.sends')]).then(function (r) {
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
          res.textContent = ''; res.appendChild(pushResult(x)); UB.toast('보냄 ' + x.sent + '대');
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
    }).catch(failed);
  }

  /* ───────── 출결 ───────── */

  var attMonth = null;
  function attendance() {
    attMonth = attMonth || UB.today().slice(0, 7);
    var y = +attMonth.slice(0, 4), m = +attMonth.slice(5, 7);
    var from = attMonth + '-01', to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    loading();
    Promise.all([needRoster(), UB.api('t.list', { tab: 'attendance', from: from, to: to })]).then(function (r) {
      var list = r[1].list;
      var form = attForm({});
      var move = function (d) { attMonth = new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); attendance(); };
      var rows = list.map(function (a) {
        return h('tr', h('td', UB.md(a.date)), h('td', a.no + ' ' + a.name), h('td', h('span.tag' + (a.type === '결석' ? '.red' : '.yel'), a.type), ' ', a.reason),
          h('td', a.period, a.doc ? h('div.small', '서류 ' + a.doc) : null), h('td', a.memo),
          h('td', h('button.btn.small.ghost', { onclick: function () { form.replaceWith(form = attForm(a)); window.scrollTo(0, 0); } }, '고치기')));
      });
      page(h('div.cols', form, card(y + '년 ' + m + '월 출결', h('span', h('button.btn.small.gray', { onclick: function () { move(-1); } }, '◀'), ' ', h('button.btn.small.gray', { onclick: function () { move(1); } }, '▶')),
        list.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '날짜'), h('th', '학생'), h('th', '구분'), h('th', '교시 · 서류'), h('th', '메모 (선생님만)'), h('th', ''))), h('tbody', rows)))
          : h('p.empty', '이 달 기록이 없습니다 (모두 출석)'),
        h('p.small', '학생 · 학부모는 자기 기록만 봅니다 (메모는 선생님만).'))));
    }).catch(failed);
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
      sure(del, '정말 지울까요?', function () { UB.busy(del, UB.api('t.del', { tab: 'attendance', id: a.id })).then(function () { UB.toast('지웠습니다'); attendance(); }).catch(UB.oops); });
    } }, '지우기') : null;
    return card(a.id ? '출결 고치기' : '출결 적기', a.id ? h('a.small', { href: '#att', onclick: function (e) { e.preventDefault(); attendance(); } }, '새로 적기') : null, h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (!who.value) return UB.toast('학생을 골라 주세요', true);
      UB.busy(btn, UB.api('t.save', { tab: 'attendance', row: { id: a.id, date: date.value, sid: who.value, type: segValue(type), reason: segValue(reason), period: period.value, doc: doc.value, memo: memo.value } }))
        .then(function () { UB.toast('적었습니다'); attMonth = date.value.slice(0, 7); attendance(); }).catch(UB.oops);
    } }, h('label.f', '날짜'), date, h('label.f', '학생'), who, h('label.f', '구분'), type, h('label.f', '사유'), reason,
      h('label.f', '교시'), period, h('label.f', '서류'), doc, h('label.f', '메모 (선생님만 봄)'), memo, h('div.btns', btn, del)));
  }

  /* ───────── 연락 ───────── */

  function contacts() {
    loading();
    UB.api('t.contacts').then(function (r) {
      dots(r.list.filter(function (c) { return !c.done; }).length, null);
      page(card('학생 · 학부모 연락', null, h('p.small', '확인을 누르면 보낸 사람에게 "확인함"으로 보입니다. 답을 적으면 알림이 갑니다.'),
        r.list.length ? h('ul.list', r.list.map(function (c) {
          var reply = h('input', { type: 'text', maxLength: 300, placeholder: '답 (선택)', value: c.reply || '' });
          var b = h('button.btn.small' + (c.done ? '.gray' : ''), { onclick: function () {
            UB.busy(b, UB.api('t.contactReply', { id: c.id, done: true, reply: reply.value })).then(function () { UB.toast(reply.value ? '답을 보냈습니다' : '확인했습니다'); contacts(); }).catch(UB.oops);
          } }, c.done ? '답 고치기' : '확인');
          return h('li', h('div', { style: { padding: '10px 0' } }, h('div', h('b', c.no + '번 ' + c.name + (c.who === '학부모' ? ' 학부모' : '')), ' ', h('span.tag' + (c.kind === '결석' ? '.red' : '.yel'), c.kind), ' ', UB.md(c.date), ' ',
            h('span.tag' + (c.done ? '.green' : '.red'), c.done ? '확인함' : '새 연락')),
          UB.para(c.text), h('div.small', UB.when(c.at)), h('div', { style: { display: 'flex', gap: '8px', marginTop: '6px' } }, reply, b)));
        })) : h('p.empty', '받은 연락이 없습니다')));
    }).catch(failed);
  }

  /* ───────── 일정 ───────── */

  var calMonth = null;
  function calendar() {
    calMonth = calMonth || UB.today().slice(0, 7);
    var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7);
    var move = function (d) { calMonth = new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); calendar(); };
    loading();
    UB.api('calendar', { from: calMonth + '-01', to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }).then(function (r) {
      var date = h('input', { type: 'date', value: UB.today() });
      var end = h('input', { type: 'date' });
      var title = h('input', { type: 'text', maxLength: 60 });
      var body = h('input', { type: 'text', maxLength: 500 });
      var target = seg('tg', [['모두', '학생 · 학부모도 봄'], ['선생님', '선생님만']], '모두', function () {});
      var btn = h('button.btn', { type: 'submit' }, '넣기');
      page(h('div.cols', card('학급 일정 넣기', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        UB.busy(btn, UB.api('t.save', { tab: 'events', row: { date: date.value, end: end.value, title: title.value, body: body.value, target: segValue(target) } }))
          .then(function () { UB.toast('넣었습니다'); calMonth = date.value.slice(0, 7); calendar(); }).catch(UB.oops);
      } }, h('label.f', '날짜'), date, h('label.f', '끝나는 날 (여러 날이면)'), end, h('label.f', '제목'), title, h('label.f', '내용 (선택)'), body, h('label.f', '누가 보나'), target,
        h('div.btns', btn), h('p.small', '학교 학사일정은 나이스에서 저절로 가져옵니다. 다음 날 학급 일정이 있으면 저녁 7시에 학생 · 학부모에게 알림이 갑니다 (설정에서 끌 수 있음).'))),
      card(y + '년 ' + m + '월', h('span', h('button.btn.small.gray', { onclick: function () { move(-1); } }, '◀'), ' ', h('button.btn.small.gray', { onclick: function () { move(1); } }, '▶')),
        dayList(r.events), r.neisError ? h('p.small', '나이스 : ' + r.neisError) : null)));
    }).catch(failed);
  }

  /* ───────── 교무수첩 ───────── */

  function todos() {
    loading();
    UB.api('t.list', { tab: 'todos' }).then(function (r) {
      var title = h('input', { type: 'text', maxLength: 100, placeholder: '할 일' });
      var due = h('input', { type: 'date' });
      var tag = h('input', { type: 'text', maxLength: 20, placeholder: '분류 (예 : 생기부)' });
      var imp = h('input', { type: 'checkbox' });
      var btn = h('button.btn', { type: 'submit' }, '더하기');
      var save = function (t, patch) { return UB.api('t.save', { tab: 'todos', row: Object.assign({}, t, patch) }); };
      var rows = r.list.map(function (t) {
        var box = h('input', { type: 'checkbox', checked: t.done, onchange: function () { save(t, { done: box.checked }).then(todos).catch(UB.oops); } });
        var memo = h('textarea', { maxLength: 2000, value: t.memo || '', placeholder: '메모', style: { minHeight: '70px' } });
        var detail = h('div', { hidden: true }, memo, h('div.btns',
          h('button.btn.small', { onclick: function (e) { UB.busy(e.currentTarget, save(t, { memo: memo.value })).then(function () { UB.toast('저장했습니다'); }).catch(UB.oops); } }, '메모 저장'),
          h('button.btn.small.danger', { onclick: function (e) { var b = e.currentTarget; sure(b, '정말 지울까요?', function () { UB.api('t.del', { tab: 'todos', id: t.id }).then(todos).catch(UB.oops); }); } }, '지우기')));
        var late = !t.done && t.due && t.due < UB.today();
        return h('li', h('div.row', box, h('div.t', { style: { cursor: 'pointer' }, onclick: function () { detail.hidden = !detail.hidden; } },
          h('b', { style: { textDecoration: t.done ? 'line-through' : 'none', color: t.done ? '#8a948f' : '' } }, t.important ? '⭐ ' : '', t.title),
          h('span.small', t.due ? '마감 ' + UB.md(t.due) + ' ' : '', t.tag ? '· ' + t.tag : '', t.memo ? ' · 메모 있음' : ''), late ? h('span.tag.red', '지남') : null)), detail);
      });
      page(card('📒 교무수첩', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        if (!title.value.trim()) return;
        UB.busy(btn, UB.api('t.save', { tab: 'todos', row: { title: title.value, due: due.value, tag: tag.value, important: imp.checked } })).then(todos).catch(UB.oops);
      } }, title, h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' } }, h('div', { style: { flex: '1 1 150px' } }, due), h('div', { style: { flex: '1 1 150px' } }, tag)),
        h('label.check', imp, '중요'), h('div.btns', btn)),
      h('p.small', '마감이 오늘인 할 일은 아침 7시 30분에 알림이 옵니다. 줄을 누르면 메모를 적을 수 있습니다.'),
      r.list.length ? h('ul.list', rows) : h('p.empty', '할 일이 없습니다')));
    }).catch(failed);
  }

  /* ───────── 게시판 ───────── */

  function board(name) {
    loading();
    UB.api('t.board', { board: name }).then(function (r) {
      var s = seg('bd', ['건의함', '자유게시판'], name, function (v) { go('#board/' + v); });
      if (name === '건의함') dots(null, r.list.filter(function (p) { return p.state === '보임' && !p.answer; }).length);
      var items = r.list.map(function (p) {
        var foot;
        if (name === '건의함') {
          var ans = h('textarea', { maxLength: 1000, value: p.answer || '', placeholder: '답 (적으면 그 학생에게 알림)', style: { minHeight: '70px' } });
          var b = h('button.btn.small', { onclick: function () { UB.busy(b, UB.api('t.postAnswer', { id: p.id, answer: ans.value })).then(function () { UB.toast('답을 달았습니다'); board(name); }).catch(UB.oops); } }, p.answer ? '답 고치기' : '답 달기');
          foot = h('div', ans, h('div.btns', b));
        } else {
          var t = h('button.btn.small.gray', { onclick: function () { UB.busy(t, UB.api('t.postState', { id: p.id, state: p.state === '보임' ? '숨김' : '보임' })).then(function () { board(name); }).catch(UB.oops); } },
            p.state === '보임' ? '숨기기' : '다시 보이기');
          var cm = h('div', { hidden: true });
          var more = h('button.btn.small.ghost', { onclick: function () {
            cm.hidden = !cm.hidden;
            if (cm.hidden || cm.childNodes.length) return;
            UB.api('post', { id: p.id }).then(function (x) {
              cm.appendChild(x.post.comments.length ? h('ul.list', x.post.comments.map(function (c) {
                var cb = h('button.btn.small.gray', { onclick: function () { UB.api('t.commentState', { id: c.id, state: c.state === '보임' ? '숨김' : '보임' }).then(function () { board(name); }).catch(UB.oops); } }, c.state === '보임' ? '숨기기' : '보이기');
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
    }).catch(failed);
  }

  /* ───────── 자리 ───────── */

  function seats() {
    loading();
    UB.api('seats').then(function (r) {
      var cur = r.seats;
      var res = h('div');
      var mix = h('button.btn', { onclick: function () { UB.busy(mix, UB.api('t.seatsShuffle')).then(function (x) { drawShuffle(res, x); }).catch(UB.oops); } }, '🔀 섞어 보기');
      page(h('div.cols', card('지금 자리', null, cur ? UB.seatView(cur) : h('p.empty', '아직 정하지 않았습니다'), cur && cur.at ? h('p.small', UB.when(cur.at) + ' 에 정함') : null,
        h('div.btns', mix), h('p.small', '교실 모양(자리 크기 · 짝 · 빈칸)과 지킬 것(고정 · 앞쪽 · 떨어뜨리기)은 ', h('a', { href: '#settings' }, '설정'), '에서 정합니다. 섞어 보기는 몇 번을 눌러도 저장하지 않습니다.')), res));
    }).catch(failed);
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
      UB.busy(apply, UB.api('t.seatsApply', { grid: grid, notify: notify.checked })).then(function (r) { UB.toast('자리를 정했습니다' + (r.push ? ' · 알림 ' + r.push.sent + '대' : '')); seats(); }).catch(UB.oops);
    } }, '✓ 이대로 정하기');
    box.textContent = '';
    box.appendChild(card('섞은 자리 (아직 저장 안 함)', null, view, h('p.small', '두 자리를 차례로 누르면 서로 바뀝니다.'),
      x.problems.length ? h('div.card.warn', h('b', '못 지킨 것'), h('ul', x.problems.map(function (p) { return h('li', p); }))) : h('p', '✓ 지킬 것을 모두 지켰습니다'),
      x.warnings.length ? h('div.card.tip', h('b', '설정 확인'), h('ul', x.warnings.map(function (p) { return h('li', p); }))) : null,
      h('label.check', notify, '학생에게 알림 보내기'), h('div.btns', apply)));
  }

  /* ───────── 학생 ───────── */

  function students() {
    loading();
    UB.api('t.students').then(function (r) {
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
          sure(reset, '1234 로 되돌릴까요?', function () { UB.busy(reset, UB.api('t.resetPw', { sid: s.sid })).then(function () { UB.toast(s.name + ' : 1234 로 되돌렸습니다'); students(); }).catch(UB.oops); });
        } }, '1234로');
        var newP = h('button.btn.small.gray', { onclick: function () {
          sure(newP, '예전 링크를 끊을까요?', function () { UB.busy(newP, UB.api('t.newParent', { sid: s.sid })).then(function () { UB.toast('새 링크를 만들었습니다'); students(); }).catch(UB.oops); });
        } }, '새 링크');
        return h('tr', h('td', s.no), h('td', h('b', s.name), h('div.small', s.sid)),
          h('td', h('span.tag' + (s.pw === '바꿈' ? '.green' : '.yel'), s.pw), ' ', reset),
          h('td', '학생 ' + s.sDev + ' · 학부모 ' + s.pDev),
          h('td', s.parentLink ? h('button.btn.small.ghost', { onclick: copy(s.parentLink) }, '학부모 링크 복사') : '-', ' ', newP));
      });
      page(card('학생 ' + r.list.length + '명', null,
        r.list.length ? h('div.scroll', h('table.t', h('thead', h('tr', h('th', '번호'), h('th', '이름 · 학번'), h('th', '비밀번호'), h('th', '알림 기기'), h('th', '학부모'))), h('tbody', rows))) : h('p.empty', '명단이 비어 있습니다'),
        h('p.small', '학생 앱 주소 : ', h('b', r.shell), ' — 학생은 학번과 처음 비밀번호 1234 로 들어와 바꿉니다. 학부모 링크는 학생마다 다르니 그 학부모께만 보내 주세요.')),
      card('명단 넣기 · 고치기', null, h('form', { onsubmit: function (e) {
        e.preventDefault();
        UB.busy(pb, UB.api('t.studentsPaste', { text: paste.value })).then(function (x) {
          UB.toast('새로 ' + x.added + '명 · 고침 ' + x.updated + '명');
          if (x.skipped.length) alertBox('못 읽은 줄 : ' + x.skipped.join(' / ')); else students();
        }).catch(UB.oops);
      } }, h('p.small', '엑셀에서 [번호 · 이름 · 학번] 세 열을 복사해 붙여 넣으세요. 학번이 같으면 번호 · 이름을 고칩니다. 학생을 빼려면 구글 시트 "학생" 탭에서 줄을 지우세요.'), paste, h('div.btns', pb))));
    }).catch(failed);
  }
  function alertBox(text) { main.insertBefore(h('div.card.warn', text), main.firstChild); window.scrollTo(0, 0); }

  /* ───────── 설정 ───────── */

  function settings() {
    loading();
    UB.api('t.settings').then(function (r) {
      var inputs = {};
      var rows = r.list.map(function (s) {
        inputs[s.key] = h('input', { type: s.key === '나이스 인증키' ? 'password' : 'text', value: s.value || '' });
        return h('div', { style: { marginBottom: '8px' } }, h('label.f', s.key), inputs[s.key], s.note ? h('div.small', s.note) : null);
      });
      var save = h('button.btn', { type: 'submit' }, '설정 저장');
      var refresh = h('button.btn.gray', { type: 'button', onclick: function () { UB.busy(refresh, UB.api('t.refresh')).then(function () { roster = []; UB.toast('시트를 다시 읽었습니다'); }).catch(UB.oops); } }, '시트 다시 불러오기');
      var old = h('input', { type: 'password', autocomplete: 'current-password' });
      var pw1 = h('input', { type: 'password', autocomplete: 'new-password' });
      var pwBtn = h('button.btn', { type: 'submit' }, '비밀번호 바꾸기');
      var outAll = h('button.btn.gray', { onclick: function () { sure(outAll, '다른 기기를 모두 로그아웃할까요?', function () { UB.busy(outAll, UB.api('t.logoutAll')).then(function () { UB.toast('다른 기기의 선생님 로그인을 모두 풀었습니다'); }).catch(UB.oops); }); } }, '다른 기기 모두 로그아웃');
      var out = h('button.btn.danger', { onclick: function () { sure(out, '한 번 더 누르면 로그아웃', function () { UB.busy(out, UB.push.disable()).then(function () { UB.setToken(''); me = null; location.hash = ''; showLogin(); }); }); } }, '로그아웃');
      var test = h('button.btn.ghost', { onclick: function () { UB.busy(test, UB.push.sync(true).then(UB.push.test)).then(function (x) { UB.toast(x.sent ? '시험 알림을 보냈습니다' : '보내지 못했습니다', !x.sent); }).catch(UB.oops); } }, '이 기기에 시험 알림');
      var on = h('button.btn', { onclick: function () { UB.busy(on, UB.push.enable()).then(function () { UB.toast('이 기기에서 알림을 받습니다'); settings(); }).catch(UB.oops); } }, '🔔 이 기기에서 알림 받기');
      page(h('div.cols',
        card('학급 설정', h('a.small', { href: r.sheet, target: '_blank', rel: 'noopener' }, '구글 시트 열기'), h('form', { onsubmit: function (e) {
          e.preventDefault();
          var v = {};
          Object.keys(inputs).forEach(function (k) { v[k] = inputs[k].value; });
          UB.busy(save, UB.api('t.settingsSave', { values: v })).then(function () { UB.toast('저장했습니다'); }).catch(UB.oops);
        } }, rows, h('div.btns', save, refresh)), h('p.small', '구글 시트를 직접 고쳐도 됩니다 (10분 안에, 또는 [시트 다시 불러오기]를 누르면 바로 앱에 보입니다).')),
        h('div',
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
    }).catch(failed);
  }

  start();
})();
