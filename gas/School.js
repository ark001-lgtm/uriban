/**
 * School.js — 교과 앱(학업 관리 · 수행평가) 잇기 (2026-12-21, 에세이와 실험은 12-31 에 수행평가 앱 하나로)
 *
 *  · 선생님 : 교사 관리 사이트와 똑같은 서명 링크(?hub=앱.teacher.만료.난수.서명, 3분 안에 한 번)로 교사 화면을 연다.
 *            교과 앱은 고치지 않아도 이 링크를 받아 준다.
 *  · 학생 : 우리 반 앱에 로그인한 학생이 교과 앱 학생 화면(GitHub Pages)을 #sso=sso1.앱.학번.만료.난수.서명 으로 바로 연다
 *          (3분 안에 한 번, 주소의 # 뒤라 서버 기록에 남지 않고 학생 화면이 받자마자 지운다).
 *  · 수업만 듣는 학생 (우리 반 명단에 없음) : 교과 앱 계정(계정 시트 edu_users)의 학번 · 비밀번호로 우리 반 앱에 로그인 → 역할 'k'.
 *    우리 반 명단 학생은 지금처럼 우리 반 비밀번호로 (두 비밀번호를 섞어 받지 않는다).
 *  · 서명 열쇠 = 교과 앱의 교사 비밀번호 해시(계정 시트 edu_auth_settings 의 teacher_password)에 비밀 열쇠(EDU_PEPPER_)를 섞은 값 (hubKey_).
 *    비밀번호가 처음 값(1234)이면 링크를 만들지 않는다.
 *  · 계정 스프레드시트 ID · 교과 앱 주소는 공개 저장소에 두지 않는다 : 서버를 올릴 때 School 의 GitHub Secrets 로 Config.js 를 만든다
 *    (SCHOOL_CONFIG = { accounts, apps: { academic, essay, experiment } }). 없으면 이 기능만 꺼진다.
 */
var SCHOOL_APPS_ = [
  { id: 'academic', name: '학업 관리', desc: '수업 자료실 · 과제 · 성적', icon: 'book', student: 'https://ark001-lgtm.github.io/student/academic/' },
  { id: 'assess', name: '수행평가', desc: '에세이 · 실험 보고서 · 동료평가', icon: 'task', student: 'https://ark001-lgtm.github.io/student/assess/' },
];
/** 수행평가 앱 안의 종류 (School 저장소 apps/assess/kinds.json 과 같게). 선생님 화면은 종류마다 한 틀, 학생은 한 번 들어가서 고른다 */
var ASSESS_KINDS_ = [{ id: 'essay', name: '에세이' }, { id: 'experiment', name: '실험' }];
/** 선생님 메뉴 : 계정 관리는 학업 관리의 '계정 및 과목 관리' 화면 (두 앱이 같은 계정을 쓴다) */
var SCHOOL_TEACHER_ = [SCHOOL_APPS_[0]].concat(ASSESS_KINDS_, [{ id: 'accounts', name: '학생 계정', app: 'academic', view: 'users' }]);
var SCHOOL_DEFAULT_HASH_ = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';   // 1234 (교과 앱과 같은 SHA-256)
var SCHOOL_LINK_MS_ = 180000;   // 링크는 3분 안에

function schoolCfg_() { return typeof SCHOOL_CONFIG !== 'undefined' && SCHOOL_CONFIG ? SCHOOL_CONFIG : null; }
function schoolOn_() { var c = schoolCfg_(); return !(MEMO_.past && !MEMO_.past.same) && !!(c && /^[\w-]{20,}$/.test(String(c.accounts || ''))); }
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

/* ───────── 학생 비밀번호 보관 (2026-12-22, 네 앱이 같은 규칙 : 학업 관리 · 에세이 · 실험 · 우리 반 서버) ─────────
 * 기기는 예전처럼 SHA-256(비밀번호)을 보낸다. 계정 시트에는 그 값을 그대로 두지 않고
 *   h1$무작위16자$HMAC-SHA256(비밀 열쇠, 'h1|' + 무작위 + '|' + SHA-256)
 * 로 둔다. 비밀 열쇠(EDU_PEPPER_)는 GitHub Secrets 에만 있고, 올릴 때 Pepper.gs(우리 반은 Config.js)로 들어간다.
 * → 계정 시트가 새어 나가도 그 값으로 로그인하거나 비밀번호를 거꾸로 찾을 수 없다.
 * 예전 값(SHA-256 64자)도 그대로 받는다. PW_UPGRADE_ 가 켜져 있으면 로그인에 성공할 때 새 방식으로 바꿔 두고, 새로 정한 비밀번호도 새 방식으로 둔다
 * (켜기 전에는 읽기만 : 네 앱이 모두 새 방식을 읽게 된 뒤에 켠다).
 * 처음 비밀번호 1234 는 모두 아는 값이라 그대로 둔다 (1234 로 되돌리기 · '처음 비밀번호' 표시가 지금처럼 된다).
 * 하나만 고치지 말 것 : 네 곳이 같은 값을 읽고 쓴다.
 */
