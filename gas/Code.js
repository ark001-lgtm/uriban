/**
 * 우리 반 (학급 앱) 서버 — 구글 Apps Script
 *
 *  · 화면은 GitHub Pages (https://ark001-lgtm.github.io/uriban/ 학생 · 학부모, /uriban/t/ 선생님).
 *    여기는 자료만 JSON 으로 주고받는다 (doPost). 구글 계정 여러 개로 로그인한 크롬에서도 되게 하려고 화면을 구글 밖에 둔다.
 *  · 자료는 선생님 구글 드라이브의 스프레드시트 「우리 반 데이터」(setup 이 만든다). 첨부 파일은 드라이브 폴더 (공개 링크 없음).
 *  · 비밀 값(서명 열쇠 · 알림 열쇠 · 비밀번호 잠근 값 · OTP 키)은 스크립트 속성에만 둔다. 시트에는 두지 않는다.
 *
 *  파일 : Code.js(입구 · 공통) · Data.js(시트) · Auth.js(로그인) · Room.js(학급 기능) · Teacher.js(선생님 기능) · School.js(교과 앱 잇기)
 *         Class.js(1:1 대화 · 출결 신청 · 상담 예약 · 학급 달력 지정인) · Care.js(상담 기록 · 한 명 모아 보기 · 제출함) · Year.js(새 학기 · 새 학년 준비) · Past.js(지난 학기 열어 보기) · Token.js(이름 보호) · Praise.js(칭찬합니다)
 *         Notify.js(휴대폰 알림) · Push.js(알림 서명) · Seats.js(자리 바꾸기) · Neis.js(나이스 학사일정 · 급식)
 *  주의 : Apps Script 는 0n 같은 BigInt 글자, ?. · ?? · ** 를 쓰지 않는다 (시험으로 막아 둠).
 */
var VERSION = '1.23.1';
var SHELL_URL = 'https://ark001-lgtm.github.io/uriban/';
var PARENT_URL = SHELL_URL + 'p/';   // 학부모 앱 (2026-12-24 선생님 요청 : 학생과 주소를 따로)
var TZ = 'Asia/Seoul';

/* ───────── 공통 ───────── */

/** 스크립트 속성 (화면 보기의 연습에서는 상자에만 쓴다 : Try.js) */
function props_() { return MEMO_.tryOn ? tryProps_() : PropertiesService.getScriptProperties(); }
/** 한 줄 글 (제어 문자 없앰) */
function str_(v, max) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200); }
/** 여러 줄 글 (줄바꿈은 둠) */
function text_(v, max) {
  return String(v === null || v === undefined ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max || 5000);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function newId_(n) { return Utilities.getUuid().replace(/-/g, '').slice(0, n || 10); }
/**
 * 한 번에 한 사람만 쓴다. 차례가 오지 않으면 busy 로 알린다 (아무것도 쓰지 않은 것 → 화면이 저절로 다시 해도 된다)
 */
function withLock_(fn) {
  if (MEMO_.past) fail_('지난 학기는 보기만 됩니다.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) busy_();
  return held_(lock, fn);
}
/**
 * 잡은 잠금 안에서 하고 푼다. 구글 시트는 쓴 것을 모아 두었다가 나중에 쓰므로, 풀기 전에 꼭 다 쓰게(flush) 한다.
 * 그러지 않으면 다음 사람이 옛 시트를 읽어 같은 상담 시간을 두 명이 잡거나, 같은 줄에 덮어써서 한 명의 글이 없어진다.
 */
function held_(lock, fn) {
  MEMO_.held = true;
  try { if (MEMO_.tryOn) tryFresh_(); yearSame_(); return fn(); }
  finally {
    MEMO_.held = false;
    if (MEMO_.tryOn) { try { trySave_(); } finally { lock.releaseLock(); } }   // 연습 : 시트에는 쓴 것이 없다
    else try { SpreadsheetApp.flush(); late_(); }
    catch (e) { try { wrote_(); forgetAll_(); } catch (x) { /* 기억을 못 지워도 아래 오류는 알린다 */ } throw e; }
    finally { lock.releaseLock(); }
  }
}
function busy_() { failWith_('지금 한꺼번에 몰려서 차례가 오지 않았습니다. 잠시 뒤 다시 눌러 주세요.', { busy: true }); }
/** 사용자에게 그대로 보여 줄 오류 */
function fail_(msg, login) { var e = new Error(msg); e.user = true; e.login = !!login; throw e; }
/** 오류와 함께 화면이 쓸 내용도 보낸다 (예 : 찬 시간을 골랐을 때 지금 남은 시간) */
function failWith_(msg, more) { var e = new Error(msg); e.user = true; e.login = false; e.more = more; throw e; }
function fmt_(d, pattern) { return Utilities.formatDate(Object.prototype.toString.call(d) === '[object Date]' ? d : new Date(d), TZ, pattern); }
function today_() { return fmt_(new Date(now_()), 'yyyy-MM-dd'); }
function stamp_() { return fmt_(new Date(), 'yyyy-MM-dd HH:mm'); }
function isDay_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
/** 'YYYY-MM-DD' 에서 n 일 뒤 */
function addDays_(day, n) {
  var p = String(day).split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
/** 설정 값이 켜져 있나 (빈칸이면 def) */
function on_(v, def) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return def !== false;
  return !/^(끔|x|off|아니오|아니요|no|false|0)$/i.test(s);
}
/** 'YYYY-MM-DD HH:mm' → 밀리초 (서울 시각) */
function parseStamp_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(String(s || '').trim());
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0) - 9, +(m[5] || 0));
}

