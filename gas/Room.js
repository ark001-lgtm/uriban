/**
 * Room.js — 학생 · 학부모가 쓰는 기능 (선생님도 일부 같이 씀)
 *  누가 무엇을 보나 : 공지는 대상(전체 · 학생 · 학부모)에 맞는 것만, 출결 · 연락은 자기(자기 아이) 것만,
 *  건의함은 자기가 쓴 글과 선생님 답만, 자유게시판은 학생끼리 실명, 자리는 학생은 반 전체 · 학부모는 자기 아이 자리만.
 */
function userActions_() {
  return {
    me: function (req, who) { return { me: meOf_(who) }; }, past: pastInfo_,
    home: home_, notices: notices_, notice: notice_, answer: answer_, file: file_, calendar: calendar_,
    attendance: myAttendance_, contact: contact_, contacts: myContacts_,
    board: board_, post: post_, write: write_, comment: comment_, delMine: delMine_,
    seats: seats_, subscribe: subscribe_, unsubscribe: unsubscribe_, pushTest: pushTest_, password: password_, subject: subject_,
    chat: chat_, chatSend: chatSend_, attReqs: attReqs_, attReqSend: attReqSend_, attReqCancel: attReqCancel_,
    counsel: counsel_, counselBook: counselBook_, counselCancel: counselCancel_, counselWait: counselWait_, calSave: calSave_, calDel: calDel_,
  };
}
function whoWord_(r) { return r === 'p' ? '학부모' : '학생'; }

/* ───────── 공지 ───────── */