var PW_UPGRADE_ = true;    // 2026-12-22 켬 (네 앱 모두 새 방식을 읽는 것을 올린 뒤). 끄면 새로 쓰는 것만 멈춘다 : 이미 바뀐 값은 계속 읽는다
function pepper_() { var p = typeof EDU_PEPPER_ !== 'undefined' ? String(EDU_PEPPER_) : ''; return /^[0-9a-f]{64}$/.test(p) ? p : ''; }
function pwHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function pwMac_(salt, sha) { return pwHex_(Utilities.computeHmacSha256Signature('h1|' + salt + '|' + sha, pepper_())); }
/**
 * 입장 링크(허브 ?hub= · 우리 반 #sso=)의 서명 열쇠 (2026-12-24, 다섯 서버가 같은 규칙 : 학업 관리 · 에세이 · 실험 · 교사 관리 · 우리 반).
 * 교사 비밀번호 해시만으로 서명하면, 링크를 받은 학생이 짧은 비밀번호를 하나씩 넣어 보며 알아낼 수 있다 → 비밀 열쇠(EDU_PEPPER_)를 섞는다.
 * 열쇠가 없으면 '' → 링크를 만들지도 받지도 않는다. 교사 비밀번호를 바꾸면 예전처럼 옛 링크는 못 쓴다. 하나만 고치지 말 것.
 */
function hubKey_(hash) { return pepper_() && /^[0-9a-f]{64}$/.test(String(hash || '')) ? pwHex_(Utilities.computeHmacSha256Signature('hub1|' + hash, pepper_())) : ''; }
function pwSame_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/** 시트에 있는 값(stored)이 기기가 보낸 SHA-256(sha)과 맞는가 */
function pwOk_(stored, sha) {
  stored = String(stored || '').trim().toLowerCase(); sha = String(sha || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha)) return false;
  if (stored.indexOf('h1$') === 0) {
    var p = stored.split('$');
    return p.length === 3 && /^[0-9a-f]{16}$/.test(p[1]) && !!pepper_() && pwSame_(p[2], pwMac_(p[1], sha));
  }
  return pwSame_(stored, sha);
}
/** 시트에 쓸 값. 켜기 전 · 1234 · 열쇠가 없을 때는 SHA-256 그대로 */
function pwStore_(sha) {
  sha = String(sha || '').trim().toLowerCase();
  if (!PW_UPGRADE_ || !pepper_() || sha === SCHOOL_DEFAULT_HASH_) return sha;
  var salt = pwHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + ':' + Date.now())).slice(0, 16);
  return 'h1$' + salt + '$' + pwMac_(salt, sha);
}
/** 새 방식으로 바꿀 값인가 (예전 방식이고 1234 가 아님) */
function pwOld_(stored) { stored = String(stored || '').trim().toLowerCase(); return /^[0-9a-f]{64}$/.test(stored) && stored !== SCHOOL_DEFAULT_HASH_; }
/** 로그인 표에 적어 둔 값(로그인 때 보낸 SHA-256, 또는 링크로 들어온 학생은 그때 시트 값)이 아직 맞는가 */
function pwSess_(stored, h) { return (!!h && pwSame_(String(stored || '').trim().toLowerCase(), String(h).trim().toLowerCase())) || pwOk_(stored, h); }

/** 교과 앱 교사 비밀번호 해시 (60초 기억). 처음 값이면 막는다. 링크에 서명할 때는 hubKey_ 로 비밀 열쇠를 섞는다 */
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
function schoolSign_(payload) {
  var key = hubKey_(schoolKey_());
  if (!key) fail_('교과 앱 연결에 비밀 열쇠가 없습니다. (서버를 다시 올려야 합니다)');
  return b64u_(Utilities.computeHmacSha256Signature(payload, key));
}
function schoolNonce_() { return Utilities.getUuid().replace(/-/g, '') + newId_(8).replace(/[^0-9a-f]/g, ''); }

