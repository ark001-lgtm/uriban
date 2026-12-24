/**
 * Year.js — 새 학년 준비 (2026-12-22 선생님 요청)
 *  지난 기록을 지우거나 옮기지 않는다. 지금 쓰던 시트를 통째로 '보관'으로 두고, 새 시트를 만들어 앱이 그쪽을 보게 바꾼다.
 *  → 지난 기록은 선생님 드라이브에 그대로 남고, 잘못 눌렀으면 가리키는 시트만 되돌리면 된다 ([이 학년으로 되돌리기]).
 *
 *  학번은 해마다 다시 쓰인다 (올해 20301 과 내년 20301 은 다른 학생). 그래서
 *   · 학생 비밀번호 · 읽은 곳(대화)은 학년 표시(yr)를 붙여 따로 둔다 → 새 학생은 처음 비밀번호(1234)부터, 되돌리면 예전 비밀번호 그대로
 *   · 로그인 표의 판(v)이 학년마다 다르게 시작한다 → 지난 학생의 로그인은 모두 풀린다
 *   · 지난 학생 · 학부모의 알림 기기는 지운다 (새 학생 소식이 지난 학생에게 가지 않게)
 *   · 바뀌는 순간에 들어와 있던 요청은 withLock_ · rows_ 가 학년 표시와 시트를 다시 보고 멈춘다
 *  교과 계정(학업 관리 · 에세이 · 실험)과 그 점수 · 글은 건드리지 않는다.
 */

/** 지금 학년 표시 ('' 이 첫 해, 그다음 '2', '3' …) */
function yr_() {
  if (MEMO_.yr === undefined) MEMO_.yr = props_().getProperty('yr') || '';
  return MEMO_.yr;
}
/** 로그인을 확인한 뒤 학년이 바뀌었으면 멈춘다 (잠금을 얻은 뒤 부른다) */
function yearSame_() {
  if (MEMO_.yr !== undefined && (props_().getProperty('yr') || '') !== MEMO_.yr) fail_('방금 새 학년으로 바뀌었습니다. 앱을 새로 고쳐 주세요.');
}
/** 읽은 시트가 아직 지금 시트인지 (예전 시트의 내용을 기억해 두지 않게) */
function bookSame_() { return !MEMO_.book || props_().getProperty('sheet') === MEMO_.book.getId(); }

