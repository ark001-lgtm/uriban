/**
 * Class.js — 선생님과 1:1 대화 · 출결 신청 · 상담 예약 · 학급 달력 지정인
 *  · 대화 : 학생(또는 학부모, 또는 수업만 듣는 학생) 한 사람과 선생님만 주고받는다. 학생끼리 · 학부모끼리는 서로의 대화를 볼 수 없다.
 *    읽은 곳(어디까지 읽었나)은 시트가 아니라 스크립트 속성에 둔다 (열 때마다 시트에 쓰지 않게).
 *  · 출결 알림 : 학생 · 학부모(링크)가 대화창(또는 홈)에서 오늘 · 내일 결석 · 지각 등을 알리면 [출결] 표에 바로 적히고 '확인 전' 표시가 붙는다 (2026-12-24 선생님 요청).
 *    선생님은 학부모께 전화해 보고 [확인] → 표시가 '전화 확인'으로. 잘못 온 것은 돌려보내면 표에서도 빠진다.
 *  · 상담 : 선생님이 연 시간에 학생 · 학부모(링크)가 저마다 하나만 예약 · 취소 (서로의 예약은 '예약됨'으로만 보인다). 예약된 상담은 선생님 달력에 보인다.
 *    먼저 누른 사람이 잡는다(선착순). 한꺼번에 몰릴 때의 규칙은 아래 [상담 예약 (선착순)]에.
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
  k = tkey_('burst:' + k);
  var v = +c.get(k) || 0;
  if (v >= n) fail_('잠깐 너무 많이 보냈습니다. 몇 분 뒤 다시 해 주세요.');
  c.put(k, String(v + 1), 600);
}

/* ───────── 1:1 대화 ───────── */