/** 계정 시트의 학생들 [{ sid, name, hash, subjects, row }] (60초 기억 — 비밀번호를 바꾸면 길어도 1분 뒤 맞춰진다) */
function schoolUsers_(fresh) {
  var c = CacheService.getScriptCache();
  if (!fresh && MEMO_.schoolUsers) return MEMO_.schoolUsers;
  var salt = tokSalt_(), ck = 'school-users' + salt;   // 이름 보호 : 계정도 토큰이고, 지금 학년도의 줄만 본다 (Token.js)
  if (!fresh) { var hit = c.get(ck); if (hit) return (MEMO_.schoolUsers = JSON.parse(hit)); }
  var v = schoolSheet_('edu_users').getDataRange().getValues();
  var head = v[0].map(function (x) { return str_(x); });
  var col = { id: head.indexOf('학번'), name: head.indexOf('이름'), pw: head.indexOf('비밀번호'), sub: head.indexOf('수강과목'), st: head.indexOf('학적'), yr: head.indexOf('학년도'), ban: head.indexOf('반') };
  if (col.id < 0 || col.pw < 0) fail_('계정 시트 edu_users 에 "학번"과 "비밀번호" 열이 필요합니다.');
  var list = v.slice(1).map(function (r, i) {
    return { sid: str_(r[col.id], 30), name: col.name >= 0 ? str_(r[col.name], 30) : '', hash: str_(r[col.pw], 120).toLowerCase(),
      subjects: col.sub >= 0 ? str_(r[col.sub], 300) : '', left: col.st >= 0 ? leftWord_(r[col.st]) : '', ban: col.ban >= 0 ? str_(r[col.ban], 20) : '',   // left : 전출 · 자퇴
      yr: col.yr >= 0 ? str_(r[col.yr], 10) : '', row: i + 2 };
  }).filter(function (u) { return u.sid && u.sid !== '00000' && u.yr === salt; });   // 00000 은 교과 앱의 테스트 학생
  try { c.put(ck, JSON.stringify(list), 60); } catch (e) { /* 너무 크면 기억하지 않는다 */ }
  MEMO_.schoolUsers = list;
  return list;
}
/** 계정 하나 (전출 · 자퇴한 학생은 없는 것으로 : 로그인 · 교과 앱 열기 모두 막힌다) */
function schoolUser_(sid, fresh) {
  sid = str_(sid, 30);
  return schoolUsers_(fresh).filter(function (u) { return u.sid === sid && !u.left; })[0] || null;
}
/** 'k' 학생 로그인 표의 판 : 교과 앱 비밀번호가 바뀌거나 학기가 바뀌면 달라진다 → 예전 표는 못 쓴다 */
function ktag_(hash) { return mac_('k|' + hash + (pwCut_() ? '|' + pwCut_() : '')).slice(0, 12); }

/** 학생이 열 수 있는 교과 앱 (계정이 있으면 셋 모두. 설정이 없거나 시트를 못 읽으면 빈 목록 — 우리 반 화면은 그대로 뜬다) */
function subjectsOf_(who) {
  if ((who.r !== 's' && who.r !== 'k') || !schoolOn_() || !feat_('subj')) return [];
  // 예시 학생 (선생님의 화면 보기) : 모든 교과 앱을 듣는 것으로 (열면 테스트 학생 화면)
  if (who.sid === DEMO_SID_) return schoolAppsShown_().map(function (a) { a.test = true; return a; });
  try {
    if (!who.ku && schoolIds_().indexOf(',' + who.sid + ',') < 0) return [];
    return schoolAppsShown_();
  } catch (e) {
    console.error('교과 앱 목록', e);
    return [];
  }
}

/** 듣는 과목 이름 (수업 자료를 그 과목부터 보여 주려고). 수업 자료를 껐으면 빈 목록 */
function lessonsOf_(who) {
  if (!feat_('lesson')) return [];
  if (who.sid === DEMO_SID_) return ['물리학'];
  try { return who.r === 'k' && who.ku ? splitSubj_(who.ku.subjects) : subjMap_()[who.sid] || []; } catch (e) { return []; }
}

/* 학업 관리 안의 기능 켜고 끄기 (12-22 선생님 요청) : 계정 시트 edu_auth_settings 의 academic_off = ["materials", …].
 * 학업 관리 서버가 이 값을 읽어 교사 · 학생 화면에서 그 칸을 없애고, 학생에게 그 자료를 보내지 않는다 */
var ACAD_FEATS_ = { materials: '수업 자료실', assignments: '과제', scores: '성적', records: '생활기록부' };
function acadRow_(key) {
  var sh = schoolSheet_('edu_auth_settings'), v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (str_(v[i][0]) === (key || 'academic_off')) return { sh: sh, row: i + 1, value: str_(v[i][1], 300) };
  return { sh: sh, row: 0, value: '' };
}
function acadOff_(fresh) {
  if (!schoolOn_()) return [];
  var c = CacheService.getScriptCache(), hit = fresh ? null : c.get('acad-off');
  if (hit !== null && hit !== undefined) return hit ? hit.split(',') : [];
  var list = [];
  try {
    try { list = JSON.parse(acadRow_().value || '[]'); } catch (e) { list = []; }
    list = (Array.isArray(list) ? list : []).filter(function (k) { return ACAD_FEATS_[k]; });
    c.put('acad-off', list.join(','), 21600);
  } catch (e) { console.error('학업 관리 기능 읽기', e); }
  return list;
}
/** { off : [기능] } 이 있으면 저장, 없으면 지금 값만 */
function tAcadFeats_(req, who) {
  if (!schoolOn_()) return { on: false, off: [] };
  if (!Array.isArray(req.off)) return { on: true, off: acadOff_(true) };
  var off = Object.keys(ACAD_FEATS_).filter(function (k) { return req.off.indexOf(k) >= 0; });
  withLock_(function () {
    var r = acadRow_();
    var at = r.row || r.sh.getLastRow() + 1;
    r.sh.getRange(at, 1, 1, 2).setValues([['academic_off', JSON.stringify(off)]]);
    CacheService.getScriptCache().remove('acad-off');
  });
  return { on: true, off: acadOff_(true) };
}
/** 학생에게 보일 교과 앱 : 학업 관리는 켜 둔 기능만 설명에 적고, 모두 끄면 뺀다 */
function schoolAppsShown_() {
  var off = acadOff_();
  return SCHOOL_APPS_.map(function (a) {
    var o = { id: a.id, name: a.name, desc: a.desc, icon: a.icon };
    if (a.id === 'academic' && off.length) o.desc = Object.keys(ACAD_FEATS_).filter(function (k) { return off.indexOf(k) < 0; }).map(function (k) { return ACAD_FEATS_[k]; }).join(' · ');
    return o;
  }).filter(function (o) { return o.desc; });
}

