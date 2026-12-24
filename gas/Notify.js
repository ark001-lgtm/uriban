/**
 * Notify.js — 휴대폰 알림 (웹 푸시). 시험판(hr-test)에서 확인한 방식 그대로.
 *  · 기기마다 스크립트 속성 하나 ('dev:아이디') : 누구의 기기인지(학생 · 학부모 · 선생님), 푸시 주소, 알림함(최근 3개).
 *  · 알림 글은 푸시에 싣지 않는다. 기기가 빈 푸시를 받으면 자기 푸시 주소로 알림함을 가져와 띄운다
 *    → 골라서 보낸 글이 다른 사람에게 섞이지 않는다.
 *  · 잠깐 안 받는 알림 서비스는 2초 뒤 한 번 더. 없어진 등록은 지우고 까닭을 알려 준다. 꺼진 기기는 7일 안에 켜지면 받는다.
 */
var MAX_DEVICES_ = 150;     // 우리 반 (학생 · 학부모 · 선생님)
var MAX_K_DEVICES_ = 120;   // 수업만 듣는 학생 (알림함은 1개만 : 스크립트 속성 500KB 를 넘지 않게)
var INBOX_KEEP_ = 3;
var PUSH_TTL_ = 7 * 24 * 3600;
var DEV_ = 'dev:';
var PUSH_HOSTS_ = /^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

/** Apps Script 의 바이트(-128~127) ↔ 0~255 */
function toSigned_(bytes) { return bytes.map(function (b) { return b > 127 ? b - 256 : b; }); }
function toUnsigned_(bytes) { return bytes.map(function (b) { return b & 255; }); }
PUSH_CRYPTO = {
  sha256: function (bytes) { return toUnsigned_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, toSigned_(bytes))); },
  hmac: function (key, msg) { return toUnsigned_(Utilities.computeHmacSha256Signature(toSigned_(msg), toSigned_(key))); },
};

/** VAPID 열쇠 (없으면 만든다) */
function keys_() {
  var raw = props_().getProperty('vapid');
  if (raw) return JSON.parse(raw);
  return withLock_(function () {
    var again = props_().getProperty('vapid');
    if (again) return JSON.parse(again);
    var seed = [];
    for (var i = 0; i < 4; i++) seed = seed.concat(ecAscii_(Utilities.getUuid()));
    seed = seed.concat(ecAscii_(String(Date.now())));
    var k = pushNewKeys_(seed);
    props_().setProperty('vapid', JSON.stringify(k));
    return k;
  });
}

/* ───────── 기기 ───────── */

function devices_() {
  var all = props_().getProperties();
  var list = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf(DEV_) !== 0) return;
    try { list.push(JSON.parse(all[k])); } catch (e) { /* 깨진 것은 건너뛴다 */ }
  });
  return list.sort(function (a, b) { return a.at - b.at; });
}
function putDevices_(list) {
  var out = {};
  list.forEach(function (d) { out[DEV_ + d.id] = JSON.stringify(d); });
  if (list.length) props_().setProperties(out);
}
function byEndpoint_(endpoint) {
  return devices_().filter(function (d) { return d.endpoint === endpoint; })[0] || null;
}
function kindOf_(endpoint) {
  if (/web\.push\.apple\.com/.test(endpoint)) return '아이폰 · 아이패드';
  if (/fcm\.googleapis\.com/.test(endpoint)) return '안드로이드 · 크롬';
  if (/mozilla/.test(endpoint)) return '파이어폭스';
  if (/notify\.windows/.test(endpoint)) return '윈도우 엣지';
  return '기타';
}
/** 기기 주인 이름 : '선생님' · '3번 박세나' · '3번 박세나 학부모' */
function ownerName_(d) {
  if (d.r === 't') return '선생님';
  if (d.r === 'k') { var ku = classUser_(d.u); return (ku ? ku.name : d.u) + ' (수업)'; }
  var st = student_(d.u);
  var nm = st ? label_(st) : '(명단에 없음 ' + d.u + ')';
  return d.r === 'p' ? nm + ' 학부모' : d.r === 'q' ? nm + ' 학부모 (이름으로)' : nm;
}

