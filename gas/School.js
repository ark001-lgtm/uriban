/**
 * School.js — 교과 앱(학업 관리 · 에세이 · 실험 수행평가) 잇기 (2026-12-21)
 *
 *  · 선생님 : 교사 관리 사이트와 똑같은 서명 링크(?hub=앱.teacher.만료.난수.서명, 3분 안에 한 번)로 교사 화면을 연다.
 *            교과 앱은 고치지 않아도 이 링크를 받아 준다.
 *  · 학생 : 우리 반 앱에 로그인한 학생이 교과 앱 학생 화면(GitHub Pages)을 #sso=sso1.앱.학번.만료.난수.서명 으로 바로 연다
 *          (3분 안에 한 번, 주소의 # 뒤라 서버 기록에 남지 않고 학생 화면이 받자마자 지운다).
 *  · 수업만 듣는 학생 (우리 반 명단에 없음) : 교과 앱 계정(계정 시트 edu_users)의 학번 · 비밀번호로 우리 반 앱에 로그인 → 역할 'k'.
 *    우리 반 명단 학생은 지금처럼 우리 반 비밀번호로 (두 비밀번호를 섞어 받지 않는다).
 *  · 서명 열쇠 = 교과 앱의 교사 비밀번호 해시 (계정 시트 edu_auth_settings 의 teacher_password). 처음 값(1234)이면 열쇠가
 *    알려진 값이라 링크를 만들지 않는다.
 *  · 계정 스프레드시트 ID · 교과 앱 주소는 공개 저장소에 두지 않는다 : 서버를 올릴 때 School 의 GitHub Secrets 로 Config.js 를 만든다
 *    (SCHOOL_CONFIG = { accounts, apps: { academic, essay, experiment } }). 없으면 이 기능만 꺼진다.
 */
var SCHOOL_APPS_ = [
  { id: 'academic', name: '학업 관리', desc: '수업 자료 · 과제 · 성적', icon: 'book', student: 'https://ark001-lgtm.github.io/student/academic/' },
  { id: 'essay', name: '에세이 수행평가', desc: '에세이 쓰기', icon: 'note', student: 'https://ark001-lgtm.github.io/student/essay/' },
  { id: 'experiment', name: '실험 수행평가', desc: '실험 계획서 · 보고서 · 동료평가', icon: 'flask', student: 'https://ark001-lgtm.github.io/student/experiment/' },
];
/** 선생님 메뉴 : 계정 관리는 학업 관리의 '계정 및 과목 관리' 화면 (세 앱이 같은 계정을 쓴다) */
var SCHOOL_TEACHER_ = SCHOOL_APPS_.concat([{ id: 'accounts', name: '학생 계정', app: 'academic', view: 'users' }]);
var SCHOOL_DEFAULT_HASH_ = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';   // 1234 (교과 앱과 같은 SHA-256)
var SCHOOL_LINK_MS_ = 180000;   // 링크는 3분 안에

function schoolCfg_() { return typeof SCHOOL_CONFIG !== 'undefined' && SCHOOL_CONFIG ? SCHOOL_CONFIG : null; }
function schoolOn_() { var c = schoolCfg_(); return !!(c && /^[\w-]{20,}$/.test(String(c.accounts || ''))); }
function schoolBook_() {
  if (!schoolOn_()) fail_('교과 앱 연결이 아직 설정되지 않았습니다. (서버를 다시 올려야 합니다)');
  if (!MEMO_.schoolBook) MEMO_.schoolBook = SpreadsheetApp.openById(schoolCfg_().accounts);
  return MEMO_.schoolBook;
}
function schoolSheet_(name) {
  var sh = schoolBook_().getSheetByName(name);
  if (!sh) fail_('계정 시트에 ' + name + ' 탭이 없습니다.');
  return sh;
}
function shaHex_(v) { return /^[0-9a-f]{64}$/.test(String(v || '')); }