function noticeLive_(n) { return n.state === SHOW_ && (!n.publishAt || parseStamp_(n.publishAt) <= now_()); }
/* 과목별 공지 (12-22 선생님 요청) : 대상 칸에 '수업:물리학,통합과학'. 우리 반이든 아니든 그 과목을 듣는 학생에게만 (학부모는 아님) */
var SUBJ_TGT_ = '수업:';
/** 과목 목록 (과목별 공지가 아니면 null. 과목이 비었으면 [] : 아무도 못 본다) */
function subjTarget_(t) { t = String(t || ''); return t.indexOf(SUBJ_TGT_) === 0 ? splitSubj_(t.slice(SUBJ_TGT_.length)) : null; }
/* 고른 사람에게만 (12-22 선생님 요청) : 대상 칸에 '고름 학생:20301,20302' · '고름 학부모:…' · '고름 학생·학부모:…'. 다른 사람에게는 누구에게 보냈는지도 보이지 않는다 */
var PICK_WORD_ = { s: '학생', p: '학부모', sp: '학생·학부모' };
/** { who : s · p · sp, sids : [학번] } (고른 사람 공지가 아니면 null) */
function pickTarget_(t) {
  t = String(t || '');
  if (t.indexOf('고름') !== 0) return null;
  var m = /^고름 (학생·학부모|학생|학부모):(.*)$/.exec(t);
  if (!m) return { who: 's', sids: [] };   // 알아볼 수 없으면 아무에게도 보이지 않게
  return { who: m[1] === '학생' ? 's' : m[1] === '학부모' ? 'p' : 'sp', sids: m[2].split(/\s*,\s*/).filter(String) };
}
function targetWord_(t) {
  var s = subjTarget_(t), k = pickTarget_(t);
  return k ? '고른 ' + PICK_WORD_[k.who].replace('·', ' · ') + ' ' + k.sids.length + '명' : s ? s.join(' · ') + ' 수업' : t || '전체';
}
/** 골라서 보낼 수 있는 학생 : 우리 반 명단, 없으면 수업을 듣는 학생(교과 앱 계정, k). 전출 · 자퇴한 학생은 null (2026-12-24 : 우리 반만 고를 수 있던 것) */
function anyOne_(sid) {
  var st = student_(sid), u = null;
  if (st) return { sid: st.sid, no: st.no, name: st.name, k: false };
  if (person_(sid) || !schoolOn_()) return null;
  try { u = schoolUser_(sid); } catch (e) { console.error('수업 학생 찾기', e); }
  return u ? { sid: u.sid, no: 0, name: u.name, k: true } : null;
}
/** 학번 목록 → 고를 수 있는 학생만 (겹치면 한 번). 우리 반 번호 차례, 그다음 학번 차례 */
function anyPeople_(sids) {
  var seen = {}, out = [];
  (Array.isArray(sids) ? sids : []).slice(0, 500).forEach(function (x) {
    x = str_(x, 20);
    var p = seen[x] ? null : anyOne_(x);
    seen[x] = 1;
    if (p) out.push(p);
  });
  return out.sort(function (a, b) { return a.k !== b.k ? (a.k ? 1 : -1) : a.k ? (a.sid < b.sid ? -1 : 1) : a.no - b.no; });
}
/** 선생님이 보낸 공지 대상 { target, pick : { who, sids } } → 시트에 적을 말 */
function noticeTarget_(n) {
  if (n.pick) {
    var sids = anyPeople_(n.pick.sids).filter(function (p) { return !(p.k && n.pick.who === 'p'); }).map(function (p) { return p.sid; });   // 수업 학생은 학부모 연결이 없다
    if (!sids.length) fail_('공지를 받을 학생을 골라 주세요.');
    return '고름 ' + (PICK_WORD_[n.pick.who] || PICK_WORD_.s) + ':' + sids.join(',');
  }
  if (subjTarget_(n.target)) return cleanTarget_(n.target);
  return ['전체', '학생', '학부모'].indexOf(n.target) >= 0 ? n.target : '전체';
}
/** 있는 과목만 남긴 대상 (하나도 없으면 멈춘다) */
function cleanTarget_(t) {
  var known = subjNames_(), subs = (subjTarget_(t) || []).filter(function (s) { return known.indexOf(s) >= 0; });
  if (!subs.length) fail_('과목을 하나 이상 골라 주세요.');
  return SUBJ_TGT_ + subs.join(',');
}
function subjNames_() {
  if (!schoolOn_()) return [];
  try { return schoolSubjects_(schoolUsers_()); } catch (e) { console.error('과목 이름', e); return []; }
}
/** 고를 수 있는 과목과 듣는 학생 수 [{ name, n }] (공지 · 알림 · 걷을 것의 받는 사람) */
function subjCounts_() {
  if (!schoolOn_() || !feat_('subj')) return [];
  var m = subjMap_(), n = {}, names = schoolSubjects_([]);
  Object.keys(m).forEach(function (sid) { m[sid].forEach(function (s) { if (names.indexOf(s) < 0) names.push(s); n[s] = (n[s] || 0) + 1; }); });
  return names.map(function (s) { return { name: s, n: n[s] || 0 }; });
}
/** 학번마다 듣는 과목 { 학번 : [과목] } (10분 기억. 계정을 고치면 바로 지운다) */
function subjMap_() {
  if (MEMO_.subjMap) return MEMO_.subjMap;
  var c = CacheService.getScriptCache(), ck = 'school-subj' + yr_(), hit = c.get(ck), m = {};
  if (hit) return (MEMO_.subjMap = JSON.parse(hit));
  if (!schoolOn_()) return {};
  try { schoolUsers_().forEach(function (u) { if (!u.left && mineAcct_(u)) m[u.sid] = splitSubj_(u.subjects); }); } catch (e) { console.error('수강 과목', e); return {}; }
  try { if (!MEMO_.past) c.put(ck, JSON.stringify(m), 600); } catch (e) { /* 크면 기억하지 않는다 */ }
  return (MEMO_.subjMap = m);
}
/** 그 과목을 듣는 사람인지 */
function hears_(who, subs) {
  if (who.r !== 's' && who.r !== 'k') return false;
  if (who.sid === DEMO_SID_) return true;
  var mine = who.r === 'k' && who.ku ? splitSubj_(who.ku.subjects) : subjMap_()[who.sid] || [];
  return subs.some(function (s) { return mine.indexOf(s) >= 0; });
}
/** 그 과목을 듣는 학생 [{ sid, no, name, k }] : 우리 반 먼저 (번호 차례), 그다음 학번 차례 */
function subjPeople_(subs) {
  if (!schoolOn_()) return [];
  var out = [];
  schoolUsers_().forEach(function (u) {
    if (u.left || !splitSubj_(u.subjects).some(function (s) { return subs.indexOf(s) >= 0; })) return;
    var st = person_(u.sid);
    if (st && (st.state || !mineAcct_(u))) return;
    out.push(st ? { sid: st.sid, no: st.no, name: st.name, k: false } : { sid: u.sid, no: 0, name: u.name, k: true });
  });
  return out.sort(function (a, b) { return a.k !== b.k ? (a.k ? 1 : -1) : a.k ? (a.sid < b.sid ? -1 : 1) : a.no - b.no; });
}
/** 그 공지를 받는 학생들 */
function noticePeople_(n) {
  var subs = subjTarget_(n.target), pick = pickTarget_(n.target);
  if (pick) return anyPeople_(pick.sids);
  return subs ? subjPeople_(subs) : roster_().map(function (s) { return { sid: s.sid, no: s.no, name: s.name, k: false }; });
}
/** 그 공지를 받는 쪽 : 학생(s) · 학부모(p) */
function noticeRoles_(n) {
  var pick = pickTarget_(n.target);
  if (pick) return pick.who.split('');
  return subjTarget_(n.target) || n.target === '학생' ? ['s'] : n.target === '학부모' ? ['p'] : ['s', 'p'];
}

