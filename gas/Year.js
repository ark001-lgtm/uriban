/**
 * Year.js — 새 학기 · 새 학년 준비 (2026-12-22 · 12-24 선생님 요청)
 *  지난 기록을 지우거나 옮기지 않는다. 지금 쓰던 시트를 통째로 '보관'으로 두고, 새 시트를 만들어 앱이 그쪽을 보게 바꾼다.
 *  → 지난 기록은 선생님 드라이브에 그대로 남고, 잘못 눌렀으면 가리키는 시트만 되돌리면 된다 ([되돌리기]).
 *  바꾸기 전에 그때까지의 시트를 복사해 '사본'도 만든다 : 앱의 [지난 학기]는 이 사본을 읽기만 한다 (Past.js) → 저장한 날짜가 그대로 남는다.
 *
 *  새 학기 : 학생이 그대로다. 새 학년 : 학생이 바뀐다. 학번은 해마다 다시 쓰이므로 (올해 20301 과 내년 20301 은 다른 학생)
 *   읽은 곳(대화)은 학년 표시(yr)를 붙여 따로 두고, 바뀌는 순간에 들어와 있던 요청은 withLock_ · rows_ 가 학년 표시와 시트를 다시 보고 멈춘다.
 *
 *  보안 정보는 남기지 않는다 (2026-12-24 선생님 결정). 새 학기 · 새 학년 · 되돌리기 때마다
 *   ① 학생 비밀번호를 모두 지운다 → 처음 비밀번호(1234)부터   ② 학생 · 학부모 · 수업 학생의 로그인을 모두 푼다 (비밀번호 판의 바탕 pwv)
 *   ③ 학부모 링크를 모두 새로 만든다 (예전 링크는 못 쓴다)      ④ 학생 · 학부모 · 수업 학생의 알림 기기를 지운다
 *   ⑤ 사본과 보관한 시트에서 학부모 코드 · 비밀번호 표시 · 나이스 인증키 · 학부모 전화를 지운다 (보관한 시트의 전화만 되돌리기를 위해 7일 뒤에)
 *   ⑥ 고르면 교과 계정(학업 관리 · 수행평가)의 비밀번호도 모두 1234 로. 그 점수 · 글은 건드리지 않는다.
 *  선생님 비밀번호와 OTP 는 그대로다.
 */

/** 지금 학년 표시 ('' 이 첫 해, 그다음 '2', '3' …) */
function yr_() {
  if (MEMO_.yr === undefined) MEMO_.yr = props_().getProperty('yr') || '';
  return MEMO_.yr;
}
/** 로그인을 확인한 뒤 학년이 바뀌었으면 멈춘다 (잠금을 얻은 뒤 부른다) */
function yearSame_() {
  if (MEMO_.past) fail_('지난 학기는 보기만 됩니다.');
  if (MEMO_.yr !== undefined && (props_().getProperty('yr') || '') !== MEMO_.yr) fail_('방금 새 학년으로 바뀌었습니다. 앱을 새로 고쳐 주세요.');
  if (!bookSame_()) fail_('방금 새 학기로 바뀌었습니다. 앱을 새로 고쳐 주세요.');   // 학기만 바뀌면 학년 표시는 그대로다
}
/** 읽은 시트가 아직 지금 시트인지 (예전 시트의 내용을 기억해 두지 않게) */
function bookSame_() { return !!MEMO_.past || !MEMO_.book || props_().getProperty('sheet') === MEMO_.book.getId(); }

