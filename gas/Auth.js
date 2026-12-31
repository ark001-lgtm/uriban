/**
 * Auth.js — 로그인
 *  · 학생 : 학번 + 비밀번호. 처음 비밀번호는 1234 (바꾸도록 권함). 학생이 정한 비밀번호는 기기에서 PBKDF2 로 바꾼 값만 오고,
 *    서버는 학생마다 다른 소금 + 서버 열쇠로 한 번 더 잠가 스크립트 속성에만 둔다 (시트 · 선생님 · Claude 모두 볼 수 없음).
 *  · 학부모 : 선생님이 보낸 링크 (학부모 코드)로만, 학부모 앱(/uriban/p/)에서. 학번 · 이름으로는 들어올 수 없다 (2026-12-24 선생님 결정).
 *    링크를 새로 만들면 예전 링크로 로그인한 기기는 풀린다.
 *  · 학기 · 학년이 바뀌면 학생 비밀번호 · 학부모 코드를 모두 지우고 로그인을 모두 푼다 (Year.js). 선생님 로그인은 그대로.
 *  · 선생님 : 비밀번호 + 구글 OTP. 처음에는 setup 이 실행 로그에 보여 준 '처음 설정 코드'로 비밀번호를 정한다.
 *  · 로그인 표(토큰)는 서버 열쇠로 서명한 글. 학생 1년 · 학부모 1년 (쓰는 동안 7일마다 새로).
 *    선생님은 12시간 (쓰는 동안 1시간마다 새로) — 화면도 선생님 표는 창(앱)에만 두어, 앱을 껐다 켜면 다시 로그인한다.
 *    비밀번호를 바꾸면(또는 선생님이 1234 로 되돌리면) 예전 표는 모두 쓸 수 없다.
 */
var PARENT_ALPHA_ = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
var DAY_SEC_ = 86400;
var T_SEC_ = 12 * 3600;   // 선생님 로그인 표 : 12시간

/** 무작위 바이트 (0~255) */
function randBytes_(n) {
  var out = [];
  while (out.length < n) {
    var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random());
    out = out.concat(d.map(function (b) { return b & 255; }));
  }
  return out.slice(0, n);
}
function randCode_(len, alpha) {
  return randBytes_(len).map(function (b) { return alpha.charAt(b % alpha.length); }).join('');
}
function b64u_(bytesOrText) {
  return Utilities.base64EncodeWebSafe(bytesOrText).replace(/=+$/, '');
}
/** 서버 서명 열쇠 (처음에 만든다) */
function secret_() {
  if (MEMO_.secret) return MEMO_.secret;
  var s = props_().getProperty('secret');
  if (!s) {
    s = b64u_(randBytes_(32).map(function (b) { return b > 127 ? b - 256 : b; }));
    props_().setProperty('secret', s);
  }
  return (MEMO_.secret = s);
}
function mac_(text) { return b64u_(Utilities.computeHmacSha256Signature(String(text), secret_())); }

/* ───────── 로그인 표 ───────── */

function sign_(p) {
  var body = b64u_(JSON.stringify(p));
  return 'u1.' + body + '.' + mac_(body);
}
function unsign_(tok) {
  var m = /^u1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(tok || ''));
  if (!m || mac_(m[1]) !== m[2]) return null;
  var s = m[1];
  while (s.length % 4) s += '=';
  try {
    return JSON.parse(Utilities.base64DecodeWebSafe(s).map(function (b) { return String.fromCharCode(b & 255); }).join(''));
  } catch (e) { return null; }
}
/** r : 's' 학생 · 'k' 수업만 듣는 학생(교과 앱 계정) · 'p' 학부모(링크) · 't' 선생님, u : 학번 (선생님은 't'), v : 비밀번호 판 */
function issue_(r, u, v) {
  if (MEMO_.tryOn) throw new Error('연습에서는 로그인 표를 만들지 않는다');
  var now = Math.floor(Date.now() / 1000);
  return sign_({ r: r, u: u, v: v, i: now, e: now + (r === 't' ? T_SEC_ : 365 * DAY_SEC_) });
}