function targetOk_(n, who) {
  var r = who.r;
  if (r === 't') return true;
  var t = n.target || '전체', subs = subjTarget_(t), pick = pickTarget_(t);
  if (pick) return pick.who.indexOf(r === 'k' ? 's' : r) >= 0 && pick.sids.indexOf(who.sid) >= 0;   // 학번 + 이름으로 들어온 학부모('q')에게는 보이지 않는다
  if (subs) return hears_(who, subs);
  if (r === 'k') return false;   // 수업만 듣는 학생은 과목별 공지만
  if (t === '학생') return r === 's';
  if (t === '학부모') return r === 'p' || r === 'q';
  return true;
}
function noticeTime_(n) { return n.publishAt || n.created || ''; }
function byTimeDesc_(a, b) { return noticeTime_(a) < noticeTime_(b) ? 1 : noticeTime_(a) > noticeTime_(b) ? -1 : 0; }
function visible_(who) {
  return rows_('notices').filter(function (n) { return noticeLive_(n) && targetOk_(n, who); }).sort(byTimeDesc_);
}
function fileList_(n) { return files_(n).map(function (f) { return { id: f.id, name: f.name, size: f.size, type: f.type }; }); }
function files_(n) { try { var f = JSON.parse(n.files || '[]'); return Array.isArray(f) ? f : []; } catch (e) { return []; } }
/** 내가 읽은 · 답한 것 { 공지 ID: 줄 } */
function myReads_(who) {
  var out = {};
  if (who.r === 't' || who.r === 'q') return out;
  var w = whoWord_(who.r);
  rows_('reads').forEach(function (r) { if (r.sid === who.sid && r.who === w) out[r.nid] = r; });
  return out;
}
function brief_(n, read, who) {
  var c = n.paper === 'O' && who && who.sid && who.r !== 'q' ? paperOf_(n.id) : null;   // 냈는지는 본인 · 연결된 학부모에게만
  return {
    due: isDay_(n.due) ? n.due : '', paper: n.paper === 'O', handed: !!c && (marks_(c.done)[who.sid] !== undefined || marks_(c.skip)[who.sid] !== undefined),
    id: n.id, kind: n.kind || '공지', title: n.title, at: noticeTime_(n), target: pickTarget_(n.target) ? '고름' : n.target || '전체', to: pickTarget_(n.target) ? '' : targetWord_(n.target),   // 고른 사람의 학번 · 몇 명인지는 선생님 기능에서만
    ack: n.ack || '',
    important: n.important === 'O', files: files_(n).length, read: !!read, answer: read && read.answer !== '읽음' ? read.answer : '',
  };
}
function notices_(req, who) {
  var reads = myReads_(who);
  // 최근 30개는 내용까지 : 앱이 공지를 열 때 기다리지 않게 (열면 '읽음'은 따로 남긴다)
  return { list: visible_(who).slice(0, 150).map(function (n, i) {
    var b = brief_(n, reads[n.id], who);
    if (i < 30) { b.body = n.body; b.fileList = fileList_(n); }
    return b;
  }) };
}
function canSee_(n, who) { return n && n.state !== GONE_ && (who.r === 't' || (noticeLive_(n) && targetOk_(n, who))); }

