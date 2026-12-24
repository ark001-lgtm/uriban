/**
 * Inbox.js — Claude 로 일정 넣기 (2026-12-22 선생님 요청)
 *  선생님 드라이브에 일정만 적는 시트 「우리 반 일정함」을 따로 두고, 거기 적힌 줄을 앱의 일정으로 옮긴다.
 *  · 선생님의 Claude 는 이미 구글 시트와 이어져 있어서 그 시트에 줄을 적을 수 있다 → 앱 서버에 새 출입문 · 열쇠를 만들지 않는다.
 *  · 이 시트에는 학생 자료를 두지 않고, 서버는 여기서 일정만 읽는다. 늘 '나만 보기'로 넣는다 (학생 · 학부모에게 보이지 않음).
 *  · 선생님이 [설정]에서 켜야 시트가 생기고, 끄면 더 읽지 않는다. 옮기는 때 : 선생님이 앱을 열 때 · 15분마다 tick
 */
var INBOX_ = { title: '우리 반 일정함', tab: '넣기', head: ['날짜', '시각', '제목', '자세히', '끝나는 날', '처리'], max: 30 };

function inboxOn_() { return props_().getProperty('inbox:on') === '1' && !!props_().getProperty('inbox'); }
/** 상태 { on, made, url, name, tab } (주소는 선생님께만) */
function tInbox_() {
  var id = props_().getProperty('inbox');
  return { on: inboxOn_(), made: !!id, url: id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : '', name: INBOX_.title, tab: INBOX_.tab };
}
/** 켜기 (처음이면 시트를 만든다) · 끄기 */
function tInboxSet_(req) {
  if (req.on === false) { props_().setProperty('inbox:on', ''); return tInbox_(); }
  withLock_(function () {
    var ss = null, id = props_().getProperty('inbox');
    if (id) try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }   // 지웠으면 새로 만든다
    if (!ss) {
      ss = SpreadsheetApp.create(INBOX_.title);
      props_().setProperty('inbox', ss.getId());
    }
    if (!ss.getSheetByName(INBOX_.tab)) {
      var sh = ss.insertSheet(INBOX_.tab);
      sh.getRange(1, 1, sh.getMaxRows(), INBOX_.head.length).setNumberFormat('@');   // 글자 그대로 (날짜로 바뀌지 않게)
      sh.getRange(1, 1, 1, INBOX_.head.length).setValues([INBOX_.head]).setFontWeight('bold');
      sh.setFrozenRows(1);
      ss.getSheets().forEach(function (s) { if (s.getName() !== INBOX_.tab && s.getLastRow() === 0) ss.deleteSheet(s); });
    }
    props_().setProperty('inbox:on', '1');
  });
  return tInbox_();
}

