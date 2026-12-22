/**
 * Class.js — 선생님과 1:1 대화 · 출결 신청 · 상담 예약 · 학급 달력 지정인
 *  · 대화 : 학생(또는 학부모, 또는 수업만 듣는 학생) 한 사람과 선생님만 주고받는다. 학생끼리 · 학부모끼리는 서로의 대화를 볼 수 없다.
 *    읽은 곳(어디까지 읽었나)은 시트가 아니라 스크립트 속성에 둔다 (열 때마다 시트에 쓰지 않게).
 *  · 출결 신청 : 학생 · 학부모(링크)가 오늘 · 내일 것만 신청 → 선생님이 확인하면 [출결] 기록이 된다 (반려하면 까닭이 학생에게).
 *  · 상담 : 선생님이 연 시간에 학생 · 학부모(링크)가 저마다 하나만 예약 · 취소 (서로의 예약은 '예약됨'으로만 보인다). 예약된 상담은 선생님 달력에 보인다.
 *  · 학급 달력 : 선생님 + 선생님이 고른 학생(지정인)이 일정을 넣는다. 지정인은 자기가 넣은 것만 고치고 지운다.
 */

/* ───────── 공통 ───────── */

/** '2027-03-03' → '3/3' */
function mdS_(day) { var p = String(day).split('-'); return (+p[1]) + '/' + (+p[2]); }
function stampSec_() { return fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'); }
function roomWord_(r) { return r === 'p' ? '학부모' : '학생'; }
/** 너무 자주 보내지 못하게 (10분에 n 번) */
function burst_(k, n) {
  var c = CacheService.getScriptCache();
  var v = +c.get('burst:' + k) || 0;
  if (v >= n) fail_('잠깐 너무 많이 보냈습니다. 몇 분 뒤 다시 해 주세요.');
  c.put('burst:' + k, String(v + 1), 600);
}

/* ───────── 1:1 대화 ───────── */

function chatOn_() { return on_(settings_()['연락 받기']) && feat_('chat'); }
function readKey_(side, sid, w) { return 'cr' + yr_() + ':' + side + ':' + sid + '|' + w; }
function readAt_(side, sid, w) { return props_().getProperty(readKey_(side, sid, w)) || ''; }
function markRead_(side, sid, w, at) { if (at && at > readAt_(side, sid, w)) props_().setProperty(readKey_(side, sid, w), at); }
/** t : 선생님이 보낸 말 */
function chatOut_(m) { return { id: m.id, at: m.at, t: m.from === '선생님', text: m.text }; }
function roomRows_(sid, w) {
  return rows_('chat').filter(function (m) { return m.sid === sid && m.who === w; })
    .sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
}
function lastAt_(list, fromTeacher) {
  var at = '';
  list.forEach(function (m) { if ((m.from === '선생님') === fromTeacher && m.at > at) at = m.at; });
  return at;
}

/** 아직 안 본 선생님 말의 수 (메뉴의 빨간 점) */
function chatNew_(who) {
  if (!chatOn_() || (who.r !== 's' && who.r !== 'p' && who.r !== 'k')) return 0;
  var w = roomWord_(who.r), seen = null, n = 0;
  rows_('chat').forEach(function (m) {
    if (m.sid !== who.sid || m.who !== w || m.from !== '선생님') return;
    if (seen === null) seen = readAt_('u', who.sid, w);
    if (m.at > seen) n++;
  });
  return n;
}

/** 대화를 쓸 수 있는 사람인지 */
function chatWho_(who) {
  if (who.r !== 's' && who.r !== 'p' && who.r !== 'k') fail_('학생 · 학부모만 씁니다.');
  // 수업만 듣는 학생 : 누구나 아는 처음 비밀번호(1234)로 남의 대화를 볼 수 없게, 비밀번호를 바꾼 뒤에만
  if (who.r === 'k' && who.ku.hash === SCHOOL_DEFAULT_HASH_) fail_('대화는 비밀번호를 바꾼 뒤에 쓸 수 있습니다. [비밀번호 바꾸기]를 먼저 해 주세요.');
}
/** 내 대화방 (학생 · 학부모 · 수업 학생). 열면 선생님 말을 읽은 것으로 (선생님의 화면 보기 · 미리 받아 두기는 빼고) */
function chat_(req, who) {
  chatWho_(who);
  var w = roomWord_(who.r);
  var list = roomRows_(who.sid, w);
  if (!who.ro && !req.ahead) markRead_('u', who.sid, w, lastAt_(list, true));
  return { on: chatOn_(), list: list.slice(-200).map(chatOut_), read: readAt_('t', who.sid, w), teacher: str_(settings_()['담임 이름'], 30) };
}
function chatSend_(req, who) {
  chatWho_(who);
  if (!chatOn_()) fail_('지금은 앱으로 대화를 받지 않습니다. 선생님께 직접 연락해 주세요.');
  var text = text_(req.text, 1000);
  if (!text) fail_('보낼 말을 적어 주세요.');
  burst_('chat:' + who.r + who.sid, 40);
  var w = roomWord_(who.r);
  var m = withLock_(function () { return insert_('chat', { at: stampSec_(), sid: who.sid, name: who.name, who: w, from: w, text: text }); });
  pushTeacher_('대화 · ' + (who.r === 'k' ? who.name + ' (수업)' : label_(who.st) + (who.r === 'p' ? ' 학부모' : '')), text.slice(0, 100), '#chat/' + who.sid + '/' + (who.r === 'p' ? 'p' : 's'));
  return { msg: chatOut_(m) };
}

/** 선생님 : 대화방 목록 (마지막 말 차례) · 안 읽은 수 */
function tRooms_() {
  var all = props_().getProperties();
  var by = {};
  rows_('chat').forEach(function (m) {
    var k = m.sid + '|' + m.who;
    var o = by[k] || (by[k] = { sid: m.sid, who: m.who, last: null, unread: 0, seen: all[readKey_('t', m.sid, m.who)] || '' });
    if (!o.last || m.at >= o.last.at) o.last = m;
    if (m.from !== '선생님' && m.at > o.seen) o.unread++;
  });
  var rooms = Object.keys(by).map(function (k) {
    var o = by[k], st = person_(o.sid), ku = st ? null : classUser_(o.sid);   // 우리 반이 아니면 수업만 듣는 학생
    return {
      sid: o.sid, who: o.who === '학부모' ? 'p' : 's', no: st ? st.no : 0, name: st ? st.name : ku ? ku.name : o.last.name,
      k: !st, subjects: ku ? splitSubj_(ku.subjects) : [], left: (st && st.state) || (ku && ku.left) || '',
      last: { at: o.last.at, text: String(o.last.text).slice(0, 80), t: o.last.from === '선생님' }, unread: o.unread,
    };
  }).sort(function (a, b) { return a.last.at < b.last.at ? 1 : a.last.at > b.last.at ? -1 : 0; });
  return { rooms: rooms, unread: rooms.reduce(function (n, r) { return n + r.unread; }, 0), on: chatOn_() };
}
/** 수업만 듣는 학생의 교과 계정 (전출 · 자퇴도. 계정 시트를 못 읽으면 null) */
function classUser_(sid) {
  if (!schoolOn_()) return null;
  try { return schoolUsers_().filter(function (u) { return u.sid === String(sid); })[0] || null; } catch (e) { console.error('교과 계정 읽기', e); return null; }
}
/** 대화 상대 : 우리 반 학생 · 학부모, 또는 수업만 듣는 학생 (k). left : 전출 · 자퇴 (예전 대화만 본다) */
function roomOf_(req) {
  var sid = str_(req.sid, 30), r = req.who === 'p' ? 'p' : 's';
  var st = person_(sid), ku = !st && r === 's' ? classUser_(sid) : null;
  if (!st && !ku) fail_('명단에 없는 학생입니다.');
  if (ku) st = { sid: ku.sid, name: ku.name, no: 0, state: ku.left };
  return { st: st, r: r, w: roomWord_(r), k: !!ku, role: ku ? 'k' : r, left: st.state || '', subjects: ku ? splitSubj_(ku.subjects) : [] };
}
/** 선생님 : 한 사람과의 대화 (열면 읽은 것으로) */
function tChat_(req) {
  var x = roomOf_(req);
  var list = roomRows_(x.st.sid, x.w);
  markRead_('t', x.st.sid, x.w, lastAt_(list, false));
  return {
    sid: x.st.sid, who: x.r, no: x.st.no, name: x.st.name, k: x.k, subjects: x.subjects, left: x.left, list: list.slice(-300).map(chatOut_),
    read: readAt_('u', x.st.sid, x.w), devices: devCount_()[x.role][x.st.sid] || 0,
  };
}
function tChatSend_(req) {
  var x = roomOf_(req);
  if (x.left) fail_(x.left + '한 학생에게는 보낼 수 없습니다.');
  var text = text_(req.text, 1000);
  if (!text) fail_('보낼 말을 적어 주세요.');
  var m = withLock_(function () { return insert_('chat', { at: stampSec_(), sid: x.st.sid, name: x.st.name, who: x.w, from: '선생님', text: text }); });
  var res = pushTo_(match_({ roles: [x.role], sids: [x.st.sid] }), appName_(), '선생님 : ' + text.slice(0, 100), '#chat');
  return { msg: chatOut_(m), sent: res.sent };
}

/* ───────── 출결 신청 ───────── */

var REQ_TYPES_ = ['결석', '지각', '조퇴', '결과'];
var REQ_WHY_ = ['아파서', '집안 사정', '기타'];
function attReqOn_() { return on_(settings_()['출결 신청']) && feat_('att'); }
/** 출결 신청 · 상담 예약은 학생과 학부모(링크)만 */
function family_(who) { if (who.r !== 's' && who.r !== 'p') fail_('학생 · 학부모만 씁니다.'); return roomWord_(who.r); }
/** 예전 줄에는 '누가'가 없다 : 모두 학생이 한 것 */
function byWord_(row) { return row.who === '학부모' ? '학부모' : '학생'; }
function mineRow_(row, who) { return row.sid === who.sid && byWord_(row) === roomWord_(who.r); }
function attReqOut_(a) { return { by: byWord_(a), id: a.id, at: a.at, date: a.date, type: a.type, why: a.why, period: a.period, text: a.text, state: a.state || '신청', reply: a.reply }; }

/** 그 학생의 신청 : 학생과 학부모가 같은 목록을 본다. 상대가 적은 말과 선생님 답은 서로 보이지 않는다 */
function attReqs_(req, who) {
  family_(who);
  return {
    on: attReqOn_(), today: today_(),
    list: rows_('attreq').filter(function (a) { return a.sid === who.sid; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 30).map(function (a) {
      var o = attReqOut_(a);
      o.mine = mineRow_(a, who);
      if (!o.mine) { o.text = ''; o.reply = ''; }
      return o;
    }),
  };
}
function attReqSend_(req, who) {
  var w = family_(who);
  if (!attReqOn_()) fail_('지금은 앱으로 출결 신청을 받지 않습니다. 선생님께 직접 말씀드려 주세요.');
  var today = today_(), tmr = addDays_(today, 1);
  var date = req.date === today || req.date === tmr ? req.date : '';
  if (!date) fail_('오늘이나 내일 것만 신청할 수 있습니다.');
  var type = REQ_TYPES_.indexOf(req.type) >= 0 ? req.type : '';
  if (!type) fail_('결석 · 지각 · 조퇴 · 결과 가운데 골라 주세요.');
  var why = REQ_WHY_.indexOf(req.why) >= 0 ? req.why : '기타';
  var text = text_(req.text, 300);
  var period = str_(req.period, 20);
  burst_('att:' + who.r + who.sid, 10);
  var row = withLock_(function () {
    var dup = toObjs_('attreq', readSheet_('attreq')).filter(function (a) { return a.sid === who.sid && a.date === date && a.type === type && (a.state || '신청') === '신청'; })[0];
    if (dup && byWord_(dup) !== w) fail_('이미 ' + (byWord_(dup) === '학부모' ? '학부모님이' : '학생이') + ' 같은 신청을 했습니다.');
    if (dup) fail_('이미 같은 신청이 있습니다. 고치려면 그 신청을 취소하고 다시 해 주세요.');
    return insert_('attreq', { at: stamp_(), sid: who.sid, name: who.name, date: date, type: type, why: why, period: period, text: text, state: '신청', reply: '', attId: '', doneAt: '', who: w });
  });
  pushTeacher_('출결 신청 · ' + label_(who.st) + (w === '학부모' ? ' 학부모' : ''), mdS_(date) + ' ' + type + ' · ' + why + (text ? ' : ' + text.slice(0, 60) : ''), '#att');
  var o = attReqOut_(row);
  o.mine = true;
  return { req: o };
}
function attReqCancel_(req, who) {
  family_(who);
  var a = find_('attreq', str_(req.id, 20));
  if (!a || !mineRow_(a, who)) fail_('내 신청만 취소할 수 있습니다.');
  if ((a.state || '신청') !== '신청') fail_('선생님이 이미 확인한 신청은 취소할 수 없습니다. 선생님께 말씀드려 주세요.');
  withLock_(function () { update_('attreq', a.id, { state: '취소' }); });
  return {};
}

/** 선생님 : 들어온 신청 (기다리는 것 먼저) */
function tAttReqs_() {
  var list = rows_('attreq').filter(function (a) { return a.state !== '취소'; }).sort(function (a, b) {
    var wa = (a.state || '신청') === '신청', wb = (b.state || '신청') === '신청';
    if (wa !== wb) return wa ? -1 : 1;
    return a.at < b.at ? 1 : -1;
  }).slice(0, 200).map(function (a) { var o = attReqOut_(a); o.sid = a.sid; o.name = a.name; o.no = (person_(a.sid) || {}).no || 0; o.attId = a.attId; return o; });
  return { list: list, waiting: list.filter(function (a) { return a.state === '신청'; }).length };
}
/** 선생님 : 확인(→ 출결 기록) 또는 반려 { id, ok, reply, att: { type, reason, period, doc, memo } } */
function tAttReqDo_(req) {
  var a = find_('attreq', str_(req.id, 20));
  if (!a || a.state === '취소') fail_('없거나 취소된 신청입니다.');
  var reply = text_(req.reply, 300);
  var out = withLock_(function () {
    if (req.ok) {
      var x = req.att || {};
      var row = CRUD_.attendance({ date: a.date, sid: a.sid, type: x.type || a.type, reason: x.reason || (a.why === '아파서' ? '질병' : '기타'), period: x.period !== undefined ? x.period : a.period,
        doc: x.doc || '', memo: x.memo !== undefined ? x.memo : byWord_(a) + ' 신청' + (a.text ? ' : ' + a.text : '') });
      var att = a.attId && find_('attendance', a.attId) ? update_('attendance', a.attId, row) : (row.created = stamp_(), insert_('attendance', row));
      return update_('attreq', a.id, { state: '확인', reply: reply, attId: att.id, doneAt: stamp_() });
    }
    if (a.attId) remove_('attendance', a.attId);
    return update_('attreq', a.id, { state: '반려', reply: reply, attId: '', doneAt: stamp_() });
  });
  var word = out.state === '확인' ? '확인했습니다' : '돌려보냈습니다';
  pushTo_(match_({ roles: [byWord_(a) === '학부모' ? 'p' : 's'], sids: [a.sid] }), appName_(), '출결 신청 (' + mdS_(a.date) + ' ' + a.type + ') : 선생님이 ' + word + (reply ? ' · ' + reply.slice(0, 60) : ''), '#att');
  var o = attReqOut_(out); o.sid = out.sid; o.name = out.name; o.attId = out.attId;
  return { req: o };
}

/* ───────── 상담 예약 ───────── */

function counselOn_() { return on_(settings_()['상담 예약']) && feat_('counsel'); }
function slotStart_(c) { return parseStamp_(c.date + ' ' + c.time); }
function counselMine_(c, who) {
  var mine = mineRow_(c, who);
  return { id: c.id, date: c.date, time: c.time, end: c.end, place: c.place, mine: mine, taken: !!c.sid && !mine, topic: mine ? c.topic : '' };
}
/** 학생 · 학부모 : 앞으로의 상담 시간 (다른 사람의 예약은 '예약됨'만. 우리 집 학생과 학부모끼리도) */
function counsel_(req, who) {
  family_(who);
  var now = Date.now();
  var list = rows_('counsel').filter(function (c) { return isDay_(c.date) && slotStart_(c) > now; })
    .sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }).slice(0, 120).map(function (c) { return counselMine_(c, who); });
  return { on: counselOn_(), list: list };
}
function counselBook_(req, who) {
  var w = family_(who);
  if (!counselOn_()) fail_('지금은 앱으로 상담 예약을 받지 않습니다.');
  var topic = text_(req.topic, 200);
  burst_('counsel:' + who.r + who.sid, 10);
  var c = withLock_(function () {
    var all = toObjs_('counsel', readSheet_('counsel'));
    var slot = all.filter(function (x) { return x.id === str_(req.id, 20); })[0];
    if (!slot || slotStart_(slot) <= Date.now()) fail_('지난 시간이거나 없어진 시간입니다. 새로 고쳐 주세요.');
    if (slot.sid && !mineRow_(slot, who)) fail_('방금 다른 사람이 예약했습니다. 다른 시간을 골라 주세요.');
    var other = all.filter(function (x) { return mineRow_(x, who) && x.id !== slot.id && slotStart_(x) > Date.now(); })[0];
    if (other) fail_('이미 예약한 상담(' + mdS_(other.date) + ' ' + other.time + ')이 있습니다. 먼저 취소해 주세요.');
    if (!slot.sid && slot.memo) keepMemo_(slot);   // 예전에 풀린 예약에 남은 메모가 이 학생 것으로 보이지 않게
    return update_('counsel', slot.id, { sid: who.sid, name: who.name, topic: topic, bookedAt: stamp_(), who: w, memo: slot.sid ? slot.memo : '' });
  });
  pushTeacher_('상담 예약 · ' + label_(who.st) + (w === '학부모' ? ' 학부모' : ''), mdS_(c.date) + ' ' + c.time + (topic ? ' · ' + topic.slice(0, 60) : ''), '#counsel');
  return { slot: counselMine_(c, who) };
}
function counselCancel_(req, who) {
  family_(who);
  var c = find_('counsel', str_(req.id, 20));
  if (!c || !mineRow_(c, who)) fail_('내 예약만 취소할 수 있습니다.');
  if (slotStart_(c) <= Date.now()) fail_('지난 상담은 취소할 수 없습니다.');
  withLock_(function () { keepMemo_(slotNow_(c)); update_('counsel', c.id, { sid: '', name: '', topic: '', bookedAt: '', who: '', memo: '' }); });
  pushTeacher_('상담 취소 · ' + label_(who.st) + (who.r === 'p' ? ' 학부모' : ''), mdS_(c.date) + ' ' + c.time + ' 예약을 취소했습니다', '#counsel');
  return {};
}

