/**
 * Care.js — 상담 기록 · 학생 한 명 모아 보기 · 제출함 (2026-12-22 선생님 요청)
 *  · 상담 기록 : 예약과 상관없이 선생님이 학생 · 학부모와 이야기한 것을 적는다. 선생님만 본다 (학생 · 학부모 기능에서는 읽는 길이 없다).
 *    예약한 상담에 적은 기록(상담 탭의 메모)도 같은 목록에 함께 보인다. 예약을 풀거나 시간을 지우면 그 메모는 상담 기록으로 옮겨 남긴다.
 *  · 한 명 모아 보기 : 한 학생의 출결 · 상담 · 대화 · 제출물 · 답 안 한 공지를 한 번에. 대화는 읽음으로 하지 않는다.
 *  · 제출함 (12-24 까지의 이름은 걷을 것) : 동의서 · 신청서를 누가 냈는지 표시하고, 안 낸 사람에게만 알림. 출결의 서류 '미제출'도 여기서 챙긴다.
 */

/* ───────── 상담 기록 ───────── */

var CREC_WITH_ = ['학생', '학부모', '학생 · 학부모'];
var CREC_WAY_ = ['만나서', '전화', '온라인'];

/** 우리 반 학생(전출 · 자퇴도) 또는 수업만 듣는 학생 { sid, no, name, k, left } (없으면 null) */
function anyone_(sid) {
  sid = str_(sid, 30);
  var st = person_(sid);
  if (st) return { sid: st.sid, no: st.no, name: st.name, k: false, left: st.state || '' };
  var ku = classUser_(sid);
  return ku && !st ? { sid: ku.sid, no: 0, name: ku.name, k: true, left: ku.left || '' } : null;
}
function crecOut_(r) {
  var p = person_(r.sid);
  return { id: r.id, slot: false, date: r.date, time: r.time, sid: r.sid, no: p ? p.no : 0, name: p ? p.name : r.name, k: !!r.sid && !p, with: r.with || '학생', way: r.way || '만나서', topic: r.topic, text: r.text, updated: r.updated };
}
/** 예약한 상담에 적은 기록을 같은 모양으로 */
function slotRec_(c) {
  var p = person_(c.sid);
  return { id: c.id, slot: true, date: c.date, time: c.time, end: c.end, place: c.place, sid: c.sid, no: p ? p.no : 0, name: p ? p.name : c.name, k: false, with: byWord_(c), way: '예약 상담', topic: c.topic, text: c.memo, updated: '' };
}
function crecSort_(a, b) { var x = a.date + (a.time || '24'), y = b.date + (b.time || '24'); return x < y ? 1 : x > y ? -1 : (a.updated || '') < (b.updated || '') ? 1 : -1; }
/** 상담 기록 모두 (최근 것부터 400개). 예약한 상담에 적은 것도 함께 */
function tCrecs_() {
  var list = rows_('crecs').filter(function (r) { return isDay_(r.date); }).map(crecOut_)
    .concat(rows_('counsel').filter(function (c) { return c.sid && c.memo && isDay_(c.date); }).map(slotRec_)).sort(crecSort_);
  return { total: list.length, list: list.slice(0, 400) };
}
/** { row : { id?, sid, date, time, with, way, topic, text } } */
function tCrecSave_(req) {
  var r = req.row || {}, id = str_(r.id, 20);
  var p = anyone_(r.sid);
  if (!p) fail_('학생을 골라 주세요.');
  if (!isDay_(r.date)) fail_('상담한 날을 골라 주세요.');
  var time = str_(r.time, 5);
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail_('시각은 15:30 처럼 적어 주세요.');
  var text = text_(r.text, 5000), topic = str_(r.topic, 100);
  if (!text && !topic) fail_('상담한 내용을 적어 주세요.');
  var row = { date: r.date, time: time, sid: p.sid, name: p.name, with: CREC_WITH_.indexOf(r.with) >= 0 ? r.with : CREC_WITH_[0], way: CREC_WAY_.indexOf(r.way) >= 0 ? r.way : CREC_WAY_[0],
    topic: topic, text: text, updated: stamp_() };
  var saved = withLock_(function () {
    if (id) { var u = update_('crecs', id, row); if (!u) fail_('없는 기록입니다. 새로 고쳐 주세요.'); return u; }
    row.created = stamp_();
    return insert_('crecs', row);
  });
  return { row: crecOut_(saved) };
}
function tCrecDel_(req) {
  if (!withLock_(function () { return remove_('crecs', str_(req.id, 20)); })) fail_('없는 기록입니다. 새로 고쳐 주세요.');
  return {};
}
/** 예약을 풀거나 시간을 지우기 전에 : 적어 둔 메모를 상담 기록으로 옮겨 남긴다 (잠금 안에서). 그 칸을 다른 학생이 잡아도 섞이지 않게 */
function keepMemo_(c) {
  if (!c.memo) return;
  insert_('crecs', { date: c.date, time: c.time, sid: c.sid, name: c.sid ? c.name : '예약이 풀린 상담', with: byWord_(c), way: CREC_WAY_[0], topic: c.topic, text: c.memo, created: stamp_(), updated: stamp_() });
}