/**
 * 선생님의 '학생 · 학부모 화면 보기' 표 : 진짜 자료는 읽기만 (ro. 누른 것은 연습으로만 : Try.js), 2시간, 선생님 로그인이 바뀌면(로그아웃 · 비밀번호) 같이 끝난다.
 * 학생 비밀번호 · 학부모 코드를 쓰지 않으므로 학생 · 학부모의 로그인에는 아무 영향이 없다.
 */
var VIEW_SEC_ = 2 * 3600;
/** 명단이 비어 있어도 화면을 볼 수 있게 : 이름만 있는 예시 학생 (보기 전용 표에서만 쓴다) */
var DEMO_SID_ = 'demo';
var DEMO_ST_ = { no: 0, name: '예시 학생', sid: DEMO_SID_, pcode: '', pw: '', memo: '' };
function viewToken_(r, sid) {
  var t = teacher_();
  var now = Math.floor(Date.now() / 1000);
  return sign_({ r: r, u: sid, v: 'view', tv: t.v, ro: 1, i: now, e: now + VIEW_SEC_ });
}

/** 로그인 표 확인 → 누구인지 { r, u, sid, no, name, st, otp, fresh, ro } */
function auth_(token) {
  var p = unsign_(token);
  var now = Math.floor(Date.now() / 1000);
  if (p && p.ro && !(p.e > now)) fail_('미리 보기 시간이 끝났습니다. 선생님 화면에서 다시 여세요.', true);
  if (!p || !(p.e > now)) fail_('다시 로그인해 주세요.', true);
  yr_();   // 이 요청이 보고 있는 학년 (도중에 바뀌면 쓰기를 멈춘다)
  var who = { r: p.r, u: p.u };
  if (p.ro) {
    var tt = teacher_();
    if (!tt || tt.v !== p.tv || (p.r !== 's' && p.r !== 'p' && !(p.r === 'k' && p.u === DEMO_SID_)) || p.e - p.i > VIEW_SEC_) fail_('미리 보기 시간이 끝났습니다. 선생님 화면에서 다시 여세요.', true);
    var vs = p.u === DEMO_SID_ ? DEMO_ST_ : student_(p.u);
    if (!vs) fail_('명단에 없는 학번입니다.', true);
    who.st = vs; who.sid = vs.sid; who.no = vs.no; who.name = vs.name; who.ro = true;
    if (p.r === 'k') { who.no = ''; who.ku = { sid: vs.sid, name: vs.name, hash: '', subjects: '' }; }   // 수업만 듣는 학생의 화면 (예시 학생만)
    return who;
  }
  if (p.r === 't') {
    var t = teacher_();
    if (!t || t.v !== p.v) fail_('다시 로그인해 주세요.', true);
    who.otp = !!t.otp;
    who.name = '선생님';
  } else if (p.r === 's' || p.r === 'p') {
    var st = student_(p.u);
    if (!st) fail_('명단에 없는 학번입니다. 선생님께 여쭤 보세요.', true);
    if (p.r === 's' && pwRec_(st.sid).v !== p.v) fail_('비밀번호가 바뀌어서 다시 로그인해야 합니다.', true);
    if (p.r === 'p' && (!st.pcode || ptag_(st.pcode) !== p.v)) fail_('학부모 링크가 바뀌었습니다. 선생님께 새 링크를 받아 주세요.', true);
    who.st = st; who.sid = st.sid; who.no = st.no; who.name = st.name;
  } else if (p.r === 'k') {
    var ku = schoolOn_() ? schoolUser_(p.u) : null;
    if (!ku) fail_('교과 앱 계정을 찾지 못했습니다. 선생님께 여쭤 보세요.', true);
    if (ktag_(ku.hash) !== p.v) fail_('비밀번호가 바뀌어서 다시 로그인해야 합니다.', true);
    who.sid = ku.sid; who.no = ''; who.name = ku.name; who.ku = ku;
  } else {
    fail_('다시 로그인해 주세요.', true);
  }
  if (now - p.i > (p.r === 't' ? 3600 : 7 * DAY_SEC_)) who.fresh = issue_(p.r, p.u, p.v);
  return who;
}

/* ───────── 틀린 횟수 ───────── */