/* ───────── 입구 ───────── */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.api === 'vapid') return json_({ ok: true, key: keys_().pub });
  return json_({ ok: true, app: '우리 반 서버', version: VERSION });
}

function doPost(e) {
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: '요청을 읽지 못했습니다.' }); }
  var out = handle_(req || {});
  out.now = Date.now();   // 기기 시계가 틀려도 '예약 시작 시각'을 맞게 세도록
  return json_(out);
}

/** 요청 하나 처리 : 로그인 없이 되는 것 → 로그인 확인 → 학생 · 학부모 · 선생님 기능 */
function handle_(req) {
  try {
    var act = str_(req.action, 40);
    var pub = publicActions_()[act];
    if (pub) return ok_(pub(req));
    var who = auth_(req.token);
    if (req.past) who = past_(req.past, who, act);   // 지난 학기 보기 : 여기서부터 이 요청은 그 학기의 사본만 본다 (읽기만)
    if (who.ro && !MEMO_.past) {   // 선생님의 화면 보기 : 여기서부터 이 요청이 쓰는 것은 모두 연습 상자에만 (Try.js)
      if (act !== 'many' && VIEW_OK_.indexOf(act) < 0 && !(act === 'subject' && who.sid === DEMO_SID_)) fail_('미리 보기에서는 할 수 없는 일입니다.');
      tryStart_(who.sid);
    }
    if (act === 'many') return ok_(many_(req, who));
    if (who.r === 'k' && K_OK_.indexOf(act) < 0) fail_('우리 반 학생만 쓸 수 있는 기능입니다.');
    if (who.r !== 't' && FEAT_ACTS_[act] && !feat_(FEAT_ACTS_[act])) fail_('선생님이 지금 쓰지 않는 기능입니다.');
    var fn;
    if (act.indexOf('t.') === 0) {
      if (who.r !== 't') fail_('선생님만 할 수 있습니다.');
      if (!who.otp && act !== 't.otpBegin' && act !== 't.otpConfirm') fail_('구글 OTP 를 먼저 등록해 주세요.');
      fn = teacherActions_()[act];
    } else {
      fn = userActions_()[act];
    }
    if (!fn) fail_('알 수 없는 요청입니다. 앱을 새로 고쳐 주세요.');
    var out = ONCE_.indexOf(act) >= 0 ? once_(req, who, act, fn) : fn(req, who) || {};
    if (who.fresh) out.token = who.fresh;
    return ok_(out);
  } catch (err) {
    if (err && err.user) {
      var no = { ok: false, error: err.message, login: err.login };
      Object.keys(err.more || {}).forEach(function (k) { no[k] = err.more[k]; });
      return no;
    }
    console.error((err && err.stack) || err);
    return { ok: false, error: '서버에서 오류가 났습니다. 잠시 뒤 다시 해 주세요.' };
  }
}
function ok_(o) { o = o || {}; o.ok = true; return o; }

/**
 * 같은 요청이 두 번 와도 한 번만 : 인터넷이 끊겨 답을 못 받으면 화면이 같은 요청을 다시 보낸다 (번호 rid 가 같다).
 * 앞의 것이 이미 됐으면 그때의 답을 그대로 준다 → 대화가 두 번 가거나 알림이 두 번 울리지 않게.
 */