function chatOn_() { return on_(settings_()['연락 받기']) && feat_('chat'); }
function readKey_(side, sid, w) { return 'cr' + yr_() + ':' + side + ':' + sid + '|' + w; }
function readAt_(side, sid, w) { return MEMO_.past ? '9999' : props_().getProperty(readKey_(side, sid, w)) || ''; }
function markRead_(side, sid, w, at) { if (!MEMO_.past && at && at > readAt_(side, sid, w)) props_().setProperty(readKey_(side, sid, w), at); }
/** t : 선생님이 보낸 말 · att : 출결 알림이면 그 내용과 지금 상태 */
function chatOut_(m) {
  var o = { id: m.id, at: m.at, t: m.from === '선생님', text: m.text }, a = String(m.ref || '').indexOf('att:') === 0 ? reqBy_()[m.ref.slice(4)] : null;
  if (a && a.sid === m.sid) {
    o.att = attReqOut_(a);
    if (o.att.by !== m.who) { o.att.text = ''; o.att.reply = ''; }   // 학생이 적은 말은 학부모 방에 보이지 않게
  }
  return o;
}
/** 출결 알림 { ID : 줄 } (이 요청 안에서 한 번만 만든다) */
function reqBy_() {
  var l = rows_('attreq');
  if (MEMO_.reqOf !== l) { MEMO_.reqOf = l; MEMO_.reqBy = {}; l.forEach(function (a) { MEMO_.reqBy[a.id] = a; }); }
  return MEMO_.reqBy;
}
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
/** 내 대화방 (학생 · 학부모 · 수업 학생). 열면 선생님 말을 읽은 것으로 (미리 받아 두기는 빼고. 선생님의 화면 보기는 연습 상자에만) */
function chat_(req, who) {
  chatWho_(who);
  var w = roomWord_(who.r);
  var list = roomRows_(who.sid, w);
  if ((!who.ro || MEMO_.tryOn) && !req.ahead) markRead_('u', who.sid, w, lastAt_(list, true));
  return { on: chatOn_(), list: list.slice(-200).map(chatOut_), read: readAt_('t', who.sid, w), teacher: str_(settings_()['담임 이름'], 30), att: who.r !== 'k' && attReqOn_(), today: today_() };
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
  var all = MEMO_.past ? null : props_().getProperties();
  var by = {};
  rows_('chat').forEach(function (m) {
    var k = m.sid + '|' + m.who;
    var o = by[k] || (by[k] = { sid: m.sid, who: m.who, last: null, unread: 0, seen: all ? all[readKey_('t', m.sid, m.who)] || '' : '9999' });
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
  var res = tell_(match_({ roles: [x.role], sids: [x.st.sid] }), '선생님 : ' + text.slice(0, 100), '#chat');
  return { msg: chatOut_(m), sent: res.sent };
}

/* ───────── 출결 알림 (예전 이름 : 출결 신청) ───────── */

var REQ_TYPES_ = ['결석', '지각', '조퇴', '결과'];
var REQ_WHY_ = ['아파서', '집안 사정', '기타'];
function attReqOn_() { return on_(settings_()['출결 신청']) && feat_('att'); }
/** 출결 신청 · 상담 예약은 학생과 학부모(링크)만 */
function family_(who) { if (who.r !== 's' && who.r !== 'p') fail_('학생 · 학부모만 씁니다.'); return roomWord_(who.r); }
/** 예전 줄에는 '누가'가 없다 : 모두 학생이 한 것 */
function byWord_(row) { return row.who === '학부모' ? '학부모' : '학생'; }
function mineRow_(row, who) { return row.sid === who.sid && byWord_(row) === roomWord_(who.r); }
/* 출결 표의 '학부모 확인' 칸 : 학생이 알리면 '확인 전', 학부모가 알리면 '학부모 알림' → 선생님이 확인하면 '전화 확인' 또는 '확인' */
var ATT_WAIT_ = '확인 전', ATT_FAM_ = '학부모 알림', ATT_CALL_ = '전화 확인', ATT_SEEN_ = '확인';
function attWaits_(a) { return a.check === ATT_WAIT_ || a.check === ATT_FAM_; }
/** 출결 표에 바로 적는다 (잠금 안에서). 선생님이 이미 같은 것을 적어 두었으면 그것을 쓴다 → 출결 줄 */
function attAuto_(who, w, x) {
  var r = readSheet_('attendance');
  var had = toObjs_('attendance', r).filter(function (a) { return a.sid === who.sid && a.date === x.date && a.type === x.type; })[0];
  if (had) return had;
  var row = CRUD_.attendance({ date: x.date, sid: who.sid, type: x.type, reason: x.why === '아파서' ? '질병' : '기타', period: x.period, doc: '', memo: w + ' 알림 · ' + x.why + (x.text ? ' : ' + x.text : '') });
  row.created = stamp_(); row.by = w; row.check = w === '학부모' ? ATT_FAM_ : ATT_WAIT_;
  return insertRows_('attendance', r, [row])[0];
}
/** 대화창에도 남긴다 (잠금 안에서) : 방금 보낸 말(mid)이 있으면 그 말에 잇고, 없으면 새 말로. 못 남겨도 출결은 적힌 것 */
function attTalk_(who, w, a, mid) {
  if (!chatOn_()) return null;
  try {
    var r = readSheet_('chat'), p = {};
    var m = mid ? toObjs_('chat', r).filter(function (x) { return x.id === mid && x.sid === who.sid && x.who === w && x.from === w && !x.ref; })[0] : null;
    if (m) { p[m.id] = { ref: 'att:' + a.id }; return patchRows_('chat', r, p)[m.id]; }
    var text = '[출결 알림] ' + mdS_(a.date) + ' ' + a.type + ' · ' + a.why + (a.period ? ' · ' + a.period + '교시' : '') + (a.text ? ' : ' + a.text : '');
    return insertRows_('chat', r, [{ at: stampSec_(), sid: who.sid, name: who.name, who: w, from: w, text: text, ref: 'att:' + a.id }])[0];
  } catch (e) { console.error('출결 알림을 대화에 남기기', e); return null; }
}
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
  if (!attReqOn_()) fail_('지금은 앱으로 출결을 받지 않습니다. 선생님께 직접 말씀드려 주세요.');
  var today = today_(), tmr = addDays_(today, 1);
  var date = req.date === today || req.date === tmr ? req.date : '';
  if (!date) fail_('오늘이나 내일 것만 알릴 수 있습니다.');
  var type = REQ_TYPES_.indexOf(req.type) >= 0 ? req.type : '';
  if (!type) fail_('결석 · 지각 · 조퇴 · 결과 가운데 골라 주세요.');
  var why = REQ_WHY_.indexOf(req.why) >= 0 ? req.why : '기타';
  var text = text_(req.text, 300);
  var period = str_(req.period, 20);
  var mid = str_(req.mid, 20), msg = null, both = false;
  burst_('att:' + who.r + who.sid, 10);
  var row = withLock_(function () {
    var dup = toObjs_('attreq', readSheet_('attreq')).filter(function (a) { return a.sid === who.sid && a.date === date && a.type === type && (a.state || '신청') === '신청'; })[0];
    if (dup && byWord_(dup) !== w && w === '학생') fail_('이미 학부모님이 같은 알림을 보냈습니다.');
    if (dup && byWord_(dup) !== w) {   // 학생이 먼저 알린 것을 학부모님이 또 알림 : 학부모 확인으로 친다
      var dt = dup.attId ? find_('attendance', dup.attId) : null;
      if (dt && dt.by) update_('attendance', dt.id, { check: ATT_FAM_ });
      msg = attTalk_(who, w, { id: dup.id, date: date, type: type, why: why, period: period, text: text }, mid);
      both = true;
      return dup;
    }
    if (dup) fail_('이미 같은 알림이 있습니다. 고치려면 그 알림을 취소하고 다시 해 주세요.');
    var att = attAuto_(who, w, { date: date, type: type, why: why, period: period, text: text });
    var a = insert_('attreq', { at: stamp_(), sid: who.sid, name: who.name, date: date, type: type, why: why, period: period, text: text, state: '신청', reply: '', attId: att.id, doneAt: '', who: w });
    msg = attTalk_(who, w, a, mid);
    return a;
  });
  pushTeacher_('출결 · ' + label_(who.st) + (w === '학부모' ? ' 학부모' : ''), mdS_(date) + ' ' + type + ' · ' + why + (text ? ' : ' + text.slice(0, 60) : ''), msg ? '#chat/' + who.sid + '/' + who.r : '#att', '출결 알림이 왔습니다');
  var o = attReqOut_(row);
  o.mine = !both;
  if (both) { o.text = ''; o.reply = ''; }
  return { req: o, both: both, msg: msg ? chatOut_(msg) : null };
}
function attReqCancel_(req, who) {
  family_(who);
  var id = str_(req.id, 20), gone = null;
  withLock_(function () {
    var r = readSheet_('attreq'), a = toObjs_('attreq', r).filter(function (x) { return x.id === id; })[0], p = {};
    if (!a || !mineRow_(a, who)) fail_('내 알림만 취소할 수 있습니다.');
    if (a.state === '취소') return;
    if ((a.state || '신청') !== '신청') { remember_('attreq', r); fail_('선생님이 이미 확인한 것은 취소할 수 없습니다. 선생님께 말씀드려 주세요.'); }
    p[id] = { state: '취소', attId: '' };
    patchRows_('attreq', r, p);
    attUndo_(a);
    gone = a;
  });
  if (gone) pushTeacher_('출결 취소 · ' + label_(who.st) + (who.r === 'p' ? ' 학부모' : ''), mdS_(gone.date) + ' ' + gone.type + ' 알림을 취소했습니다', '#att');
  return {};
}

/** 알림이 표에 적은 줄을 뺀다 (잠금 안에서). 선생님이 손수 적은 줄은 그대로 둔다 */
function attUndo_(a) {
  var t = a.attId ? find_('attendance', a.attId) : null;
  if (t && (t.by || a.state === '확인')) remove_('attendance', t.id);
}
/** 선생님 : 들어온 알림 (기다리는 것 먼저) */
function tAttReqs_() {
  var list = rows_('attreq').filter(function (a) { return a.state !== '취소'; }).sort(function (a, b) {
    var wa = (a.state || '신청') === '신청', wb = (b.state || '신청') === '신청';
    if (wa !== wb) return wa ? -1 : 1;
    return a.at < b.at ? 1 : -1;
  }).slice(0, 200).map(function (a) { var o = attReqOut_(a); o.sid = a.sid; o.name = a.name; o.no = (person_(a.sid) || {}).no || 0; o.attId = a.attId; o.check = a.attId ? (find_('attendance', a.attId) || {}).check || '' : ''; return o; });
  return { list: list, waiting: list.filter(function (a) { return a.state === '신청'; }).length };
}
/** 선생님 : 확인 또는 반려(→ 표에서 뺌) { id, ok, how : '전화'(학부모께 전화해 봄), reply, att: 표에 적을 것을 고칠 때만 { type, reason, period, doc, memo } } */
function tAttReqDo_(req) {
  var a = find_('attreq', str_(req.id, 20));
  if (!a || a.state === '취소') fail_('없거나 취소된 신청입니다.');
  var reply = text_(req.reply, 300);
  var out = withLock_(function () {
    a = toObjs_('attreq', readSheet_('attreq')).filter(function (x) { return x.id === a.id; })[0];   // 누르는 사이에 학생이 취소했는지
    if (!a || a.state === '취소') fail_('방금 취소된 신청입니다. 새로 고쳐 주세요.');
    if (req.ok) {
      var x = req.att || {}, had = a.attId ? find_('attendance', a.attId) : null, row;
      var seen = { by: byWord_(a), check: req.how === '전화' ? ATT_CALL_ : had && had.check && !attWaits_(had) ? had.check : ATT_SEEN_ };
      if (had && !req.att) {   // 그대로 확인 : 표의 줄은 두고 표시만
        if (!had.by) delete seen.by;
        update_('attendance', had.id, seen);
        return update_('attreq', a.id, { state: '확인', reply: reply, doneAt: stamp_() });
      }
      row = CRUD_.attendance({ date: a.date, sid: a.sid, type: x.type || a.type, reason: x.reason || (a.why === '아파서' ? '질병' : '기타'), period: x.period !== undefined ? x.period : a.period,
        doc: x.doc || '', memo: x.memo !== undefined ? x.memo : had ? had.memo : byWord_(a) + ' 알림' + (a.text ? ' : ' + a.text : '') });
      row.by = seen.by; row.check = seen.check;
      var att = had ? update_('attendance', a.attId, row) : (row.created = stamp_(), insert_('attendance', row));
      return update_('attreq', a.id, { state: '확인', reply: reply, attId: att.id, doneAt: stamp_() });
    }
    attUndo_(a);
    return update_('attreq', a.id, { state: '반려', reply: reply, attId: '', doneAt: stamp_() });
  });
  var word = out.state === '확인' ? '확인했습니다' : '돌려보냈습니다';
  tell_(match_({ roles: [byWord_(a) === '학부모' ? 'p' : 's'], sids: [a.sid] }), '출결 (' + mdS_(a.date) + ' ' + a.type + ') : 선생님이 ' + word + (reply ? ' · ' + reply.slice(0, 60) : ''), '#att');
  var o = attReqOut_(out); o.sid = out.sid; o.name = out.name; o.attId = out.attId;
  return { req: o };
}

/* ───────── 상담 예약 (선착순) ─────────
 * 여러 명이 한꺼번에 눌러도 (2026-12-22 선생님 요청)
 *  · 한 시간에 한 명 : 잠금 안에서 시트를 새로 읽어 확인하고, 다 쓴 다음에 잠금을 푼다 (Code.js held_).
 *  · 빨리 : 이미 찬 시간을 누른 사람은 차례를 기다리지 않고 바로 답을 받는다. 기다리는 동안에 차도 바로 알려 준다.
 *  · 안 될 때마다 지금 남은 시간을 함께 보내서, 화면이 다시 묻지 않고 바로 고친다.
 *  · 차례가 오지 않으면 busy → 화면이 조금씩 다른 때에 저절로 다시 누른다. 같은 예약이 두 번 와도 한 번으로 친다.
 *  · 시간을 바꿀 때는 새 시간을 잡은 다음에 예전 시간을 놓는다 (새 시간이 찼으면 예전 예약은 그대로).
 *  · 예약 받기 시작 시각을 정하면 그 전에는 누구도 잡을 수 없다. 다 차면 기다리겠다고 해 두고, 빈 시간이 생기면 알림을 받는다.
 */
var BOOK_WAIT_ = 12000, BOOK_STEP_ = 1500;   // 차례를 기다리는 시간 · 그 사이 다시 확인하는 틈 (밀리초)

function counselOn_() { return on_(settings_()['상담 예약']) && feat_('counsel'); }
function slotStart_(c) { return parseStamp_(c.date + ' ' + c.time); }
/** 아직 예약을 받지 않는 시간이면 받기 시작하는 때 ('2027-03-04 19:00'), 받고 있으면 '' */
function slotOpenAt_(c) { return parseStamp_(c.openAt) > now_() ? String(c.openAt).slice(0, 16) : ''; }
function slotBlank_() { return { sid: '', name: '', topic: '', bookedAt: '', who: '', memo: '' }; }
function slotSort_(a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }
function slotComing_(c) { return isDay_(c.date) && slotStart_(c) > now_(); }
/** 지금 예약 상태 (이 요청이 앞에서 읽은 것 말고, 다른 사람이 방금 바꾼 것까지) */
function slotsNow_() { delete MEMO_['t:counsel']; return rows_('counsel'); }
function counselMine_(c, who) {
  var mine = mineRow_(c, who);
  return { id: c.id, date: c.date, time: c.time, end: c.end, place: c.place, mine: mine, taken: !!c.sid && !mine, topic: mine ? c.topic : '', openAt: c.sid ? '' : slotOpenAt_(c) };
}
/** 학생 · 학부모에게 보내는 목록 : 앞으로의 상담 시간 (다른 사람의 예약은 '예약됨'만. 우리 집 학생과 학부모끼리도) */
function counselOut_(all, who) {
  var list = all.filter(slotComing_).sort(slotSort_).slice(0, 120).map(function (c) { return counselMine_(c, who); });
  return { on: counselOn_(), list: list, wait: !list.some(function (c) { return c.mine; }) && rows_('cwait').some(function (x) { return mineRow_(x, who); }) };
}
function counsel_(req, who) {
  family_(who);
  return counselOut_(rows_('counsel'), who);
}
/** 이 사람이 그 시간을 잡을 수 있나 → { slot, old : 놓을 예전 시간 }. 안 되면 까닭과 지금 목록을 보낸다. move : 바꾸기로 한 내 예전 시간 */
function canBook_(all, id, who, move) {
  var miss = function (msg) { failWith_(msg, { counsel: counselOut_(all, who) }); };
  var slot = all.filter(function (x) { return x.id === id; })[0];
  if (!slot || !slotComing_(slot)) miss('지난 시간이거나 없어진 시간입니다. 다른 시간을 골라 주세요.');
  if (slot.sid && !mineRow_(slot, who)) miss('방금 다른 사람이 예약했습니다. 다른 시간을 골라 주세요.');
  if (!slot.sid && slotOpenAt_(slot)) miss('아직 예약을 받기 전입니다. ' + mdS_(slot.openAt.slice(0, 10)) + ' ' + slot.openAt.slice(11, 16) + '부터 누를 수 있습니다.');
  var others = all.filter(function (x) { return x.id !== id && mineRow_(x, who) && slotComing_(x); });
  var stay = others.filter(function (x) { return x.id !== move; })[0];
  if (stay) miss('이미 예약한 상담(' + mdS_(stay.date) + ' ' + stay.time + ')이 있습니다. [다른 시간으로 바꾸기]를 눌러 주세요.');
  return { slot: slot, old: others[0] || null };
}
/** { id, topic, move : 바꿀 때 지금 내 시간의 id } */
function counselBook_(req, who) {
  var w = family_(who);
  if (!counselOn_()) fail_('지금은 앱으로 상담 예약을 받지 않습니다.');
  var id = str_(req.id, 20), move = str_(req.move, 20), topic = text_(req.topic, 200);
  burst_('counsel:' + who.r + who.sid, 60);
  book_();   // 시트를 여는 시간은 잠금 밖에서
  var lock = LockService.getScriptLock(), till = Date.now() + BOOK_WAIT_;
  for (;;) {
    var x = canBook_(slotsNow_(), id, who, move);   // 그사이 찼으면 더 기다리지 않고 여기서 알려 준다
    if (x.slot.sid && !x.old && x.slot.topic === topic) return { slot: counselMine_(x.slot, who), counsel: counselOut_(rows_('counsel'), who) };   // 이미 된 예약 (답을 못 받아 다시 온 것)
    if (lock.tryLock(BOOK_STEP_)) break;
    if (Date.now() >= till) busy_();
  }
  var fresh = false, old = null;
  var c = held_(lock, function () {
    var r = readSheet_('counsel'), all = toObjs_('counsel', r), y, p = {};
    try { y = canBook_(all, id, who, move); } catch (e) { remember_('counsel', r); throw e; }
    fresh = !y.slot.sid; old = y.old;
    if (fresh) keepMemo_(y.slot);   // 예전에 풀린 예약에 남은 메모가 이 학생 것으로 보이지 않게
    if (old) { keepMemo_(old); p[old.id] = slotBlank_(); }
    p[id] = fresh ? { sid: who.sid, name: who.name, topic: topic, bookedAt: stampSec_(), who: w, memo: '' } : { topic: topic };
    return patchRows_('counsel', r, p)[id];
  });
  if (fresh) {
    counselPush_((old ? '상담 시간 바꿈 · ' : '상담 예약 · ') + label_(who.st) + (w === '학부모' ? ' 학부모' : ''), (old ? mdS_(old.date) + ' ' + old.time + ' → ' : '') + mdS_(c.date) + ' ' + c.time + (topic ? ' · ' + topic.slice(0, 60) : ''));
    waitDrop_(who);
    if (old) tellWaiters_(FREED_);
  }
  return { slot: counselMine_(c, who), counsel: counselOut_(rows_('counsel'), who) };
}
function counselCancel_(req, who) {
  family_(who);
  var id = str_(req.id, 20);
  var c = withLock_(function () {
    var r = readSheet_('counsel'), all = toObjs_('counsel', r), p = {};
    var x = all.filter(function (y) { return y.id === id; })[0];
    if (!x || !x.sid) { remember_('counsel', r); return null; }   // 이미 취소됨 (답을 못 받아 다시 온 것)
    if (!mineRow_(x, who)) failWith_('내 예약만 취소할 수 있습니다.', { counsel: counselOut_(all, who) });
    if (slotStart_(x) <= Date.now()) fail_('지난 상담은 취소할 수 없습니다.');
    keepMemo_(x);
    p[id] = slotBlank_();
    patchRows_('counsel', r, p);
    return x;
  });
  if (c) {
    counselPush_('상담 취소 · ' + label_(who.st) + (who.r === 'p' ? ' 학부모' : ''), mdS_(c.date) + ' ' + c.time + ' 예약을 취소했습니다');
    tellWaiters_(FREED_);
  }
  return { counsel: counselOut_(rows_('counsel'), who) };
}

/* 기다리기 : 다 찼을 때 눌러 두면 빈 시간이 생길 때 알림. 먼저 누른 사람이 잡는 것은 같다 */

var FREED_ = '상담 빈 시간이 생겼습니다. 먼저 예약한 사람이 쓰게 됩니다.';
/** { on : false 면 그만 기다리기, topic } */
function counselWait_(req, who) {
  var w = family_(who);
  if (!counselOn_()) fail_('지금은 앱으로 상담 예약을 받지 않습니다.');
  burst_('cwait:' + who.r + who.sid, 30);
  if (req.on === false) waitDrop_(who, true);
  else withLock_(function () {
    var r = readSheet_('cwait');
    if (!toObjs_('cwait', r).some(function (x) { return mineRow_(x, who); })) insertRows_('cwait', r, [{ at: stampSec_(), sid: who.sid, name: who.name, who: w, topic: text_(req.topic, 200) }]);
  });
  return { counsel: counselOut_(slotsNow_(), who) };
}
/** 기다리는 목록에서 빼기. must 가 아니면 못 빼도 예약은 된 것이다 (예약한 사람은 아래 waiting_ 이 거른다) */
function waitDrop_(who, must) {
  try {
    if (!rows_('cwait').some(function (x) { return mineRow_(x, who); })) return;
    withLock_(function () { toObjs_('cwait', readSheet_('cwait')).filter(function (x) { return mineRow_(x, who); }).forEach(function (x) { remove_('cwait', x.id); }); });
  } catch (e) { if (must) throw e; console.error('상담 대기 빼기', e); }
}
/** 지금 기다리는 사람 (먼저 누른 차례. 그사이 예약했거나 명단에서 빠진 사람은 빼고) */
function waiting_() {
  var has = {};
  rows_('counsel').forEach(function (c) { if (c.sid && slotComing_(c)) has[c.sid + '|' + byWord_(c)] = 1; });
  return rows_('cwait').filter(function (x) { return !!student_(x.sid) && !has[x.sid + '|' + byWord_(x)]; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
}
/** 기다리는 사람에게 알림 → 몇 명에게 (알림을 켠 기기가 있는 사람만 센다) */
function tellWaiters_(body) {
  if (!counselOn_()) return 0;
  var want = {}, dc = devCount_(), list = waiting_().filter(function (x) { return waitDev_(dc, x) > 0; });
  list.forEach(function (x) { want[(byWord_(x) === '학부모' ? 'p' : 's') + '|' + x.sid] = 1; });
  if (list.length) tell_(function (d) { return !!want[d.r + '|' + d.u]; }, body, '#counsel');
  return list.length;
}
function waitDev_(dc, x) { return dc[byWord_(x) === '학부모' ? 'p' : 's'][x.sid] || 0; }
/** 덧붙는 알림 : 못 보내도 앞에서 한 일(저장)은 된 것이라 오류로 하지 않는다 */
function tell_(match, body, url) {
  try { return pushTo_(match, appName_(), body, url); } catch (e) { console.error('알림', e); return { sent: 0, failed: 0, results: [] }; }
}
/** 선생님께 예약 · 취소 알림 : 몰릴 때는 첫 번째만 바로, 1분 안의 나머지는 모아서 한 번 (서른 번 울리지 않게, 학생이 알림을 기다리지 않게) */
function counselPush_(title, body) {
  if (MEMO_.tryOn) { pushTeacher_(title, body, '#counsel'); return; }
  var c = CacheService.getScriptCache();
  if (c.get('cnspush')) { props_().setProperty('cnsLate', String(Date.now())); return; }
  c.put('cnspush', '1', 60);
  pushTeacher_(title, body, '#counsel');
}
/** 15분마다 (tick) : 모아 둔 예약 알림 한 번 */
function counselLate_() {
  var late = props_().getProperty('cnsLate');
  if (!late) return;
  var n = rows_('counsel').filter(function (c) { return c.sid && slotComing_(c); }).length;
  pushTeacher_('상담 예약이 더 들어왔습니다', '앞으로의 상담 예약은 모두 ' + n + '건입니다', '#counsel');
  if (props_().getProperty('cnsLate') === late) props_().deleteProperty('cnsLate');
}

/** 저녁 7시 (tick) : 내일 상담을 예약한 학생 · 학부모에게 그 시각을. 예약한 사람에게만 가고, 이야기할 것(주제)은 적지 않는다 (2026-12-31) */
function counselTomorrow_() {
  var day = addDays_(today_(), 1), all = { sent: 0, failed: 0, results: [] };
  rows_('counsel', true).filter(function (c) { return c.sid && c.date === day; }).sort(slotSort_).forEach(function (c) {
    var r = tell_(match_({ roles: [byWord_(c) === '학부모' ? 'p' : 's'], sids: [c.sid] }), '내일 (' + mdS_(day) + ') ' + c.time + ' 선생님과 상담이 있습니다' + (c.place ? ' · 장소 : ' + str_(c.place, 30) : ''), '#counsel');
    all.sent += r.sent; all.failed += r.failed; all.results = all.results.concat(r.results);
  });
  if (all.results.length) logSend_(appName_(), '내일 (' + mdS_(day) + ') 상담 알림', '상담을 예약한 사람 (저절로)', all);
}
/** 아침 알림에 적을 상담 이름 : 숨김이면 성만, 이름 보호를 켰으면 이름 없이 */
function counselWho_(c, hide) {
  var st = person_(c.sid), n = str_(st ? st.name : c.name, 20), pa = byWord_(c) === '학부모';
  if (!n || n.charAt(0) === '@') return pa ? '학부모' : '학생';
  return (hide ? n.charAt(0) + '○○' : n) + (pa ? ' 학부모' : '');
}

function counselT_(c) {
  var st = c.sid ? person_(c.sid) : null;
  return { by: c.sid ? byWord_(c) : '', id: c.id, date: c.date, time: c.time, end: c.end, place: c.place, sid: c.sid, no: st ? st.no : 0, name: c.sid ? (st ? st.name : c.name) : '', topic: c.topic, bookedAt: c.bookedAt, memo: c.memo,
    openAt: c.sid ? '' : slotOpenAt_(c) };
}
/** 선생님 : 상담 시간 (지난 1년부터 : 달력에서 지난달도 본다) */
function tCounsel_() {
  var from = addDays_(today_(), -370), waits = waiting_(), dc = waits.length ? devCount_() : null;
  return {
    on: counselOn_(),
    list: rows_('counsel').filter(function (c) { return isDay_(c.date) && c.date >= from; }).sort(slotSort_).map(counselT_),
    waits: waits.map(function (x) { var st = student_(x.sid); return { id: x.id, at: x.at, sid: x.sid, no: st.no, name: st.name, by: byWord_(x), dev: waitDev_(dc, x) }; }),
  };
}
function hm_(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
function min_(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : -1; }
/** 예약 받기 시작 시각 : 지금보다 뒤일 때만 (지난 시각 · 빈칸이면 '' = 바로 받는다). first : 가장 이른 상담 시간 */
function cleanOpenAt_(v, first) {
  var at = cleanStamp_(v);
  if (str_(v) && !parseStamp_(at)) fail_('예약 받기 시작 시각을 다시 골라 주세요.');
  if (parseStamp_(at) <= Date.now()) return '';
  if (first && parseStamp_(at) >= parseStamp_(first)) fail_('예약 받기 시작 시각이 상담 시간(' + mdS_(first.slice(0, 10)) + ' ' + first.slice(11, 16) + ')보다 늦습니다.');
  return at;
}
/** 선생님 : 상담 시간 열기 { date, time, len(분), count(몇 개 이어서), place, openAt(예약 받기 시작, 비우면 바로) } */
function tCounselOpen_(req) {
  if (!isDay_(req.date)) fail_('날짜를 골라 주세요.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(req.time || ''))) fail_('시작 시각을 골라 주세요.');
  var len = Math.max(5, Math.min(180, parseInt(req.len, 10) || 20));
  var count = Math.max(1, Math.min(12, parseInt(req.count, 10) || 1));
  var place = str_(req.place, 40);
  var start = min_(req.time);
  if (start + len * count > 24 * 60) fail_('밤 12시를 넘깁니다. 개수를 줄여 주세요.');
  var openAt = cleanOpenAt_(req.openAt, req.date + ' ' + req.time);
  var fresh = [], skipped = 0;
  withLock_(function () {
    var r = readSheet_('counsel');
    var have = toObjs_('counsel', r).filter(function (c) { return c.date === req.date; }).map(function (c) { var a = min_(c.time); return [a, Math.max(min_(c.end), a + 1)]; });
    for (var i = 0; i < count; i++) {
      var a = start + len * i, b = a + len;
      // 이미 연 시간과 조금이라도 겹치면 건너뛴다 (같은 때에 두 명이 예약하지 않게)
      if (have.some(function (x) { return a < x[1] && x[0] < b; })) { skipped++; continue; }
      fresh.push({ date: req.date, time: hm_(a), end: hm_(b), place: place, sid: '', name: '', topic: '', bookedAt: '', memo: '', who: '', openAt: openAt });
    }
    insertRows_('counsel', r, fresh);
  });
  var told = fresh.length && slotComing_(fresh[fresh.length - 1]) ? tellWaiters_('새 상담 시간이 열렸습니다. ' + (openAt ? mdS_(openAt.slice(0, 10)) + ' ' + openAt.slice(11, 16) + '부터 ' : '') + '먼저 예약한 사람이 쓰게 됩니다.') : 0;
  return { made: fresh.length, skipped: skipped, told: told };
}
/** 선생님 : 비어 있는 시간의 예약 받기 시작 시각 바꾸기 { was : 지금 시작 시각 ('' = 이미 받는 중), openAt : 새 시각 ('' = 지금부터) } */
function tCounselStart_(req) {
  var was = cleanStamp_(req.was), n = 0, at = '';
  withLock_(function () {
    var r = readSheet_('counsel'), p = {};
    var list = toObjs_('counsel', r).filter(function (c) { return !c.sid && slotComing_(c) && slotOpenAt_(c) === was; }).sort(slotSort_);
    if (!list.length) fail_('그 사이 바뀌었습니다. 새로 고쳐 주세요.');
    at = cleanOpenAt_(req.openAt, list[0].date + ' ' + list[0].time);
    list.forEach(function (c) { p[c.id] = { openAt: at }; });
    n = list.length;
    patchRows_('counsel', r, p);
  });
  return { n: n, openAt: at, told: was && !at ? tellWaiters_('상담 예약을 받기 시작했습니다. 먼저 예약한 사람이 쓰게 됩니다.') : 0 };
}
function tCounselUnwait_(req) {
  withLock_(function () { remove_('cwait', str_(req.id, 20)); });
  return {};
}
/** 잠금 안에서 : 그 상담 시간의 지금 모습. 선생님 화면이 본 것(req.sid)과 예약한 사람이 다르면 멈춘다 (빈 시간을 지우는 순간 학생이 예약했을 때) */
function slotSame_(r, req) {
  var id = str_(req.id, 20), c = toObjs_('counsel', r).filter(function (x) { return x.id === id; })[0];
  if (!c) fail_('없는 상담 시간입니다. 새로 고쳐 주세요.');
  if (req.sid !== undefined && str_(req.sid, 30) !== c.sid) { remember_('counsel', r); failWith_(c.sid ? '방금 ' + c.name + ' ' + byWord_(c) + '이 예약한 시간입니다. 다시 확인해 주세요.' : '방금 예약이 취소된 시간입니다. 다시 확인해 주세요.', { changed: true }); }
  return c;
}
/** 선생님 : 상담 시간 지우기 (예약한 학생이 있으면 알림) · keep 이면 시간은 두고 예약만 풀기 */
function tCounselDel_(req) {
  var c = withLock_(function () {
    var r = readSheet_('counsel'), x = slotSame_(r, req), p = {};
    keepMemo_(x);   // 적어 둔 상담 기록은 [상담 기록]으로 옮겨 남긴다
    if (req.keep) { p[x.id] = slotBlank_(); patchRows_('counsel', r, p); } else remove_('counsel', x.id);
    return x;
  });
  if (c.sid && slotComing_(c)) {
    tell_(match_({ roles: [byWord_(c) === '학부모' ? 'p' : 's'], sids: [c.sid] }), '상담 (' + mdS_(c.date) + ' ' + c.time + ') 이 취소되었습니다. 다른 시간을 골라 주세요.', '#counsel');
    if (req.keep) tellWaiters_(FREED_);
  }
  return {};
}
function tCounselMemo_(req) {
  var row = withLock_(function () {
    var r = readSheet_('counsel'), x = slotSame_(r, req), p = {};
    p[x.id] = { memo: text_(req.memo, 5000) };
    return patchRows_('counsel', r, p)[x.id];
  });
  return { slot: counselT_(row) };
}
/** 선생님 달력에 넣을 예약된 상담 (from ~ to) */
function counselEvents_(from, to) {
  return rows_('counsel').filter(function (c) { return c.sid && isDay_(c.date) && c.date >= from && c.date <= to; }).map(function (c) {
    var st = person_(c.sid);
    return { id: '', cid: c.id, date: c.date, end: '', time: c.time, title: '상담 · ' + (st ? label_(st) : c.name) + (byWord_(c) === '학부모' ? ' 학부모' : ''), body: (c.place ? '장소 : ' + c.place + '\n' : '') + (c.topic ? '주제 : ' + c.topic : ''), kind: '상담' };
  });
}

/** 학생 · 학부모 캘린더 : 내가 예약한 상담만 (한 집이라도 학생 것과 학부모 것은 따로) */
function myCounselEvents_(who, from, to) {
  return rows_('counsel').filter(function (c) { return isDay_(c.date) && c.date >= from && c.date <= to && mineRow_(c, who); }).map(function (c) {
    return { id: '', date: c.date, end: '', time: c.time, title: '선생님과 상담', body: (c.place ? '장소 : ' + c.place + '\n' : '') + (c.topic ? '이야기할 것 : ' + c.topic : ''), kind: '상담' };
  });
}

/* ───────── 학급 달력 지정인 ───────── */

/** 설정 '학급 달력 지정인' (번호나 학번, 쉼표로) → { 학번: 1 } */
function calEditors_() {
  var out = {};
  String(settings_()['학급 달력 지정인'] || '').split(/[\s,·/]+/).filter(String).forEach(function (t) {
    var st = isSid_(t) ? student_(t) : studentByNo_(parseInt(t, 10));
    if (st) out[st.sid] = 1;
  });
  return out;
}
function canCal_(who) { return who.r === 's' && feat_('classcal') && ((MEMO_.tryOn && who.sid === DEMO_SID_) || !!calEditors_()[who.sid]); }   // 예시 학생은 연습에서 지정인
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