/** 학부모 코드('p')는 모두 함께 센다. 8글자라 맞힐 수 없고, 학기가 바뀐 날 예전 링크를 누른 집이 많아도 새 링크가 막히지 않게 넉넉히 */
function limit_(k) {
  var n = +CacheService.getScriptCache().get('fail:' + k) || 0;
  if (n >= (k === 'p' ? 300 : 5)) fail_('여러 번 틀려서 잠시 막았습니다. 10분 뒤에 다시 해 주세요.');
}
function failed_(k) {
  var c = CacheService.getScriptCache();
  c.put('fail:' + k, String((+c.get('fail:' + k) || 0) + 1), 600);
}
function passed_(k) { CacheService.getScriptCache().remove('fail:' + k); }

/* ───────── 학생 비밀번호 ───────── */

function looksHashed_(v) { return /^[A-Za-z0-9_-]{43}$/.test(String(v || '')); }
/** 학년마다 따로 : 학번이 해마다 다시 쓰이므로 (Year.js) */
function pwKey_(sid) { return 'pw' + yr_() + ':' + sid; }
/** 비밀번호를 마지막으로 모두 지운 때 ('' 이면 아직 없음). 학기 · 학년이 바뀔 때마다 커진다 (Year.js) */
function pwCut_() {
  if (MEMO_.pwv === undefined) MEMO_.pwv = props_().getProperty('pwv') || '';
  return MEMO_.pwv;
}
/** 비밀번호 판의 바탕 : 이보다 작은 판은 지난 학기 것이라 쓰지 못한다 */
function pwBase_() { return +pwCut_() || 1000 * (+yr_() || 0); }
/** { v : 판, s : 소금, h : 잠근 값 ('' 이면 처음 비밀번호 1234) }. 지우다가 멈춰 지난 학기 것이 남아 있어도 없는 것으로 본다 */
function pwRec_(sid) {
  var raw = props_().getProperty(pwKey_(sid)), rec = raw ? JSON.parse(raw) : null, base = pwBase_();
  return rec && rec.v >= base ? rec : { v: base, s: '', h: '' };
}
function pwMatch_(rec, h) { return !!rec.h && looksHashed_(h) && mac_(rec.s + '|' + h) === rec.h; }
function pwSave_(sid, h, v) {
  var s = b64u_(randBytes_(16).map(function (b) { return b > 127 ? b - 256 : b; }));
  var rec = { v: v, s: s, h: h ? mac_(s + '|' + h) : '' };
  props_().setProperty(pwKey_(sid), JSON.stringify(rec));
  return rec;
}