/** 공지 하나 (학생 · 학부모가 열면 읽음으로 적는다) */
function notice_(req, who) {
  var n = find_('notices', str_(req.id, 20));
  if (!canSee_(n, who)) fail_('없거나 내려간 공지입니다.');
  var mine = myReads_(who)[n.id];
  if (!mine && who.r !== 't' && who.r !== 'q' && !who.ro) {   // 이름으로 들어온 학부모는 읽음을 남기지 않는다 (진짜 학부모의 읽음과 섞이지 않게)
    try {
      mine = withLock_(function () {
        var rs = readSheet_('reads');
        var again = toObjs_('reads', rs).filter(function (r) { return r.nid === n.id && r.sid === who.sid && r.who === whoWord_(who.r); })[0];
        return again || insertRows_('reads', rs, [{ nid: n.id, sid: who.sid, name: who.name, who: whoWord_(who.r), answer: '읽음', at: stamp_() }])[0];
      });
    } catch (e) {   // 알림을 받고 모두 한꺼번에 열 때 : 차례가 안 와도 글은 보여 준다 ('읽음'은 다음에 열 때)
      if (!e || !e.more || !e.more.busy) throw e;
    }
  }
  var out = brief_(n, mine, who);
  out.body = n.body;
  out.fileList = fileList_(n);
  return { notice: out };
}

/** 확인 · 동의 답 */
function answer_(req, who) {
  if (who.r === 't') fail_('학생 · 학부모만 답합니다.');
  var n = find_('notices', str_(req.id, 20));
  if (!canSee_(n, who)) fail_('없거나 내려간 공지입니다.');
  var ok = n.ack === '확인' ? ['확인'] : n.ack === '동의' ? ['동의', '동의 안 함'] : [];
  var a = str_(req.answer, 10);
  if (ok.indexOf(a) < 0) fail_('답을 골라 주세요.');
  withLock_(function () {
    var w = whoWord_(who.r);
    var rs = readSheet_('reads'), row = toObjs_('reads', rs).filter(function (r) { return r.nid === n.id && r.sid === who.sid && r.who === w; })[0], p = {};
    if (row) { p[row.id] = { answer: a, at: stamp_(), name: who.name }; patchRows_('reads', rs, p); }
    else insertRows_('reads', rs, [{ nid: n.id, sid: who.sid, name: who.name, who: w, answer: a, at: stamp_() }]);
  });
  return { answer: a };
}

/** 첨부 파일 내려받기 (공지를 볼 수 있는 사람만. 파일은 공개 링크 없이 서버가 읽어서 준다) */
function file_(req, who) {
  var n = find_('notices', str_(req.nid, 20));
  if (!canSee_(n, who)) fail_('없거나 내려간 공지입니다.');
  var f = files_(n).filter(function (x) { return x.id === str_(req.fid, 80); })[0];
  if (!f) fail_('첨부 파일이 없습니다.');
  var blob = DriveApp.getFileById(f.id).getBlob();
  return { name: f.name, type: blob.getContentType() || f.type || 'application/octet-stream', data: Utilities.base64Encode(blob.getBytes()) };
}

/* ───────── 일정 · 급식 ───────── */