/** 알림 받을 기기 등록 (앱을 열 때마다 와도 된다 : 같은 기기는 한 줄). old : 브라우저가 바꾼 예전 푸시 주소 */
function subscribe_(req, who) {
  var sub = req.sub;
  if (!sub || typeof sub !== 'object') fail_('알림 정보가 없습니다.');
  var endpoint = str_(sub.endpoint, 1000);
  var keys = sub.keys || {};
  if (!PUSH_HOSTS_.test(endpoint)) fail_('알 수 없는 알림 서비스입니다.');
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(str_(keys.p256dh, 200)) || !/^[A-Za-z0-9_-]{16,30}$/.test(str_(keys.auth, 60))) fail_('알림 열쇠가 올바르지 않습니다.');
  var owner = who.r === 't' ? 't' : who.sid;
  // 앱을 열 때마다 오는 것 : 바뀐 것이 없으면 차례를 기다리지 않는다 (모두 한꺼번에 앱을 열 때 예약이 밀리지 않게)
  var same = req.old ? null : byEndpoint_(endpoint);
  if (same && same.r === who.r && same.u === owner && same.label === (str_(req.label, 30) || same.label) && Date.now() - (+same.seen || 0) < 6 * 3600000) return { id: same.id };
  return withLock_(function () {
    var list = devices_();
    var d = list.filter(function (x) { return x.endpoint === endpoint; })[0];
    var prev = req.old ? list.filter(function (x) { return x.endpoint === str_(req.old, 1000) && x.endpoint !== endpoint && x.r === who.r && x.u === owner; })[0] : null;
    if (!d && prev) d = prev;
    if (!d) {
      var isK = who.r === 'k', max = isK ? MAX_K_DEVICES_ : MAX_DEVICES_;
      if (list.filter(function (x) { return (x.r === 'k') === isK; }).length >= max) fail_('알림 기기가 ' + max + '대로 꽉 찼습니다. 선생님께 알려 주세요.');
      d = { id: newId_(12), inbox: [], got: [], at: Date.now() };
    }
    if (d.r !== who.r || d.u !== owner) { d.inbox = []; d.got = []; }   // 같은 기기에 다른 사람이 로그인하면 알림함을 비운다
    d.r = who.r; d.u = owner;
    d.endpoint = endpoint;
    d.label = str_(req.label, 30) || d.label || '기기';
    d.seen = Date.now();
    putDevices_([d]);
    return { id: d.id };
  });
}

/** 로그아웃 · 알림 끄기 : 그 기기 등록을 지운다 (자기 기기만) */
function unsubscribe_(req, who) {
  var owner = who.r === 't' ? 't' : who.sid;
  return withLock_(function () {
    var d = byEndpoint_(str_(req.endpoint, 1000));
    if (d && d.r === who.r && d.u === owner) props_().deleteProperty(DEV_ + d.id);
    return {};
  });
}

/** 기기가 알림을 받아 띄웠다고 알려 옴 (서비스 워커) */
function ack_(req) {
  var endpoint = str_(req.endpoint, 1000);
  if (!endpoint || !byEndpoint_(endpoint)) return {};   // 모르는 기기는 잠금을 기다리게 하지 않는다
  return withLock_(function () {
    var d = byEndpoint_(endpoint);
    if (!d) return {};
    var mids = (Array.isArray(req.mids) ? req.mids : []).map(function (m) { return str_(m, 20); }).filter(String);
    d.got = mids.concat((d.got || []).filter(function (m) { return mids.indexOf(m) < 0; })).slice(0, d.r === 'k' ? 5 : 20);
    d.last = { at: Date.now(), shown: req.shown === true, err: str_(req.err, 120) };
    putDevices_([d]);
    return {};
  });
}

/** 기기의 알림함 : 푸시 주소로만 가져간다 */
function inbox_(req) {
  var d = byEndpoint_(str_(req.endpoint, 1000));
  if (!d) fail_('등록되지 않은 기기입니다');
  return { msgs: d.inbox || [] };
}