/* ───────── 학생 한 명 모아 보기 ───────── */

function tOne_(req) {
  var p = anyone_(req.sid);
  if (!p) fail_('명단에 없는 학생입니다. 새로 고쳐 주세요.');
  var dc = devCount_(), ku = classUser_(p.sid), st = student_(p.sid);
  var out = { who: { sid: p.sid, no: p.no, name: p.name, k: p.k, left: p.left, memo: st ? st.memo : '', subjects: ku ? splitSubj_(ku.subjects) : [],
    sDev: dc[p.k ? 'k' : 's'][p.sid] || 0, pDev: dc.p[p.sid] || 0 } };
  if (!p.k && feat_('att')) {
    out.att = rows_('attendance').filter(function (a) { return a.sid === p.sid; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (a) { var o = attOut_(a); o.memo = a.memo; o.check = a.check; return o; });
    out.attWait = rows_('attreq').filter(function (a) { return a.sid === p.sid && (a.state || '신청') === '신청'; }).length;
  }
  if (feat_('counsel')) {
    var now = now_();
    out.recs = rows_('crecs').filter(function (r) { return r.sid === p.sid && isDay_(r.date); }).map(crecOut_)
      .concat(rows_('counsel').filter(function (c) { return c.sid === p.sid && isDay_(c.date) && slotStart_(c) <= now || (c.sid === p.sid && c.memo); }).map(slotRec_)).sort(crecSort_).slice(0, 200);
    out.next = rows_('counsel').filter(function (c) { return c.sid === p.sid && isDay_(c.date) && slotStart_(c) > now; }).sort(function (a, b) { return a.date + a.time < b.date + b.time ? -1 : 1; }).map(counselT_);
  }
  if (feat_('chat')) {
    out.chat = (p.k ? ['학생'] : ['학생', '학부모']).map(function (w) {
      var l = roomRows_(p.sid, w), seen = readAt_('t', p.sid, w);
      return { who: w === '학부모' ? 'p' : 's', total: l.length, unread: l.filter(function (m) { return m.from !== '선생님' && m.at > seen; }).length, list: l.slice(-6).map(chatOut_) };
    });
  }
  if (feat_('collect')) out.hand = handOf_({ r: p.k ? 'k' : 's', sid: p.sid, ku: p.k ? ku : null }, true);
  if (!p.k && feat_('praise')) out.praise = { got: prBoard_().filter(function (x) { return x.to === p.sid; }).map(prOut_), sent: rows_('praises').filter(function (x) { return x.sid === p.sid && x.state === SHOW_; }).length };
  // 답을 받는 공지 가운데 아직 답이 없는 것
  var ans = {};
  rows_('reads').forEach(function (r) { if (r.sid === p.sid && r.answer && r.answer !== '읽음') ans[r.nid + '|' + r.who] = 1; });
  out.asks = [];
  rows_('notices').filter(function (n) { return n.ack && noticeLive_(n); }).sort(byTimeDesc_).forEach(function (n) {
    noticeRoles_(n).forEach(function (r) {
      var w = r === 'p' ? '학부모' : '학생';
      if (p.k && r === 'p') return;   // 수업 학생은 학부모 연결이 없다
      if (targetOk_(n, { r: p.k ? 'k' : r, sid: p.sid, ku: p.k ? ku : null }) && !ans[n.id + '|' + w]) out.asks.push({ id: n.id, title: n.title, who: w, ack: n.ack, at: noticeTime_(n) });
    });
  });
  out.asks = out.asks.slice(0, 20);
  return out;
}

/* ───────── 제출함 ───────── */

var COLLECT_ALL_ = '우리 반';
/** '20301 12/22, 20302' → { 20301 : '12/22', 20302 : '' } */
function marks_(v) {
  var out = {};
  String(v || '').split(/\s*,\s*/).forEach(function (x) { var m = /^(\S+)(?:\s+(\S+))?$/.exec(x.trim()); if (m) out[m[1]] = m[2] || ''; });
  return out;
}
function marksText_(o) { return Object.keys(o).sort().map(function (k) { return k + (o[k] ? ' ' + o[k] : ''); }).join(', '); }
/** 걷을 사람 [{ sid, no, name, k }] : 우리 반 또는 '수업:과목' */
function groupPeople_(target) {
  var subs = subjTarget_(target);
  return subs ? subjPeople_(subs) : roster_().map(function (s) { return { sid: s.sid, no: s.no, name: s.name, k: false }; });
}
/* 공지와 이어진 것 (2026-12-24 선생님 요청) : 공지에서 [종이로 받기]를 고르면 저절로 생긴다. 걷을 사람 = 그 공지를 받은 사람. nid = 공지 ID */
function paperOf_(nid) { return rows_('collects').filter(function (c) { return c.nid === String(nid); })[0] || null; }
function colPeople_(c) {
  if (!c.nid) return groupPeople_(c.target || COLLECT_ALL_);
  var n = find_('notices', c.nid);
  return n ? noticePeople_(n) : [];
}
function colKey_(c) { return c.nid ? 'n:' + c.nid : c.target || COLLECT_ALL_; }
/** 공지를 올리거나 고친 뒤 (잠금 안에서) : 제출함에 만들거나 맞춘다. 종이로 받지 않게 바꾸면 표시가 없을 때만 지우고, 있으면 끝낸 것으로 남긴다 */
function paperSync_(n, fresh) {   // fresh : 이번에 [종이로 받기]를 켰다 (전에 끄면서 끝난 것이 있으면 다시 연다)
  var c = paperOf_(n.id);
  if (n.paper === 'O') {
    if (c) update_('collects', c.id, fresh ? { title: n.title, due: n.due, state: '', doneAt: '' } : { title: n.title, due: n.due });
    else insert_('collects', { title: n.title, due: n.due, note: '', share: 'O', target: '공지', done: '', skip: '', state: '', doneAt: '', created: stamp_(), nid: n.id });
  } else if (c) {
    if (c.done || c.skip) update_('collects', c.id, { state: '끝', doneAt: c.doneAt || stamp_(), nid: c.nid });
    else remove_('collects', c.id);
  }
}
/** 앱에서 답을 받는 공지 가운데 아직 답이 덜 온 것 (제출함 목록에 함께 보인다). 한 집에서 한 명이라도 답하면 온 것으로 센다 */
function askRows_() {
  var day = today_(), ans = {};
  var list = rows_('notices').filter(function (n) { return n.ack && noticeLive_(n); });
  if (list.length) rows_('reads').forEach(function (r) { if (r.answer && r.answer !== '읽음') (ans[r.nid] = ans[r.nid] || {})[r.sid] = 1; });
  return list.map(function (n) {
    var ppl = noticePeople_(n), a = ans[n.id] || {}, left = ppl.filter(function (p) { return !a[p.sid]; }).length;
    return { nid: n.id, title: n.title, due: isDay_(n.due) ? n.due : '', ack: n.ack, to: targetWord_(n.target), all: ppl.length, left: left, at: String(noticeTime_(n)).slice(0, 10) };
  }).filter(function (x) { return x.left && (x.due ? x.due >= addDays_(day, -14) : x.at >= addDays_(day, -30)); })
    .sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : 1; }).slice(0, 40);
}
function collectOut_(c) {
  var n = c.nid ? find_('notices', c.nid) : null;
  return { nid: n && n.state !== GONE_ ? c.nid : '', to: n ? targetWord_(n.target) : '', roles: n ? noticeRoles_(n).join('') : '', id: c.id, title: c.title, due: c.due, note: c.note, target: colKey_(c), share: c.share === 'O', closed: c.state === '끝', closedAt: c.doneAt, created: c.created, done: marks_(c.done), skip: marks_(c.skip) };
}
/** 아직 안 낸 사람 */
function collectLeft_(c, people) {
  var d = marks_(c.done), s = marks_(c.skip);
  return people.filter(function (p) { return d[p.sid] === undefined && s[p.sid] === undefined; });
}
/** 서류를 '미제출'로 적은 출결 (지금 학생만) */
function docRows_() { return rows_('attendance').filter(function (a) { return a.doc === '미제출' && !!student_(a.sid); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }

function tCollects_() {
  var groups = {};
  var list = rows_('collects').filter(function (c) { return c.title; }).map(collectOut_).sort(function (a, b) {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    if (a.closed) return (a.closedAt || '') < (b.closedAt || '') ? 1 : -1;
    return (a.due || '9999') !== (b.due || '9999') ? ((a.due || '9999') < (b.due || '9999') ? -1 : 1) : a.created < b.created ? 1 : -1;
  });
  list.forEach(function (c) { if (!groups[c.target]) groups[c.target] = colPeople_(find_('collects', c.id) || {}); });
  if (!groups[COLLECT_ALL_]) groups[COLLECT_ALL_] = groupPeople_(COLLECT_ALL_);
  return {
    list: list, groups: groups, subjects: subjCounts_(), asks: askRows_(),
    docs: feat_('att') ? docRows_().map(function (a) { var o = attOut_(a), st = student_(a.sid); o.sid = a.sid; o.no = st.no; o.name = st.name; return o; }) : [],
  };
}
/** { row : { id?, title, due, note, target, share } } */
function tCollectSave_(req) {
  var r = req.row || {}, id = str_(r.id, 20), title = str_(r.title, 60);
  if (!title) fail_('무엇을 받을지 적어 주세요.');
  var row = { title: title, due: isDay_(r.due) ? r.due : '', note: text_(r.note, 300), share: r.share ? 'O' : '', target: subjTarget_(r.target) ? cleanTarget_(r.target) : COLLECT_ALL_ };
  var saved = withLock_(function () {
    if (id && (find_('collects', id) || {}).nid) fail_('공지와 함께 받는 것입니다. 공지에서 고쳐 주세요.');
    if (id) { var u = update_('collects', id, row); if (!u) fail_('없는 것입니다. 새로 고쳐 주세요.'); return u; }
    row.done = ''; row.skip = ''; row.state = ''; row.doneAt = ''; row.created = stamp_();
    return insert_('collects', row);
  });
  return { row: collectOut_(saved) };
}
/** 낸 사람 표시 { id, marks : { 학번 : 'O' 냄 · '-' 해당 없음 · '' 안 냄 } } — 바뀐 것만 보낸다 (두 기기에서 함께 눌러도 서로 지우지 않게) */
function tCollectMark_(req) {
  var id = str_(req.id, 20), m = req.marks && typeof req.marks === 'object' ? req.marks : {};
  var day = mdS_(today_());
  var saved = withLock_(function () {
    var c = toObjs_('collects', readSheet_('collects')).filter(function (x) { return x.id === id; })[0];
    if (!c) fail_('없는 것입니다. 새로 고쳐 주세요.');
    var d = marks_(c.done), s = marks_(c.skip);
    Object.keys(m).slice(0, 400).forEach(function (sid) {
      if (!isSid_(sid)) return;
      if (m[sid] === 'O') { if (d[sid] === undefined) d[sid] = day; } else delete d[sid];
      if (m[sid] === '-') s[sid] = ''; else delete s[sid];
    });
    return update_('collects', id, { done: marksText_(d), skip: marksText_(s) });
  });
  return { row: collectOut_(saved) };
}
/** 끝내기(자료는 남음) · 다시 열기 { id, closed } */
function tCollectState_(req) {
  var closed = req.closed !== false;
  var row = withLock_(function () { return update_('collects', str_(req.id, 20), { state: closed ? '끝' : '', doneAt: closed ? stamp_() : '' }); });
  if (!row) fail_('없는 것입니다. 새로 고쳐 주세요.');
  return { row: collectOut_(row) };
}
function tCollectDel_(req) {
  var ok = withLock_(function () {
    var c = find_('collects', str_(req.id, 20));
    if (c && c.nid) update_('notices', c.nid, { paper: '' });   // 공지는 남고 걷기만 없어진다
    return remove_('collects', str_(req.id, 20));
  });
  if (!ok) fail_('없는 것입니다. 새로 고쳐 주세요.');
  return {};
}
/** 출결 기록의 서류 칸만 바꾸기 { id, doc } */
function tAttDoc_(req) {
  var doc = ['제출', '미제출', '필요 없음', ''].indexOf(req.doc) >= 0 ? req.doc : null;
  if (doc === null) fail_('서류 상태를 골라 주세요.');
  if (!withLock_(function () { return update_('attendance', str_(req.id, 20), { doc: doc }); })) fail_('없는 기록입니다. 새로 고쳐 주세요.');
  return {};
}
/** 안 낸 사람에게만 알림 { id 또는 docs : true, who : s 학생 · p 학부모 · sp 둘 다 } */
function tCollectRemind_(req) {
  var people, body, url, what, roles;
  if (req.docs) {
    var seen = {};
    roles = req.who === 'p' ? ['p'] : req.who === 'sp' ? ['s', 'p'] : ['s'];
    people = docRows_().map(function (a) { return student_(a.sid); }).filter(function (s) { if (seen[s.sid]) return false; seen[s.sid] = 1; return true; });
    body = '아직 내지 않은 출결 서류가 있습니다. 담임 선생님께 내 주세요.'; url = '#att'; what = '출결 서류';
  } else {
    var c = find_('collects', str_(req.id, 20));
    if (!c) fail_('없는 것입니다. 새로 고쳐 주세요.');
    roles = subjTarget_(c.target) || (req.who !== 'p' && req.who !== 'sp') ? ['s'] : req.who === 'p' ? ['p'] : ['s', 'p'];   // 수업에서 걷는 것은 학생에게만
    people = collectLeft_(c, colPeople_(c));
    var from = c.nid ? find_('notices', c.nid) : null;
    if (from) roles = noticeRoles_(from).filter(function (r) { return req.who === 'sp' || !req.who || r === req.who; });
    if (from && !roles.length) roles = noticeRoles_(from);
    body = '아직 내지 않은 것이 있습니다 : ' + c.title + (c.due ? ' (' + mdS_(c.due) + '까지)' : ''); url = from ? '#n/' + from.id : '#home'; what = c.title;
  }
  if (!people.length) fail_('모두 냈습니다. 알릴 사람이 없습니다.');
  return pushPairs_(pairs_(people, roles), body, url, '안 낸 사람 · ' + what.slice(0, 40));
}
/** 홈의 [오늘의 업무]에 : 걷는 중인 것과 남은 사람 수 */
function collectSum_() {
  var by = {}, seen = {};
  var list = rows_('collects').filter(function (c) { return c.title && c.state !== '끝'; }).map(function (c) {
    var k = colKey_(c);
    if (!by[k]) by[k] = colPeople_(c);
    return { id: c.id, title: c.title, due: c.due, left: collectLeft_(c, by[k]).length };
  }).filter(function (c) { return c.left; }).concat(askRows_().map(function (a) { return { id: '', nid: a.nid, title: a.title, due: a.due, left: a.left }; })).sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : 1; });
  if (feat_('att')) docRows_().forEach(function (a) { seen[a.sid] = 1; });
  return { n: list.length, first: list[0] || null, docs: Object.keys(seen).length };
}
/**
 * 고른 사람들에게만 알림 (pairs : pairs_ 가 만든 것) → summary_ + { people : 받을 사람 수, noDevice : [알림 기기가 없는 사람] }
 */