/**
 * 이 교과 계정이 지금 우리 반 학생의 것인지. 새 학년으로 바꾼 뒤에는 학번이 다시 쓰이므로 이름까지 같아야 한다
 * (지난 학년 학생의 성적 · 글이 같은 학번의 새 학생에게 보이지 않게). 첫 해에는 예전처럼 학번만 본다.
 */
function mineAcct_(u) {
  if (!yr_()) return true;
  var st = student_(u.sid);
  return !st || nameKey_(st.name) === nameKey_(u.name);
}
/** 계정이 있는 학번들 ',20301,20302,…,' (6시간 기억 — 홈을 열 때마다 계정 시트를 읽지 않게) */
function schoolIds_() {
  var c = CacheService.getScriptCache();
  var ck = 'school-ids' + yr_(), hit = c.get(ck);   // 학년마다 따로 기억한다
  if (hit) return hit;
  var ids = ',' + schoolUsers_().filter(function (u) { return !u.left && mineAcct_(u); }).map(function (u) { return u.sid; }).join(',') + ',';
  try { if (!MEMO_.past) c.put(ck, ids, 21600); } catch (e) { /* 너무 크면 기억하지 않는다 */ }
  return ids;
}

/* ───────── 학생 : 교과 앱 열기 ───────── */

function subject_(req, who) {
  if (who.r !== 's' && who.r !== 'k') fail_('학생만 열 수 있습니다.');
  var id = str_(req.app, 20);
  if (ASSESS_KINDS_.some(function (k) { return k.id === id; })) id = 'assess';   // 합치기 전 화면이 부른 것
  var a = SCHOOL_APPS_.filter(function (x) { return x.id === id; })[0];
  if (!a) fail_('알 수 없는 앱입니다.');
  if (who.sid === DEMO_SID_) {   // 선생님의 화면 보기 (예시 학생) : 교과 앱의 테스트 학생 화면으로 (실제 학생 계정은 쓰지 않는다)
    if (!who.ro) fail_('알 수 없는 학생입니다.');
    var t = tSchool_({ app: a.id === 'assess' ? ASSESS_KINDS_[0].id : a.id, role: 'test' }, who);
    return { url: t.url, name: a.name, test: true };
  }
  var acct = schoolUser_(who.sid, true);
  if (!acct) fail_('교과 앱 계정이 없습니다. 선생님께 말씀드려 주세요.');
  if (who.r === 's' && !mineAcct_(acct)) fail_('이 학번의 교과 계정은 지난 학년 학생 것입니다. 선생님께 말씀드려 주세요.');
  var payload = ['sso1', a.id, acct.sid, String(Date.now() + SCHOOL_LINK_MS_), schoolNonce_()].join('.');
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
  if (!feat_('subj')) fail_('교과 업무를 숨겨 두었습니다. [설정 → 기능 켜고 끄기]에서 켜세요.');
  var role = req.role === 'test' ? 'test' : 'teacher';
  if (tab.view && role !== 'teacher') fail_('이 화면은 테스트 학생으로 열 수 없습니다.');
  var appId = tab.app || tab.id;
  var url = schoolExec_(appId);
  if (!url) fail_('교과 앱 주소가 아직 설정되지 않았습니다. (서버를 다시 올려야 합니다)');
  var payload = [appId, role, String(Date.now() + SCHOOL_LINK_MS_), schoolNonce_()].join('.');
  console.log('교과 업무 열기 : ' + tab.name + (role === 'test' ? ' (테스트 학생)' : ''));
  // skin=ub : 우리 반 앱 안에서 열 때 우리 반 앱과 같은 모양으로 (교과 앱이 읽는다)
  return { url: url + '?hub=' + encodeURIComponent(payload + '.' + schoolSign_(payload)) + (tab.view ? '&view=' + tab.view : '') + '&skin=ub', name: tab.name };
}
/** 교과 업무 미리 열기 : 학업 관리와 수행평가(종류마다)의 교사 화면 링크를 한 번에 (홈이 뜬 뒤 화면 뒤에서 미리 띄워 둔다) */
function tSchoolAll_(req, who) {
  var links = {};
  SCHOOL_TEACHER_.forEach(function (a) { if (!a.view) links[a.id] = tSchool_({ app: a.id }, who).url; });
  return { links: links };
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
  if (!u || !pwOk_(u.hash, sh)) { failed_('s:' + sid); fail_('학번이나 비밀번호가 맞지 않습니다.'); }
  passed_('s:' + sid);
  if (PW_UPGRADE_ && pepper_() && pwOld_(u.hash)) {   // 예전 방식 비밀번호는 새 방식으로 (실패해도 로그인은 그대로)
    try { u = schoolSetPw_(sid, pwStore_(sh), u.hash) || u; } catch (e) { console.error('비밀번호 새 방식으로 바꾸기', e); }
  }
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
      if (!pwOk_(u.hash, osh)) { failed_('s:' + who.sid); fail_('지금 비밀번호가 맞지 않습니다.'); }
    }
    var stored = pwStore_(nsh);
    schoolSetPw_(who.sid, stored);
    return { token: issue_('k', who.sid, ktag_(stored)) };
  });
}