/** 이 기기에 시험 알림 */
function pushTest_(req, who) {
  var endpoint = str_(req.endpoint, 1000);
  var owner = who.r === 't' ? 't' : who.sid;
  var res = pushTo_(function (d) { return d.endpoint === endpoint && d.r === who.r && d.u === owner; },
    '시험 알림', '이 기기에 알림이 잘 옵니다.', '');
  if (!res.results.length) fail_('이 기기가 아직 등록되지 않았습니다. [알림 받기]를 다시 눌러 주세요.');
  return res;
}

/* ───────── 보내기 ───────── */

/** 고르는 법 : { roles: ['s','p','t'], sids: [학번…] 또는 없음(모두) } */
function match_(spec) {
  var sids = spec.sids ? spec.sids.map(String) : null;
  var lite = !sids && spec.roles.indexOf('p') >= 0;   // 학번 + 이름으로 들어온 학부모('q')는 모두에게 보내는 알림만 (한 명에게 보내는 알림은 받지 않는다)
  return function (d) {
    if (spec.roles.indexOf(d.r) < 0 && !(lite && d.r === 'q')) return false;
    if (d.r === 't') return true;
    if (d.r !== 'k' && !student_(d.u)) return false;   // 명단에서 빠진 (전출 · 자퇴 · 지움) 학생의 기기에는 보내지 않는다
    return !sids || sids.indexOf(d.u) >= 0;
  };
}

/**
 * 고른 기기에 알림 (잠금 밖에서 부른다)
 *  → { mid, sent, failed, results: [{ id, who, label, kind, ok, code, reason }] }
 */
function pushTo_(match, title, body, url) {
  var msg = { mid: newId_(12), title: str_(title, 40) || appName_(), body: str_(body, 120), url: str_(url, 100), at: Date.now() };
  var targets = withLock_(function () {
    var list = devices_().filter(match);
    list.forEach(function (d) { d.inbox = [msg].concat(d.inbox || []).slice(0, d.r === 'k' ? 1 : INBOX_KEEP_); });
    putDevices_(list);
    return list;
  });
  if (!targets.length) return { mid: msg.mid, sent: 0, failed: 0, results: [] };

  var codes = pushAll_(targets);
  var again = [];
  codes.forEach(function (c, i) { if (retryable_(c)) again.push(i); });
  if (again.length) {
    Utilities.sleep(2000);
    var second = pushAll_(again.map(function (i) { return targets[i]; }));
    again.forEach(function (i, j) { codes[i] = second[j]; });
  }
  var gone = targets.filter(function (d, i) { return codes[i] === 404 || codes[i] === 410; });
  if (gone.length) try { withLock_(function () { gone.forEach(function (d) { props_().deleteProperty(DEV_ + d.id); }); }); } catch (e) { console.error('없어진 기기 빼기', e); }   // 다음에 보낼 때 다시 뺀다

  var results = targets.map(function (d, i) {
    var c = codes[i];
    var ok = c >= 200 && c < 300;
    return { id: d.id, r: d.r, u: d.u, who: ownerName_(d), label: d.label, kind: kindOf_(d.endpoint), ok: ok, code: c, reason: ok ? '' : reason_(c) };
  });
  var sent = results.filter(function (r) { return r.ok; }).length;
  return { mid: msg.mid, sent: sent, failed: results.length - sent, results: results };
}

function appName_() { return str_(settings_()['앱 이름'], 30) || '우리 반'; }

/** 선생님께 (연락 · 건의 등) */
/** 12-22 선생님 결정 : 수업 중 화면에 떠도 되게, '선생님 알림 내용'이 '보임'이 아니면 이름 · 내용 없이 무엇이 왔는지만 */
var TEACHER_PLAIN_ = [['#chat', '새 대화가 왔습니다'], ['#att', '출결 알림이 왔습니다'], ['#counsel', '상담 예약이 바뀌었습니다'],
  ['#contacts', '새 연락이 왔습니다'], ['#board', '건의함에 새 글이 왔습니다'], ['#todos', '오늘 할 일이 있습니다'], ['#cal', '학급 달력에 일정이 더해졌습니다']];
