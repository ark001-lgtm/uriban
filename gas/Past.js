/**
 * Past.js — 지난 학기 열어 보기 (2026-12-24 선생님 요청)
 *  · 새 학기 · 새 학년을 시작할 때 그때까지의 시트를 통째로 복사해 '사본'을 만든다 (Year.js keepCopy_). 앱은 사본을 읽기만 하므로
 *    마지막으로 저장한 날짜와 기록마다 적힌 날짜가 그대로 남는다.
 *  · 화면이 요청에 past : (그 학기 표시)를 붙이면 그 요청 하나만 사본을 본다. 읽기만 된다 :
 *      ① 아래 PAST_OK_ 에 있는 요청만 받고  ② 잠금(쓰기)을 얻지 못하고  ③ 없는 탭 · 열을 만들지 않는다.
 *  · 선생님만 본다. 학생 · 학부모에게는 열지 않는다 (2026-12-24 선생님 결정).
 */
var PAST_OK_ = ['past', 'calendar', 'notice', 'file', 't.notices', 't.noticeStatus', 't.list', 't.students', 't.rooms', 't.chat', 't.doneList', 't.crecs', 't.collects', 't.one', 't.counsel', 't.attReqs', 't.praises'];

/** 지금 : 지난 학기를 볼 때는 그 학기를 저장한 때 (그날 보던 모습 그대로 보이게) */
function now_() { return MEMO_.past ? MEMO_.past.at : Date.now(); }
/** 화면에 주는 학기 표시. 시트 ID 를 화면에 보내지 않으려고 바꾼 짧은 글 */
function pastKey_(y) { return mac_('past|' + y.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 12); }
function pastSaved_(y) { return y.saved || (y.at ? y.at + ' 23:59' : ''); }
/** 고를 수 있는 지난 학기 (새것부터) */
function pastList_() {
  if (MEMO_.past) return [];
  return years_().reverse().map(function (y) { return { k: pastKey_(y), name: y.name, saved: pastSaved_(y) }; });
}

/** 이 요청이 지난 학기를 보게 바꾼다 → 그 학기에서의 나 */
function past_(key, who, act) {
  if (who.r !== 't') fail_('지난 학기는 선생님만 볼 수 있습니다.');
  if (!who.otp) fail_('구글 OTP 를 먼저 등록해 주세요.');
  if (PAST_OK_.indexOf(act) < 0) fail_('지난 학기는 보기만 됩니다.');
  var yr = yr_(), y = years_().filter(function (x) { return pastKey_(x) === String(key); })[0];
  if (!y) fail_('지난 학기 자료를 찾지 못했습니다. 앱을 새로 고쳐 주세요.');
  MEMO_ = { yr: y.yr, secret: MEMO_.secret, past: { k: pastKey_(y), id: y.copy || y.id, at: parseStamp_(pastSaved_(y)), name: y.name, saved: pastSaved_(y), same: y.yr === yr } };
  return { r: who.r, u: who.u, otp: who.otp, name: who.name, fresh: who.fresh, ro: true };
}

/** 지난 학기의 첫 화면 : 이름 · 저장한 때 · 무엇이 몇 개 있는지 */
function pastInfo_() {
  if (!MEMO_.past) fail_('지난 학기를 골라 주세요.');
  return { name: MEMO_.past.name, saved: MEMO_.past.saved, today: today_(), cls: hello_().cls,
    counts: bookCounts_(), url: sheetUrl_(MEMO_.past.id) };
}