function years_() { try { var l = JSON.parse(props_().getProperty('years') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
/** 보관할 때 붙일 이름 : 1~4월에 누르면 지난 학년도. 그해에 학기를 나눠 두었으면 '2학기'를 붙인다 */
function yearLabel_() {
  var d = today_(), y = +d.slice(0, 4), m = +d.slice(5, 7), yr = yr_();
  var split = years_().some(function (x) { return x.yr === yr && x.kind === '학기'; });
  return (m <= 4 ? y - 1 : y) + '학년도 ' + (split ? '2학기 ' : '') + (hello_().cls || '우리 반');
}
/** 끝나는 학기의 이름 : 6~11월에 누르면 그해 1학기, 12~5월에 누르면 2학기 */
function termLabel_() {
  var d = today_(), y = +d.slice(0, 4), m = +d.slice(5, 7);
  return (m <= 5 ? y - 1 : y) + '학년도 ' + (m >= 6 && m <= 11 ? 1 : 2) + '학기 ' + (hello_().cls || '우리 반');
}
function cleanLabel_(v) { return str_(v, 40).replace(/[\\\/:*?"<>|]/g, ' ').trim(); }
function sheetUrl_(id) { return 'https://docs.google.com/spreadsheets/d/' + id + '/edit'; }
function bookCounts_() {
  var n = function (k) { return rows_(k).length; };
  return [['학생', roster_().length + left_().length], ['출결', n('attendance')], ['상담 기록', tCrecs_().total], ['대화', n('chat')], ['공지', n('notices')], ['제출함', n('collects')], ['칭찬', n('praises')]];
}
function tYear_() {
  return {
    tok: tokSalt_(), tokAble: !!pepper_(),   // 이름 보호 (Token.js)
    acctCut: props_().getProperty('acctCut') ? addDays_(props_().getProperty('acctCut'), 7) : '',   // 지난 학년의 교과 계정을 지우는 날
    label: yearLabel_(), term: termLabel_(), cls: hello_().cls, students: roster_().length, url: book_().getUrl(), counts: bookCounts_(), accounts: acctCount_(),
    years: years_().slice().reverse().map(function (y) {
      return { id: y.id, k: pastKey_(y), name: y.name, at: y.at, saved: pastSaved_(y), students: y.n, kind: y.kind || '학년', copy: !!y.copy, url: sheetUrl_(y.copy || y.id), until: keepUntil_(y), over: keepUntil_(y) < today_() };
    }),
    keep: keepRule_(),
  };
}
/** 비밀번호를 함께 되돌릴 교과 계정 수 (못 읽으면 0) */
function acctCount_() { try { return schoolOn_() ? schoolUsers_().length : 0; } catch (e) { return 0; } }

/* ───────── 보관 기간 · 파기 (2026-12-29 학운위 점검표) ─────────
 * 지난 학기마다 언제까지 둘지를 세어 보여 주고, 지우는 것은 선생님이 단추로만 한다 (저절로 지우지 않는다). 지운 것은 파기 기록에 남는다 */

var KEEP_ = ['학년 끝', '1년', '졸업까지'];
function keepRule_() { var v = str_(settings_()['지난 학기 보관'], 10); return KEEP_.indexOf(v) >= 0 ? v : '1년'; }
/** 보관이 끝나는 날 : 그 학년도의 마지막 날(2월 말)부터 센다. 졸업까지 = 3학년이 끝나는 해 (이름에 적힌 학년으로) */
function keepUntil_(y) {
  var at = isDay_(y.at) ? y.at : today_(), end = +at.slice(5, 7) <= 4 ? +at.slice(0, 4) : +at.slice(0, 4) + 1, rule = keepRule_();
  var g = /([1-3])학년(?!도)/.exec(String(y.name || ''));
  if (rule === '1년' || (rule === '졸업까지' && !g)) end += 1;
  else if (rule === '졸업까지') end += 3 - g[1];
  return addDays_(end + '-03-01', -1);
}
/** 지난 학기 하나를 지운다 (사본과 보관한 시트를 휴지통으로 → 30일 뒤 구글이 완전히 지운다). 되돌리기도 할 수 없게 된다 */
function tPastDel_(req) {
  var id = str_(req.id, 100), missing = 0;
  withLock_(function () {
    var l = years_(), e = l.filter(function (y) { return y.id === id; })[0], now = props_().getProperty('sheet');
    if (!e) fail_('보관한 학기를 찾지 못했습니다. 화면을 새로 고쳐 주세요.');
    [e.copy, e.id].forEach(function (x) {
      if (!x || x === now) return;
      try { DriveApp.getFileById(x).setTrashed(true); } catch (err) { missing++; console.error('지난 학기 지우기 : ' + e.name, (err && err.stack) || err); }
    });
    props_().setProperty('years', JSON.stringify(l.filter(function (y) { return y.id !== id; })));
    purgeLog_('우리 반 앱 · ' + e.name, keepUntil_(e) < today_() ? '보관 기간이 끝남' : '선생님이 먼저 지움');
  });
  return { year: tYear_(), missing: missing };
}
/** 파기 기록 : [{ at, what, why }] 옛것부터 (이름 · 학번은 적지 않는다). 스크립트 속성 하나에 들어갈 만큼만 */
function purges_() { try { var l = JSON.parse(props_().getProperty('purges') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function purgeLog_(what, why) {
  var l = purges_().concat([{ at: today_(), what: what, why: why }]);
  while (JSON.stringify(l).length > 2800) l.shift();   // 한글 한 글자 3바이트, 속성 하나는 9KB 까지
  props_().setProperty('purges', JSON.stringify(l));
}
/** 앱 밖에서 지운 것(학업 관리 · 수행평가 시트, 종이)을 적어 둔다 */
function tPurgeAdd_(req) {
  var what = str_(req.what, 60), why = str_(req.why, 40) || '보관 기간이 끝남';
  if (!what) fail_('무엇을 지웠는지 적어 주세요.');
  withLock_(function () { purgeLog_(what, why); });
  return { purges: purges_().reverse() };
}

/* ───────── 보안 정보 지우기 ───────── */

var SECRET_SET_ = '나이스 인증키';   // 설정 탭에 있는 비밀 값
/** 시트의 학생 탭에서 몇 열만 고친다. fn : { 열 : function (get) → 새 값 }, get('sid') = 그 줄의 다른 칸 */
function fixCols_(ss, fn) {
  var T = TABS_.students, sh = ss.getSheetByName(T.title);
  if (!sh || sh.getLastRow() < 2) return;
  var v = sh.getDataRange().getValues(), head = v[0].map(function (x) { return str_(x); }), at = {};
  T.cols.forEach(function (c) { at[c[0]] = head.indexOf(c[1]); });
  Object.keys(fn).forEach(function (id) {
    if (at[id] < 0) return;   // 옛 모양의 시트에는 없는 열
    var rng = sh.getRange(2, at[id] + 1, v.length - 1, 1);
    rng.setNumberFormat('@');
    rng.setValues(v.slice(1).map(function (r) { return [fn[id](function (k) { return at[k] < 0 ? '' : String(r[at[k]]); })]; }));
  });
}
/** 설정 탭의 인증키 칸 : value 를 주면 (빈칸일 때만) 넣고, 없으면 지운다 */
function fixKey_(ss, value) {
  var T = TABS_.settings, sh = ss.getSheetByName(T.title), v = sh ? sh.getDataRange().getValues() : [];
  if (v.length < 2) return;
  var head = v[0].map(function (x) { return str_(x); }), ck = head.indexOf(T.cols[0][1]), cv = head.indexOf(T.cols[1][1]);
  if (ck < 0 || cv < 0) return;
  for (var i = 1; i < v.length; i++) if (str_(v[i][ck]) === SECRET_SET_ && !!str_(v[i][cv]) === !value) sh.getRange(i + 1, cv + 1).setValues([[value || '']]);
}
/** 앱이 쓰지 않는 시트(사본 · 보관한 것)에서 보안 정보를 지운다. tel : 학부모 전화도 */
function scrub_(ss, tel) {
  var none = function () { return ''; }, fn = { pcode: none, pw: none };
  if (tel) fn.tel = none;
  fixCols_(ss, fn);
  fixKey_(ss, '');
}
/** 되돌아갈 시트를 다시 쓸 수 있게 채운다 : 학부모 코드는 새로, 전화 · 인증키는 지금 시트의 것 */
function refill_(ss, students, key) {
  var tel = {};
  students.forEach(function (s) { if (s.sid && s.tel) tel[s.sid + '|' + nameKey_(s.name)] = s.tel; });
  fixCols_(ss, {
    pcode: function (get) { return get('sid') ? randCode_(8, PARENT_ALPHA_) : ''; },
    pw: function (get) { return get('sid') ? '처음 1234' : ''; },
    tel: function (get) { return tel[get('sid') + '|' + nameKey_(get('name'))] || get('tel'); },
  });
  if (key) fixKey_(ss, key);
}
/**
 * 보관한 시트들에서 보안 정보를 지운다 (잠금 안에서). 학기가 바뀔 때 바로, 그리고 새벽마다 다시 본다 (못 지운 것이 있을 때).
 *  years 의 clean : 1 = 코드 · 비밀번호 표시 · 인증키를 지움, 2 = 전화까지 지움 (7일 뒤)
 */
function yearClean_() {
  var l = years_(), day = today_(), n = 0, yr = yr_(), base = pwBase_(), all = props_().getProperties();
  l.forEach(function (y) {
    var want = isDay_(y.at) && addDays_(y.at, 7) > day ? 1 : 2;
    if ((+y.clean || 0) >= want) return;
    try {
      scrub_(SpreadsheetApp.openById(y.id), want === 2);
      if (y.copy && !y.clean) scrub_(SpreadsheetApp.openById(y.copy), true);
      y.clean = want; n++;
    } catch (e) { console.error('보관한 시트의 보안 정보 지우기 : ' + y.name, (e && e.stack) || e); }
  });
  if (n) props_().setProperty('years', JSON.stringify(l));
  Object.keys(all).forEach(function (k) {   // 지우다가 멈춰 남은 지난 비밀번호
    var m = /^pw(\d*):/.exec(k), v = 0;
    if (!m) return;
    try { v = JSON.parse(all[k]).v; } catch (e) { v = 0; }
    if (m[1] !== yr || !(v >= base)) props_().deleteProperty(k);
  });
  return n;
}

/* ───────── 사본 ───────── */

/** 사본을 두는 드라이브 폴더 (없거나 지웠으면 새로) */
function keepFolder_() {
  var id = props_().getProperty('keepFolder');
  if (id) try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* 새로 만든다 */ }
  var made = DriveApp.createFolder('우리 반 지난 학기');
  props_().setProperty('keepFolder', made.getId());
  return made;
}
/** 시트 안의 모든 글 (사본이 똑같은지 견주려고) */
function bookText_(ss) { return ss.getSheets().map(function (s) { return s.getName() + JSON.stringify(s.getDataRange().getValues()); }); }
/**
 * 지금 시트의 사본을 만들고 한 칸도 다르지 않은지 확인한다 (잠금 안에서) → 사본의 ID. 안 되면 멈춘다 (그러면 아무것도 바뀌지 않는다)
 * 확인한 뒤 사본에서 보안 정보(학부모 코드 · 비밀번호 표시 · 전화 · 인증키)만 지운다. 그 뒤로 앱은 사본에 쓰지 않는다.
 * 드라이브에서 실수로 고치지 않게 '고치기 전에 묻기'도 켠다.
 */
function keepCopy_(ss, label, now) {
  var id = '';
  try {
    SpreadsheetApp.flush();
    var folder = keepFolder_(), text = bookText_(ss).join('\n'), copy;
    for (var again = 0; ; again++) {
      id = DriveApp.getFileById(ss.getId()).makeCopy(label + ' 사본 (' + now.slice(0, 10) + ' 저장)', folder).getId();
      copy = SpreadsheetApp.openById(id);
      if (bookText_(copy).join('\n') === text) break;
      if (again) throw new Error('사본이 다름');
      trash_(id); id = ''; Utilities.sleep(1500);   // 방금 고친 것이 아직 덜 옮겨졌을 때 : 한 번만 더
    }
    scrub_(copy, true);
    SpreadsheetApp.flush();
    try { copy.getSheets().forEach(function (s) { s.protect().setDescription('지난 학기 사본').setWarningOnly(true); }); } catch (e) { console.error('사본 보호', e); }
    return id;
  } catch (e) {
    trash_(id);
    console.error('사본 만들기', (e && e.stack) || e);
    fail_('사본을 만들지 못했습니다. 지금 기록은 그대로이고, 바뀐 것이 없습니다. 잠시 뒤 다시 해 주세요.');
  }
}
/** 만들다 만 시트를 휴지통으로 */
function trash_(id) { if (id) try { DriveApp.getFileById(id).setTrashed(true); } catch (x) { console.error('만들던 시트 치우기', x); } }
/** 새 시트를 만들어 채우고 확인한다 (잠금 안에서). 앱이 가리키는 시트는 아직 예전 것. 안 되면 만들던 것과 사본을 치우고 멈춘다 */
function newBook_(data, old, copy, seats) {
  var ss = null;
  try {
    ss = SpreadsheetApp.create('우리 반 데이터');
    MEMO_.book = ss;   // 새 시트를 만드는 동안만
    Object.keys(TABS_).forEach(function (k) { fillTab_(k, data[k] || []); });
    var seat = ss.insertSheet(SEAT_TAB_);
    if (seats && seats.length) seat.getRange(1, 1, seats.length, seats[0].length).setValues(seats);
    var first = ss.getSheets()[0];
    if (first.getName() !== TABS_.settings.title && first.getLastRow() === 0) ss.deleteSheet(first);
    SpreadsheetApp.flush();
    Object.keys(data).forEach(function (k) {
      if (toObjs_(k, readSheet_(k)).length !== data[k].filter(function (o) { return TABS_[k].cols.some(function (c) { return o[c[0]]; }); }).length) throw new Error('새 시트 확인 : ' + k);
    });
    return ss;
  } catch (e) {
    MEMO_.book = old;
    if (ss) trash_(ss.getId());
    trash_(copy);
    console.error('새 시트 만들기', (e && e.stack) || e);
    fail_('새 시트를 만들지 못했습니다. 지금 기록은 그대로이고, 바뀐 것이 없습니다. 잠시 뒤 다시 해 주세요.');
  }
}

/* ───────── 새 학기 (학생은 그대로) ───────── */

/**
 * 새 학기 시작 { label : 끝나는 학기 이름, chat · recs · att : 대화 · 상담 기록 · 출결도 새 학기로 가져갈지, accounts : 교과 계정 비밀번호도 1234 로 }
 *  늘 가져가는 것 : 명단(학부모 전화까지. 비밀번호와 학부모 링크는 새로) · 설정 · 메모와 링크 · 안 끝난 일(예약해 둔 공지, 아직 걷는 것, 앞으로의 일정과 상담 예약, 확인 기다리는 출결).
 */
function tTermStart_(req) {
  var label = cleanLabel_(req.label) || termLabel_(), now = stamp_(), accounts = null;
  yr_(); book_();
  withLock_(function () {
    var old = book_(), n = roster_().length, copy = keepCopy_(old, label, now);
    var ss = newBook_(termData_(req, today_()), old, copy, seatValues_(old));
    yearTurn_(ss, yr_(), {}, years_().concat([{ id: old.getId(), yr: yr_(), name: label, at: now.slice(0, 10), n: n, kind: '학기', copy: copy, saved: now }]));
    yearNames_(ss, old, label);
    accounts = schoolTurn_(req.accounts);
    console.log('새 학기 시작 : ' + label + ' 보관');
  });
  return { year: tYear_(), students: tStudents_(), accounts: accounts };
}
function seatValues_(ss) { var sh = ss.getSheetByName(SEAT_TAB_); return sh && sh.getLastRow() ? sh.getDataRange().getValues() : []; }
/** 새 학기로 가져갈 것 (시트에서 새로 읽는다) */
function termData_(req, day) {
  var read = function (k) { return toObjs_(k, readSheet_(k)); }, has = function (l) { var o = {}; l.forEach(function (x) { if (x) o[x] = 1; }); return o; };
  var collects = read('collects').filter(function (c) { return c.state !== '끝'; });
  var linked = has(collects.map(function (c) { return c.nid; }));
  var notices = read('notices').filter(function (x) {   // 예약해 둔 것 · 아직 걷고 있는 것 · 기한이 남은 것
    return x.state !== GONE_ && (linked[x.id] || (x.state === SHOW_ && (!noticeLive_(x) || (isDay_(x.due) && x.due >= day))));
  });
  var nids = has(notices.map(function (x) { return x.id; }));
  var reqs = read('attreq').filter(function (a) { return (a.state || '신청') === '신청'; }), atts = has(reqs.map(function (a) { return a.attId; }));
  return {
    students: read('students').map(function (s) { s.pcode = s.sid ? randCode_(8, PARENT_ALPHA_) : ''; s.pw = s.sid ? '처음 1234' : ''; return s; }),
    settings: read('settings'), notes: read('notes'), neisfix: read('neisfix'), seatlog: read('seatlog'),
    todos: read('todos').filter(function (t) { return t.done !== 'O'; }),
    events: read('events').filter(function (e) { return isDay_(e.date) && (isDay_(e.end) && e.end > e.date ? e.end : e.date) >= day && e.done !== 'O'; }),
    dayord: read('dayord').filter(function (o) { return o.id === 'links' || o.id >= day; }),
    notices: notices, reads: read('reads').filter(function (r) { return nids[r.nid]; }), collects: collects,
    attreq: reqs, attendance: read('attendance').filter(function (a) { return req.att === true || atts[a.id]; }),
    counsel: read('counsel').filter(function (c) { return slotComing_(c) || (req.recs !== false && c.sid && c.memo); }), cwait: read('cwait'),
    crecs: req.recs === false ? [] : read('crecs'), chat: req.chat === false ? [] : read('chat'),
    praises: read('praises').filter(function (p) { return p.state === PR_WAIT_; }),   // 보드는 새로 시작하고, 아직 보지 않은 칭찬만
  };
}

/* ───────── 새 학년 (학생이 바뀜) ───────── */

/** 새 시트에 탭 하나를 채운다 (기억에는 아무것도 적지 않는다) */
function fillTab_(key, objs) {
  var T = TABS_[key], sh = tab_(key);
  if (!objs.length) return;
  roomFor_(sh, objs.length + 1);
  var rng = sh.getRange(2, 1, objs.length, T.cols.length);
  rng.setNumberFormat('@');
  rng.setValues(objs.map(function (o) { return T.cols.map(function (c) { return o[c[0]] === undefined || o[c[0]] === null ? '' : String(o[c[0]]); }); }));
}
/** 학생마다 다른 것이 적힌 설정 : 새 학년에는 비운다 */
var YEAR_BLANK_ = ['학급 달력 지정인', '자리 고정', '자리 앞쪽', '자리 떨어뜨리기'];

/**
 * 새 학년 시작 { label : 보관 이름, grade, cls, text : 새 명단 (한 줄에 번호 이름 학번, 비워도 됨), notes : 메모 · 할 일 가져가기, events : 앞으로의 일정 가져가기, accounts : 교과 계정 비밀번호도 1234 로 }
 *  ① 새 시트를 다 만들고 확인한 다음에 ② 앱이 가리키는 시트를 바꾼다. ①에서 멈추면 아무것도 바뀌지 않는다.
 */
function tYearStart_(req) {
  var label = cleanLabel_(req.label) || yearLabel_();
  var grade = parseInt(req.grade, 10), cls = parseInt(req.cls, 10), day = today_(), now = stamp_(), accounts = null;
  if (!(grade >= 1 && grade <= 6) || !(cls >= 1 && cls <= 30)) fail_('새 학년과 반을 숫자로 적어 주세요.');
  var tok = req.tok === undefined ? tokOn_() : req.tok === true, salt = '';   // 이름 보호 : 켜고 끄는 것은 여기서만
  if (tok) {
    if (!pepper_()) fail_('서버의 비밀 열쇠가 없어 이름 보호를 켤 수 없습니다.');
    var used = {}, base = tokYear_(), i = 1;
    Object.keys(tokMap_()).forEach(function (k) { used[tokMap_()[k]] = 1; });
    for (salt = base; used[salt]; ) salt = base + '-' + (++i);   // 한 해에 두 번 시작해도 섞이지 않게
  }
  var ros = tok ? tokLines_(req.text, salt) : rosterLines_(req.text), seen = {};
  if (str_(req.text) && !ros.list.length) fail_('새 명단을 읽지 못했습니다. 한 줄에 "번호 이름 학번" 으로 넣어 주세요.');
  if (ros.skipped.length) fail_('읽지 못한 줄이 있습니다 : ' + ros.skipped.slice(0, 5).join(' / '));
  ros.list.forEach(function (p) { if (seen[p.sid]) fail_('학번이 두 번 들어 있습니다 : ' + p.sid); seen[p.sid] = 1; });
  yr_(); book_();
  withLock_(function () {
    var old = book_(), oldYr = yr_(), n = roster_().length;
    var copy = keepCopy_(old, label, now);
    var read = function (k) { return toObjs_(k, readSheet_(k)); };
    var data = {
      settings: read('settings').map(function (r) {
        if (YEAR_BLANK_.indexOf(r.key) >= 0) r.value = '';
        if (r.key === '학년') r.value = String(grade);
        if (r.key === '반') r.value = String(cls);
        return r;
      }),
      students: ros.list.map(function (p) { return { no: p.no || '', name: p.name, sid: p.sid, pcode: randCode_(8, PARENT_ALPHA_), pw: '처음 1234' }; }),
      notes: req.notes === false ? [] : read('notes'),
      todos: req.notes === false ? [] : read('todos').filter(function (t) { return t.done !== 'O'; }),
      events: req.events === false ? [] : read('events').filter(function (e) { return isDay_(e.date) && (isDay_(e.end) && e.end > e.date ? e.end : e.date) >= day && e.done !== 'O'; })
        .map(function (e) { e.by = '선생님'; return e; }),
      dayord: read('dayord').filter(function (o) { return o.id === 'links' ? req.notes !== false : req.events !== false && o.id >= day; }),
      neisfix: read('neisfix').filter(function (f) { return String(f.date || f.key).slice(0, 10) >= day; }),
    };
    var ss = newBook_(data, old, copy, null);
    var no = (+props_().getProperty('yrn') || 1) + 1;
    var toks = {}; Object.keys(tokMap_()).forEach(function (k) { toks[k] = tokMap_()[k]; }); toks[String(no)] = salt;
    yearTurn_(ss, String(no), { yrn: String(no), tok: JSON.stringify(toks) }, years_().concat([{ id: old.getId(), yr: oldYr, name: label, at: day, n: n, kind: '학년', copy: copy, saved: now }]));
    yearNames_(ss, old, label);
    var turned = yearTok_();   // 이름 보호를 켜거나 끄면 지난 학년의 교과 계정은 바로 못 쓰고 7일 뒤에 지운다 → 비밀번호를 되돌릴 것도 없다
    accounts = turned ? null : schoolTurn_(req.accounts);
    // 두 해보다 오래된 읽은 곳(대화) 표시는 지운다
    Object.keys(props_().getProperties()).forEach(function (k) {
      var m = /^cr(\d*):/.exec(k);
      if (m && m[1] !== oldYr && m[1] !== String(no)) props_().deleteProperty(k);
    });
    console.log('새 학년 시작 : ' + label + ' 보관 · 새 명단 ' + ros.list.length + '명');
  });
  return { year: tYear_(), students: tStudents_(), added: ros.list.length, accounts: accounts };
}
/** 보관한 학기 · 학년으로 되돌리기 { id } : 지금 시트는 보관 목록으로 가고, 그때의 기록이 그대로 돌아온다 (사본이 아니라 원래 시트로). 비밀번호는 1234 부터, 학부모 링크는 새로 */
function tYearBack_(req) {
  var id = str_(req.id, 100);
  yr_(); book_();
  withLock_(function () {
    var e = years_().filter(function (y) { return y.id === id; })[0];
    if (!e) fail_('보관한 학기를 찾지 못했습니다.');
    var term = e.yr === yr_(), ss, now = book_(), label = term ? termLabel_() : yearLabel_();
    if (e.name === label) label = label.slice(0, 34) + ' (되돌림)';
    try { ss = SpreadsheetApp.openById(id); if (!ss.getSheetByName(TABS_.students.title)) throw new Error('학생 탭 없음'); }
    catch (x) { fail_('보관한 시트를 열 수 없습니다. 드라이브 휴지통에 있는지 봐 주세요.'); }
    try { refill_(ss, toObjs_('students', readSheet_('students')), str_(settings_()[SECRET_SET_], 200)); SpreadsheetApp.flush(); }
    catch (x) {
      console.error('되돌릴 시트 채우기', (x && x.stack) || x);
      try { scrub_(ss, false); } catch (z) { console.error('되돌릴 시트 치우기', z); }
      fail_('되돌리지 못했습니다. 지금 기록은 그대로이고, 바뀐 것이 없습니다. 잠시 뒤 다시 해 주세요.');
    }
    var cur = { id: now.getId(), yr: yr_(), name: label, at: today_(), n: roster_().length, kind: term ? '학기' : '학년', saved: stamp_() };
    yearTurn_(ss, e.yr, {}, years_().filter(function (y) { return y.id !== id; }).concat([cur]));
    yearNames_(ss, now, label);
    yearTok_();
    console.log('되돌림 : ' + e.name);
  });
  return { year: tYear_(), students: tStudents_() };
}
/** 앱이 가리키는 시트와 학년 표시를 바꾸고, 비밀번호 · 로그인 · 알림 기기를 모두 지운다 (잠금 안에서) */
function yearTurn_(ss, yr, more, years) {
  var cut = String(Math.max(Math.floor(Date.now() / 1000), pwBase_() + 10000));   // 이 줄이 저장되는 순간 예전 비밀번호 · 로그인은 모두 못 쓴다
  var term = yr === yr_(), p = { sheet: ss.getId(), yr: yr, years: JSON.stringify(years), pwv: cut };
  Object.keys(more).forEach(function (k) { p[k] = more[k]; });
  props_().setProperties(p);
  MEMO_ = { yr: yr, book: ss, held: true };
  wrote_(); forgetAll_();
  devices_().forEach(function (d) { if (d.r !== 't') props_().deleteProperty(DEV_ + d.id); });
  props_().deleteProperty('sheetSeen');
  try { installSheetTriggers_(true); props_().setProperty('sheetTrig', VERSION); }
  catch (e) { console.error('시트 트리거', e); props_().setProperty('sheetTrig', 'redo'); }   // 15분 안에 tick 이 다시
  if (!term) try { neisClear_(); } catch (e) { console.error('나이스 기억', e); }   // 학년이 바뀌면 학사일정도 다르다
  try { yearClean_(); } catch (e) { console.error('보안 정보 지우기', (e && e.stack) || e); }   // 못 지운 것은 새벽에 tick 이 다시
  wrote_(); forgetAll_();
}
/** 교과 앱에 지금 학년의 이름 보호 표시를 알린다 (안 되면 15분 안에 tick 이 다시) → 바뀌었는지 */
function yearTok_() {
  try { return schoolTok_(); } catch (e) { console.error('교과 앱에 이름 보호 알리기', (e && e.stack) || e); return true; }
}
/** 드라이브에서 알아보기 쉽게 이름을 바꾼다 (안 되어도 앱은 그대로) */
function yearNames_(live, kept, label) {
  try { live.rename('우리 반 데이터'); kept.rename('우리 반 데이터 (' + label + ' 보관)'); } catch (e) { console.error('시트 이름', e); }
}