function teacherPlain_(url) {
  for (var i = 0; i < TEACHER_PLAIN_.length; i++) if (String(url || '').indexOf(TEACHER_PLAIN_[i][0]) === 0) return TEACHER_PLAIN_[i][1];
  return '새 알림이 왔습니다';
}
/** plain : 내용을 숨길 때 쓸 말 (없으면 url 로 정한다) */
function pushTeacher_(title, body, url, plain) {
  try {
    if (str_(settings_()['선생님 알림 내용']) !== '보임') { title = appName_(); body = (plain || teacherPlain_(url)) + ' (앱에서 확인)'; }
    return pushTo_(match_({ roles: ['t'] }), title, body, url);
  } catch (e) { console.error('선생님 알림', e); return null; }
}

/** 알림 기록 탭에 한 줄 (학생 · 학부모에게 보낸 것). 못 적어도 이미 보낸 것은 보낸 것이다 */
function logSend_(title, body, toText, res) {
  var why = {};
  res.results.forEach(function (r) { if (!r.ok) why[r.reason] = (why[r.reason] || 0) + 1; });
  try {
    withLock_(function () {
      insert_('sends', {
        at: stamp_(), title: str_(title, 40), body: str_(body, 120), to: str_(toText, 100), sent: String(res.sent), failed: String(res.failed),
        why: Object.keys(why).map(function (k) { return k + ' (' + why[k] + ')'; }).join(' / ').slice(0, 300),
      });
    });
  } catch (e) { console.error('알림 기록', e); }
}

function retryable_(code) { return code === 0 || code === 429 || code >= 500; }
function reason_(code) {
  if (code === 404 || code === 410) return '알림 등록이 없어졌습니다 (앱을 지웠거나 알림을 껐음). 그 기기에서 앱을 열면 다시 등록됩니다.';
  if (code === 403 || code === 401) return '알림 열쇠가 맞지 않습니다. 그 기기에서 앱을 열고 [알림 받기]를 다시 눌러 주세요.';
  if (code === 0) return '알림 서비스에 닿지 못했습니다 (두 번 시도). 잠시 뒤 다시 보내 주세요.';
  if (code === 429) return '알림 서비스가 바쁩니다 (두 번 시도). 잠시 뒤 다시 보내 주세요.';
  if (code >= 500) return '알림 서비스 쪽 오류입니다 (두 번 시도). 잠시 뒤 다시 보내 주세요.';
  return '보내지 못했습니다 (' + code + ').';
}

/** 기기들에 빈 푸시를 보내고 응답 번호를 돌려준다 (연결 오류는 0). 50대씩 */
function pushAll_(devices) {
  var k = keys_();
  var now = Math.floor(Date.now() / 1000);
  var auth = {};
  var requests = devices.map(function (d) {
    var origin = /^https:\/\/[^\/]+/.exec(d.endpoint)[0];
    if (!auth[origin]) auth[origin] = vapidCached_(d.endpoint, k, now);
    return { url: d.endpoint, method: 'post', headers: { Authorization: auth[origin], TTL: String(PUSH_TTL_), Urgency: 'high' }, muteHttpExceptions: true };
  });
  var codes = [];
  for (var i = 0; i < requests.length; i += 50) {
    var part = requests.slice(i, i + 50);
    var res;
    try {
      res = UrlFetchApp.fetchAll(part).map(function (r) { return r.getResponseCode(); });
    } catch (e) {
      res = part.map(function (rq) {
        try { return UrlFetchApp.fetch(rq.url, rq).getResponseCode(); } catch (e2) { return 0; }
      });
    }
    Array.prototype.push.apply(codes, res);
  }
  return codes;
}

/** VAPID 서명은 12시간 쓸 수 있으므로 알림 서비스마다 6시간 기억 */
function vapidCached_(endpoint, k, nowSec) {
  var origin = /^https:\/\/[^\/]+/.exec(endpoint)[0];
  var cache = CacheService.getScriptCache();
  var key = 'vapid:' + k.pub.slice(0, 16) + ':' + origin;
  var hit = cache.get(key);
  if (hit) return hit;
  var v = pushVapidAuth_(endpoint, k, nowSec, SHELL_URL);
  cache.put(key, v, 6 * 3600 - 60);
  return v;
}