/** 서명 열쇠 : 교과 앱 교사 비밀번호 해시 (60초 기억). 처음 값이면 막는다 */
function schoolKey_() {
  var c = CacheService.getScriptCache();
  var k = c.get('school-key');
  if (!k) {
    var v = schoolSheet_('edu_auth_settings').getDataRange().getValues();
    k = '';
    for (var i = 1; i < v.length; i++) {
      if (str_(v[i][0]) !== 'teacher_password') continue;
      var raw = str_(v[i][1], 200);
      try { k = str_(JSON.parse(raw), 200); } catch (e) { k = raw; }
      break;
    }
    k = (k || SCHOOL_DEFAULT_HASH_).toLowerCase();
    c.put('school-key', k, 60);
  }
  if (k === SCHOOL_DEFAULT_HASH_) fail_('교과 앱의 교사 비밀번호가 아직 처음 값(1234)입니다. 교사 관리(학업 관리)에서 바꾼 뒤 다시 해 주세요.');
  return k;
}
function schoolSign_(payload) { return b64u_(Utilities.computeHmacSha256Signature(payload, schoolKey_())); }
function schoolNonce_() { return Utilities.getUuid().replace(/-/g, '') + newId_(8).replace(/[^0-9a-f]/g, ''); }

/** 계정 시트의 학생들 [{ sid, name, hash, subjects, row }] (60초 기억 — 비밀번호를 바꾸면 길어도 1분 뒤 맞춰진다) */
function schoolUsers_(fresh) {
  var c = CacheService.getScriptCache();
  if (!fresh && MEMO_.schoolUsers) return MEMO_.schoolUsers;
  if (!fresh) { var hit = c.get('school-users'); if (hit) return (MEMO_.schoolUsers = JSON.parse(hit)); }
  var v = schoolSheet_('edu_users').getDataRange().getValues();
  var head = v[0].map(function (x) { return str_(x); });
  var col = { id: head.indexOf('학번'), name: head.indexOf('이름'), pw: head.indexOf('비밀번호'), sub: head.indexOf('수강과목') };
  if (col.id < 0 || col.pw < 0) fail_('계정 시트 edu_users 에 "학번"과 "비밀번호" 열이 필요합니다.');
  var list = v.slice(1).map(function (r, i) {
    return { sid: str_(r[col.id], 30), name: col.name >= 0 ? str_(r[col.name], 30) : '', hash: str_(r[col.pw], 80).toLowerCase(),
      subjects: col.sub >= 0 ? str_(r[col.sub], 300) : '', row: i + 2 };
  }).filter(function (u) { return u.sid && u.sid !== '00000'; });   // 00000 은 교과 앱의 테스트 학생
  try { c.put('school-users', JSON.stringify(list), 60); } catch (e) { /* 너무 크면 기억하지 않는다 */ }
  MEMO_.schoolUsers = list;
  return list;
}
function schoolUser_(sid, fresh) {
  sid = str_(sid, 30);
  return schoolUsers_(fresh).filter(function (u) { return u.sid === sid; })[0] || null;
}
/** 'k' 학생 로그인 표의 판 : 교과 앱 비밀번호가 바뀌면 달라진다 → 예전 표는 못 쓴다 */
function ktag_(hash) { return mac_('k|' + hash).slice(0, 12); }

/** 학생이 열 수 있는 교과 앱 (계정이 있으면 셋 모두. 설정이 없거나 시트를 못 읽으면 빈 목록 — 우리 반 화면은 그대로 뜬다) */
function subjectsOf_(who) {
  if ((who.r !== 's' && who.r !== 'k') || !schoolOn_()) return [];
  try {
    if (!who.ku && schoolIds_().indexOf(',' + who.sid + ',') < 0) return [];
    return SCHOOL_APPS_.map(function (a) { return { id: a.id, name: a.name, desc: a.desc, icon: a.icon }; });
  } catch (e) {
    console.error('교과 앱 목록', e);
    return [];
  }
}

/** 계정이 있는 학번들 ',20301,20302,…,' (6시간 기억 — 홈을 열 때마다 계정 시트를 읽지 않게) */
function schoolIds_() {
  var c = CacheService.getScriptCache();
  var hit = c.get('school-ids');
  if (hit) return hit;
  var ids = ',' + schoolUsers_().map(function (u) { return u.sid; }).join(',') + ',';
  try { c.put('school-ids', ids, 21600); } catch (e) { /* 너무 크면 기억하지 않는다 */ }
  return ids;
}

/* ───────── 학생 : 교과 앱 열기 ───────── */

function subject_(req, who) {
  if (who.r !== 's' && who.r !== 'k') fail_('학생만 열 수 있습니다.');
  var a = SCHOOL_APPS_.filter(function (x) { return x.id === str_(req.app, 20); })[0];
  if (!a) fail_('알 수 없는 앱입니다.');
  if (!schoolUser_(who.sid, true)) fail_('교과 앱 계정이 없습니다. 선생님께 말씀드려 주세요.');
  var payload = ['sso1', a.id, who.sid, String(Date.now() + SCHOOL_LINK_MS_), schoolNonce_()].join('.');
  console.log('교과 앱 열기 : ' + who.sid + ' → ' + a.id);
  return { url: a.student + '#sso=' + payload + '.' + schoolSign_(payload), name: a.name };
}