var ONCE_ = ['chatSend', 'attReqSend', 'calSave', 'praiseSend', 't.chatSend', 't.save', 't.send', 't.noticeSave', 't.remind', 't.counselOpen', 't.crecSave', 't.collectSave', 't.collectRemind', 't.termStart', 't.yearStart'];
function once_(req, who, act, fn) {
  var rid = str_(req.rid, 24);
  if (!/^[a-z0-9]{12,24}$/.test(rid)) return fn(req, who) || {};   // 예전 화면은 번호가 없다
  var c = CacheService.getScriptCache(), k = tkey_('rid:' + who.r + (who.sid || '') + ':' + act + ':' + rid);
  for (var i = 0; i < 12; i++) {
    var was = c.get(k);
    if (!was) break;
    if (was === '{"again":true}') fail_('이미 저장했습니다. 화면을 새로 고쳐 주세요.');
    if (was !== 'run') return JSON.parse(was);
    Utilities.sleep(1500);   // 앞의 것이 아직 하는 중
  }
  if (was) busy_();
  c.put(k, 'run', 120);
  var out;
  try { out = fn(req, who) || {}; } catch (e) { c.remove(k); throw e; }
  try { c.put(k, JSON.stringify(out), 600); } catch (e) { c.put(k, '{"again":true}', 600); }   // 답이 너무 길면 (긴 메모) 했다는 것만
  return out;
}

/**
 * 여러 화면 내용을 한 번에 (앱이 미리 받아 두려고) : { calls: [[요청, 내용], ...] } → { results: [...] }
 * 읽기만 하는 요청만 된다 (공지 열기처럼 '읽음'을 남기는 것은 안 됨). 구글은 한 번 부를 때마다 1초 넘게 걸려서 묶는다.
 */
var MANY_ = {
  s: ['me', 'home', 'notices', 'calendar', 'board', 'post', 'seats', 'attendance', 'contacts', 'chat', 'attReqs', 'counsel', 'praise'],
  t: ['me', 'home', 'calendar', 'seats', 'post', 't.home', 't.notices', 't.noticeStatus', 't.contacts', 't.list', 't.board', 't.students', 't.accounts',
    't.settings', 't.acadFeats', 't.devices', 't.sends', 't.rooms', 't.attReqs', 't.counsel', 't.doneList', 't.crecs', 't.collects', 't.one', 't.year', 't.praises'],
};
/** 선생님의 학생 · 학부모 화면 보기 표로 할 수 있는 것. 읽기 말고는 모두 연습으로만 남는다 (Try.js, 2026-12-28 선생님 요청) */
var VIEW_OK_ = MANY_.s.concat(['notice', 'file', 'answer', 'chatSend', 'attReqSend', 'attReqCancel', 'counselBook', 'counselCancel', 'counselWait', 'calSave', 'calDel', 'password', 'praiseSend', 'praiseCancel']);
/** 수업만 듣는 학생('k')이 할 수 있는 것 : 내 정보 · 교과 앱 열기 · 비밀번호 바꾸기 · 선생님과 대화 · 듣는 과목의 공지 · 그 알림 받기 (12-22) */
var K_OK_ = ['me', 'subject', 'password', 'chat', 'chatSend', 'notices', 'notice', 'answer', 'file', 'subscribe', 'unsubscribe', 'pushTest'];
function many_(req, who) {
  var calls = Object.prototype.toString.call(req.calls) === '[object Array]' ? req.calls.slice(0, 20) : [];
  var allowed = who.r === 'k' ? ['me', 'chat', 'notices'] : MANY_[who.r === 't' ? 't' : 's'];
  var results = calls.map(function (c) {
    var a = str_(c && c[0], 40);
    var body = c && c[1] && typeof c[1] === 'object' ? c[1] : {};
    body.ahead = true;   // 화면을 열기 전에 미리 받아 두는 것 : 대화를 '읽음'으로 하지 않는다
    try {
      if (allowed.indexOf(a) < 0) fail_('묶어 부를 수 없는 요청입니다.');
      if (who.r !== 't' && FEAT_ACTS_[a] && !feat_(FEAT_ACTS_[a])) fail_('선생님이 지금 쓰지 않는 기능입니다.');
      if (a.indexOf('t.') === 0 && !who.otp) fail_('구글 OTP 를 먼저 등록해 주세요.');
      var f = a.indexOf('t.') === 0 ? teacherActions_()[a] : userActions_()[a];
      return ok_(f(body, who) || {});
    } catch (err) {
      if (err && err.user && !err.login) return { ok: false, error: err.message };
      throw err;
    }
  });
  var out = { results: results };
  if (who.fresh) out.token = who.fresh;
  return out;
}

/* ───────── 처음 설정 · 자동 일 ───────── */

/**
 * 처음 한 번 (선생님이 Apps Script 편집기에서 [실행]) : 권한 허용 → 열쇠 · 시트 · 첨부 폴더 · 자동 일(15분마다)을 만든다.
 * 선생님 비밀번호를 아직 안 정했으면 '처음 설정 코드'를 실행 로그에 보여 준다 (7일 동안). 몇 번 실행해도 된다.
 */