function calendar_(req, who) {
  var from = isDay_(req.from) ? req.from : today_();
  var to = isDay_(req.to) ? req.to : addDays_(from, 30);
  if (to < from) to = from;
  var own = who.r === 't' && req.own === true;   // 교무수첩 [일정] : 학교 일정 없이 내 것만, 1년 앞까지 (먼 날짜에 넣은 것도 보이게)
  var far = addDays_(from, own ? 400 : 62);
  if (far < to) to = far;
  var classOn = feat_('classcal');
  var events = rows_('events').filter(function (e) {
    if (!isDay_(e.date) || e.done === 'O') return false;   // 완료한 일정은 달력에서 빠진다 (교무수첩 [완료]에 남음)
    if (e.target === '선생님' && who.r !== 't') return false;
    if (who.r !== 't' && !classOn) return false;   // 학급 달력을 숨기면 학생 · 학부모에게 학급 일정이 안 보인다
    var end = isDay_(e.end) && e.end > e.date ? e.end : e.date;
    return end >= from && e.date <= to;
  }).map(function (e) {
    var o = { id: e.id, date: e.date, end: isDay_(e.end) && e.end > e.date ? e.end : '', time: e.time || '', title: e.title, body: e.body, kind: e.target === '선생님' ? '선생님만' : '학급' };
    var by = e.by && e.by !== '선생님' ? student_(e.by) : null;
    if (by) o.by = label_(by);
    if (who.r === 's' && e.by === who.sid) o.mine = true;
    return o;
  });
  if (who.r === 't' && feat_('counsel')) events = events.concat(counselEvents_(from, to));
  if ((who.r === 's' || who.r === 'p') && !req.home && feat_('counsel')) events = events.concat(myCounselEvents_(who, from, to));   // 홈에는 [상담 예약] 칸이 따로 있다
  var out = { from: from, to: to };
  if (!own) try {
    neisEvents_(from, to).forEach(function (e) { 
      var o = { date: e.date, title: e.title, body: e.body, kind: '학교', off: e.off };
      if (who.r === 't') { o.nk = e.nk; if (e.fixed) o.fixed = true; }
      events.push(o);
    });
  } catch (e) { out.neisError = String(e.message || e); }
  events.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kind !== b.kind && (a.kind === '학교' || b.kind === '학교')) return a.kind === '학교' ? -1 : 1;
    if (a.kind === '학교') return 0;
    return (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0;
  });
  out.events = events;
  var seen = {}, ord = orders_();   // 선생님이 끌어서 정한 하루 안의 차례. 학생 · 학부모에게는 보이는 일정의 것만
  events.forEach(function (e) { if (e.id) seen['e:' + e.id] = 1; });
  out.ord = {};
  Object.keys(ord).forEach(function (d) {
    if (!isDay_(d) || d < from || d > to) return;
    var ids = who.r === 't' ? ord[d] : ord[d].filter(function (k) { return seen[k]; });
    if (ids.length) out.ord[d] = ids;
  });
  if (req.meal && on_(settings_()['급식 보이기']) && feat_('meal')) {
    try { out.meals = neisMeals_(from, addDays_(from, 13) < to ? addDays_(from, 13) : to); } catch (e) { out.mealError = String(e.message || e); }
  }
  return out;
}

/* ───────── 첫 화면 ───────── */

function home_(req, who) {
  var day = today_();
  var reads = myReads_(who);
  var list = visible_(who);
  var out = { me: meOf_(who), today: day };
  out.notices = list.slice(0, 5).map(function (n) { return brief_(n, reads[n.id], who); });
  out.unread = who.r === 't' || who.r === 'q' ? 0 : list.filter(function (n) { return !reads[n.id]; }).length;
  var cal = calendar_({ from: day, to: addDays_(day, 30), meal: true, home: true }, who);   // 다가오는 일정 : 한 달 (12-22 선생님 요청)
  out.week = cal.events;
  if (who.r === 't') out.ord = cal.ord;
  out.meal = cal.meals ? cal.meals[day] || [] : null;
  if (cal.mealError) out.mealError = cal.mealError;
  // 오늘 급식이 없으면 (주말 · 방학) 다음에 급식이 있는 날
  if (cal.meals && !out.meal.length) {
    var next = Object.keys(cal.meals).sort().filter(function (d) { return d > day && cal.meals[d].length; })[0];
    if (next) out.mealNext = { date: next, list: cal.meals[next] };
  }
  if ((who.r === 's' || who.r === 'p') && counselOn_()) {
    var slots = rows_('counsel').filter(slotComing_).sort(slotSort_), free = slots.filter(function (c) { return !c.sid; });
    out.counsel = slots.filter(function (c) { return mineRow_(c, who); }).map(function (c) { return counselMine_(c, who); })[0] || null;
    out.counselFree = free.filter(function (c) { return !slotOpenAt_(c); }).length;
    out.counselSoon = out.counselFree ? '' : free.map(slotOpenAt_).sort()[0] || '';   // 모두 아직 받기 전이면 받기 시작하는 때
    out.counselAll = slots.length;
  }
  if ((who.r === 's' || who.r === 'p') && attReqOn_()) {
    out.attWait = rows_('attreq').filter(function (a) { return a.sid === who.sid && (a.state || '신청') === '신청'; }).length;
  }
  if (who.r === 's' || who.r === 'p') out.hand = handOf_(who, false);   // 낼 것
  if (who.r === 's' || who.r === 'p') out.seat = mySeat_(who);
  if ((who.r === 's' || who.r === 'p') && feat_('att')) {
    out.att = rows_('attendance').filter(function (a) { return a.sid === who.sid; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })
      .slice(0, 3).map(attOut_);
  }
  return out;
}

/* ───────── 출결 · 연락 ───────── */