/** 학부모 코드 → 로그인 표에 넣는 짧은 표시 (코드가 바뀌면 달라진다) */
function ptag_(code) { return mac_('p|' + code).slice(0, 12); }
function nameKey_(name) { return String(name || '').replace(/\s+/g, ''); }
function normCode_(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

/* ───────── 선생님 ───────── */

function teacher_() {
  var raw = props_().getProperty('teacher');
  return raw ? JSON.parse(raw) : null;
}
function saveTeacher_(t) { props_().setProperty('teacher', JSON.stringify(t)); }
function newSetupCode_() {
  var d = randBytes_(8).map(function (b) { return String(b % 10); }).join('');
  var code = d.slice(0, 4) + '-' + d.slice(4);
  props_().setProperty('tsetup', JSON.stringify({ code: code, exp: Date.now() + 7 * DAY_SEC_ * 1000 }));
  return code;
}

/* 구글 OTP (TOTP, RFC 6238 : 30초마다 바뀌는 6자리, HMAC-SHA1) — 교사 관리 앱과 같은 방식 */
var B32_ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc_(bytes) {
  var bits = 0, val = 0, out = '';
  bytes.forEach(function (b) {
    val = (val << 8) | (b & 255); bits += 8;
    while (bits >= 5) { out += B32_.charAt((val >>> (bits - 5)) & 31); bits -= 5; }
  });
  if (bits > 0) out += B32_.charAt((val << (5 - bits)) & 31);
  return out;
}
function b32dec_(text) {
  var s = String(text).toUpperCase().replace(/[\s=-]+/g, '');
  var bits = 0, val = 0, out = [];
  for (var i = 0; i < s.length; i++) {
    var v = B32_.indexOf(s.charAt(i));
    if (v < 0) continue;
    val = (val << 5) | v; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return out;
}
function otpCode_(secret, step) {
  var msg = [], c = step;
  for (var i = 7; i >= 0; i--) { msg[i] = c % 256; c = Math.floor(c / 256); }
  var sg = function (b) { return b > 127 ? b - 256 : b; };
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg.map(sg), b32dec_(secret).map(sg)).map(function (b) { return b & 255; });
  var o = h[h.length - 1] & 15;
  var bin = ((h[o] & 127) * 16777216) + (h[o + 1] << 16) + (h[o + 2] << 8) + h[o + 3];
  return ('000000' + (bin % 1000000)).slice(-6);
}
/** 맞으면 그 30초 번호, 틀리면 -1 (휴대폰 시계가 조금 어긋나도 되게 앞뒤 30초) */
function otpMatch_(secret, code) {
  var now = Math.floor(Date.now() / 30000);
  for (var d = -1; d <= 1; d++) if (otpCode_(secret, now + d) === code) return now + d;
  return -1;
}

/* ───────── 로그인 없이 부르는 것 ───────── */

function publicActions_() {
  return {
    hello: hello_, privacy: privacy_, login: login_, parent: parentLogin_, tstatus: tstatus_, tsetup: tsetup_, tlogin: tlogin_,
    vapid: function () { return { key: keys_().pub }; },
    inbox: inbox_, pushAck: ack_,
  };
}

/** 로그인 화면에 보일 것 (개인 정보 없음) */
function hello_() {
  var c = settings_();
  return {
    app: str_(c['앱 이름'], 30) || '우리 반', school: str_(c['학교 이름'], 40),
    cls: (c['학년'] ? c['학년'] + '학년 ' : '') + (c['반'] ? c['반'] + '반' : ''), teacher: str_(c['담임 이름'], 30), version: VERSION,
  };
}

/** 개인정보 처리방침(privacy/)에 채울 것 : 누구나 보는 화면이라 학생 정보는 하나도 없다. 비어 있는 것은 비어 있다고 보인다 */
function privacy_() {
  var c = settings_(), day = str_(c['처리방침 시행일'], 10);
  return { school: str_(c['학교 이름'], 40), officer: str_(c['개인정보 보호책임자'], 100), contact: str_(c['개인정보 담당자'], 100), from: isDay_(day) ? day : '', keep: keepRule_(), version: VERSION };
}

function login_(req) {
  var sid = str_(req.sid, 20).replace(/\s+/g, '');
  if (!sid) fail_('학번을 넣어 주세요.');
  sid = sidIn_(sid);   // 이름 보호를 켰으면 여기서부터는 토큰 (Token.js)
  limit_('s:' + sid);
  var st = student_(sid);
  if (!st && schoolOn_() && !person_(sid)) return schoolLogin_(sid, req.sh);   // 수업만 듣는 학생 (School.js). 우리 반에서 전출 · 자퇴한 학생은 들어올 수 없다
  var rec = st ? pwRec_(sid) : null;
  var ok = false;
  if (st) ok = rec.h ? pwMatch_(rec, str_(req.h, 60)) : req.first === '1234';
  if (!ok) { failed_('s:' + sid); fail_('학번이나 비밀번호가 맞지 않습니다.'); }
  passed_('s:' + sid);
  var who = { r: 's', u: sid, sid: sid, st: st, no: st.no, name: st.name };
  return { token: issue_('s', sid, rec.v), me: meOf_(who) };
}

function parentLogin_(req) {
  var code = normCode_(req.code);
  limit_('p');
  var st = code.length >= 6 ? roster_().filter(function (s) { return normCode_(s.pcode) === code; })[0] : null;
  if (!st) { failed_('p'); fail_('학부모 링크가 맞지 않습니다. 선생님께 새 링크를 받아 주세요.'); }
  var who = { r: 'p', u: st.sid, sid: st.sid, st: st, no: st.no, name: st.name };
  return { token: issue_('p', st.sid, ptag_(st.pcode)), me: meOf_(who) };
}

function tstatus_() {
  var t = teacher_();
  return { set: !!t, otp: !!(t && t.otp) };
}

/** 처음 설정 : 실행 로그의 코드 + 새 비밀번호 (기기에서 바꾼 값) */
function tsetup_(req) {
  limit_('t');
  return withLock_(function () {
    if (teacher_()) fail_('선생님 비밀번호는 이미 정해져 있습니다. 로그인해 주세요.');
    var raw = props_().getProperty('tsetup');
    var s = raw ? JSON.parse(raw) : null;
    var code = str_(req.code, 20).replace(/\s+/g, '');
    if (!s || s.exp < Date.now() || code.replace(/-/g, '') !== s.code.replace(/-/g, '')) {
      failed_('t');
      fail_(s && s.exp < Date.now() ? '처음 설정 코드의 시간(7일)이 지났습니다. 편집기에서 setup 을 다시 실행하세요.' : '처음 설정 코드가 맞지 않습니다.');
    }
    var h = str_(req.h, 60);
    if (!looksHashed_(h)) fail_('비밀번호를 다시 넣어 주세요.');
    var salt = b64u_(randBytes_(16).map(function (b) { return b > 127 ? b - 256 : b; }));
    saveTeacher_({ v: 1, s: salt, h: mac_(salt + '|' + h), otp: '', last: 0 });
    props_().deleteProperty('tsetup');
    passed_('t');
    return { token: issue_('t', 't', 1) };
  });
}

function tlogin_(req) {
  limit_('t');
  var t = teacher_();
  if (!t) fail_('아직 처음 설정을 하지 않았습니다. [처음 설정]에서 코드를 넣어 주세요.');
  var h = str_(req.h, 60);
  if (!looksHashed_(h) || mac_(t.s + '|' + h) !== t.h) { failed_('t'); fail_('비밀번호가 맞지 않습니다.'); }
  if (t.otp) {
    var code = str_(req.otp, 10).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) fail_('구글 OTP 앱의 6자리 숫자를 넣어 주세요.', false);
    var step = otpMatch_(t.otp, code);
    if (step < 0 || step <= (t.last || 0)) { failed_('t'); fail_(step < 0 ? 'OTP 코드가 맞지 않습니다.' : '이 OTP 코드는 방금 썼습니다. 30초 뒤 새 코드를 넣어 주세요.'); }
    withLock_(function () { var t2 = teacher_(); t2.last = step; saveTeacher_(t2); });
  }
  passed_('t');
  return { token: issue_('t', 't', t.v), otp: !!t.otp };
}