/** 우리 반 학생이 처음(1234) 비밀번호를 바꿀 때 : 교과 앱 계정도 아직 1234 이면 같은 비밀번호로 (12-29).
 *  우리 반 학생은 교과 앱을 우리 반 앱의 단추로만 열어서, 그대로 두면 교과 앱 로그인 화면에 학번 + 1234 로 남이 들어갈 수 있다 */
function schoolFirst_(sid, sh) {
  sh = str_(sh, 80).toLowerCase();
  if (!schoolOn_() || !shaHex_(sh) || sh === SCHOOL_DEFAULT_HASH_) return;
  try {
    var u = schoolUser_(sid, true);
    if (u && u.hash === SCHOOL_DEFAULT_HASH_) schoolSetPw_(sid, pwStore_(sh), u.hash);
  } catch (e) { console.error('교과 앱의 처음 비밀번호', e); }
}

/** 계정 시트에서 한 학생의 비밀번호 칸을 바꾼다. 줄은 지금 시트를 새로 읽어 찾는다 (학업 관리에서 줄을 지웠어도 다른 학생 칸을 고치지 않게).
 *  was 를 주면 칸이 아직 그 값일 때만 바꾼다. → 바꾼 계정 (없으면 null) */
function schoolSetPw_(sid, value, was) {
  var sh = schoolSheet_('edu_users');
  var v = sh.getDataRange().getValues();
  var head = v[0].map(function (x) { return str_(x); });
  var ci = head.indexOf('학번'), cp = head.indexOf('비밀번호');
  if (ci < 0 || cp < 0) fail_('계정 시트 edu_users 에 "학번"과 "비밀번호" 열이 필요합니다.');
  for (var i = 1; i < v.length; i++) {
    if (str_(v[i][ci], 30) !== str_(sid, 30)) continue;
    if (was !== undefined && str_(v[i][cp], 120).toLowerCase() !== was) return null;
    sh.getRange(i + 1, cp + 1).setValues([[value]]);
    schoolForget_();
    return schoolUser_(sid, true);
  }
  return null;
}
/** 모든 교과 계정의 비밀번호를 처음 값(1234)으로 (잠금 안에서) → 바꾼 수. 테스트 학생(00000)은 그대로 */
function schoolResetAll_() {
  var sh = schoolSheet_('edu_users'), v = sh.getDataRange().getValues();
  var head = v[0].map(function (x) { return str_(x); }), ci = head.indexOf('학번'), cp = head.indexOf('비밀번호'), n = 0;
  if (ci < 0 || cp < 0) fail_('계정 시트 edu_users 에 "학번"과 "비밀번호" 열이 필요합니다.');
  if (v.length < 2) return 0;
  sh.getRange(2, cp + 1, v.length - 1, 1).setValues(v.slice(1).map(function (r) {
    var sid = str_(r[ci], 30);
    if (!sid || sid === '00000') return [r[cp]];
    n++;
    return [SCHOOL_DEFAULT_HASH_];
  }));
  schoolForget_();
  console.log('교과 계정 모두 1234 : ' + n + '명');
  return n;
}
/** 학기가 바뀔 때 (on 이 true 일 때만) → 바꾼 수, 하지 않았으면 null, 안 되었으면 -1 (학기는 이미 바뀌었으므로 멈추지 않는다) */
function schoolTurn_(on) {
  if (on !== true || !schoolOn_()) return null;
  try { return schoolResetAll_(); } catch (e) { console.error('교과 계정 모두 1234', (e && e.stack) || e); return -1; }
}
/** 교과 계정 비밀번호 모두 1234 로 : 학기를 바꿀 때 안 되었으면 다시 { all : true } */
function tAccountsReset_(req) {
  if (!schoolOn_()) fail_('교과 앱 연결이 아직 설정되지 않았습니다.');
  if (req.all !== true) fail_('무엇을 되돌릴지 알 수 없습니다.');
  return { accounts: withLock_(schoolResetAll_) };
}

