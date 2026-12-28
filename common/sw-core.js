// 서비스 워커 공통 : 알림을 받아 띄우고, 화면 파일을 기억해 둔다 (인터넷이 잠깐 끊겨도 화면은 뜨게).
// s/sw.js · p/sw.js · t/sw.js 가 self.UB_SW = { cache, log, title, files } 를 정하고 이 파일을 불러온다.
// 시험판(hr-test)에서 확인한 방식 : 푸시에는 글이 없고, 기기마다 자기 알림함을 가져와 띄운다. 못 가져와도 "새 소식"은 꼭 띄운다.
var C = self.UB_SW;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(C.cache).then(function (c) {
    return c.addAll(C.files.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(C.prefix) === 0 && k !== C.cache && k !== C.log; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return caches.open(C.log).then(function (c) { return c.delete('log'); }).catch(function () {}); })   // 예전 판이 적어 둔 알림 글을 지운다 (12-28)
    .then(function () { return self.clients.claim(); }));
});

// 앱 화면 파일(글자 · 버튼 · 모양)은 기기에 둔 것을 바로 쓴다 → 인터넷을 기다리지 않고 열린다.
// 화면을 고치면 sw.js 의 cache 번호를 올려 한꺼번에 바꾼다. 여기서 파일을 뒤에서 다시 받지 않는다 :
// 예전 판이 하던 일이 끝나야 새 판이 켜지므로, 뒤에서 받는 일이 있으면 그만큼 업데이트가 늦어진다. (제대로 받았는지는 ub.js 의 heal 이 한 번 본다 : ?fresh)
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.searchParams.has('fresh')) return;
  if (url.pathname.indexOf('/class/') === 0) return;   // 수업 자료 목록 : 늘 새것 (수업 화면은 /class/ 의 도우미가 맡는다)
  e.respondWith(caches.open(C.cache).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var net = function () {
        return fetch(e.request.url, { cache: 'no-cache' }).then(function (res) {
          if (res.ok) c.put(e.request, res.clone());
          return res;
        });
      };
      if (hit) return hit;
      return net().catch(function () { return caches.match(e.request, { ignoreSearch: true }); });
    });
  }));
});

function logEvent(text) {
  return caches.open(C.log).then(function (c) {
    return c.match('log').then(function (r) { return r ? r.json() : []; }).catch(function () { return []; }).then(function (list) {
      list.unshift({ at: Date.now(), text: String(text).slice(0, 120) });
      return c.put('log', new Response(JSON.stringify(list.slice(0, 10)), { headers: { 'Content-Type': 'application/json' } }));
    });
  }).catch(function () {});
}

var GENERIC = { title: C.title, body: '새 소식이 있습니다. 앱을 열어 확인하세요.' };

function post(body) {
  return fetch(self.UB_EXEC, { method: 'POST', body: JSON.stringify(body) }).then(function (r) { return r.json(); });
}
function fetchInbox(endpoint) {
  var ask = function () { return post({ action: 'inbox', endpoint: endpoint }).then(function (j) { if (!j.ok) throw new Error(j.error || '알림함'); return j.msgs || []; }); };
  return ask().catch(function () { return new Promise(function (ok) { setTimeout(ok, 1500); }).then(ask); });
}
function seenList() {
  return caches.open(C.log).then(function (c) { return c.match('seen'); }).then(function (r) { return r ? r.json() : []; }).catch(function () { return []; });
}
function saveSeen(list) {
  return caches.open(C.log).then(function (c) { return c.put('seen', new Response(JSON.stringify(list.slice(0, 30)))); }).catch(function () {});
}
function show(m) {
  // 이름 보호 : 알림에는 누구인지 적지 않는다 (이름표는 앱 안에만 있다)
  ['title', 'body'].forEach(function (k) { if (m[k]) m[k] = String(m[k]).replace(/@{0,2}S-[A-HJKMNP-Z2-9]{7}/g, '학생'); });
  return self.registration.showNotification(m.title || GENERIC.title, {
    body: m.body || GENERIC.body,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-72.png',
    tag: m.mid ? 'ub-' + m.mid : 'ub',
    renotify: true,
    timestamp: m.at || Date.now(),
    data: { url: './' + (m.url && m.url.charAt(0) === '#' ? m.url : '') },
  });
}

self.addEventListener('push', function (e) {
  e.waitUntil(logEvent('알림이 이 기기에 도착함').then(function () {
    return self.registration.pushManager.getSubscription();
  }).then(function (sub) {
    if (!sub) return show(GENERIC);
    return Promise.all([fetchInbox(sub.endpoint), seenList()]).then(function (r) {
      var msgs = r[0], seen = r[1];
      var fresh = msgs.filter(function (m) { return seen.indexOf(m.mid) < 0; }).slice(0, 3);
      var list = fresh.length ? fresh : msgs.slice(0, 1);
      if (!list.length) return show(GENERIC).then(function () { return logEvent('알림함이 비어 있음 → "새 소식"'); });
      return Promise.all(list.slice().reverse().map(show)).then(function () {
        var mids = list.map(function (m) { return m.mid; });
        return saveSeen(mids.concat(seen.filter(function (x) { return mids.indexOf(x) < 0; })))
          .then(function () { return post({ action: 'pushAck', endpoint: sub.endpoint, mids: mids, shown: true }).catch(function () {}); })
          .then(function () { return logEvent('화면에 띄움 ' + list.length + '개'); });
      });
    }, function (err) {
      return show(GENERIC).then(function () { return logEvent('알림함을 못 가져옴 (' + ((err && err.message) || err) + ') → "새 소식"'); });
    });
  }).catch(function () { return show(GENERIC); }));
});

// 브라우저가 알림 등록을 바꾸면 : 기억해 둔 로그인 표로 다시 등록 (예전 주소를 같이 보내 이어받는다)
self.addEventListener('pushsubscriptionchange', function (e) {
  var oldEndpoint = e.oldSubscription && e.oldSubscription.endpoint;
  e.waitUntil(caches.open(C.log).then(function (c) { return c.match('token'); }).then(function (r) { return r ? r.text() : ''; }).then(function (token) {
    if (!token) return null;
    return post({ action: 'vapid' }).then(function (j) {
      var key = j.key.replace(/-/g, '+').replace(/_/g, '/');
      var bin = atob(key + '==='.slice((key.length + 3) % 4));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    }).then(function (sub) {
      return post({ action: 'subscribe', token: token, sub: sub.toJSON(), label: '', old: oldEndpoint });
    });
  }).then(function () { return logEvent('알림 등록이 바뀌어 다시 등록함'); }, function (err) { return logEvent('다시 등록 못 함 : ' + ((err && err.message) || err)); }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if ('focus' in list[i]) { list[i].postMessage({ go: url.replace(/^\.\//, '') }); return list[i].focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