/* ───────── 로그인 뒤 ───────── */

function meOf_(who) {
  var c = settings_();
  var me = { role: who.r, app: str_(c['앱 이름'], 30) || '우리 반', cls: hello_().cls, teacher: str_(c['담임 이름'], 30) };
  if (who.r === 't') {
    var past = pastList_();   // 열어 볼 수 있는 지난 학기 (Past.js)
    if (past.length) me.past = past;
    me.name = '선생님'; me.otp = !!who.otp; me.school = schoolOn_(); me.tok = tokSalt_();
  } else if (who.r === 'k') {   // 수업만 듣는 학생 : 우리 반 기능 없이 교과 앱만
    me.sid = who.sid; me.no = ''; me.name = who.name; me.cls = '';
    me.first = who.ku.hash === SCHOOL_DEFAULT_HASH_;
    me.board = false;
    me.subjects = subjectsOf_(who);
    me.lessons = lessonsOf_(who);
    me.contact = chatOn_();   // 수업 학생도 선생님과 1:1 대화 (12-22 선생님 요청)
    me.chatNew = me.first ? 0 : chatNew_(who);
    me.hand = handOf_(who, false);
    me.off = featOff_();
    if (who.ro) me.tryPw = tryPwSet_(who);
    return me;
  } else {
    me.sid = who.sid; me.no = who.no; me.name = who.name;
    me.first = who.r === 's' && !who.ro && !pwRec_(who.sid).h;
    me.board = false;   // 게시판은 쓰지 않음 (선생님과 1:1 대화로)
    me.att = attReqOn_();         // 출결 신청 · 상담 예약 : 학생과 학부모(링크) 모두 (12-22 선생님 요청)
    me.counsel = counselOn_();
    if (who.r === 's') {
      me.subjects = subjectsOf_(who);
      me.lessons = lessonsOf_(who);
      me.calEdit = canCal_(who);
    }
  }
  if (who.ro && who.r === 's') me.tryPw = tryPwSet_(who);
  me.contact = chatOn_();
  if (who.r !== 't') me.chatNew = chatNew_(who);
  me.meal = on_(c['급식 보이기']) && feat_('meal');
  me.off = featOff_();
  if (who.r === 't') { me.homeCards = str_(c['홈 칸'], 300); me.homePad = str_(c['홈 칸 아이패드'], 300); me.homePhone = str_(c['홈 칸 휴대폰'], 300); me.soon = str_(c['다가오는 일정'], 40); me.homeSize = str_(c['홈 크기'], 400); me.quick = str_(c['빠른 실행'], 400); me.menuItems = str_(c['메뉴 칸'], 400); me.inbox = inboxOn_(); me.tipsOff = str_(c['닫은 홈 안내'], 100); me.acadOff = acadOff_(); }
  return me;
}