/** 계정 시트에 학적(전출 · 자퇴 · '') 적기. '학적' 열이 없으면 맨 뒤에 만든다 (잠금 안에서) */
function schoolSetState_(sid, state) {
  var sh = schoolSheet_('edu_users'), v = sh.getDataRange().getValues();
  var head = v[0].map(function (x) { return str_(x); });
  var ci = head.indexOf('학번'), cs = head.indexOf('학적');
  if (ci < 0) fail_('계정 시트 edu_users 에 "학번" 열이 필요합니다.');
  if (cs < 0) { cs = head.length; sh.getRange(1, cs + 1).setValues([['학적']]); }
  for (var i = 1; i < v.length; i++) if (str_(v[i][ci], 30) === str_(sid, 30)) sh.getRange(i + 1, cs + 1).setValues([[state]]);
  schoolForget_();
}
/**
 * 교과 앱 세 개에 이름 보호를 켰는지 알린다 : 계정 시트 edu_auth_settings 의 edu_tok = 지금 학년의 학년도 표시 ('' 이면 끔).
 * 학년이 바뀔 때(Year.js) 바로, 안 되었으면 15분 안에 tick 이 다시. 바뀐 날(acctCut)부터 7일 뒤에 지난 학년 계정을 지운다 (schoolClean_)
 */
function schoolTok_() {
  var p = props_(), want = tokSalt_();
  if (!schoolOn_() || (p.getProperty('eduTok') || '') === want) return false;
  var r = acadRow_('edu_tok'), at = r.row || r.sh.getLastRow() + 1;
  r.sh.getRange(at, 1, 1, 2).setNumberFormat('@').setValues([['edu_tok', JSON.stringify(want)]]);
  p.setProperties({ eduTok: want, acctCut: today_() });
  schoolForget_();
  return true;
}
/** 지난 학년의 교과 계정(이름 · 학번 · 비밀번호) 지우기 : 학년도가 지금과 다른 줄. 바뀐 뒤 7일은 되돌리기를 위해 둔다 (잠금 안에서) → 지운 수 */
function schoolClean_() {
  var p = props_(), day = p.getProperty('acctCut'), salt = tokSalt_();
  if (!day || !schoolOn_() || (p.getProperty('eduTok') || '') !== salt || addDays_(day, 7) > today_()) return 0;
  var sh = schoolSheet_('edu_users'), v = sh.getDataRange().getValues(), n = 0;
  var head = v[0].map(function (x) { return str_(x); }), ci = head.indexOf('학번'), cy = head.indexOf('학년도');
  if (ci < 0) return 0;
  var old = function (i) { var id = str_(v[i][ci], 30); return id !== '' && id !== '00000' && (cy < 0 ? '' : str_(v[i][cy], 10)) !== salt; };
  roomFor_(sh, sh.getLastRow() + 1);   // 모든 줄을 지울 때도 빈 줄 하나는 남게
  for (var i = v.length - 1; i >= 1; i--) {
    if (!old(i)) continue;
    var to = i;
    while (i > 1 && old(i - 1)) i--;
    sh.deleteRows(i + 1, to - i + 1); n += to - i + 1;
  }
  p.deleteProperty('acctCut');
  schoolForget_();
  console.log('지난 학년 교과 계정 지움 : ' + n);
  return n;
}
function schoolForget_() {
  var c = CacheService.getScriptCache();
  c.remove('school-users' + tokSalt_()); c.remove('school-ids' + yr_()); c.remove('school-subj' + yr_());
  MEMO_.schoolUsers = null; MEMO_.subjMap = null;
}

/* ───────── 선생님 : 학생 명단 · 계정 한 화면 (2026-12-22) ─────────
 * 교과 앱 계정(계정 시트 edu_users)을 우리 반 앱에서 바로 고친다 : 더하기 · 수강 과목 · 1234 로 되돌리기 · 지우기.
 * 학업 관리의 '계정 및 과목 관리'와 같은 시트를 고친다 (어디서 고쳐도 된다). 우리 반 명단(학급 시트의 학생 탭)과 섞지 않는다.
 * 과목 이름 : 학업 관리 Subjects.gs 의 과목(올릴 때 SCHOOL_CONFIG.subjects 로) + 계정 시트에 이미 있는 과목.
 */