function attOut_(a) { var o = { id: a.id, date: a.date, type: a.type, reason: a.reason, period: a.period, doc: a.doc }; if (attWaits_(a)) o.wait = true; return o; }   // wait : 알림으로 적혔고 선생님 확인 전
function myAttendance_(req, who) {
  if (who.r === 't') fail_('선생님은 [출결] 메뉴를 쓰세요.');
  return { list: rows_('attendance').filter(function (a) { return a.sid === who.sid; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(attOut_) };
}

var CONTACT_KINDS_ = ['결석', '지각', '조퇴', '결과', '기타'];
function contact_(req, who) {
  if (who.r === 't') fail_('학생 · 학부모만 보냅니다.');
  if (!on_(settings_()['연락 받기'])) fail_('지금은 앱으로 연락을 받지 않습니다. 선생님께 직접 연락해 주세요.');
  var kind = CONTACT_KINDS_.indexOf(req.kind) >= 0 ? req.kind : '기타';
  var date = isDay_(req.date) ? req.date : today_();
  var text = text_(req.text, 500);
  if (!text) fail_('내용을 적어 주세요.');
  var w = whoWord_(who.r);
  var row = withLock_(function () {
    return insert_('contacts', { at: stamp_(), sid: who.sid, name: who.name, who: w, kind: kind, date: date, text: text, done: '', reply: '' });
  });
  pushTeacher_('연락 · ' + label_(who.st) + (who.r === 'p' ? ' 학부모' : ''), kind + ' ' + date.slice(5).replace('-', '/') + ' : ' + text, '#contacts');
  return { contact: contactOut_(row) };
}
function contactOut_(c) { return { id: c.id, at: c.at, who: c.who, kind: c.kind, date: c.date, text: c.text, done: c.done === 'O', reply: c.reply }; }
function myContacts_(req, who) {
  if (who.r === 't') fail_('선생님은 [연락] 메뉴를 쓰세요.');
  var w = whoWord_(who.r);
  return { list: rows_('contacts').filter(function (c) { return c.sid === who.sid && c.who === w; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 50).map(contactOut_) };
}

/* ───────── 게시판 (학생만) ───────── */

var BOARDS_ = ['건의함', '자유게시판'];
function boardOn_(board) { return BOARDS_.indexOf(board) >= 0 && on_(settings_()[board]); }
function postOut_(p, comments) {
  var o = { id: p.id, board: p.board, title: p.title, name: p.name, sid: p.sid, at: p.created, state: p.state, answer: p.answer, answerAt: p.answerAt };
  if (comments) o.comments = comments.length;
  return o;
}
function board_(req, who) {
  if (who.r !== 's') fail_('게시판은 학생만 씁니다.');
  var board = str_(req.board, 10);
  if (!boardOn_(board)) fail_('지금은 쓰지 않는 게시판입니다.');
  var cm = rows_('comments');
  var list = rows_('posts').filter(function (p) {
    if (p.board !== board) return false;
    if (board === '건의함') return p.sid === who.sid && p.state !== GONE_;
    return p.state === SHOW_;
  }).sort(function (a, b) { return a.created < b.created ? 1 : -1; }).slice(0, 100).map(function (p) {
    var o = postOut_(p, cm.filter(function (c) { return c.pid === p.id && c.state === SHOW_; }));
    o.mine = p.sid === who.sid;
    o.body = undefined;
    return o;
  });
  return { list: list };
}
function post_(req, who) {
  var p = find_('posts', str_(req.id, 20));
  var ok = p && (who.r === 't' || (who.r === 's' && boardOn_(p.board) &&
    (p.board === '건의함' ? p.sid === who.sid && p.state !== GONE_ : p.state === SHOW_ || (p.sid === who.sid && p.state !== GONE_))));
  if (!ok) fail_('없거나 지운 글입니다.');
  var o = postOut_(p);
  o.body = p.body;
  o.mine = p.sid === who.sid;
  o.comments = rows_('comments').filter(function (c) { return c.pid === p.id && (who.r === 't' ? c.state !== GONE_ : c.state === SHOW_); })
    .sort(function (a, b) { return a.created < b.created ? -1 : 1; })
    .map(function (c) { return { id: c.id, name: c.name, body: c.body, at: c.created, state: c.state, mine: c.sid === who.sid }; });
  return { post: o };
}
function write_(req, who) {
  if (who.r !== 's') fail_('게시판은 학생만 씁니다.');
  var board = str_(req.board, 10);
  if (!boardOn_(board)) fail_('지금은 쓰지 않는 게시판입니다.');
  var title = str_(req.title, 80), body = text_(req.body, 3000);
  if (!title || !body) fail_('제목과 내용을 적어 주세요.');
  var p = withLock_(function () {
    return insert_('posts', { board: board, title: title, body: body, sid: who.sid, name: who.name, state: SHOW_, answer: '', answerAt: '', created: stamp_() });
  });
  if (board === '건의함') pushTeacher_('건의함 · ' + label_(who.st), title, '#board');
  return { post: postOut_(p) };
}
function comment_(req, who) {
  if (who.r !== 's') fail_('댓글은 학생만 씁니다.');
  var p = find_('posts', str_(req.pid, 20));
  if (!p || p.board !== '자유게시판' || p.state !== SHOW_ || !boardOn_(p.board)) fail_('댓글을 달 수 없는 글입니다.');
  var body = text_(req.body, 500);
  if (!body) fail_('댓글을 적어 주세요.');
  withLock_(function () { insert_('comments', { pid: p.id, sid: who.sid, name: who.name, body: body, state: SHOW_, created: stamp_() }); });
  return post_({ id: p.id }, who);
}
/** 내가 쓴 글 · 댓글 지우기 (지움 표시만, 시트에는 남는다) */
function delMine_(req, who) {
  var key = req.kind === 'comment' ? 'comments' : 'posts';
  var row = find_(key, str_(req.id, 20));
  if (!row || row.sid !== who.sid || who.r !== 's') fail_('내가 쓴 것만 지울 수 있습니다.');
  withLock_(function () { update_(key, row.id, { state: GONE_ }); });
  return {};
}

/* ───────── 자리 ───────── */

/** 시트 '자리' 탭 → { grid: [[{no, name} | 'X' | null]], rows, cols } (없으면 null) */
function seatGrid_() {
  if (MEMO_.seats !== undefined) return MEMO_.seats;
  if (MEMO_.past) return (MEMO_.seats = null);
  var cache = CacheService.getScriptCache();
  var hit = cache.get('seats');
  if (hit) return (MEMO_.seats = JSON.parse(hit));
  var sh = book_().getSheetByName(SEAT_TAB_);
  var out = null;
  if (sh && sh.getLastRow() > 0) {
    var v = sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn(), 1)).getValues();
    var grid = v.map(function (row) {
      return row.map(function (c) {
        var x = seatCell_(cell_(c));
        if (x && x !== 'X' && !x.name && x.no) { var st = studentByNo_(x.no); x.name = st ? st.name : ''; }
        return x;
      });
    });
    while (grid.length && grid[grid.length - 1].every(function (c) { return c === null; })) grid.pop();
    var cols = 0;
    grid.forEach(function (row) { row.forEach(function (c, i) { if (c !== null) cols = Math.max(cols, i + 1); }); });
    if (grid.length && cols) out = { grid: grid.map(function (row) { return row.slice(0, cols); }), rows: grid.length, cols: cols };
  }
  if (bookSame_()) cache.put('seats', JSON.stringify(out), CACHE_SEC_);
  return (MEMO_.seats = out);
}
function mySeat_(who) {
  var g = seatGrid_();
  if (!g || who.r === 't') return null;
  for (var r = 0; r < g.rows; r++) for (var c = 0; c < g.cols; c++) {
    var x = g.grid[r][c];
    if (x && x !== 'X' && x.no === who.no) return { row: r + 1, col: c + 1 };
  }
  return null;
}
function seats_(req, who) {
  var g = seatGrid_();
  if (!g) return { seats: null };
  var mine = mySeat_(who);
  var last = rows_('seatlog').map(function (s) { return s.at; }).sort().pop() || '';
  var grid = g.grid;
  if (who.r === 'p') {   // 학부모 : 자기 아이 자리만 (다른 학생 이름은 보이지 않게)
    grid = grid.map(function (row, r) {
      return row.map(function (x, c) { return x === 'X' ? 'X' : mine && mine.row === r + 1 && mine.col === c + 1 ? x : x ? {} : null; });
    });
  }
  return { seats: { grid: grid, rows: g.rows, cols: g.cols, pair: parseInt(settings_()['자리 짝'], 10) || 2, mine: mine, at: last } };
}
