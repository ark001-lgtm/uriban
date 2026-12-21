// 우리 반 : 학생 · 학부모 앱(s/)과 선생님 앱(t/)이 같이 쓰는 것 — 서버 부르기, 비밀번호 바꾸기, 알림 등록, 화면 도우미
(function () {
  'use strict';
  var UB = self.UB = self.UB || {};
  var KEY = 'uriban:' + (UB.APP || 's') + ':token';

  /* ───────── 로그인 표 ───────── */
  UB.token = function () { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  var LOG = 'uriban-' + (UB.APP || 's') + '-log';
  UB.setToken = function (t) {
    try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) { /* 사생활 보호 모드 */ }
    // 서비스 워커도 알 수 있게 (알림 등록이 바뀔 때 다시 등록하려고). 로그인을 한 번 더 적어 두는 곳도 된다
    if ('caches' in self) caches.open(LOG).then(function (c) { return t ? c.put('token', new Response(t)) : c.delete('token'); }).catch(function () {});
    if (t) UB.keep();
  };
  /** 로그인은 한 번만 : 기기가 저장 공간을 비울 때 이 사이트 것은 지우지 말라고 부탁한다 (크롬 · 사파리는 묻는 창 없이 정한다) */
  UB.keep = function () {
    if (UB.keep.done || !navigator.storage || !navigator.storage.persist || /Firefox/.test(navigator.userAgent)) return;
    UB.keep.done = true;
    navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).catch(function () {});
  };
  /** 앱을 열 때 : localStorage 가 비었으면 적어 둔 다른 곳(Cache)에서 로그인을 되살린다 */
  UB.restoreToken = function () {
    var t = UB.token();
    if (t || !('caches' in self)) return Promise.resolve(t);
    return caches.open(LOG).then(function (c) { return c.match('token'); }).then(function (r) { return r ? r.text() : ''; })
      .then(function (x) { if (x) { try { localStorage.setItem(KEY, x); } catch (e) { /* 그래도 이번에는 쓴다 */ } } return x || ''; })
      .catch(function () { return ''; });
  };

  /* ───────── 서버 부르기 ───────── */
  // text/plain 으로 보낸다 (구글 Apps Script 는 미리 묻는 요청(OPTIONS)을 받지 못한다)
  // 화면을 옮기면(UB.gen 이 바뀌면) 옮기기 전에 부른 것의 답은 버린다 : 늦게 온 답이 새 화면을 덮지 않게
  UB.gen = 0;
  UB.api = function (action, body) {
    var gen = UB.gen;
    var req = Object.assign({}, body || {}, { action: action, token: UB.token() });
    var once = function () {
      return fetch(self.UB_EXEC, { method: 'POST', body: JSON.stringify(req), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
        .then(function (r) { if (!r.ok) throw new Error('서버에 닿지 못했습니다 (' + r.status + ')'); return r.json(); });
    };
    return once().catch(function (e) {
      if (!navigator.onLine) throw new Error('인터넷이 끊겨 있습니다. 연결을 확인해 주세요.');
      return new Promise(function (ok) { setTimeout(ok, 1200); }).then(once);   // 잠깐 끊긴 것은 한 번 더
    }).catch(function (e) {
      throw new Error(e && /서버|인터넷/.test(e.message) ? e.message : '서버에 닿지 못했습니다. 잠시 뒤 다시 해 주세요.');
    }).then(function (j) {
      if (j.token) UB.setToken(j.token);
      if (gen !== UB.gen && j.ok) return new Promise(function () {});
      if (!j.ok) {
        var err = new Error(j.error || '오류가 났습니다.');
        err.login = !!j.login;
        if (j.login && action !== 'login' && UB.onLoginLost) UB.onLoginLost(err.message);
        throw err;
      }
      return j;
    });
  };

  /* ───────── 비밀번호 (기기에서 PBKDF2 20만 번 → 서버에는 비밀번호 글자가 가지 않는다) ───────── */
  var te = new TextEncoder();
  function b64url(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  UB.clientHash = function (sid, pw) {
    return crypto.subtle.importKey('raw', te.encode(String(pw).normalize('NFC')), 'PBKDF2', false, ['deriveBits']).then(function (key) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('uriban/pw/v1|' + String(sid).trim()), iterations: 200000 }, key, 256);
    }).then(b64url);
  };
  var COMMON = ['12345678', '123456789', '1234567890', '87654321', 'password', 'qwerty12', 'qwer1234', 'asdf1234', 'abcd1234', '1q2w3e4r', '1qaz2wsx', 'iloveyou', '11111111'];
  /** 새 비밀번호 규칙. 괜찮으면 '' */
  UB.pwProblem = function (pw, sid, min) {
    var s = String(pw || '');
    if (s.length < (min || 8)) return '비밀번호는 ' + (min || 8) + '글자 이상으로 정하세요.';
    if (s.length > 64) return '비밀번호가 너무 깁니다.';
    if (/^(.)\1+$/.test(s)) return '같은 글자만 되풀이하면 안 됩니다.';
    if (sid && s.indexOf(String(sid)) >= 0) return '학번이 들어가면 안 됩니다.';
    if (COMMON.indexOf(s.toLowerCase()) >= 0) return '너무 흔한 비밀번호입니다.';
    if (/^\d+$/.test(s) && s.length < 10) return '숫자만 쓰려면 10글자 이상으로 하세요.';
    return '';
  };

  /* ───────── 기기 ───────── */
  var ua = navigator.userAgent;
  UB.isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  UB.isAndroid = /Android/.test(ua);
  UB.standalone = (self.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  UB.deviceLabel = function () {
    var kind = /iPad/.test(ua) || (UB.isIOS && !/iPhone|iPod/.test(ua)) ? '아이패드' : /iPhone|iPod/.test(ua) ? '아이폰'
      : UB.isAndroid ? (/Mobile/.test(ua) ? '안드로이드 폰' : '안드로이드 태블릿') : /Windows/.test(ua) ? 'PC (윈도우)' : /Mac/.test(ua) ? '맥' : '기기';
    return kind + (UB.standalone ? ' · 앱' : ' · 브라우저');
  };

  /* ───────── 알림 ───────── */
  UB.push = {
    supported: function () { return 'serviceWorker' in navigator && 'PushManager' in self && 'Notification' in self; },
    state: function () { return UB.push.supported() ? Notification.permission : 'unsupported'; },
    key: null,
    getKey: function () {
      if (UB.push.key) return Promise.resolve(UB.push.key);
      return UB.api('vapid').then(function (j) {
        var k = j.key.replace(/-/g, '+').replace(/_/g, '/');
        var bin = atob(k + '==='.slice((k.length + 3) % 4));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return (UB.push.key = bytes);
      });
    },
    reg: function () { return navigator.serviceWorker.ready; },
    /** 알림 켜기 (버튼을 눌렀을 때만 : 브라우저가 묻는 창이 뜬다) */
    enable: function () {
      if (!UB.push.supported()) return Promise.reject(new Error(UB.isIOS && !UB.standalone ? '아이폰 · 아이패드는 먼저 [홈 화면에 추가]한 앱에서 알림을 켤 수 있습니다.' : '이 브라우저는 알림을 받을 수 없습니다.'));
      return Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error(p === 'denied' ? '알림이 막혀 있습니다. 브라우저(또는 휴대폰) 설정에서 이 사이트의 알림을 허용해 주세요.' : '알림을 허용하지 않았습니다.');
        return UB.push.sync(true);
      });
    },
    /** 이미 허용했으면 등록을 서버와 맞춘다 (앱을 열 때마다) */
    sync: function (force) {
      if (!UB.push.supported() || Notification.permission !== 'granted' || !UB.token()) return Promise.resolve(null);
      return UB.push.reg().then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub) return sub;
          return UB.push.getKey().then(function (key) { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); });
        });
      }).then(function (sub) {
        var last = sessionStorage.getItem('uriban:synced');
        if (!force && last === sub.endpoint) return sub;
        return UB.api('subscribe', { sub: sub.toJSON(), label: UB.deviceLabel() }).then(function () { sessionStorage.setItem('uriban:synced', sub.endpoint); return sub; });
      });
    },
    endpoint: function () {
      if (!UB.push.supported()) return Promise.resolve('');
      return navigator.serviceWorker.getRegistration().then(function (reg) { return reg ? reg.pushManager.getSubscription() : null; })
        .then(function (sub) { return sub ? sub.endpoint : ''; });
    },
    /** 로그아웃 때 : 이 기기의 알림 등록을 지운다 */
    disable: function () {
      return UB.push.endpoint().then(function (ep) {
        if (!ep) return;
        return UB.api('unsubscribe', { endpoint: ep }).catch(function () {}).then(function () {
          return navigator.serviceWorker.getRegistration().then(function (reg) { return reg && reg.pushManager.getSubscription(); }).then(function (s) { return s && s.unsubscribe(); });
        });
      }).catch(function () {}).then(function () { sessionStorage.removeItem('uriban:synced'); });
    },
    test: function () { return UB.push.endpoint().then(function (ep) { return UB.api('pushTest', { endpoint: ep }); }); },
  };

  /* ───────── 화면 도우미 ───────── */
  /** h('div.card', { onclick }, '글', h(...)) */
  UB.h = function (sel, attrs) {
    var m = String(sel).split(/(?=[.#])/);
    var el = document.createElement(m[0] || 'div');
    m.slice(1).forEach(function (p) { if (p[0] === '.') el.classList.add(p.slice(1)); else el.id = p.slice(1); });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs !== undefined && attrs !== null && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }   // 숫자 0 도 글자로
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k in el && k !== 'list' && k !== 'type') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) {
      list.forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) add(c); else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return el;
  };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  /** '2027-03-02' → '3/2 (화)' */
  UB.md = function (day, noDow) {
    if (!day) return '';
    var p = String(day).slice(0, 10).split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return (+p[1]) + '/' + (+p[2]) + (noDow ? '' : ' (' + DOW[d.getUTCDay()] + ')');
  };
  /** '2027-03-02 08:10' → '3/2 08:10' */
  UB.when = function (s) { return s ? UB.md(s, true) + (String(s).length > 10 ? ' ' + String(s).slice(11, 16) : '') : ''; };
  UB.today = function () { var d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10); };
  UB.addDays = function (day, n) { var p = day.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
  UB.size = function (n) { return n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; };

  /** 잠깐 뜨는 알림 글 */
  UB.toast = function (text, bad) {
    var t = document.getElementById('toast') || document.body.appendChild(UB.h('div#toast', { role: 'status' }));
    t.textContent = text;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(UB.toast.timer);
    UB.toast.timer = setTimeout(function () { t.className = ''; }, bad ? 4500 : 2500);
  };
  /** 버튼을 누르는 동안 막고 '...' 표시 → 끝나면 되돌림 */
  UB.busy = function (btn, promise) {
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '잠시만요…';
    return promise.then(function (v) { btn.disabled = false; btn.textContent = label; return v; }, function (e) { btn.disabled = false; btn.textContent = label; throw e; });
  };
  /** 오류는 화면에 알리고 삼킨다 */
  UB.oops = function (e) { if (e && !e.login) UB.toast((e && e.message) || String(e), true); };

  /** 첨부 파일 받기 → 파일로 열기 */
  UB.openFile = function (nid, f) {
    return UB.api('file', { nid: nid, fid: f.id }).then(function (j) {
      var bin = atob(j.data);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([bytes], { type: j.type }));
      var a = UB.h('a', { href: url, download: j.name, target: '_blank', rel: 'noopener' });
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 60000);
    });
  };

  /** 글 속 줄바꿈 · 주소를 살린 문단 */
  UB.para = function (text) {
    var box = UB.h('div.body');
    String(text || '').split('\n').forEach(function (line, i) {
      if (i) box.appendChild(document.createElement('br'));
      line.split(/(https?:\/\/[^\s<>"]+)/).forEach(function (part, j) {
        box.appendChild(j % 2 ? UB.h('a', { href: part, target: '_blank', rel: 'noopener' }, part) : document.createTextNode(part));
      });
    });
    return box;
  };

  /* ───────── 홈 화면 설치 ───────── */
  UB.installPrompt = null;
  self.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); UB.installPrompt = e; if (UB.onInstallable) UB.onInstallable(); });
  /** 설치 안내 카드 (이미 앱으로 열었으면 null) */
  UB.installCard = function (what) {
    if (UB.standalone) return null;
    var h = UB.h;
    if (UB.isIOS) {
      return h('div.card.tip', h('b', '📲 홈 화면에 앱으로 두기'),
        h('p', '사파리 아래(아이패드는 위)의 ', h('b', '공유 버튼 ⬆'), ' → ', h('b', '홈 화면에 추가'), ' → ', h('b', '추가'), '를 누르세요.'),
        h('p.small', '아이폰 · 아이패드는 홈 화면에 둔 앱에서만 ' + (what || '알림') + '을 받을 수 있습니다. 홈 화면의 아이콘으로 다시 들어와 로그인하세요.'));
    }
    var btn = h('button.btn', { type: 'button', hidden: !UB.installPrompt, onclick: function () {
      if (!UB.installPrompt) return;
      UB.installPrompt.prompt();
      UB.installPrompt.userChoice.then(function () { UB.installPrompt = null; btn.hidden = true; });
    } }, '앱 설치');
    UB.onInstallable = function () { btn.hidden = false; };
    return h('div.card.tip', h('b', '📲 홈 화면에 앱으로 두기'),
      h('p', UB.isAndroid ? '크롬 오른쪽 위 ⋮ 메뉴 → ' : '주소창 오른쪽의 설치 아이콘 또는 ⋮ 메뉴 → ', h('b', '앱 설치'), '(또는 홈 화면에 추가)를 누르세요.'),
      h('p.small', '앱으로 설치하면 알림에 크롬 대신 우리 반 아이콘이 보입니다.'), btn);
  };

  /** 자리 그림 (칠판이 위). pick(r, c) 를 주면 누를 수 있다 */
  UB.seatView = function (s, opt) {
    var h = UB.h;
    opt = opt || {};
    var cols = [];
    for (var c = 0; c < s.cols; c++) { if (c && s.pair > 1 && c % s.pair === 0) cols.push('10px'); cols.push('minmax(0, 1fr)'); }
    var grid = h('div.seats', { style: { gridTemplateColumns: cols.join(' ') } });
    s.grid.forEach(function (row, r) {
      row.forEach(function (x, c) {
        if (c && s.pair > 1 && c % s.pair === 0) grid.appendChild(h('div'));
        var mine = s.mine && s.mine.row === r + 1 && s.mine.col === c + 1;
        var cell = x === 'X' ? h('div.seat.x', '×') : h('div.seat' + (mine ? '.mine' : ''), x && x.no ? h('span.no', x.no) : null, x && x.name ? x.name : '');
        if (opt.onPick && x !== 'X') { cell.style.cursor = 'pointer'; cell.onclick = function () { opt.onPick(r, c, cell); }; }
        grid.appendChild(cell);
      });
    });
    return h('div', h('div.board-front', '칠판'), grid);
  };
})();
