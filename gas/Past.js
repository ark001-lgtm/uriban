/**
 * Past.js — 지난 학기 열어 보기 (2026-12-24 선생님 요청)
 *  · 새 학기 · 새 학년을 시작할 때 그때까지의 시트를 통째로 복사해 '사본'을 만든다 (Year.js keepCopy_). 앱은 사본을 읽기만 하므로
 *    마지막으로 저장한 날짜와 기록마다 적힌 날짜가 그대로 남는다.
 *  · 화면이 요청에 past : (그 학기 표시)를 붙이면 그 요청 하나만 사본을 본다. 읽기만 된다 :
 *      ① 아래 PAST_OK_ 에 있는 요청만 받고  ② 잠금(쓰기)을 얻지 못하고  ③ 없는 탭 · 열을 만들지 않는다.
 *  · 선생님은 모든 지난 학기를, 학생 · 학부모는 같은 학년도 안의 지난 학기에서 자기 것만 본다.
 *    (학년이 바뀌면 학번이 다시 쓰이므로 지난 학년 것은 학생에게 열지 않는다.) 수업만 듣는 학생은 볼 것이 없다.
 */
var PAST_OK_ = {
  t: ['past', 'calendar', 'notice', 'file', 't.notices', 't.noticeStatus', 't.list', 't.students', 't.rooms', 't.chat', 't.doneList', 't.crecs', 't.collects', 't.one', 't.counsel', 't.attReqs'],
  s: ['past', 'notices', 'notice', 'file', 'calendar', 'attendance', 'attReqs', 'chat'],
  q: ['past', 'notices', 'notice', 'file', 'calendar'],
};
PAST_OK_.p = PAST_OK_.s;

/** 지금 : 지난 학기를 볼 때는 그 학기를 저장한 때 (그날 보던 모습 그대로 보이게) */
function now_() { return MEMO_.past ? MEMO_.past.at : Date.now(); }
/** 화면에 주는 학기 표시. 시트 ID 를 화면에 보내지 않으려고 바꾼 짧은 글 */
function pastKey_(y) { return mac_('past|' + y.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 12); }
function pastSaved_(y) { return y.saved || (y.at ? y.at + ' 23:59' : ''); }
/** 고를 수 있는 지난 학기 (새것부터) : 선생님은 모두, 학생 · 학부모는 같은 학년도 것만 */
function pastList_(r) {
  if (MEMO_.past || (r !== 't' && r !== 's' && r !== 'p' && r !== 'q')) return [];
  var yr = yr_();
  return years_().filter(function (y) { return r === 't' || y.yr === yr; }).reverse().map(function (y) { return { k: pastKey_(y), name: y.name, saved: pastSaved_(y) }; });
}

/** 이 요청이 지난 학기를 보게 바꾼다 → 그 학기에서의 나 */
function past_(key, who, act) {
  if (who.ro) fail_('화면 보기에서는 지난 학기를 볼 수 없습니다.');
  if (who.r === 't' && !who.otp) fail_('구글 OTP 를 먼저 등록해 주세요.');
  if (!PAST_OK_[who.r]) fail_('우리 반 학생만 볼 수 있습니다.');
  if (PAST_OK_[who.r].indexOf(act) < 0) fail_('지난 학기는 보기만 됩니다.');
  if (who.r !== 't' && FEAT_ACTS_[act] && !feat_(FEAT_ACTS_[act])) fail_('선생님이 지금 쓰지 않는 기능입니다.');
  var off = who.r === 't' ? [] : featOff_();
  var yr = yr_(), y = years_().filter(function (x) { return pastKey_(x) === String(key); })[0];
  if (!y || (who.r !== 't' && y.yr !== yr)) fail_('지난 학기 자료를 찾지 못했습니다. 앱을 새로 고쳐 주세요.');
  MEMO_ = { yr: y.yr, secret: MEMO_.secret, past: { k: pastKey_(y), id: y.copy || y.id, at: parseStamp_(pastSaved_(y)), name: y.name, saved: pastSaved_(y), same: y.yr === yr, off: off } };
  var me = { r: who.r, u: who.u, otp: who.otp, name: who.name, fresh: who.fresh, ro: true };
  if (who.r !== 't') {
    var st = student_(who.sid);
    if (!st || nameKey_(st.name) !== nameKey_(who.name)) fail_('그 학기 명단에 없습니다.');
    me.st = st; me.sid = st.sid; me.no = st.no; me.name = st.name;
  }
  return me;
}

/** 지난 학기의 첫 화면 : 이름 · 저장한 때 · (선생님) 무엇이 몇 개 있는지 */
function pastInfo_(req, who) {
  if (!MEMO_.past) fail_('지난 학기를 골라 주세요.');
  var out = { name: MEMO_.past.name, saved: MEMO_.past.saved, today: today_(), cls: hello_().cls };
  if (who.r !== 't') { out.off = featOff_().concat(MEMO_.past.off); return out; }
  out.counts = bookCounts_();
  out.url = sheetUrl_(MEMO_.past.id);
  return out;
}