/* ───────── 선생님 : 교과 앱 교사 화면 ───────── */

function schoolExec_(id) {
  var c = schoolCfg_();
  var u = c && c.apps ? str_(c.apps[id], 300) : '';
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : '';
}
/** { app : academic · essay · experiment · accounts, role : teacher(기본) · test(테스트 학생 00000) } → { url } */
function tSchool_(req, who) {
  var tab = SCHOOL_TEACHER_.filter(function (x) { return x.id === str_(req.app, 20); })[0];
  if (!tab) fail_('알 수 없는 앱입니다.');
  var role = req.role === 'test' ? 'test' : 'teacher';
  if (tab.view && role !== 'teacher') fail_('이 화면은 테스트 학생으로 열 수 없습니다.');
  var appId = tab.app || tab.id;
  var url = schoolExec_(appId);
  if (!url) fail_('교과 앱 주소가 아직 설정되지 않았습니다. (서버를 다시 올려야 합니다)');
  var payload = [appId, role, String(Date.now() + SCHOOL_LINK_MS_), schoolNonce_()].join('.');
  console.log('교과 업무 열기 : ' + tab.name + (role === 'test' ? ' (테스트 학생)' : ''));
  return { url: url + '?hub=' + encodeURIComponent(payload + '.' + schoolSign_(payload)) + (tab.view ? '&view=' + tab.view : ''), name: tab.name };
}
/** 선생님 메뉴에 보일 교과 앱 (설정이 없으면 빈 목록) */
function tSchoolList_() {
  return { on: schoolOn_(), list: SCHOOL_TEACHER_.map(function (a) { return { id: a.id, name: a.name, test: !a.view }; }) };
}

/* ───────── 수업만 듣는 학생 ('k') : 로그인 · 비밀번호 ───────── */

/** 우리 반 명단에 없는 학번 : 교과 앱 계정의 비밀번호(SHA-256, 기기에서 바꾼 값)로 */
function schoolLogin_(sid, sh) {
  if (!schoolOn_()) fail_('학번이나 비밀번호가 맞지 않습니다.');
  sh = str_(sh, 80).toLowerCase();
  if (!shaHex_(sh)) return { school: true };   // 기기에게 교과 앱 방식의 비밀번호 값을 달라고 한다
  var u = schoolUser_(sid, true);
  if (!u || u.hash !== sh) { failed_('s:' + sid); fail_('학번이나 비밀번호가 맞지 않습니다.'); }
  passed_('s:' + sid);
  var who = { r: 'k', u: sid, sid: sid, ku: u, no: '', name: u.name };
  console.log('수업 학생 로그인 : ' + sid);
  return { token: issue_('k', sid, ktag_(u.hash)), me: meOf_(who) };
}
/** 'k' 학생 비밀번호 바꾸기 : 교과 앱 계정의 비밀번호 칸을 새 값으로 (교과 앱도 이 비밀번호를 쓴다) */
function schoolPassword_(req, who) {
  var nsh = str_(req.sh, 80).toLowerCase(), osh = str_(req.osh, 80).toLowerCase();
  if (!shaHex_(nsh)) fail_('새 비밀번호를 다시 넣어 주세요.');
  if (nsh === SCHOOL_DEFAULT_HASH_) fail_('1234 는 쓸 수 없습니다. 다른 비밀번호를 정해 주세요.');
  return withLock_(function () {
    var u = schoolUser_(who.sid, true);
    if (!u) fail_('교과 앱 계정이 없습니다. 선생님께 말씀드려 주세요.', true);
    if (u.hash !== SCHOOL_DEFAULT_HASH_) {
      limit_('s:' + who.sid);
      if (u.hash !== osh) { failed_('s:' + who.sid); fail_('지금 비밀번호가 맞지 않습니다.'); }
    }
    var sh = schoolSheet_('edu_users');
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (x) { return str_(x); });
    sh.getRange(u.row, head.indexOf('비밀번호') + 1).setValues([[nsh]]);
    CacheService.getScriptCache().remove('school-users');
    MEMO_.schoolUsers = null;
    return { token: issue_('k', who.sid, ktag_(nsh)) };
  });
}