function counselT_(c) {
  var st = c.sid ? person_(c.sid) : null;
  return { by: c.sid ? byWord_(c) : '', id: c.id, date: c.date, time: c.time, end: c.end, place: c.place, sid: c.sid, no: st ? st.no : 0, name: c.sid ? (st ? st.name : c.name) : '', topic: c.topic, bookedAt: c.bookedAt, memo: c.memo };
}
/** 선생님 : 상담 시간 (지난 1년부터 : 달력에서 지난달도 본다) */
function tCounsel_() {
  var from = addDays_(today_(), -370);
  return {
    on: counselOn_(),
    list: rows_('counsel').filter(function (c) { return isDay_(c.date) && c.date >= from; })
      .sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }).map(counselT_),
  };
}
function hm_(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
/** 선생님 : 상담 시간 열기 { date, time, len(분), count(몇 개 이어서), place } */
function tCounselOpen_(req) {
  if (!isDay_(req.date)) fail_('날짜를 골라 주세요.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(req.time || ''))) fail_('시작 시각을 골라 주세요.');
  var len = Math.max(5, Math.min(180, parseInt(req.len, 10) || 20));
  var count = Math.max(1, Math.min(12, parseInt(req.count, 10) || 1));
  var place = str_(req.place, 40);
  var start = +req.time.slice(0, 2) * 60 + +req.time.slice(3, 5);
  if (start + len * count > 24 * 60) fail_('밤 12시를 넘깁니다. 개수를 줄여 주세요.');
  var made = 0, skipped = 0;
  withLock_(function () {
    var have = {};
    toObjs_('counsel', readSheet_('counsel')).forEach(function (c) { have[c.date + ' ' + c.time] = 1; });
    for (var i = 0; i < count; i++) {
      var t = hm_(start + len * i);
      if (have[req.date + ' ' + t]) { skipped++; continue; }
      insert_('counsel', { date: req.date, time: t, end: hm_(start + len * (i + 1)), place: place, sid: '', name: '', topic: '', bookedAt: '', memo: '', who: '' });
      made++;
    }
  });
  return { made: made, skipped: skipped };
}
/** 시트에 지금 있는 그 상담 시간 (잠금 안에서) */
function slotNow_(c) { return toObjs_('counsel', readSheet_('counsel')).filter(function (x) { return x.id === c.id; })[0] || c; }
/** 선생님 : 상담 시간 지우기 (예약한 학생이 있으면 알림) · keep 이면 시간은 두고 예약만 풀기 */
function tCounselDel_(req) {
  var c = find_('counsel', str_(req.id, 20));
  if (!c) fail_('없는 상담 시간입니다.');
  withLock_(function () {
    keepMemo_(slotNow_(c));   // 적어 둔 상담 기록은 [상담 기록]으로 옮겨 남긴다
    if (req.keep) update_('counsel', c.id, { sid: '', name: '', topic: '', bookedAt: '', who: '', memo: '' });
    else remove_('counsel', c.id);
  });
  if (c.sid && slotStart_(c) > Date.now()) {
    pushTo_(match_({ roles: [byWord_(c) === '학부모' ? 'p' : 's'], sids: [c.sid] }), appName_(), '상담 (' + mdS_(c.date) + ' ' + c.time + ') 이 취소되었습니다. 다른 시간을 골라 주세요.', '#counsel');
  }
  return {};
}
function tCounselMemo_(req) {
  var c = find_('counsel', str_(req.id, 20));
  if (!c) fail_('없는 상담 시간입니다.');
  var row = withLock_(function () { return update_('counsel', c.id, { memo: text_(req.memo, 5000) }); });
  return { slot: counselT_(row) };
}
/** 선생님 달력에 넣을 예약된 상담 (from ~ to) */
function counselEvents_(from, to) {
  return rows_('counsel').filter(function (c) { return c.sid && isDay_(c.date) && c.date >= from && c.date <= to; }).map(function (c) {
    var st = person_(c.sid);
    return { id: '', cid: c.id, date: c.date, end: '', time: c.time, title: '상담 · ' + (st ? label_(st) : c.name) + (byWord_(c) === '학부모' ? ' 학부모' : ''), body: (c.place ? '장소 : ' + c.place + '\n' : '') + (c.topic ? '주제 : ' + c.topic : ''), kind: '상담' };
  });
}

/* ───────── 학급 달력 지정인 ───────── */

/** 설정 '학급 달력 지정인' (번호나 학번, 쉼표로) → { 학번: 1 } */
function calEditors_() {
  var out = {};
  String(settings_()['학급 달력 지정인'] || '').split(/[\s,·/]+/).filter(String).forEach(function (t) {
    var st = /^\d{4,10}$/.test(t) ? student_(t) : studentByNo_(parseInt(t, 10));
    if (st) out[st.sid] = 1;
  });
  return out;
}
function canCal_(who) { return who.r === 's' && feat_('classcal') && !!calEditors_()[who.sid]; }
/** 지정인 : 학급 달력에 넣기 · 고치기 (자기가 넣은 것만) */
function calSave_(req, who) {
  if (!canCal_(who)) fail_('선생님이 고른 학생만 학급 달력에 일정을 넣을 수 있습니다.');
  var r = req.row || {};
  var row = CRUD_.events({ date: r.date, end: r.end, time: r.time, title: r.title, body: r.body, target: '모두' });
  var id = str_(r.id, 20);
  var saved = withLock_(function () {
    if (id) {
      var e = find_('events', id);
      if (!e || e.by !== who.sid) fail_('내가 넣은 일정만 고칠 수 있습니다.');
      return update_('events', id, row);
    }
    row.by = who.sid;
    return insert_('events', row);
  });
  if (!id) pushTeacher_('학급 달력 · ' + label_(who.st), mdS_(String(saved.date)) + ' ' + saved.title, '#cal');
  return { row: saved };
}
function calDel_(req, who) {
  if (!canCal_(who)) fail_('선생님이 고른 학생만 학급 달력을 고칠 수 있습니다.');
  var e = find_('events', str_(req.id, 20));
  if (!e || e.by !== who.sid) fail_('내가 넣은 일정만 지울 수 있습니다.');
  withLock_(function () { remove_('events', e.id); });
  return {};
}
/** 선생님 : 지정인 켜고 끄기 { sid, on } → 설정에 학번으로 적는다 */
function tCalEditor_(req) {
  var st = student_(str_(req.sid, 20));
  if (!st) fail_('없는 학생입니다.');
  var now = calEditors_();
  if (req.on) now[st.sid] = 1; else delete now[st.sid];
  var value = Object.keys(now).sort().join(', ');
  withLock_(function () {
    ensureSettings_();
    update_('settings', '학급 달력 지정인', { value: value });
    delete MEMO_.settings;
  });
  return { editors: Object.keys(now) };
}