function pushPairs_(pairs, body, url, toText, title) {
  title = title || appName_();
  var res = pushTo_(pairMatch_(pairs), title, body, url);
  logSend_(title, body, toText + ' (' + pairs.length + '명)', res);
  var dc = devCount_(), out = summary_(res);
  out.people = pairs.length;
  out.noDevice = pairs.filter(function (x) { return !dc[x.p.k ? 'k' : x.r][x.p.sid]; }).map(function (x) { return label_(x.p) + (x.r === 'p' ? ' 학부모' : ''); });
  return out;
}
/** 사람들 × 받는 쪽 → [{ p : { sid, no, name, k }, r : s · p }]. 수업만 듣는 학생에게는 학부모가 없다 */
function pairs_(people, roles) {
  var out = [];
  people.forEach(function (p) { roles.forEach(function (r) { if (!(p.k && r === 'p')) out.push({ p: p, r: r }); }); });
  return out;
}
/** 그 사람들의 기기인지 (수업만 듣는 학생은 'k' 기기) */
function pairMatch_(pairs) {
  var want = {};
  pairs.forEach(function (x) { want[(x.p.k ? 'k' : x.r) + '|' + x.p.sid] = 1; });
  return function (d) { return d.r !== 't' && !!want[d.r + '|' + d.u]; };
}