function setup() {
  keys_();
  secret_();
  var ss = book_(true);
  ensureTabs_();
  folder_(true);
  installTick_();
  installSheetTriggers_();
  props_().setProperty('sheetTrig', VERSION);
  Logger.log('준비 끝 (우리 반 ' + VERSION + ')');
  Logger.log('데이터 시트 : ' + ss.getUrl());
  if (!teacher_()) {
    var code = newSetupCode_();
    Logger.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    Logger.log('처음 설정 코드 : ' + code + '   (7일 동안, 한 번만 쓸 수 있음)');
    Logger.log('선생님 앱 ' + SHELL_URL + 't/ 에서 이 코드를 넣고 비밀번호를 정하세요.');
    Logger.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  } else {
    Logger.log('선생님 비밀번호는 이미 정해져 있습니다. 잊었으면 resetTeacher 를 실행하세요.');
  }
}

/** 선생님 비밀번호 · OTP 를 잊었을 때 (편집기에서 실행) : 모두 지우고 새 처음 설정 코드를 만든다. 학생 자료는 그대로 */
function resetTeacher() {
  withLock_(function () { props_().deleteProperty('teacher'); });
  var code = newSetupCode_();
  Logger.log('선생님 로그인을 지웠습니다. 새 처음 설정 코드 : ' + code + '   (7일 동안)');
  Logger.log('선생님 앱 ' + SHELL_URL + 't/ 에서 이 코드로 비밀번호와 OTP 를 다시 정하세요.');
}

function installTick_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(15).create();
}

/**
 * 15분마다 : 예약 공지 올리기 · 저녁 7시 내일 일정과 상담 알림 · 아침 7시 30분 할 일 알림 (선생님) · 새벽 나이스 새로 받기
 * 하루 한 번 하는 일은 날짜를 적어 두어 두 번 하지 않는다.
 */
function tick() {
  yr_();   // 도는 동안 새 학년으로 바뀌면 멈추게
  try { publishDue_(); } catch (e) { console.error('예약 공지', e); }
  try { inboxPull_(); } catch (e) { console.error('일정함', e); }
  try { counselLate_(); } catch (e) { console.error('상담 알림', e); }
  try { if ((props_().getProperty('eduTok') || '') !== tokSalt_()) withLock_(schoolTok_); } catch (e) { console.error('교과 앱에 이름 보호 알리기', e); }
  try { timeGone_(); } catch (e) { console.error('시간표 지우기', e); }
  var now = new Date();
  var hm = +fmt_(now, 'H') * 60 + +fmt_(now, 'm');
  var day = today_();
  var cfg = settings_();
  // 하루 한 번. 하기 전에 적어 두고(겹쳐 돌아도 두 번 보내지 않게), 실패하면 '날짜#실패한 횟수'로 고쳐 15분 뒤에 다시 한다. 다섯 번까지 (12-31)
  var once = function (name, fn) {
    var k = 'daily:' + name, was = String(props_().getProperty(k) || ''), miss = was.indexOf(day + '#') === 0 ? +was.slice(day.length + 1) || 0 : 0;
    if (was === day || miss >= 5) return;
    props_().setProperty(k, day);
    try { fn(); } catch (e) { console.error(name, e); props_().setProperty(k, day + '#' + (miss + 1)); }
  };
  if (hm >= 19 * 60 && hm < 21 * 60 && on_(cfg['내일 일정 알림'])) once('tomorrow', tomorrowPush_);
  if (hm >= 19 * 60 && hm < 21 * 60 && feat_('counsel')) once('counsel', counselTomorrow_);
  if (hm >= 7 * 60 + 30 && hm < 11 * 60 && on_(cfg['할 일 아침 알림'])) once('todos', todoPush_);
  if (hm >= 4 * 60 && hm < 6 * 60) once('clean', function () { if (years_().length) withLock_(yearClean_); });   // 보관한 시트에 남은 보안 정보 (Year.js)
  if (hm >= 4 * 60 && hm < 6 * 60) once('accts', function () { if (props_().getProperty('acctCut')) withLock_(schoolClean_); });   // 지난 학년의 교과 계정 (School.js)
  if (hm >= 4 * 60 && hm < 6 * 60) once('neis', function () { neisClear_(); neisEvents_(day, addDays_(day, 40)); });
  // 빠르게 : 시트를 직접 고친 것을 알아채고, 앱이 쓸 내용을 미리 읽어 기억해 둔다
  try {
    if (props_().getProperty('sheetTrig') !== VERSION) { installSheetTriggers_(); props_().setProperty('sheetTrig', VERSION); }
  } catch (e) { console.error('시트 트리거', e); }
  try { staleCheck_(); } catch (e) { console.error('시트 바뀜 확인', e); }
  warm_();
}