/** 학생 비밀번호 바꾸기 : old · h 는 기기에서 바꾼 값 (처음 1234 일 때는 old 없이) */
function password_(req, who) {
  if (MEMO_.tryOn) return tryPassword_(req, who);
  if (who.r === 'k') return schoolPassword_(req, who);
  if (who.r !== 's') fail_('학생만 바꿀 수 있습니다.');
  var h = str_(req.h, 60);
  if (!looksHashed_(h)) fail_('새 비밀번호를 다시 넣어 주세요.');
  return withLock_(function () {
    var rec = pwRec_(who.sid);
    if (rec.h) {
      limit_('s:' + who.sid);
      if (!pwMatch_(rec, str_(req.old, 60))) { failed_('s:' + who.sid); fail_('지금 비밀번호가 맞지 않습니다.'); }
    }
    var nr = pwSave_(who.sid, h, rec.v + 1);
    update_('students', who.sid, { pw: '바꿈 ' + stamp_() });
    schoolFirst_(who.sid, req.sh);
    return { token: issue_('s', who.sid, nr.v) };
  });
}

/** 선생님 : OTP 등록 1 — 새 키와 QR 내용 (확인 전에는 10분만 기억) */
function otpBegin_(req, who) {
  var secret = b32enc_(randBytes_(20));
  CacheService.getScriptCache().put('otpnew', secret, 600);
  var name = encodeURIComponent(str_(settings_()['앱 이름'], 30) || '우리 반');
  return { secret: secret, uri: 'otpauth://totp/' + name + ':' + encodeURIComponent('선생님') + '?secret=' + secret + '&issuer=' + name + '&algorithm=SHA1&digits=6&period=30' };
}
/** OTP 등록 2 — 휴대폰 앱의 6자리가 맞으면 저장. 다른 기기의 선생님 로그인은 풀린다 */
function otpConfirm_(req, who) {
  var secret = CacheService.getScriptCache().get('otpnew');
  if (!secret) fail_('등록할 시간(10분)이 지났습니다. [QR 코드 만들기]를 다시 누르세요.');
  var code = str_(req.code, 10).replace(/\s+/g, '');
  var step = /^\d{6}$/.test(code) ? otpMatch_(secret, code) : -1;
  if (step < 0) fail_('코드가 맞지 않습니다. 방금 찍은 "우리 반"의 지금 코드를 넣으세요.');
  return withLock_(function () {
    var t = teacher_();
    t.otp = secret; t.last = step; t.v += 1;
    saveTeacher_(t);
    CacheService.getScriptCache().remove('otpnew');
    return { token: issue_('t', 't', t.v), otp: true };
  });
}
/** 선생님 비밀번호 바꾸기 (다른 기기의 선생님 로그인은 풀린다) */
function tpassword_(req, who) {
  limit_('t');
  var h = str_(req.h, 60);
  if (!looksHashed_(h)) fail_('새 비밀번호를 다시 넣어 주세요.');
  return withLock_(function () {
    var t = teacher_();
    if (mac_(t.s + '|' + str_(req.old, 60)) !== t.h) { failed_('t'); fail_('지금 비밀번호가 맞지 않습니다.'); }
    t.s = b64u_(randBytes_(16).map(function (b) { return b > 127 ? b - 256 : b; }));
    t.h = mac_(t.s + '|' + h);
    t.v += 1;
    saveTeacher_(t);
    return { token: issue_('t', 't', t.v) };
  });
}
/** 다른 모든 기기의 선생님 로그인 풀기 (이 기기는 새 표) */
function tlogoutAll_() {
  return withLock_(function () {
    var t = teacher_();
    t.v += 1;
    saveTeacher_(t);
    return { token: issue_('t', 't', t.v) };
  });
}