/** '2026-12-23' · '2026. 12. 23' · '2026년 12월 23일' → 'YYYY-MM-DD' (없는 날이면 ''). 해를 안 적으면('12/24' · '12월 24일') 올해, 두 달 넘게 지났으면 내년 */
function inboxDay_(v) {
  var s = cell_(v), m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(s);
  if (m) return inboxReal_(m[1], m[2], m[3]);
  m = /^\D*(\d{1,2})\s*[월\/.\-]\s*(\d{1,2})(?!\d)/.exec(s);
  if (!m) return '';
  var today = today_(), y = +today.slice(0, 4), d = inboxReal_(y, m[1], m[2]);
  return d && d < addDays_(today, -60) ? inboxReal_(y + 1, m[1], m[2]) : d;
}
function inboxReal_(y, m, n) {
  var s = y + '-' + ('0' + m).slice(-2) + '-' + ('0' + n).slice(-2);
  var d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : '';
}
/** '15:00' · '오후 3:00' · '오후 3시 30분' · '3:00 PM' → 'HH:mm' (비었으면 '', 못 읽으면 null) */
function inboxTime_(v) {
  var s = cell_(v);
  if (!s) return '';
  var m = /(\d{1,2})\s*:\s*(\d{2})/.exec(s) || /(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/.exec(s);
  if (!m) return null;
  var h = +m[1], n = +(m[2] || 0);
  if (/오후|pm/i.test(s) && h < 12) h += 12;
  if (/오전|am/i.test(s) && h === 12) h = 0;
  return h < 24 && n < 60 ? ('0' + h).slice(-2) + ':' + ('0' + n).slice(-2) : null;
}

/**
 * 일정함의 새 줄(처리 칸이 빈 줄)을 교무수첩으로 옮기고, 처리 칸에 결과를 적는다 → { n: 넣은 수, ask: 그 가운데 선생님이 볼 것 }
 * 적힌 것은 하나도 버리지 않는다 (2026-12-24 선생님 요청 : 무조건 교무수첩에) :
 *  · 날짜를 못 읽으면 교무수첩 [날짜 없음]에 · 시각이나 끝나는 날을 못 읽으면 그날 종일로 · 못 읽은 글은 '자세히'에 그대로 남긴다
 */
function inboxPull_() {
  if (!inboxOn_()) return { n: 0, ask: 0, off: true };
  var ss;
  try { ss = SpreadsheetApp.openById(props_().getProperty('inbox')); } catch (e) { fail_('일정함 시트를 열지 못했습니다. 드라이브에서 지웠다면 [설정 → Claude로 일정 넣기]를 껐다 켜 주세요.'); }
  var sh = ss.getSheetByName(INBOX_.tab);
  if (!sh) fail_('일정함 시트에 [' + INBOX_.tab + '] 탭이 없습니다. [설정 → Claude로 일정 넣기]를 껐다 켜 주세요.');
  if (!inboxNew_(sh).rows.length) return { n: 0, ask: 0 };
  return withLock_(function () {
    var got = inboxNew_(sh), n = 0, ask = 0;   // 잠근 뒤 다시 읽는다 (두 번 넣지 않게)
    got.rows.slice(0, INBOX_.max).forEach(function (r) {
      var raw = r.v.map(cell_), day = inboxDay_(r.v[0]), time = inboxTime_(r.v[1]), end = inboxDay_(r.v[4]);
      var title = str_(raw[2] || raw[3].split('\n')[0], 60) || '제목 없는 일정', left = [], look = [];
      if (raw[2].length > 60) left.push('제목 : ' + raw[2]);
      if (!raw[2]) look.push('제목');
      if (!day) { look.push('날짜'); if (raw[0]) left.push('적힌 날짜 : ' + raw[0]); }
      if (time === null || (!day && time)) { if (time === null) look.push('시각'); left.push('적힌 시각 : ' + raw[1]); }
      if (raw[4] && (!day || !end || end < day)) { look.push('끝나는 날'); left.push('적힌 끝나는 날 : ' + raw[4]); }
      var body = text_([raw[3]].concat(left).filter(String).join('\n'), day ? 3000 : 2000);
      // 적어 두고 넣는다 : 넣다가 멈춰도 같은 줄을 두 번 넣지 않게
      sh.getRange(r.i, got.done + 1, 1, 1).setValues([['넣음 ' + stamp_() + (look.length ? ' · 확인 : ' + look.join(', ') + (day ? '' : ' (교무수첩 [날짜 없음]에 있음)') : '')]]);
      if (day) insert_('events', { date: day, end: end > day ? end : '', title: title, body: body, target: '선생님', time: time || '', by: '선생님' });
      else insert_('todos', { title: title, memo: body, due: '', tag: '', important: '', done: '', doneAt: '', created: stamp_() });
      n++;
      if (look.length) ask++;
    });
    return { n: n, ask: ask, more: got.rows.length > INBOX_.max };
  });
}
/** 아직 처리하지 않은 줄 { rows: [{ i: 시트 줄 번호, v: [날짜, 시각, 제목, 자세히, 끝나는 날] }], done: 처리 칸 자리 } */
function inboxNew_(sh) {
  var values = sh.getDataRange().getValues();
  var head = (values[0] || []).map(function (x) { return String(x).trim(); });
  var at = INBOX_.head.map(function (name, i) { var j = head.indexOf(name); return j < 0 ? i : j; });
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var v = at.map(function (j) { return values[i][j] === undefined ? '' : values[i][j]; });
    if (!cell_(v[5]) && v.slice(0, 5).some(function (x) { return cell_(x); })) out.push({ i: i + 1, v: v });
  }
  return { rows: out, done: at[5] };
}