function years_() { try { var l = JSON.parse(props_().getProperty('years') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
/** 보관할 때 붙일 이름 : 1~4월에 누르면 지난 학년도 */
function yearLabel_() {
  var d = today_(), y = +d.slice(0, 4), m = +d.slice(5, 7);
  return (m <= 4 ? y - 1 : y) + '학년도 ' + (hello_().cls || '우리 반');
}
function sheetUrl_(id) { return 'https://docs.google.com/spreadsheets/d/' + id + '/edit'; }
function tYear_() {
  var n = function (k) { return rows_(k).length; };
  return {
    label: yearLabel_(), cls: hello_().cls, students: roster_().length, url: book_().getUrl(),
    counts: [['학생', roster_().length + left_().length], ['출결', n('attendance')], ['상담 기록', tCrecs_().total], ['대화', n('chat')], ['공지', n('notices')], ['걷을 것', n('collects')]],
    years: years_().slice().reverse().map(function (y) { return { id: y.id, name: y.name, at: y.at, students: y.n, url: sheetUrl_(y.id) }; }),
  };
}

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
 * 새 학년 시작 { label : 보관 이름, grade, cls, text : 새 명단 (한 줄에 번호 이름 학번, 비워도 됨), notes : 메모 · 할 일 가져가기, events : 앞으로의 일정 가져가기 }
 *  ① 새 시트를 다 만들고 확인한 다음에 ② 앱이 가리키는 시트를 바꾼다. ①에서 멈추면 아무것도 바뀌지 않는다.
 */
function tYearStart_(req) {
  var label = str_(req.label, 40).replace(/[\\\/:*?"<>|]/g, ' ') || yearLabel_();
  var grade = parseInt(req.grade, 10), cls = parseInt(req.cls, 10), day = today_();
  if (!(grade >= 1 && grade <= 6) || !(cls >= 1 && cls <= 30)) fail_('새 학년과 반을 숫자로 적어 주세요.');
  var ros = rosterLines_(req.text), seen = {};
  if (str_(req.text) && !ros.list.length) fail_('새 명단을 읽지 못했습니다. 한 줄에 "번호 이름 학번" 으로 넣어 주세요.');
  if (ros.skipped.length) fail_('읽지 못한 줄이 있습니다 : ' + ros.skipped.slice(0, 5).join(' / '));
  ros.list.forEach(function (p) { if (seen[p.sid]) fail_('학번이 두 번 들어 있습니다 : ' + p.sid); seen[p.sid] = 1; });
  yr_();
  withLock_(function () {
    var old = book_(), oldYr = yr_(), n = roster_().length;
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
    var ss = null;
    try {
      ss = SpreadsheetApp.create('우리 반 데이터');
      MEMO_.book = ss;   // 새 시트를 만드는 동안만. 앱이 가리키는 시트(속성)는 아직 예전 것
      Object.keys(TABS_).forEach(function (k) { fillTab_(k, data[k] || []); });
      ss.insertSheet(SEAT_TAB_);
      var first = ss.getSheets()[0];
      if (first.getName() !== TABS_.settings.title && first.getLastRow() === 0) ss.deleteSheet(first);
      SpreadsheetApp.flush();
      ['settings', 'students', 'notes', 'todos', 'events'].forEach(function (k) {
        if (toObjs_(k, readSheet_(k)).length !== (data[k] || []).filter(function (o) { return TABS_[k].cols.some(function (c) { return o[c[0]]; }); }).length) throw new Error('새 시트 확인 : ' + k);
      });
    } catch (e) {
      MEMO_.book = old;
      if (ss) try { DriveApp.getFileById(ss.getId()).setTrashed(true); } catch (x) { console.error('새 시트 치우기', x); }
      console.error('새 학년 만들기', (e && e.stack) || e);
      fail_('새 시트를 만들지 못했습니다. 지금 기록은 그대로이고, 바뀐 것이 없습니다. 잠시 뒤 다시 해 주세요.');
    }
    var no = (+props_().getProperty('yrn') || 1) + 1;
    yearTurn_(ss, String(no), { yrn: String(no) }, years_().concat([{ id: old.getId(), yr: oldYr, name: label, at: day, n: n }]));
    yearNames_(ss, old, label);
    // 두 해보다 오래된 비밀번호 · 읽은 곳은 지운다
    Object.keys(props_().getProperties()).forEach(function (k) {
      var m = /^(?:pw|cr)(\d*):/.exec(k);
      if (m && m[1] !== oldYr && m[1] !== String(no)) props_().deleteProperty(k);
    });
    console.log('새 학년 시작 : ' + label + ' 보관 · 새 명단 ' + ros.list.length + '명');
  });
  return { year: tYear_(), students: tStudents_(), added: ros.list.length };
}
/** 보관한 학년으로 되돌리기 { id } : 지금 시트는 보관 목록으로 가고, 그 학년의 기록 · 비밀번호가 그대로 돌아온다 */
function tYearBack_(req) {
  var id = str_(req.id, 100);
  yr_();
  withLock_(function () {
    var e = years_().filter(function (y) { return y.id === id; })[0];
    if (!e) fail_('보관한 학년을 찾지 못했습니다.');
    var ss, now = book_(), label = yearLabel_();
    try { ss = SpreadsheetApp.openById(id); if (!ss.getSheetByName(TABS_.students.title)) throw new Error('학생 탭 없음'); }
    catch (x) { fail_('보관한 시트를 열 수 없습니다. 드라이브 휴지통에 있는지 봐 주세요.'); }
    var cur = { id: now.getId(), yr: yr_(), name: label, at: today_(), n: roster_().length };
    yearTurn_(ss, e.yr, {}, years_().filter(function (y) { return y.id !== id; }).concat([cur]));
    yearNames_(ss, now, label);
    console.log('학년 되돌림 : ' + e.name);
  });
  return { year: tYear_(), students: tStudents_() };
}
/** 앱이 가리키는 시트와 학년 표시를 바꾼다 (잠금 안에서) */
function yearTurn_(ss, yr, more, years) {
  var p = { sheet: ss.getId(), yr: yr, years: JSON.stringify(years) };
  Object.keys(more).forEach(function (k) { p[k] = more[k]; });
  props_().setProperties(p);
  MEMO_ = { yr: yr, book: ss };
  wrote_(); forgetAll_();
  devices_().forEach(function (d) { if (d.r === 's' || d.r === 'p' || d.r === 'q') props_().deleteProperty(DEV_ + d.id); });
  props_().deleteProperty('sheetSeen');
  try { installSheetTriggers_(true); props_().setProperty('sheetTrig', VERSION); }
  catch (e) { console.error('시트 트리거', e); props_().setProperty('sheetTrig', 'redo'); }   // 15분 안에 tick 이 다시
  try { neisClear_(); } catch (e) { console.error('나이스 기억', e); }   // 학년이 바뀌면 학사일정도 다르다
  wrote_(); forgetAll_();
}
/** 드라이브에서 알아보기 쉽게 이름을 바꾼다 (안 되어도 앱은 그대로) */
function yearNames_(live, kept, label) {
  try { live.rename('우리 반 데이터'); kept.rename('우리 반 데이터 (' + label + ' 보관)'); } catch (e) { console.error('시트 이름', e); }
}