function splitSubj_(v) {
  var seen = {};
  return String(v || '').split(',').map(function (x) { return str_(x, 40); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
}
function schoolSubjects_(users) {
  var c = schoolCfg_(), seen = {}, out = [];
  var add = function (x) { x = str_(x, 40); if (x && !seen[x]) { seen[x] = 1; out.push(x); } };
  ((c && c.subjects) || []).forEach(add);
  (users || []).forEach(function (u) { splitSubj_(u.subjects).forEach(add); });
  return out;
}
function tAccounts_() {
  if (!schoolOn_()) return { on: false, subjects: [], list: [] };
  var users;
  try { users = schoolUsers_(true); } catch (e) { return { on: false, error: e.message, subjects: [], list: [] }; }
  var cls = {}, nm = {};
  roster_().forEach(function (s) { cls[s.sid] = String(s.no || '·'); if (!tokOn_()) nm[s.sid] = s.name; });
  return { on: true, subjects: schoolSubjects_(users), list: users.map(function (u) {
    return { sid: u.sid, name: u.name, ban: u.ban || '', subjects: splitSubj_(u.subjects), fresh: u.hash === SCHOOL_DEFAULT_HASH_, cls: cls[u.sid] || '', left: u.left || '',
      other: nm[u.sid] && nameKey_(nm[u.sid]) !== nameKey_(u.name) ? nm[u.sid] : '' };   // other : 우리 반 명단에는 다른 이름 (지난 학년 계정일 수 있음)
  }) };
}
/**
 * 더하기 · 고치기 : { list : [{ sid, name, subjects : [과목] }], how : set(과목을 이대로) · add(과목 더하기) · remove(과목 빼기) }
 *  · 없는 학번은 새 계정 (처음 비밀번호 1234, 이름이 있어야 한다). remove 일 때는 새로 만들지 않는다.
 *  · 있는 학번은 과목을 고치고, 이름을 주면 이름도 고친다. 비밀번호는 그대로.
 *  · 이름 보호를 켠 학년 : 이름은 받지 않는다. 받은 학번을 토큰으로 바꿔 적고, 반만 함께 적는다.
 */
function tAccountsSave_(req) {
  if (!schoolOn_()) fail_('교과 앱 연결이 아직 설정되지 않았습니다.');
  var how = { set: 1, add: 1, remove: 1 }[req.how] ? req.how : 'set';
  var known = {};
  schoolSubjects_(schoolUsers_(true)).forEach(function (x) { known[x] = 1; });
  var salt = tokSalt_(), toks = {}, home = {};
  if (salt) roster_().forEach(function (s) { home[s.sid] = 1; });
  var ours = salt && settings_()['학년'] && settings_()['반'] ? +settings_()['학년'] + '학년 ' + +settings_()['반'] + '반' : '';
  var items = (Array.isArray(req.list) ? req.list : []).slice(0, 300).map(function (x) {
    var subs = (Array.isArray(x && x.subjects) ? x.subjects : splitSubj_(x && x.subjects)).map(function (y) { return str_(y, 40); });
    var bad = subs.filter(function (y) { return y && !known[y]; });
    if (bad.length) fail_('없는 과목 : ' + bad.join(', ') + ' — 과목은 학업 관리(Subjects.gs)에 있는 이름으로 고릅니다.');
    var sid = str_(x && x.sid, 30), name = str_(x && x.name, 20).replace(/[^가-힣A-Za-z\s·]/g, '').trim(), ban = '';
    if (salt) {
      if (name) fail_('이름 보호를 켠 학년에는 이름을 서버로 보내지 않습니다. 앱을 새로 고친 뒤 다시 해 주세요.');
      var hak = sid;
      sid = sidIn_(sid);
      ban = home[sid] ? ours : hakCls_(hak);
      if (toks[sid] && toks[sid] !== hak) fail_('두 학번이 같은 토큰이 되었습니다. 이 명단은 이름 보호로 넣을 수 없습니다.');
      toks[sid] = hak; name = '@' + sid;
    }
    return { sid: sid, name: name, ban: ban, subjects: subs.filter(Boolean) };
  }).filter(function (x) { return (salt ? isTok_(x.sid) : /^\d{4,10}$/.test(x.sid)) && x.sid !== '00000'; });
  if (!items.length) fail_('고칠 학생이 없습니다. 학번(숫자)을 넣어 주세요.');
  return withLock_(function () {
    var sh = schoolSheet_('edu_users');
    var v = sh.getDataRange().getValues();
    var head = v[0].map(function (x) { return str_(x); });
    var c = { key: head.indexOf('고유값'), id: head.indexOf('학번'), name: head.indexOf('이름'), pw: head.indexOf('비밀번호'), sub: head.indexOf('수강과목'), at: head.indexOf('생성일') };
    if (c.id < 0 || c.pw < 0 || c.sub < 0) fail_('계정 시트 edu_users 에 "학번" · "비밀번호" · "수강과목" 열이 필요합니다.');
    if (salt) ['학년도', '반'].forEach(function (t) { if (head.indexOf(t) < 0) { roomForCol_(sh, head.length + 1); sh.getRange(1, head.length + 1).setValues([[t]]); head.push(t); } });
    var at = {};
    for (var i = 1; i < v.length; i++) { var k = str_(v[i][c.id], 30); if (k && !at[k]) at[k] = i; }
    var added = 0, updated = 0, skipped = [], fresh = [];
    items.forEach(function (x) {
      var i = at[x.sid];
      if (i === undefined) {
        if (how === 'remove') return;
        if (!x.name) { skipped.push(x.sid + ' (이름 없음)'); return; }
        if (salt && !x.ban && !home[x.sid] && toks[x.sid] === x.sid) { skipped.push('학번을 모르는 학생'); return; }   // 이름표가 없는 기기에서 새 계정을 만들려고 한 것
        var row = head.map(function () { return ''; });
        if (c.key >= 0) row[c.key] = String(Date.now()) + newId_(4);
        row[c.id] = x.sid; if (c.name >= 0) row[c.name] = x.name; row[c.pw] = SCHOOL_DEFAULT_HASH_;
        row[c.sub] = x.subjects.join(','); if (c.at >= 0) row[c.at] = Date.now();
        if (salt) { row[head.indexOf('학년도')] = salt; row[head.indexOf('반')] = x.ban; }
        fresh.push(row); at[x.sid] = -1; added++;
        return;
      }
      if (i < 0) return;   // 같은 학번이 두 번 : 처음 것만
      var old = splitSubj_(v[i][c.sub]), next;
      if (how === 'set') next = x.subjects;
      else if (how === 'add') next = old.concat(x.subjects.filter(function (y) { return old.indexOf(y) < 0; }));
      else next = old.filter(function (y) { return x.subjects.indexOf(y) < 0; });
      var changed = false;
      if (next.join(',') !== old.join(',')) { sh.getRange(i + 1, c.sub + 1).setValues([[next.join(',')]]); changed = true; }
      if (x.name && c.name >= 0 && x.name !== str_(v[i][c.name], 30)) { sh.getRange(i + 1, c.name + 1).setValues([[x.name]]); changed = true; }
      if (changed) updated++;
    });
    if (fresh.length) roomFor_(sh, sh.getLastRow() + fresh.length);
    if (fresh.length) {
      var to = sh.getLastRow() + 1;
      if (salt) [c.id, c.name, head.indexOf('학년도'), head.indexOf('반')].forEach(function (k) { if (k >= 0) sh.getRange(to, k + 1, fresh.length, 1).setNumberFormat('@'); });   // '2027-2' 가 날짜로 바뀌지 않게
      sh.getRange(to, 1, fresh.length, head.length).setValues(fresh);
    }
    schoolForget_();
    console.log('교과 계정 : 새로 ' + added + ' · 고침 ' + updated);
    return { added: added, updated: updated, skipped: skipped, accounts: tAccounts_() };   // 바뀐 목록 (화면이 다시 묻지 않게)
  });
}
/** 1234 로 되돌리기 (교과 앱 · 우리 반 'k' 로그인 모두) */
function tAccountReset_(req) {
  if (!schoolOn_()) fail_('교과 앱 연결이 아직 설정되지 않았습니다.');
  var sid = str_(req.sid, 30);
  return withLock_(function () {
    if (!schoolSetPw_(sid, SCHOOL_DEFAULT_HASH_)) fail_('계정을 찾지 못했습니다 : ' + sid);
    console.log('교과 계정 1234 : ' + sid);
    return { sid: sid, accounts: tAccounts_() };
  });
}
/** 계정 지우기 : { sids : [학번] } (그 학생의 과제 · 점수 · 글은 교과 앱 시트에 그대로) */
function tAccountsDel_(req) {
  if (!schoolOn_()) fail_('교과 앱 연결이 아직 설정되지 않았습니다.');
  var want = {};
  (Array.isArray(req.sids) ? req.sids : []).slice(0, 300).forEach(function (x) { x = str_(x, 30); if (x && x !== '00000') want[sidIn_(x)] = 1; });
  if (!Object.keys(want).length) fail_('지울 학생을 고르세요.');
  return withLock_(function () {
    var sh = schoolSheet_('edu_users');
    var v = sh.getDataRange().getValues();
    var ci = v[0].map(function (x) { return str_(x); }).indexOf('학번');
    if (ci < 0) fail_('계정 시트 edu_users 에 "학번" 열이 필요합니다.');
    var n = 0;
    for (var i = v.length - 1; i >= 1; i--) if (want[str_(v[i][ci], 30)]) { sh.deleteRow(i + 1); n++; }
    dropClassDevices_(want);
    schoolForget_();
    console.log('교과 계정 지움 : ' + n);
    return { deleted: n, accounts: tAccounts_() };
  });
}