/** 그 사람이 아직 안 낸 것 [{ title, due, note }]. all : 학생 화면에 안 보이게 둔 것도 (선생님의 모아 보기) */
function handOf_(who, all) {
  var out = [];
  if (feat_('collect')) rows_('collects').forEach(function (c) {
    if (c.state === '끝' || !c.title || (!all && c.share !== 'O')) return;
    if (c.nid) {
      var n = find_('notices', c.nid);
      if (!n || !noticeLive_(n) || (all ? !noticePeople_(n).some(function (p) { return p.sid === who.sid; }) : !targetOk_(n, who))) return;
      if (marks_(c.done)[who.sid] === undefined && marks_(c.skip)[who.sid] === undefined) out.push({ id: c.id, nid: n.id, title: c.title, due: c.due, note: '' });
      return;
    }
    var subs = subjTarget_(c.target);
    if (subs ? !hears_(who, subs) : who.r === 'k') return;
    if (marks_(c.done)[who.sid] !== undefined || marks_(c.skip)[who.sid] !== undefined) return;
    out.push({ id: c.id, title: c.title, due: c.due, note: c.note });
  });
  if (who.r !== 'k' && feat_('att')) rows_('attendance').forEach(function (a) {
    if (a.sid === who.sid && a.doc === '미제출') out.push({ id: '', title: '출결 서류 · ' + mdS_(a.date) + ' ' + a.type, due: '', note: '', doc: true });
  });
  return out.sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : 1; }).slice(0, 20);
}