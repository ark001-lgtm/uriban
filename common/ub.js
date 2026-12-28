// 우리 반 : 학생 앱(s/) · 학부모 앱(p/) · 선생님 앱(t/)이 같이 쓰는 것 — 서버 부르기, 비밀번호 바꾸기, 알림 등록, 화면 도우미
(function () {
  'use strict';
  var UB = self.UB = self.UB || {};
  var KEY = 'uriban:' + (UB.APP || 's') + ':token';

  /* ───────── 선생님의 '학생 · 학부모 화면 보기' ─────────
   * 선생님 화면 안(같은 주소의 iframe)에서 ?preview=1 로 열면 로그인 표와 받아 둔 내용을 이 창의 메모리에만 둔다.
   * 이 기기의 학생 로그인 · 저장해 둔 내용 · 알림 등록을 건드리지 않는다. 보내고 누르는 것도 되지만, 서버가 '연습'으로만 받아 진짜 자료에는 남지 않는다
   * (gas/Try.js, 2026-12-28 선생님 요청). 연습으로도 할 수 없는 요청은 여기서 멈춘다 (서버도 막는다). */
  UB.view = /[?&]preview=1(&|$)/.test(location.search) && self.parent !== self;
  function memStore() {
    var d = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
      setItem: function (k, v) { d[k] = String(v); },
      removeItem: function (k) { delete d[k]; },
      key: function (i) { return Object.keys(d)[i] || null; },
      get length() { return Object.keys(d).length; },
    };
  }
  var LS = UB.view ? memStore() : (function () { try { return self.localStorage; } catch (e) { return memStore(); } })();
  UB.ls = LS;
  /* 선생님 로그인은 더 조심 : 이 창(앱)에만 둔다 → 앱을 껐다 켜면 다시 로그인. 학생 · 학부모 로그인은 기기에 남아 계속 된다 */
  var TEACHER = UB.APP === 't' && !UB.view;
  var TS = TEACHER ? (function () { try { return self.sessionStorage; } catch (e) { return memStore(); } })() : LS;
  if (TEACHER) {   // 예전 판이 기기에 남긴 선생님 로그인은 지운다
    try { self.localStorage.removeItem(KEY); } catch (e) { /* 없어도 된다 */ }
    if ('caches' in self) caches.open('uriban-t-log').then(function (c) { return c.delete('token'); }).catch(function () {});
  }
  /* 기기에 남는 개인정보 줄이기 (2026-12-28 선생님 요청 : F12 로 볼 수 있는 것은 최대한 막기, 개인정보가 제일 중요)
   *  · 선생님 앱에서 받아 둔 내용(명단 · 상담 · 출결 …)은 모두 이 창에만 둔다 → 창을 닫으면 사라진다
   *  · 학생 · 학부모 앱도 대화 · 출결 · 상담 · 자리표(친구 이름) · 글 내용은 이 창에만. 기기에는 처음 화면을 바로 띄울 것만 남긴다 (홈은 출결 · 상담을 빼고) */
  var PS = UB.view ? LS : (function () { try { return self.sessionStorage; } catch (e) { return memStore(); } })();
  var PRIV = /^(chat|att|counsel|contacts|post|board|seats|notice(\{|$))/;
  var VIEW_READ = ['hello', 'me', 'home', 'notices', 'notice', 'calendar', 'board', 'post', 'seats', 'attendance', 'contacts', 'file', 'many', 'chat', 'attReqs', 'counsel', 'timetable'];
  var VIEW_DO = ['answer', 'chatSend', 'attReqSend', 'attReqCancel', 'counselBook', 'counselCancel', 'counselWait', 'calSave', 'calDel', 'password'];

  /* ───────── F12 (개발자 도구) 막기 (2026-12-28 선생님 요청) ─────────
   * F12 · Ctrl+Shift+I/J/C(맥은 ⌘⌥) · 소스 보기(Ctrl+U) · 페이지 저장(Ctrl+S)을 막는다. 학생 · 학부모 화면은 마우스 오른쪽 단추(검사)도 막는다.
   * 브라우저 메뉴로는 여전히 열 수 있다 → 볼 수 있는 것 자체를 줄이는 것(위의 PS, 서버의 권한 확인)이 먼저고 이것은 덤이다 */
  UB.devKey = function (ev) {
    var c = ev.code || '', n = ev.keyCode;
    if (c === 'F12' || ev.key === 'F12' || n === 123) return 'F12';
    if (!ev.ctrlKey && !ev.metaKey) return '';
    if (ev.shiftKey || (ev.metaKey && ev.altKey)) return /^Key[IJCKE]$/.test(c) || (!c && /^(73|74|67|75|69)$/.test(String(n))) || (ev.altKey && c === 'KeyU') ? '도구' : '';
    return ev.altKey ? '' : c === 'KeyU' || (!c && n === 85) ? '소스' : c === 'KeyS' || (!c && n === 83) ? '저장' : '';
  };
  /** w : 이 창, 또는 안에 띄운 같은 주소의 창(수업 자료) */
  UB.blockDev = function (w) {
    try {
      w.addEventListener('keydown', function (ev) {
        var k = UB.devKey(ev);
        if (!k) return;
        ev.preventDefault();
        if (k !== '저장') ev.stopImmediatePropagation();
      }, true);
    } catch (e) { /* 주소가 다른 창에는 넣을 수 없다 */ }
  };
  UB.blockDev(self);
  if (UB.APP !== 't') self.addEventListener('contextmenu', function (ev) {   // 손가락 · 펜슬로 길게 누르는 것(글 고르기 · 붙여넣기)은 그대로
    if (ev.pointerType ? ev.pointerType === 'mouse' : !!(self.matchMedia && self.matchMedia('(pointer: fine)').matches)) ev.preventDefault();
  }, true);
  if (!UB.view && self.console) console.log('%c멈추세요', 'font-size:28px;font-weight:700;color:#b3261e', '\n남이 알려 준 글을 여기에 붙여 넣으면 내 정보가 새어 나갈 수 있습니다.');

  /* ───────── 로그인 표 ───────── */
  UB.token = function () { try { return TS.getItem(KEY) || ''; } catch (e) { return ''; } };
  var LOG = 'uriban-' + (UB.APP || 's') + '-log';
  UB.setToken = function (t) {
    var before = owner();
    try { if (t) TS.setItem(KEY, t); else TS.removeItem(KEY); } catch (e) { /* 사생활 보호 모드 */ }
    if (!t || (before && before !== owner())) {   // 로그아웃 · 다른 사람이 로그인 → 저장해 둔 화면 내용을 지운다
      UB.forgetSaved();
      try { sessionStorage.removeItem('uriban:synced'); } catch (e) { /* 다시 로그인하면 알림도 다시 등록하게 */ }
    }
    if (!t) { if (UB.names) UB.names.shut(); if (!UB.view) keepHak(''); }
    if (UB.view || TEACHER) return;   // 선생님 로그인은 다른 곳(Cache)에 적어 두지 않는다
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
    if (t || UB.view || TEACHER || !('caches' in self)) return Promise.resolve(t).then(checkHak);
    return caches.open(LOG).then(function (c) { return c.match('token'); }).then(function (r) { return r ? r.text() : ''; })
      .then(function (x) { if (x) { try { LS.setItem(KEY, x); } catch (e) { /* 그래도 이번에는 쓴다 */ } } return x || ''; })
      .catch(function () { return ''; }).then(checkHak);
  };

  /** 로그인한 사람 ('s:20301', 'p:20301', 't:t') — 저장해 둔 내용이 그 사람 것인지 확인하려고 */
  function owner() {
    var p = UB.token().split('.')[1];
    if (!p) return '';
    try { var o = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))); return o.r + ':' + o.u; } catch (e) { return ''; }
  }

  /* ───────── 이름 보호를 켠 학년의 학생 · 학부모 화면 (2026-12-28, gas/Token.js) ─────────
   * 서버는 토큰만 안다. 학생 화면은 이 기기가 기억하는 내 학번으로 바꿔 보이고, 다른 학생은 '학생', 학부모 화면의 아이는 '우리 아이'로 보인다 */
  var HAK = 'uriban:' + (UB.APP || 's') + ':hak', TOK = /@{0,2}S-[A-HJKMNP-Z2-9]{7}/g;
  function ownTok() { var u = owner().slice(2); return /^S-/.test(u) ? u : ''; }
  /** 내 학번을 기기에 (로그인 표와 같은 두 곳에) */
  function keepHak(v) {
    try { if (v) LS.setItem(HAK, v); else LS.removeItem(HAK); } catch (e) { /* 이번만 */ }
    if (!TEACHER && 'caches' in self) caches.open(LOG).then(function (c) { return v ? c.put('hak', new Response(v)) : c.delete('hak'); }).catch(function () {});
  }
  function ownHak(t) {
    try { if (UB.view) { var l = JSON.parse(self.sessionStorage.getItem('uriban:t:names') || '{}')[t]; return l ? l.h : ''; } return LS.getItem(HAK) || ''; } catch (e) { return ''; }
  }
  /** 학번을 잃어버린 학생 기기는 다시 로그인한다 (비밀번호를 바꿀 때 학번이 있어야 한다) */
  function checkHak(t) {
    if (!t || TEACHER || UB.view || UB.APP === 'p' || !ownTok() || ownHak()) return t;
    var lost = function () { UB.setToken(''); return ''; };
    if (!('caches' in self)) return lost();
    return caches.open(LOG).then(function (c) { return c.match('hak'); }).then(function (r) { return r ? r.text() : ''; }).then(function (v) { if (!v) return lost(); keepHak(v); return t; }, lost);
  }
  UB.anon = function () { return !!ownTok(); };
  function mine(action, j, body) {
    var own = TEACHER ? '' : ownTok();
    if (!own) return j;
    if (action === 'login' && body && body.sid) keepHak(String(body.sid));
    var hak = action === 'login' && body && body.sid ? String(body.sid) : ownHak(own), me = UB.APP === 'p' ? '우리 아이' : hak || '나';
    return JSON.parse(JSON.stringify(j).replace(TOK, function (t) {
      var b = t.replace(/^@+/, '');
      return b === own ? (b === t ? hak || b : me) : b === t ? b : '학생';
    }));
  }

  /* ───────── 서버 부르기 ───────── */
  // text/plain 으로 보낸다 (구글 Apps Script 는 미리 묻는 요청(OPTIONS)을 받지 못한다)
  // 화면을 옮길 때마다 UB.gen 이 바뀐다 : UB.get 은 옮기기 전에 부른 것의 답으로 새 화면을 덮지 않는다
  UB.gen = 0;
  /** 요청 번호 : 답을 못 받아 다시 보낼 때 같은 번호면 서버가 한 번만 한다 (대화가 두 번 가지 않게) */
  UB.rid = function () { var s = ''; while (s.length < 16) s += Math.random().toString(36).slice(2); return s.slice(0, 16); };
  /** 서버 시계로 지금 (기기 시계가 틀려도 '예약 시작 시각'까지 남은 시간이 맞게) */
  UB.skew = 0;
  UB.now = function () { return Date.now() + UB.skew; };
  UB.api = function (action, body) {
    if (UB.view && VIEW_READ.indexOf(action) < 0 && VIEW_DO.indexOf(action) < 0) {
      var no = new Error('미리 보기에서는 할 수 없는 일입니다.');
      no.view = true;
      return Promise.reject(no);
    }
    var used = UB.token(), was = owner(), again = arguments[2] === true;
    var req = Object.assign({ rid: UB.rid() }, (UB.lens ? UB.lens.out(action, body) : body) || {}, { action: action, token: used });
    var names = function (j) { return UB.lens ? UB.lens.into(action, j, body) : mine(action, j, body); };
    var once = function () {
      return fetch(self.UB_EXEC, { method: 'POST', body: JSON.stringify(req), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
        .then(function (r) { if (!r.ok) throw new Error('서버에 닿지 못했습니다 (' + r.status + ')'); return r.json(); });
    };
    return once().catch(function (e) {
      if (!navigator.onLine) throw new Error('인터넷이 끊겨 있습니다. 연결을 확인해 주세요.');
      return new Promise(function (ok) { setTimeout(ok, 900 + Math.random() * 1600); }).then(once);   // 잠깐 끊긴 것은 한 번 더 (모두 같은 때에 다시 몰리지 않게 조금씩 다르게)
    }).catch(function (e) {
      var bad = new Error(e && /서버|인터넷/.test(e.message) ? e.message : '서버에 닿지 못했습니다. 잠시 뒤 다시 해 주세요.');
      bad.net = true;   // 됐는지 안 됐는지 모른다
      throw bad;
    }).then(function (j) {
      if (j.now) UB.skew = j.now - Date.now();
      // 답을 기다리는 동안 로그인이 새것으로 바뀌었으면 (비밀번호 바꾸기 · 로그인 늘리기) 늦게 온 예전 답이 새 로그인을 지우거나 덮지 않게
      var changed = UB.token() !== used;
      if (j.token && !changed) UB.setToken(j.token);
      if (!j.ok) {
        if (j.login && changed && UB.token() && owner() === was && !again) return api(action, body, true);   // 새 로그인으로 한 번 더
        j = names(j);
        var err = new Error(j.error || '오류가 났습니다.');
        err.data = j; err.busy = !!j.busy;
        err.login = !!j.login && !changed;
        if (err.login && action !== 'login' && UB.onLoginLost) UB.onLoginLost(err.message);
        throw err;
      }
      if (UB.view && VIEW_DO.indexOf(action) >= 0) self.parent.postMessage({ type: 'ub-did' }, location.origin);   // 옆의 [선생님 쪽] 칸이 바로 받아 오게
      return names(j);
    });
  };
  var api = UB.api;

  /**
   * 한꺼번에 몰리는 일(상담 예약) : 차례가 오지 않았거나(busy) 서버에 닿지 못하면(net) 저절로 다시 보낸다.
   * 사람마다 다른 때에, 갈수록 더 띄워서. 다시 보낼 때마다 say(몇 번째). 끝내 안 되면 마지막 오류를 돌려준다.
   */
  UB.patient = function (action, body, say) {
    var req = Object.assign({ rid: UB.rid() }, body), t0 = Date.now(), n = 0;
    var go = function () {
      return UB.api(action, req).catch(function (e) {
        if (!(e.busy || e.net) || !navigator.onLine || n >= 5 || Date.now() - t0 > 60000) throw e;
        n++;
        if (say) say(n);
        return new Promise(function (ok) { setTimeout(ok, 500 * n + Math.random() * 2000); }).then(go);
      });
    };
    return go();
  };

  /* ───────── 기다림 없이 보이기 ─────────
   * 구글 서버는 한 번 부를 때마다 1~2초 걸린다. 그래서
   *  ① 화면 내용을 이 기기에 적어 두었다가 다음에 열 때 먼저 보여 주고, 새것이 오면 조용히 바꾼다 (UB.get)
   *  ② 다른 화면 내용은 한 번에 묶어 미리 받아 둔다 (UB.prefetch)
   * 로그아웃하거나 다른 사람이 로그인하면 지운다. 앱 화면 파일 자체는 서비스 워커가 기기에 둔다 (sw-core.js). */
  var SKEY = 'uriban:' + (UB.APP || 's') + ':s:';
  UB.keyOf = function (action, body) { return action + (body && Object.keys(body).length ? JSON.stringify(body) : ''); };
  UB.saved = function (key) {
    try { var s = JSON.parse(PS.getItem(SKEY + key) || (TEACHER ? '' : LS.getItem(SKEY + key)) || 'null'); return s && s.o === owner() ? s : null; } catch (e) { return null; }
  };
  UB.save = function (key, data) {
    var clean = Object.assign({}, data);
    delete clean.token; delete clean.ok; delete clean.now;
    var now = Date.now(), put = function () {
      var rec = function (d, at) { return JSON.stringify({ o: owner(), at: at, data: d }); };
      if (PS === LS) return LS.setItem(SKEY + key, rec(clean, now));   // 화면 보기 : 기억에만
      var priv = TEACHER || PRIV.test(key);
      if (priv || key === 'home') PS.setItem(SKEY + key, rec(clean, now));
      // 홈 : 기기에는 출결 · 상담을 뺀 것만. at 이 0 이라 다음에 열 때 꼭 새로 받는다
      if (!priv) LS.setItem(SKEY + key, key === 'home' ? rec(Object.assign({}, clean, { att: [], attWait: 0, counsel: null, counselSoon: '' }), 0) : rec(clean, now));
    };
    try { put(); } catch (e) {
      UB.forgetSaved();   // 기기 저장 공간이 차면 비우고 다시
      try { put(); } catch (x) { /* 저장 못 해도 화면은 된다 */ }
    }
    return clean;
  };
  /** prefix 로 시작하는 저장해 둔 것 모두 [{ key, data }] (찾기에서 씀) */
  UB.savedAll = function (prefix) {
    var out = [], seen = {};
    boxes().forEach(function (box) {
      try {
        for (var i = 0; i < box.length; i++) {
          var k = box.key(i);
          if (!k || seen[k] || k.indexOf(SKEY + prefix) !== 0) continue;
          var s = UB.saved(k.slice(SKEY.length));
          seen[k] = 1;
          if (s) out.push({ key: k.slice(SKEY.length), data: s.data });
        }
      } catch (e) { /* 없어도 된다 */ }
    });
    return out;
  };
  /** 방금 바꾼 것 : 저장해 둔 것은 그대로 바로 보이되, 다음에 열 때 서버에 꼭 다시 묻게 (key 로 시작하는 것 모두) */
  UB.stale = function () {
    var pre = Array.prototype.slice.call(arguments);
    boxes().forEach(function (box) {
      try {
        for (var i = 0; i < box.length; i++) {
          var k = box.key(i);
          if (!k || k.indexOf(SKEY) !== 0) continue;
          var name = k.slice(SKEY.length);
          if (!pre.some(function (p) { return name.indexOf(p) === 0; })) continue;
          var s = JSON.parse(box.getItem(k) || 'null');
          if (s && s.at) { s.at = 0; box.setItem(k, JSON.stringify(s)); }
        }
      } catch (e) { /* 없어도 된다 */ }
    });
  };
  /** 저장해 둔 내용을 바로 고친다 (방금 쓴 것을 기다림 없이 보이게) */
  UB.patchSaved = function (key, fn) { var s = UB.saved(key); if (s) { fn(s.data); UB.save(key, s.data); } };
  UB.forgetSaved = function () { boxes().forEach(function (box) { drop(box, function () { return true; }); }); };
  function boxes() { return PS === LS ? [LS] : [PS, LS]; }
  function drop(box, fn) {
    try {
      for (var i = box.length - 1; i >= 0; i--) { var k = box.key(i); if (k && k.indexOf(SKEY) === 0 && fn(k.slice(SKEY.length))) box.removeItem(k); }
    } catch (e) { /* 없어도 된다 */ }
  }
  if (!UB.view) drop(LS, function (key) { return TEACHER || PRIV.test(key); });   // 예전 판(화면 25 까지)이 기기에 남긴 것을 지운다
  function same(p) { return p; }
  /**
   * 읽기 : 저장해 둔 것이 있으면 바로 draw(내용, true). 서버에서 새것이 오면 다를 때만 draw(내용, false).
   * opt.fresh(ms) 안에 받아 둔 것이면 서버에 묻지 않는다 (기본 30초). opt.always : 언제나 묻는다.
   */
  UB.get = function (action, body, draw, opt) {
    opt = opt || {};
    var key = UB.keyOf(action, body);
    var s = UB.saved(key);
    var gen = UB.gen;
    if (s) draw(s.data, true);
    if (s && !opt.always && Date.now() - s.at < (opt.fresh || 30000)) return Promise.resolve(s.data);
    return (s ? barred : same)(UB.api(action, body)).then(function (j) {
      var data = UB.save(key, j);
      if (gen !== UB.gen) return data;   // 그 사이 다른 화면으로 옮김
      if (s && JSON.stringify(s.data) === JSON.stringify(data)) return data;
      if (s && UB.dirty()) { UB.newer(function () { draw(data, false); }); return data; }
      draw(data, false);
      return data;
    }, function (e) {
      if (gen !== UB.gen) return new Promise(function () {});
      if (s && !e.login) { UB.toast('인터넷이 잘 안 됩니다. 저장해 둔 내용을 보여 드립니다.', true); return s.data; }
      throw e;
    });
  };
  /** 여러 가지를 한 화면에 : UB.get 과 같되 [[요청, 내용], ...] 을 한 번에 묶어 받는다. draw([내용...], 저장해둔것인지) */
  UB.getMany = function (calls, draw, opt) {
    opt = opt || {};
    var keys = calls.map(function (c) { return UB.keyOf(c[0], c[1]); });
    var saved = keys.map(UB.saved);
    var all = saved.every(Boolean);
    var gen = UB.gen;
    var old = all ? saved.map(function (s) { return s.data; }) : null;
    if (all) draw(old, true);
    if (all && !opt.always && saved.every(function (s) { return Date.now() - s.at < (opt.fresh || 30000); })) return Promise.resolve(old);
    return (all ? barred : same)(UB.api('many', { calls: calls })).then(function (j) {
      var datas = keys.map(function (k, i) {
        var r = j.results && j.results[i];
        if (!r || !r.ok) throw new Error((r && r.error) || '불러오지 못했습니다');
        return UB.save(k, r);
      });
      if (gen !== UB.gen) return datas;
      if (all && JSON.stringify(old) === JSON.stringify(datas)) return datas;
      if (all && UB.dirty()) { UB.newer(function () { draw(datas, false); }); return datas; }
      draw(datas, false);
      return datas;
    }, function (e) {
      if (gen !== UB.gen) return new Promise(function () {});
      if (all && !e.login) { UB.toast('인터넷이 잘 안 됩니다. 저장해 둔 내용을 보여 드립니다.', true); return old; }
      throw e;
    });
  };
  /** 다른 화면 내용을 한 번에 미리 받아 둔다. calls = [[요청, 내용], ...] (maxAge 안에 받아 둔 것은 빼고) */
  UB.prefetch = function (calls, maxAge) {
    var need = calls.filter(function (c) { var s = UB.saved(UB.keyOf(c[0], c[1])); return !s || Date.now() - s.at > (maxAge || 60000); });
    if (!need.length || !UB.token()) return Promise.resolve(0);
    return UB.api('many', { calls: need }).then(function (j) {
      need.forEach(function (c, i) { var r = j.results && j.results[i]; if (r && r.ok) UB.save(UB.keyOf(c[0], c[1]), r); });
      return need.length;
    }).catch(function () { return 0; });
  };
  /** 쓰고 있는 중인지 (글을 치는 중에는 새 내용으로 화면을 바꾸지 않는다) */
  // data-free 안의 칸(빠른 추가 · 찾기)은 화면을 새로 그려도 남아 있으므로 빼고 센다
  var free = function (el) { return !!(el && el.closest && el.closest('[data-free]')); };
  // 체크 · 고르기처럼 누르면 바로 끝나는 것은 "쓰는 중"이 아니다
  var typing = function (el) { return el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file|range|color)$/.test(el.type)); };
  document.addEventListener('input', function (e) { var m = document.getElementById('main'); if (m && m.contains(e.target) && !free(e.target) && typing(e.target)) m.dataset.dirty = '1'; }, true);
  UB.dirty = function () {
    var m = document.getElementById('main');
    var a = document.activeElement;
    if (UB.lessons && UB.lessons.isOpen()) return true;   // 수업 화면을 펴 둔 동안에는 저절로 새로 고치지 않는다 (필기가 사라지지 않게)
    if (!m) return false;
    // 로그인 화면 : 칸에 커서만 있고 아직 안 적었으면 쓰는 중이 아니다 (새 판이 바로 들어오게. 2026-12-28)
    var lf = m.querySelector('form[data-login]');
    if (lf) return !!m.dataset.dirty && [].some.call(lf.querySelectorAll('input'), function (x) { return !!x.value; });
    if (m.dataset.dirty) return true;
    return !!(a && m.contains(a) && !free(a) && a.tagName !== 'SELECT' && typing(a));
  };
  /**
   * 앱 파일 기억(서비스 워커)을 켠다. 새 판이 올라가면 :
   *  · 앱을 켜 두어도 5분마다 · 다시 볼 때마다 · 인터넷이 돌아올 때마다 새 판이 있는지 묻고 ([새 버전 확인]을 누르면 바로)
   *  · 새 판이 깔리면 한 번 저절로 새로 고친다 (글을 쓰는 중이면 위에 띠를 보이고, 누르면 새로 고침)
   */
  UB.waiting = false;
  /** 로그인을 막 마쳤을 때 : 기다리던 새 판이 있으면 그것으로 다시 연다 (로그인은 그대로 남는다). 다시 열면 true */
  UB.renew = function () { if (!UB.waiting) return false; UB.waiting = false; location.reload(); return true; };
  UB.swStart = function () {
    if (!('serviceWorker' in navigator)) return;
    var sw = navigator.serviceWorker;
    var had = !!sw.controller;   // 처음 깔릴 때는 새로 고칠 것이 없다
    var done = false;
    sw.addEventListener('controllerchange', function () {
      if (!had || done) return;
      done = true;
      if (!UB.dirty()) return location.reload();
      UB.waiting = true;   // 로그인하던 중이면 로그인이 끝나는 대로 새 판으로 (UB.renew)
      var bar = document.getElementById('newer') || document.body.appendChild(UB.h('button#newer', { type: 'button' }));
      bar.textContent = '↻ 앱이 새로 바뀌었습니다 · 눌러서 새로 고침';
      bar.hidden = false;
      bar.onclick = function () { location.reload(); };
    });
    sw.addEventListener('message', function (e) { if (e.data && e.data.go) location.hash = e.data.go.replace(/^[^#]*/, ''); });
    setTimeout(heal, 60000);
    sw.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      var last = Date.now();
      var check = function () {
        if (document.visibilityState !== 'visible' || Date.now() - last < 15000) return;
        last = Date.now();
        reg.update().catch(function () {});
      };
      setInterval(check, 5 * 60000);
      document.addEventListener('visibilitychange', check);
      ['pageshow', 'focus', 'online'].forEach(function (n) { addEventListener(n, check); });
    }).catch(function () {});
  };
  /** 새 판이 깔리고 1분 뒤 한 번만 : 파일을 다시 견주어 본다 (올리는 바로 그 순간에 받아서 예전 파일이 섞였을 때를 위해) */
  function heal() {
    var K = 'uriban:' + UB.APP + ':heal';
    UB.swVer().then(function (v) {
      if (!v || localStorage.getItem(K) === String(v)) return null;
      return caches.open('uriban-' + UB.APP + '-v' + v).then(function (c) {
        return c.keys().then(function (l) {
          return Promise.all(l.map(function (q) {
            var u = new URL(q.url); u.search = '?fresh=1';
            return fetch(u.href, { cache: 'no-cache' }).then(function (r) { return r.ok ? c.put(q, r) : null; });
          }));
        });
      }).then(function () { localStorage.setItem(K, String(v)); });
    }).catch(function () { /* 다음에 열 때 다시 */ });
  }
  /** 새 판이 있는지 바로 묻는다 → true : 받는 중 (다 받으면 저절로 새로 고친다) · false : 지금이 가장 새 판 */
  UB.swCheck = function () {
    if (!('serviceWorker' in navigator)) return Promise.resolve(false);
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return false;
      return reg.update().then(function (r) { r = r || reg; return !!(r.installing || r.waiting); });
    });
  };
  /** 이 기기에 깔린 화면 번호 (sw.js 의 cache 번호) */
  UB.swVer = function () {
    if (!self.caches) return Promise.resolve('');
    return caches.keys().then(function (l) {
      var n = l.map(function (k) { var m = new RegExp('^uriban-' + UB.APP + '-v(\\d+)$').exec(k); return m ? +m[1] : 0; });
      return Math.max.apply(null, n.concat(0)) || '';
    }).catch(function () { return ''; });
  };
  /** 새 내용이 왔는데 쓰는 중이면 : 위에 [새 내용 보기] 띠 */
  UB.newer = function (fn) {
    var bar = document.getElementById('newer') || document.body.appendChild(UB.h('button#newer', { type: 'button' }));
    bar.textContent = '↻ 새 내용이 있습니다 · 눌러서 보기';
    bar.hidden = false;
    bar.onclick = function () { bar.hidden = true; fn(); };
  };
  /** 화면을 새로 그릴 때 (앱의 page() 가 부른다) */
  UB.cleared = function () {
    var m = document.getElementById('main');
    if (m) delete m.dataset.dirty;
    var bar = document.getElementById('newer');
    if (bar) bar.hidden = true;
  };
  /* ───────── 로딩 화면 (2026-12-24 선생님 요청) ─────────
   *  · 앱을 열 때 : index.html 의 첫 화면 (.splash)
   *  · 처음 여는 화면 : 가운데 로딩 카드 + 빈 틀 (UB.skeleton)
   *  · 저장 · 보내기처럼 누른 일이 0.4초 넘게 걸릴 때 : 가운데 로딩창 (UB.load, UB.busy 가 저절로 띄움)
   *  · 저장해 둔 내용을 보이면서 새것을 받을 때 : 맨 위 줄 아래의 가는 막대 (body.fetching). 내용은 이미 보이므로 가리지 않는다 */
  UB.spin = function () { return UB.h('span.spin', { 'aria-hidden': 'true' }); };
  /** 카드 안의 작은 자리에 쓰는 '불러오는 중' */
  UB.wait = function () { return UB.h('p.empty.wait', UB.spin(), '불러오는 중…'); };
  var loads = [];
  function loadPaint() {
    var on = loads.filter(function (x) { return x.on; }), last = on[on.length - 1], box = document.getElementById('loading');
    if (!last) { if (box) box.hidden = true; return; }
    if (!box) box = document.body.appendChild(UB.h('div#loading', { role: 'status', 'aria-live': 'polite' }));
    box.textContent = '';
    box.appendChild(UB.h('div.ldbox', UB.spin(), UB.h('b', last.text), last.sub ? UB.h('span.small', last.sub) : null));
    box.className = last.block ? 'block' : '';
    box.hidden = false;
  }
  /** 로딩창을 띄운다 → 끝났을 때 부를 함수. opt : { wait(ms, 이보다 빨리 끝나면 안 보임), sub(작은 글), block(끝날 때까지 다른 것을 못 누르게) } */
  UB.load = function (text, opt) {
    opt = opt || {};
    var it = { text: text || '처리하는 중…', sub: opt.sub || '', block: !!opt.block, on: false };
    loads.push(it);
    var t1 = setTimeout(function () { it.on = true; loadPaint(); }, opt.wait === undefined ? 400 : opt.wait);
    var t2 = setTimeout(function () { if (!it.sub) { it.sub = '조금 오래 걸리고 있습니다. 이 화면을 그대로 두세요.'; loadPaint(); } }, 8000);
    return function () { clearTimeout(t1); clearTimeout(t2); loads = loads.filter(function (x) { return x !== it; }); loadPaint(); };
  };
  function loadWord(label) {
    return /지우|삭제|빼기|취소/.test(label) ? '지우는 중…' : /보내|알리기|신청/.test(label) ? '보내는 중…' : /로그인|들어가/.test(label) ? '들어가는 중…'
      : /저장|넣기|추가|올리|만들|적기|바꾸/.test(label) ? '저장하는 중…' : /열기|보기|열어/.test(label) ? '여는 중…' : '처리하는 중…';
  }
  var fetching = 0, fetchTimer = 0;
  function fetchBar(d) {
    fetching = Math.max(0, fetching + d);
    clearTimeout(fetchTimer);
    if (!fetching) { document.body.classList.remove('fetching'); return; }
    fetchTimer = setTimeout(function () { document.body.classList.add('fetching'); }, 500);
  }
  /** 새것을 받는 동안 위에 가는 막대 */
  function barred(p) { fetchBar(1); return p.then(function (v) { fetchBar(-1); return v; }, function (e) { fetchBar(-1); throw e; }); }
  /** 처음 받는 동안 보이는 것 : 로딩 카드와 빈 틀 */
  UB.skeleton = function (text) {
    return UB.h('div', { 'aria-busy': 'true' },
      UB.h('div.ldcard', { role: 'status' }, UB.spin(), UB.h('b', text || '불러오는 중…'), UB.h('span.small.late', '조금만 기다려 주세요. 곧 나옵니다.')),
      UB.h('div.card.skel'), UB.h('div.card.skel.short'));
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
  /** 교과 앱(학업 관리 · 에세이 · 실험)과 같은 비밀번호 값 : 글자 그대로 SHA-256, 16진수 (수업만 듣는 학생 로그인 · 비밀번호 바꾸기) */
  UB.schoolHash = function (pw) {
    return crypto.subtle.digest('SHA-256', te.encode(String(pw))).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    });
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
  /**
   * 다른 앱(교과 앱)을 새 창으로 : 누르자마자 빈 창을 열어 두고(창 막힘을 피하려고) 링크가 오면 그 창을 옮긴다.
   * get() → 링크 주소(Promise). 창을 못 열었으면(막힘 · 아이폰 홈 화면 앱) 눌러서 여는 [열기] 링크를 돌려준다.
   */
  /** 새 창이 열리는 동안 보일 것 (그 창에는 우리 모양 파일이 없다) */
  UB.LOADING_HTML = '<style>@keyframes r{to{transform:rotate(360deg)}}body{margin:0;background:#F8F7FC}@media (prefers-reduced-motion:reduce){i{animation-duration:3s!important}}</style>'
    + '<div role="status" style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font:600 18px system-ui,sans-serif;color:#292535">'
    + '<i style="width:44px;height:44px;box-sizing:border-box;border-radius:50%;border:5px solid #E8E4F0;border-top-color:#6B4BA6;animation:r .9s linear infinite"></i>여는 중…</div>';
  UB.openLink = function (get, label) {
    var w = null;
    if (!(UB.isIOS && UB.standalone)) {
      try { w = window.open('', '_blank'); } catch (e) { w = null; }
      if (w) { try { w.opener = null; w.document.title = '여는 중…'; w.document.body.innerHTML = UB.LOADING_HTML; } catch (e) { /* 그래도 옮길 수는 있다 */ } }
    }
    return Promise.resolve().then(get).then(function (url) {
      if (w && !w.closed) { w.location.replace(url); return null; }
      return UB.h('a.btn', { href: url, target: '_blank', rel: 'noopener' }, label || '열기');
    }, function (e) { if (w) { try { w.close(); } catch (x) { /* 이미 닫힘 */ } } throw e; });
  };
  UB.isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  UB.isAndroid = /Android/.test(ua);
  UB.standalone = (self.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  UB.deviceLabel = function () {
    var kind = /iPad/.test(ua) || (UB.isIOS && !/iPhone|iPod/.test(ua)) ? '아이패드' : /iPhone|iPod/.test(ua) ? '아이폰'
      : UB.isAndroid ? (/Mobile/.test(ua) ? '안드로이드 폰' : '안드로이드 태블릿') : /Windows/.test(ua) ? 'PC (윈도우)' : /Mac/.test(ua) ? '맥' : '기기';
    return kind + (UB.standalone ? ' · 앱' : ' · 브라우저');
  };

  /* ───────── 알림 ───────── */
  var NOPUSH = 'uriban:' + (UB.APP || 's') + ':nopush';
  UB.push = {
    supported: function () { return !UB.view && 'serviceWorker' in navigator && 'PushManager' in self && 'Notification' in self; },
    /** granted · default · denied · unsupported · off (허용했지만 이 기기에서 껐음) */
    state: function () { return !UB.push.supported() ? 'unsupported' : Notification.permission === 'granted' && UB.push.isOff() ? 'off' : Notification.permission; },
    /** [이 기기 알림 끄기]를 눌렀는지 : 앱을 다시 열어도 저절로 켜지지 않게 이 기기에 적어 둔다 */
    isOff: function () { try { return self.localStorage.getItem(NOPUSH) === '1'; } catch (e) { return false; } },
    setOff: function (off) { try { if (off) self.localStorage.setItem(NOPUSH, '1'); else self.localStorage.removeItem(NOPUSH); } catch (e) { /* 이번만 */ } },
    turnOff: function () { return UB.push.disable().then(function () { UB.push.setOff(true); }); },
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
        UB.push.setOff(false);
        return UB.push.sync(true);
      });
    },
    /** 이미 허용했으면 등록을 서버와 맞춘다 (앱을 열 때마다) */
    sync: function (force) {
      if (!UB.push.supported() || Notification.permission !== 'granted' || UB.push.isOff() || !UB.token()) return Promise.resolve(null);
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
      UB.push.setOff(false);
      return UB.push.endpoint().then(function (ep) {
        if (!ep) return;
        return UB.api('unsubscribe', { endpoint: ep }).catch(function () {}).then(function () {
          return navigator.serviceWorker.getRegistration().then(function (reg) { return reg && reg.pushManager.getSubscription(); }).then(function (s) { return s && s.unsubscribe(); });
        });
      }).catch(function () {}).then(function () { sessionStorage.removeItem('uriban:synced'); });
    },
    test: function () { return UB.push.endpoint().then(function (ep) { return UB.api('pushTest', { endpoint: ep }); }); },
  };

  /* ───────── 로그인 칸 : 키보드 (2026-12-24 선생님 요청 : 비밀번호 → OTP 가 Tab 으로 안 넘어감) ───────── */
  /**
   * 폼 안의 칸을 Tab · Shift+Tab · Enter 로 차례대로 옮긴다. 브라우저에 맡기지 않고 직접 옮긴다
   * (아이패드 + 블루투스 키보드는 Tab 이 칸을 못 찾거나, 키가 칸이 아닌 화면으로 가는 일이 있다).
   * 기기마다 Tab 이 오는 길이 달라서 네 가지를 모두 받는다 (2026-12-28 선생님 요청) :
   *  ① keydown (key · code · keyCode 가운데 하나라도 Tab. 한글을 치는 중에는 key 가 'Process' 로 온다)
   *  ② keydown 없이 keyup 만 오는 기기  ③ 키 대신 탭 글자(\t)가 칸에 들어오는 자판  ④ 기기가 스스로 옮기는 것과 겹치면 한 칸만
   * fields : 칸들 (차례대로). o = { button : 보내기 단추, otp : 6자리 칸, login : 로그인 화면이면 true }
   */
  UB.formKeys = function (form, fields, o) {
    o = o || {};
    fields = fields.filter(Boolean);
    var btn = o.button || form.querySelector('button[type=submit]'), otp = o.otp;
    if (o.login) form.dataset.login = '1';
    // 화상 키보드의 줄바꿈 키 : 다음 칸이 있으면 [다음], 마지막 칸은 [이동]
    fields.forEach(function (f, i) { f.setAttribute('enterkeyhint', i < fields.length - 1 ? 'next' : 'go'); });
    // 이름(라벨)을 눌러도 그 칸으로
    fields.forEach(function (f) {
      var l = f.previousElementSibling;
      if (l && l.tagName === 'LABEL' && !l.htmlFor) { if (!f.id) f.id = 'f' + (++fid); l.htmlFor = f.id; }
    });
    var focus = function (x) { try { x.focus({ preventScroll: true }); if (x.select && x.value) x.select(); if (x.scrollIntoView) x.scrollIntoView({ block: 'nearest' }); } catch (e) { x.focus(); } };
    var send = function () { if (btn.disabled) return; if (form.requestSubmit) form.requestSubmit(btn); else btn.click(); };
    var empty = function () { return fields.filter(function (f) { return !f.value; })[0]; };
    var isTab = function (e) { return e.key === 'Tab' || e.code === 'Tab' || e.keyCode === 9; };
    var since = 0, tabAt = 0, turn = 0;   // 지금 칸에 들어온 때 · Tab 을 마지막으로 다룬 때 · 몇 번째로 옮긴 것인지
    // hop : 손으로 누르거나 글자를 친 적 없이 다른 칸에서 건너온 때 (기기가 스스로 옮겼는지 알아보려고)
    var hop = 0, tap = 0;
    form.addEventListener('focusin', function (e) { since = Date.now(); hop = fields.indexOf(e.relatedTarget) >= 0 && since - tap > 700 ? since : 0; });
    form.addEventListener('pointerdown', function () { turn++; tap = Date.now(); });   // 손으로 다른 칸을 눌렀으면 되돌리지 않는다
    /** Tab 으로 옮긴다. 기기가 스스로 한 번 더 옮기면 (Tab 한 번에 두 칸) 제자리로 되돌린다 */
    var go = function (to) {
      var my = ++turn;
      tabAt = Date.now(); focus(to);
      [40, 130].forEach(function (ms) { setTimeout(function () { if (my === turn && form.isConnected && document.activeElement !== to) focus(to); }, ms); });
    };
    fields.forEach(function (f, i) {
      var put = function (e) {   // 탭 글자가 들어왔다 : 지우고 다음 칸으로
        if (e.type === 'beforeinput' ? !(e.data && e.data.indexOf('\t') >= 0) : f.value.indexOf('\t') < 0) return;
        if (e.type === 'beforeinput') e.preventDefault(); else f.value = f.value.replace(/\t/g, '');
        if (Date.now() - tabAt > 300) go(fields[i + 1] || btn);
      };
      f.addEventListener('beforeinput', put); f.addEventListener('input', put);
    });
    var onUp = function (e) {
      if (!form.isConnected) { document.removeEventListener('keyup', onUp, true); return; }
      if (!isTab(e) || e.ctrlKey || e.metaKey || e.altKey || Date.now() - tabAt < 1500 || Date.now() - since < 400) return;   // 이미 옮겼거나 막 들어온 칸이다
      var i = fields.indexOf(document.activeElement);
      if (i >= 0) go(e.shiftKey ? fields[i - 1] || fields[i] : fields[i + 1] || btn);
    };
    document.addEventListener('keyup', onUp, true);
    var onKey = function (e) {
      if (!form.isConnected) { document.removeEventListener('keydown', onKey, true); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || form.offsetParent === null) return;
      var t = e.target, i = fields.indexOf(t), out = i < 0 && !form.contains(t) && !(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName || '')));
      if (isTab(e)) {
        if (i >= 0 && Date.now() - hop < 25 && Date.now() - tabAt > 300) { e.preventDefault(); tabAt = Date.now(); return; }   // 기기가 이미 옮겨 놓고 나서 알려 준 것
        var to = i >= 0 ? (e.shiftKey ? fields[i - 1] : fields[i + 1] || btn) : t === btn && e.shiftKey ? fields[fields.length - 1] : out ? (e.shiftKey ? btn : empty() || fields[0]) : null;
        if (to) { e.preventDefault(); go(to); } else tabAt = Date.now();
        return;
      }
      hop = 0;
      if (e.key === 'Enter' && !e.isComposing) {
        if (i >= 0 && !e.shiftKey) { var no = fields.slice(i + 1).filter(function (f) { return !f.value; })[0]; if (no && t.value) { e.preventDefault(); focus(no); } }   // 다음 칸이 비었으면 그리로, 다 찼으면 보내기
        else if (out) { e.preventDefault(); if (empty()) focus(empty()); else send(); }
        return;
      }
      // 고른 칸이 없는데 글자를 치면 : 빈 칸이 받는다 (6자리 칸은 숫자를 직접 넣는다)
      if (out && e.key && e.key.length === 1 && !e.isComposing) {
        var f = empty() || (otp && otp.value.length < 6 ? otp : null);
        if (!f) return;
        if (f === otp) { var k = digit(e); if (k) { e.preventDefault(); otp.focus(); try { otp.setSelectionRange(otp.value.length, otp.value.length); } catch (x) { /* 커서는 그대로 */ } otp.addDigit(k); } } else focus(f);   // 숫자는 이어서 적는다 (칸을 고르면 앞의 숫자가 지워진다)
      }
    };
    document.addEventListener('keydown', onKey, true);
    // 마우스가 있는 기기는 열리자마자 첫 칸에 (손가락 기기는 화상 키보드가 튀어나오지 않게 둔다)
    if (self.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(function () { if (form.isConnected && (!document.activeElement || document.activeElement === document.body)) focus(empty() || fields[0]); }, 0);
    return form;
  };
  var fid = 0;
  function digit(e) { var m = /^(?:Digit|Numpad)(\d)$/.exec(e.code || ''); return m && !e.shiftKey ? m[1] : /^\d$/.test(e.key || '') ? e.key : ''; }
  /**
   * 구글 OTP 6자리 칸. full : 여섯 자리가 다 차면 부른다.
   * 아이패드에서는 숫자 자판(inputmode) · 문자 자동 채우기(one-time-code)를 쓰지 않는다 : 블루투스 키보드 입력이 막히는 일이 있다 (교사 관리 사이트에서 겪은 일).
   * 숫자 키를 눌렀는데 칸에 안 들어왔으면 직접 넣는다. 전각 숫자(１２３)도 받는다.
   */
  UB.otpInput = function (full) {
    var ipad = UB.isIOS && !/iPhone|iPod/.test(ua);
    var inp = UB.h('input', { type: 'text', inputMode: ipad ? null : 'numeric', autocomplete: ipad ? 'off' : 'one-time-code', autocapitalize: 'off', spellcheck: false, maxLength: 6, placeholder: '6자리' });
    var had = '', queue = [], timer = 0;
    var clean = function () {
      var v = inp.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, '').slice(0, 6);
      if (v !== inp.value) inp.value = v;
      if (v.length === 6 && v !== had && full) { had = v; full(v); }
      had = v;
    };
    inp.addDigit = function (k) {
      var v = inp.value, a = typeof inp.selectionStart === 'number' ? inp.selectionStart : v.length, b = typeof inp.selectionEnd === 'number' ? inp.selectionEnd : v.length;
      inp.value = v.slice(0, a) + k + v.slice(b);
      try { inp.setSelectionRange(a + k.length, a + k.length); } catch (e) { /* 커서는 그대로 */ }
      clean();
    };
    inp.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      var k = digit(e);
      if (!k) return;
      if (inp.value.length >= 6 && inp.selectionStart === inp.selectionEnd) return;   // 이미 꽉 찼다
      queue.push(k);
      clearTimeout(timer);
      timer = setTimeout(function () { if (queue.length) { var add = queue.join(''); queue = []; inp.addDigit(add); } }, 80);
    });
    inp.addEventListener('input', function (e) { if (e.data && e.data.length === 1) queue.shift(); else queue = []; if (!e.isComposing) clean(); });
    inp.addEventListener('compositionend', function () { queue = []; clean(); });
    return inp;
  };

  /* ───────── 화면 도우미 ───────── */
  /** 한 메뉴 안의 여러 칸을 고르는 옆 메뉴 (2026-12-24 선생님 요청 : 위쪽 단추 대신 설정처럼 옆에). list = [[주소, 아이콘, 이름]] */
  UB.subnav = function (label, list, on) {
    var h = UB.h;
    return h('nav.setnav.subnav', { 'aria-label': label + ' 메뉴' }, h('div.sgrp', label), list.map(function (x) {
      return h('a' + (on === x[0] ? '.on' : ''), { href: x[0], 'aria-current': on === x[0] ? 'page' : null }, UB.icon(x[1]), h('span', x[2]));
    }));
  };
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
  UB.toast = function (text, bad, act) {
    var t = document.getElementById('toast') || document.body.appendChild(UB.h('div#toast', { role: 'status' }));
    t.textContent = text;
    // act = { label, fn } : '되돌리기' 같은 버튼 하나 (6초 동안)
    if (act) t.appendChild(UB.h('button.tact', { type: 'button', onclick: function () { t.className = ''; act.fn(); } }, act.label));
    t.className = 'show' + (bad ? ' bad' : '') + (act ? ' act' : '');
    clearTimeout(UB.toast.timer);
    UB.toast.timer = setTimeout(function () { t.className = ''; }, act ? 6000 : bad ? 4500 : 2500);
  };
  /** 지금 서울 시각 'YYYY-MM-DD HH:mm:ss' */
  UB.nowSec = function () { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' '); };
  UB.coarse = !!(self.matchMedia && matchMedia('(pointer: coarse)').matches);
  /** 아이패드 · 안드로이드 태블릿 (아이패드 사파리는 스스로를 맥이라고 한다). 손가락이 되는 윈도 노트북은 아니다 */
  UB.pad = navigator.maxTouchPoints > 1 && (/iPad|Macintosh/.test(navigator.userAgent) || (/Android/.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent)));
  /* 글자 · 링크 · 그림을 끌지 않게 (2026-12-22 선생님 요청) : 글 칸 안에서는 그대로 */
  if (typeof document !== 'undefined') document.addEventListener('dragstart', function (e) {
    var t = e.target && e.target.nodeType === 3 ? e.target.parentNode : e.target;
    if (!(t && t.closest && t.closest('input, textarea, [contenteditable="true"]'))) e.preventDefault();
  });

  /**
   * 카톡방처럼 주고받는 대화 화면 (선생님 · 학생 · 학부모가 같이 씀)
   *  o = { teacher(선생님 쪽이면 true), list, read(상대가 읽은 곳), send(text) → Promise<msg>, load() → Promise<{list, read}>,
   *        placeholder, empty, off(못 보냄), offText, every(ms),
   *        attActs(m) → 출결 알림 카드 아래에 붙일 단추들, extra(m) → 말 아래에 붙일 것, tools : 보내는 칸 위에 둘 것 }
   *  내 말은 오른쪽, 상대 말은 왼쪽. 상대가 아직 안 읽은 내 말 옆에는 1. 열려 있는 동안 every 마다 새 말을 묻는다 (화면을 숨기면 쉰다).
   */
  UB.chatView = function (o) {
    var h = UB.h;
    var st = { list: (o.list || []).slice(), read: o.read || '' };
    var pending = [];
    var msgs = h('div.msgs', { role: 'log', 'aria-label': '대화', tabindex: '0' });
    var input = h('textarea.cin', { rows: 1, maxLength: 1000, placeholder: o.off ? (o.offText || '보낼 수 없습니다') : (o.placeholder || '보낼 말'), disabled: !!o.off, 'aria-label': '보낼 말' });
    var btn = h('button.btn.csend', { type: 'submit', disabled: !!o.off }, '보내기');
    var mine = function (m) { return o.teacher ? !!m.t : !m.t; };
    var first = true;
    var draw = function (toEnd) {
      var near = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 120;
      msgs.textContent = '';
      var all = st.list.concat(pending);
      if (!all.length) msgs.appendChild(h('p.empty.cempty', o.empty || '아직 주고받은 말이 없어요'));
      var lastDay = '';
      all.forEach(function (m) {
        var day = String(m.at).slice(0, 10);
        if (day !== lastDay) { msgs.appendChild(h('div.cday', h('span', UB.dayLabel(day)))); lastDay = day; }
        var me = mine(m);
        var meta;
        if (m.failed) meta = h('button.cretry', { type: 'button', onclick: function () { pending = pending.filter(function (x) { return x !== m; }); input.value = m.text; send(m.rid); } }, '못 보냄 · 다시');
        else if (m.sending) meta = h('span', '보내는 중');
        else meta = h('span', me && m.at > st.read ? h('b.one', { title: '아직 안 읽음' }, '1') : null, String(m.at).slice(11, 16));
        // 출결 알림 (2026-12-24) : 단추로 알린 것은 카드만, 말로 보내고 [네]를 누른 것은 그 말 아래에 카드
        var only = m.att && /^\[출결 알림\]/.test(m.text), acts = m.att && o.attActs ? o.attActs(m) : null, more = !m.att && !m.sending && !m.failed && o.extra ? o.extra(m) : null;
        msgs.appendChild(h('div.msg' + (me ? '.me' : '') + (m.att ? '.hasatt' : ''), h('div.mcol', only ? null : h('div.bub', UB.para(m.text)), m.att ? UB.attCard(m.att, o.teacher, acts) : null, more), h('div.cmeta', meta)));
      });
      if (first || toEnd || near) msgs.scrollTop = msgs.scrollHeight;
      first = false;
    };
    var grow = function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px'; };
    var send = function (rid) {
      var text = input.value.trim();
      if (!text || o.off) return;
      input.value = ''; grow();
      var tmp = { id: 'tmp' + Date.now(), at: UB.nowSec(), t: !!o.teacher, text: text, sending: true, rid: rid || UB.rid() };
      pending.push(tmp);
      draw(true);
      o.send(text, tmp.rid).then(function (m) {
        pending = pending.filter(function (x) { return x !== tmp; });
        if (!st.list.some(function (x) { return x.id === m.id; })) st.list.push(m);
        draw(true);
      }, function (e) { tmp.failed = true; draw(true); UB.oops(e); });
      input.focus();
    };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !UB.coarse) { e.preventDefault(); send(); }   // PC : Enter 보내기 · Shift+Enter 줄바꿈
    });
    var box = h('div.chat' + (o.tools ? '.tooled' : ''), msgs, o.tools || null, h('form.cbar', { onsubmit: function (e) { e.preventDefault(); send(); } }, input, btn),
      o.off ? h('p.small.coff', o.offText || '') : h('p.small.chint', UB.coarse ? '' : 'Enter 보내기 · Shift+Enter 줄바꿈'));
    var sig = function (r) { var l = r.list || []; return l.length + '|' + (l.length ? l[l.length - 1].id : '') + '|' + (r.read || '') + '|' + l.filter(function (m) { return m.att; }).map(function (m) { return m.id + m.att.state + m.att.reply; }).join(); };
    box.update = function (r) {
      if (sig(r) === sig(st)) return;
      st = { list: (r.list || []).slice(), read: r.read || '' };
      pending = pending.filter(function (p) { return !st.list.some(function (x) { return x.text === p.text && x.t === p.t && !p.failed; }); });
      draw();
    };
    /** 말 하나를 넣거나 바꾼다 (출결을 알리거나 확인한 바로 뒤, 서버를 다시 기다리지 않게) */
    box.put = function (m, toEnd) {
      var at = st.list.map(function (x) { return x.id; }).indexOf(m.id);
      if (at < 0) st.list.push(m); else st.list[at] = Object.assign({}, st.list[at], m);
      draw(toEnd);
    };
    box.redraw = function () { draw(); };
    box.list = function () { return st.list; };
    var busy = false, more = false;
    var pull = function () {
      if (!o.load) return;
      if (busy) { more = true; return; }
      busy = true; more = false;
      o.load().then(function (r) { busy = false; if (more) pull(); else box.update(r); }, function () { busy = false; });
    };
    var timer = setInterval(function () {
      if (!document.body.contains(box)) { clearInterval(timer); return; }
      if (document.visibilityState !== 'visible' || busy) return;
      pull();
    }, o.every || 8000);
    /** 지금 바로 새 말 받아 오기 → 대화를 펴 두었는지 (화면 보기의 연습에서 선생님이 답장했을 때) */
    UB.chatPull = function () { if (!document.body.contains(box)) return false; pull(); return true; };
    setTimeout(function () { draw(); }, 0);
    draw();
    return box;
  };
  /* ───────── 출결 알림 (2026-12-24 선생님 요청) : 대화창에서 알리면 출결 표에 저절로 적힌다 ───────── */
  UB.ATT_ST = { '신청': ['.red', '확인 전'], '확인': ['.green', '확인함'], '반려': ['.gray', '돌려보냄'], '취소': ['.gray', '취소됨'] };
  /** 대화 속의 출결 카드. teacher : 선생님 화면인지 · acts : 아래에 붙일 단추들 */
  UB.attCard = function (a, teacher, acts) {
    var h = UB.h, s = UB.ATT_ST[a.state] || UB.ATT_ST['신청'], word = a.state === '신청' && !teacher ? '선생님 확인 전' : a.state === '반려' && !teacher ? '돌려받음' : s[1];
    return h('div.attcard' + (a.state === '반려' || a.state === '취소' ? '.out' : ''), h('div.ah', UB.icon('att'), h('b', UB.md(a.date) + ' ' + a.type + (a.period ? ' ' + a.period + '교시' : '')), h('span.tag' + (a.state === '신청' && !teacher ? '.yel' : s[0]), word)),
      h('div', a.why, a.text ? ' : ' + a.text : ''), a.reply ? h('div', h('b', '선생님 : '), a.reply) : null,
      a.state === '신청' ? h('div.small', '출결 표에 적혔습니다') : null, acts && acts.length ? h('div.aacts', acts) : null);
  };
  /** 결석 · 지각 이야기인지 짐작한다 → { date, type, why, period } 또는 null. 저절로 적지 않고 [적을까요?]를 물을 때만 쓴다 */
  UB.attGuess = function (text, day) {
    var t = String(text || '').replace(/\s+/g, ' ');
    if (t.length > 300 || /어제|그제|지난|모레|다음 ?(주|달)|(결석|지각|조퇴) ?(안|않)|안 ?늦/.test(t)) return null;
    var p = /([1-7]) ?교시/.exec(t), type = '';
    if (/조퇴|일찍 ?(가|갈|집)/.test(t)) type = '조퇴';
    else if (/결석|못 ?(가|갈|나가|나갈|와|올)|(학교|등교).{0,8}(쉬|쉴|빠지|못)|쉬어야|쉬겠|쉴게/.test(t) && !(p && /빠지|못/.test(t) && !/결석/.test(t))) type = '결석';
    else if (/지각|늦/.test(t) && !/(과제|숙제|제출|보고서|수행|신청서|동의서|서류|답장|답변|연락|확인|말씀).{0,12}늦|늦.{0,12}(과제|숙제|제출|보고서|내도|답장|답변|연락|말씀|죄송합니다)/.test(t)) type = '지각';
    else if (p && /빠지|못 ?(들|가)/.test(t)) type = '결과';
    if (!type) return null;
    var why = /아프|아파|아픈|열이|열 ?나|발열|감기|독감|두통|복통|배탈|병원|장염|코로나|몸살|몸이|다쳐|다쳤|생리통|토했|토하/.test(t) ? '아파서' : /집안|가족|할머니|할아버지|장례|부고|결혼식|집에 일/.test(t) ? '집안 사정' : '기타';
    return { date: /내일/.test(t) ? UB.addDays(day, 1) : day, type: type, why: why, period: p && type !== '결석' ? p[1] : '' };
  };
  UB.attWord = function (g, today) { return (g.date === today ? '오늘 ' : '내일 ') + UB.md(g.date) + ' · ' + g.type + (g.period ? ' ' + g.period + '교시' : '') + ' · ' + g.why; };
  /** 다가오는 일정 (2026-12-22 선생님 요청) : 며칠 남았는지 붙이는 말. 여러 날짜리는 하고 있으면 '오늘' */
  UB.dday = function (day) {
    var t = UB.today();
    if (day <= t) return '오늘';
    var n = Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 86400000);
    return n === 1 ? '내일' : 'D-' + n;
  };
  UB.ddTag = function (day) { return UB.h('span.dd' + (day <= UB.today() ? '.now' : ''), UB.dday(day)); };
  /** 급식 : 메뉴 하나에 한 줄 (2026-12-22 선생님 요청) */
  UB.meals = function (list) {
    var h = UB.h;
    if (!list || !list.length) return h('p.empty', '급식 정보가 없습니다');
    return h('div.meals', list.map(function (m) { return h('div', h('b', m.type), h('ul.meal', m.dishes.map(function (x) { return h('li', x); }))); }));
  };
  /** 버튼을 누르는 동안 막고 '...' 표시, 조금 걸리면 로딩창 → 끝나면 되돌림. word : 로딩창에 쓸 말 (없으면 버튼 글로 정한다) */
  UB.busy = function (btn, promise, word, opt) {
    var kids = [].slice.call(btn.childNodes), stop = UB.load(word || loadWord(btn.textContent), opt);   // 단추의 그림까지 그대로 되돌린다
    var end = function () { stop(); btn.disabled = false; btn.textContent = ''; kids.forEach(function (n) { btn.appendChild(n); }); };
    btn.disabled = true;
    btn.textContent = '로딩중...';
    return promise.then(function (v) { end(); return v; }, function (e) { end(); throw e; });
  };
  /** 오류는 화면에 알리고 삼킨다 */
  UB.oops = function (e) { if (e && !e.login) UB.toast((e && e.message) || String(e), true); };

  /** 첨부 파일 받기 → 파일로 열기 */
  UB.openFile = function (nid, f, more) {
    return UB.api('file', Object.assign({ nid: nid, fid: f.id }, more)).then(function (j) {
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

  /* 화면 보기(연습)의 알림 : 이 기기에 진짜로 켜지 않는다. 눌렀을 때의 모습과, 알림이 오면 어떻게 보이는지만 */
  if (UB.view) {
    var vpush = 'default';
    var later = function (v) { return new Promise(function (go) { setTimeout(function () { go(v); }, 250); }); };
    Object.assign(UB.push, {
      state: function () { return vpush; }, isOff: function () { return vpush === 'off'; },
      enable: function () { vpush = 'granted'; return later(true); }, turnOff: function () { vpush = 'off'; return later(); }, disable: function () { return later(); },
      sync: function () { return Promise.resolve(null); }, endpoint: function () { return Promise.resolve(''); },
      test: function () { UB.viewNote('시험 알림', '이 기기에 알림이 잘 옵니다.'); return later({ sent: 1, results: [] }); },
    });
    /** 휴대폰 맨 위에 뜨는 알림 흉내 (알림을 켜 본 다음에만). 누르면 그 화면으로 */
    UB.viewNote = function (title, body, url) {
      if (vpush !== 'granted') return;
      var old = document.getElementById('vnote');
      if (old) old.remove();
      var n = UB.h('button#vnote', { type: 'button', onclick: function () { n.remove(); if (url) location.hash = url; } }, UB.h('img', { src: 'icons/icon-192.png', alt: '' }), UB.h('span', UB.h('b', title), UB.h('span', body)));
      document.body.appendChild(n);
      setTimeout(function () { n.remove(); }, 7000);
    };
  }

  /* ───────── 홈 화면 설치 ───────── */
  UB.installPrompt = null;
  var installWatch = [];   // 설치할 수 있게 되거나 · 설치가 끝나면 다시 그릴 것들
  function installChanged() { installWatch.forEach(function (f) { try { f(); } catch (e) { /* 다음 */ } }); }
  self.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); UB.installPrompt = e; installChanged(); });
  self.addEventListener('appinstalled', function () { UB.installPrompt = null; installChanged(); if (UB.toast) UB.toast('앱을 설치했습니다. 홈 화면(바탕 화면)의 아이콘으로 여세요.'); });
  UB.canInstall = function () { return !!UB.installPrompt && !UB.standalone && !UB.view; };
  /** 설치 창 띄우기 (크롬이 허락한 때만) */
  UB.install = function () {
    var p = UB.installPrompt;
    if (!p) return Promise.resolve(false);
    p.prompt();
    return p.userChoice.then(function (c) { UB.installPrompt = null; installChanged(); return c && c.outcome === 'accepted'; });
  };
  /** el 을 설치할 수 있을 때만 보이게 */
  UB.showWhenInstallable = function (el) {
    var f = function () { el.hidden = !UB.canInstall(); };
    installWatch.push(f);
    f();
    return el;
  };
  /** 위 막대의 [앱 설치] 단추 : 한 번만 만든다 (before 앞에 끼움) */
  UB.installTop = function (before) {
    if (UB.view || document.getElementById('installTop') || !before || !before.parentNode) return;
    var b = UB.h('button.iconbtn.install#installTop', { type: 'button', title: '이 기기에 앱으로 설치', onclick: function () { UB.install(); } }, UB.icon('download'), UB.h('span.lb', '앱 설치'));
    before.parentNode.insertBefore(b, before);
    UB.showWhenInstallable(b);
  };
  /** 설치 안내 카드 (이미 앱으로 열었으면 null) */
  UB.installCard = function (what) {
    if (UB.standalone || UB.view) return null;
    var h = UB.h;
    if (UB.isIOS) {
      return h('div.card.tip', h('b', UB.icl('phone', '홈 화면에 앱으로 두기')),
        h('p', '사파리 아래(아이패드는 위)의 ', h('b', '공유 버튼 ⬆'), ' → ', h('b', '홈 화면에 추가'), ' → ', h('b', '추가'), '를 누르세요.'),
        h('p.small', '아이폰 · 아이패드는 홈 화면에 둔 앱에서만 ' + (what || '알림') + '을 받을 수 있습니다. 홈 화면의 아이콘으로 다시 들어와 로그인하세요.'));
    }
    var btn = UB.showWhenInstallable(h('button.btn', { type: 'button', onclick: function () { UB.install(); } }, '앱 설치'));
    return h('div.card.tip', h('b', UB.icl('phone', '홈 화면에 앱으로 두기')),
      h('p', UB.isAndroid ? '크롬 오른쪽 위 ⋮ 메뉴 → ' : '주소창 오른쪽의 설치 아이콘 또는 ⋮ 메뉴 → ', h('b', '앱 설치'), '(또는 홈 화면에 추가)를 누르세요.'),
      h('p.small', '앱으로 설치하면 알림에 크롬 대신 우리 반 아이콘이 보입니다.'), btn);
  };

  /* ───────── 모양 : 테마 · 아이콘 · 상태 ───────── */
  /** 라이트 · 다크 · 시스템(기본). 처음 그릴 때 깜빡이지 않게 index.html 머리에서 한 번 먼저 정한다 */
  var THEME = 'uriban:theme';
  UB.theme = {
    get: function () { try { var v = self.localStorage.getItem(THEME); return v === 'light' || v === 'dark' ? v : 'system'; } catch (e) { return 'system'; } },
    set: function (v) {
      try { if (v === 'light' || v === 'dark') self.localStorage.setItem(THEME, v); else self.localStorage.removeItem(THEME); } catch (e) { /* 이번만 */ }
      UB.theme.apply(v);
    },
    apply: function (v) {
      v = v || UB.theme.get();
      var root = document.documentElement;
      if (v === 'light' || v === 'dark') root.setAttribute('data-theme', v); else root.removeAttribute('data-theme');
      var bg = getComputedStyle(root).getPropertyValue('--background').trim();
      Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) { m.setAttribute('content', bg || '#F8F7FC'); m.removeAttribute('media'); });
    },
    /** 설정 화면에 넣는 고르기 */
    picker: function () {
      var h = UB.h, now = UB.theme.get();
      return h('div.seg', { role: 'radiogroup', 'aria-label': '화면 밝기' }, [['system', '기기 설정 따라'], ['light', '밝게'], ['dark', '어둡게']].map(function (o) {
        return h('label', h('input', { type: 'radio', name: 'theme', value: o[0], checked: now === o[0], onchange: function () { UB.theme.set(o[0]); } }), o[1]);
      }));
    },
  };
  self.addEventListener('storage', function (e) { if (e.key === THEME) UB.theme.apply(); });   // 다른 창(미리 보기 등)에서 바꾸면 같이
  if (self.matchMedia) { var mq = matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', function () { UB.theme.apply(); }); }

  /** 선 아이콘 (24px, 굵기 1.8). 글자와 함께 쓴다 : 아이콘만으로 뜻을 전하지 않는다 */
  var ICONS = {
    download: 'M12 3v12M7 10l5 5 5-5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
    open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9',
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    class: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M17 11.5a2.5 2.5 0 1 0 0-5M17.5 14.6c2.3.3 3.6 2 4 4.9',
    cal: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
    all: 'M5 3h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM16 3h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM16 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z',
    bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
    letter: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 7.5l8 5.5 8-5.5',
    att: 'M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 2.5v3M16 2.5v3M8 13.5l3 3 5-6',
    set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    notice: 'M3 10v4a1 1 0 0 0 1 1h3l8 5V4L7 9H4a1 1 0 0 0-1 1zM19 9a4 4 0 0 1 0 6',
    send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
    chat: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    inbox: 'M3 13h5l1.5 3h5l1.5-3h5M6 4h12l3 9v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6z',
    note: 'M7 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7zM7 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2M11 8h5M11 12h5',
    seat: 'M6 4h12v8H6zM4 12h16M7 12v8M17 12v8',
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
    menu: 'M4 6h16M4 12h16M4 18h16',
    x: 'M6 6l12 12M18 6 6 18',
    side: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16',
    lock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3',
    ok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.5 2.5L16 9.5',
    warn: 'M12 3 2 20h20zM12 10v4M12 17h.01',
    bad: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
    meal: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 4-3 7h3v11',
    screen: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 17v4M8 21h8M10.500 7.500v6l4.500-3z',
    book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 1h13v-3',
    task: 'M9 4h6v3H9zM7 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1M8 13l2.5 2.5L16 10',
    talk: 'M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-1-2V7a2 2 0 0 1 2-2zM19 9h1a2 2 0 0 1 2 2v6a2 2 0 0 1-1 1.7V21l-3-2h-5a2 2 0 0 1-1.7-1',
    plus: 'M12 5v14M5 12h14',
    qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500M20 14v2.500M14 20h2.500M20 20h-.01',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M2.500 12h2M19.500 12h2M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M9.5 5v14M15 5v14',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z',
    pin: 'M9 3h6l-1 6 4 4H6l4-4zM12 13v8',
    clip: 'M20 11.500l-8.300 8.300a5 5 0 0 1-7-7l8.700-8.700a3.300 3.300 0 0 1 4.700 4.700L9.600 17.200a1.600 1.600 0 0 1-2.300-2.300L15 7.300',
    call: 'M6.600 3h3l1.600 4.600-2 1.500a12 12 0 0 0 5.700 5.700l1.500-2 4.600 1.600v3a2 2 0 0 1-2.200 2A17.500 17.500 0 0 1 4.600 5.200 2 2 0 0 1 6.600 3z',
    past: 'M4 8a8.500 8.500 0 1 1-.6 6M4 3.500V8h4.500M12 7.500V12l3 2',
    phone: 'M8 2.500h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM11 18.500h2',
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7',
    grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  };
  UB.icon = function (name, label) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'ic');
    if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.info);
    svg.appendChild(p);
    return svg;
  };
  /** 그림 + 글 (단추 · 제목에 그림 글자 대신) */
  UB.icl = function (name, text) { return UB.h('span.icl', UB.icon(name), text); };
  /** 상태 카드 : 비었음 · 실패(다시 해 보기) · 로그인 끝남 — 아이콘과 글자로 (토스트만 쓰지 않는다) */
  UB.state = function (kind, title, text, retry) {
    var h = UB.h;
    var cls = { empty: '', fail: '.warn', expired: '.caution', ok: '.ok' }[kind] || '';
    var ic = { empty: 'info', fail: 'bad', expired: 'lock', ok: 'ok' }[kind] || 'info';
    return h('div.card' + cls, { role: kind === 'fail' ? 'alert' : 'status' }, h('div.state', UB.icon(ic), h('div', h('b', title), text ? h('p', text) : null,
      retry ? h('div.btns', h('button.btn', { type: 'button', onclick: retry }, '다시 해 보기')) : null)));
  };
  /** '2026학년도 2학기' (3~8월 1학기, 9~2월 2학기) */
  UB.term = function (day) {
    var p = String(day || UB.today()).split('-'), y = +p[0], m = +p[1];
    return (m < 3 ? y - 1 : y) + '학년도 ' + (m >= 3 && m <= 8 ? 1 : 2) + '학기';
  };
  /** '12월 21일 (월)' */
  UB.dayLabel = function (day) {
    var p = String(day || UB.today()).split('-');
    return (+p[1]) + '월 ' + (+p[2]) + '일 (' + DOW[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()] + ')';
  };

  /* ───────── 수업 시간표 (나이스, 2026-12-28 선생님 요청) : 선생님 · 학생 · 학부모 화면이 함께 씀 ───────── */
  var TT_OFF = /방학|휴업|휴일|공휴|재량|개교기념/;
  UB.tt = {
    /** 보일 주의 월요일 (토 · 일요일이면 다음 주) */
    mon: function (day) { var w = new Date(day + 'T00:00:00Z').getUTCDay(); return UB.addDays(day, w === 0 ? 1 : w === 6 ? 2 : 1 - w); },
    /** 나이스가 적은 이름 → { t : 과목, tag : 앞에 붙은 말 }. '기말고사(1,2)세계사A' → 세계사A · 기말고사, '[보강]정보' → 정보 · 보강, '역학과 에너지_역학과 에너지A' → 역학과 에너지A */
    name: function (s) {
      var t = String(s || '').trim(), tag = '', m = /^\[([^\]]{1,10})\]\s*(.+)$/.exec(t);
      if (m) { tag = m[1]; t = m[2]; }
      m = /^([^()]{0,10}(?:고사|평가|시험))\s*\([^)]*\)\s*(.+)$/.exec(t);
      if (m) { tag = m[1]; t = m[2]; }
      var p = t.split('_');
      if (p.length === 2 && p[0].trim() && p[1].trim().indexOf(p[0].trim()) === 0) t = p[1].trim();
      return { t: t, tag: tag };
    },
    /** 설정 '내 시간표' : '과목 @ 2-3, 2-4 ; 과목 @ 1-5' ↔ [{ s, c : [반] }] */
    parse: function (v) {
      return String(v || '').split(';').map(function (x) {
        var i = x.lastIndexOf('@');
        return i < 0 ? null : { s: x.slice(0, i).trim(), c: x.slice(i + 1).split(',').map(function (c) { return c.trim(); }).filter(String) };
      }).filter(function (x) { return x && x.s && x.c.length; });
    },
    text: function (list) { return list.map(function (x) { return x.s + ' @ ' + x.c.join(', '); }).join(' ; '); },
    byCls: function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); },
    /** 하루가 통째로 한 가지일 때(방학 · 휴업일 · 체육대회) 그 이름. names = 그날의 이름들 */
    whole: function (names) {
      var u = names.filter(Boolean).filter(function (n, i, l) { return l.indexOf(n) === i; });
      return u.length && (u.length === 1 && names.length >= 3 || u.every(function (n) { return TT_OFF.test(n); })) ? u[0] : '';
    },
    /** 선생님 : 학교 전체 한 주(r)에서 고른 수업 → 그날 그 교시의 [{ t, tag, c : [반] }] */
    mine: function (r, picks) {
      var want = {};
      picks.forEach(function (p) { p.c.forEach(function (c) { want[p.s + '@' + c] = 1; }); });
      var nm = r.n.map(UB.tt.name);
      return function (day, p) {
        var d = r.d[day] || {}, out = [];
        Object.keys(d).sort(UB.tt.byCls).forEach(function (c) {
          var v = d[c][p - 1];
          if (v === undefined) return;
          [].concat(v).forEach(function (i) {
            if (i < 0 || !want[nm[i].t + '@' + c]) return;
            var had = out.filter(function (x) { return x.t === nm[i].t && x.tag === nm[i].tag; })[0];
            if (had) had.c.push(c); else out.push({ t: nm[i].t, tag: nm[i].tag, c: [c] });
          });
        });
        return out;
      };
    },
    /** 한 반의 하루 → [1교시 이름, …] */
    cls: function (r, day, c) { return ((r.d[day] || {})[c] || []).map(function (i) { return i === -1 ? '' : [].concat(i).map(function (x) { return r.n[x]; }).join(' / '); }); },
    /** 학교 전체가 쉬는 날인지 */
    dayOff: function (r, day) {
      var all = [];
      Object.keys(r.d[day] || {}).forEach(function (c) { all = all.concat(UB.tt.cls(r, day, c)); });
      return all.length ? UB.tt.whole(all) : '';
    },
    /** 표. o = { from, off(날) → 쉬는 까닭, cell(날, 교시) → [{ t, tag, c, my }], max(마지막 교시) } */
    grid: function (o) {
      var h = UB.h, days = [0, 1, 2, 3, 4].map(function (i) { return UB.addDays(o.from, i); }), today = UB.today(), rows = [];
      var offs = days.map(function (d) { return o.off(d); });
      for (var p = 1; p <= o.max; p++) {
        rows.push(h('tr', h('th', { scope: 'row' }, String(p)), days.map(function (d, i) {
          var on = d === today ? '.now' : '';
          if (offs[i]) return p === 1 ? h('td.off' + on, { rowSpan: o.max }, offs[i]) : null;
          var l = o.cell(d, p);
          return h('td' + on, l.map(function (x) {
            return h('div.sj' + (x.my ? '.my' : ''), x.tag ? h('span.tg', x.tag) : null, h('b', x.t), x.c ? h('span', x.c.join(' · ')) : null);
          }));
        })));
      }
      return h('div.ttbox', h('table.tt', h('thead', h('tr', h('th', h('span.sr', '교시')), days.map(function (d) {
        return h('th' + (d === today ? '.now' : ''), { scope: 'col' }, DOW[new Date(d + 'T00:00:00Z').getUTCDay()], h('span', UB.md(d, true)));
      }))), h('tbody', rows)));
    },
    /** ◀ 이번 주 ▶ */
    bar: function (from, pick) {
      var h = UB.h, now = UB.tt.mon(UB.today()), b = function (day, text, word) { return h('button.btn.small.gray', { type: 'button', 'aria-label': word, onclick: function () { pick(day); } }, text); };
      return h('div.ttbar', b(UB.addDays(from, -7), '◀', '지난주'), h('b', UB.md(from, true) + ' ~ ' + UB.md(UB.addDays(from, 4), true)), b(UB.addDays(from, 7), '▶', '다음 주'), from === now ? null : b(now, '이번 주', '이번 주로'));
    },
  };

  /* ───────── 한 달 달력 (선생님 · 학생 · 학부모 화면이 함께 씀) ───────── */
  /** ('2027-01', -1) → '2026-12' */
  UB.addMonth = function (ym, n) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7); };
  /** 한 달 칸 그리기 (홈 · 교무수첩 · 학급 달력 · 출결 · 상담이 함께 씀)
   *  o = { day(고른 날), people(이름이 들어가는 달력), pick(날), off(날) → 쉬는 날인지, items(날) → [{ label, cls, open, drag, title }], word(누르면 무엇을 하는지) } */
  /** 하루 안의 차례 (2026-12-24 선생님 요청) : ids = 끌어서 정한 차례 [열쇠], keyOf = 것 → 열쇠. 정한 것 먼저, 나머지는 원래 차례대로 뒤에 */
  UB.byOrd = function (ids, keyOf) {
    var at = function (x) { var i = ids ? ids.indexOf(keyOf(x)) : -1; return i < 0 ? 1e6 : i; };
    return function (a, b) { return at(a) - at(b); };
  };
  UB.monthCells = function (ym, o) {
    var h = UB.h, MAX = 6, FEW = 3;   // 폰은 칸이 좁아 셋까지
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var today = UB.today(), first = ym + '-01', last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    var grid = h('div.cal7' + (o.people ? '.ppl' : ''), '일월화수목금토'.split('').map(function (w, i) { return h('div.w' + (i === 0 ? '.sun' : i === 6 ? '.sat' : ''), w); }));
    var lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    for (var i = 0; i < lead; i++) grid.appendChild(h('div.cell.empty'));
    var dayCell = function (day) {
      var all = o.items(day), items = all.filter(function (x) { return !x.off; }), hol = all.filter(function (x) { return x.off; });   // 휴일은 날짜 옆에 (2026-12-24 선생님 요청)
      var dw = new Date(Date.UTC(y, m - 1, +day.slice(8, 10))).getUTCDay();
      var off = o.off(day);
      var cell = h('div.cell' + (day === today ? '.today' : '') + (day === o.day ? '.sel' : '') + (dw === 0 || off ? '.sun' : dw === 6 ? '.sat' : ''), {
        role: 'button', tabindex: '0', 'data-day': day, 'aria-label': UB.dayLabel(day) + (off ? ' · 쉬는 날' + (hol.length ? ' ' + hol.map(function (x) { return x.label; }).join(', ') : typeof off === 'string' ? ' ' + off : '') : '') + (items.length ? ' · ' + items.length + '개' : '') + ' · ' + (o.word || '눌러서 넣기'),
        onclick: function () { o.pick(day); },
        onkeydown: function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === cell) { ev.preventDefault(); o.pick(day); } },
      }, h('span.nline', h('span.n', +day.slice(8, 10)), hol.length ? hol.map(function (x) {
        return h('button.hol', { type: 'button', tabindex: '-1', title: x.label, onclick: function (ev) { ev.stopPropagation(); x.open(); } }, x.label);
      }) : typeof off === 'string' && off ? h('span.hol', off) : null), items.slice(0, MAX).map(function (x) {
        var b = h('button.it.' + x.cls + (x.drag ? '.mv' : ''), { type: 'button', tabindex: '-1', 'data-k': x.key || null, title: (x.title || x.label) + (x.drag ? ' (끌어서 날짜 · 차례 옮기기)' : ''), onclick: function (ev) { ev.stopPropagation(); x.open(); } }, h('span.itx', x.label));
        if (x.drag) b.addEventListener('pointerdown', function (ev) { x.drag(ev, b); });
        return b;
      }), items.length > MAX ? h('span.more.pc', '+' + (items.length - MAX) + '개 더') : null,
        items.length > FEW ? h('span.more.ph', '+' + (items.length - FEW)) : null);
      return cell;
    };
    for (var d = first; d <= last; d = UB.addDays(d, 1)) grid.appendChild(dayCell(d));
    return grid;
  };
  /** 달력 위 줄 : ← 2027년 1월 [오늘] → */
  UB.calTitle = function (ym, move, toToday) {
    var h = UB.h;
    return h('div.head.calhead', h('button.btn.small.gray', { type: 'button', 'data-mv': '-1', 'aria-label': '지난달', onclick: function () { move(-1); } }, UB.icon('left')),
      h('h2', { style: { textAlign: 'center', flex: 1, margin: 0 } }, +ym.slice(0, 4) + '년 ' + +ym.slice(5, 7) + '월'),
      ym !== UB.today().slice(0, 7) ? h('button.btn.small.gray', { type: 'button', onclick: toToday }, '오늘') : null,
      h('button.btn.small.gray', { type: 'button', 'data-mv': '1', 'aria-label': '다음 달', onclick: function () { move(1); } }, UB.icon('right')));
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
