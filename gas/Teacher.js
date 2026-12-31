/**
 * Teacher.js — 선생님만 쓰는 기능 (로그인 표가 선생님 것이고 OTP 를 등록했을 때만)
 */
function teacherActions_() {
  return {
    't.otpBegin': otpBegin_, 't.otpConfirm': otpConfirm_, 't.password': tpassword_, 't.logoutAll': tlogoutAll_,
    't.home': tHome_, 't.notices': function () { var o = tNotices_(); o.subjects = subjCounts_(); return o; }, 't.noticeSave': tNoticeSave_, 't.noticeState': tNoticeState_,
    't.noticeStatus': tNoticeStatus_, 't.remind': tRemind_, 't.upload': tUpload_,
    't.send': tSend_, 't.devices': tDevices_, 't.sends': tSends_,
    't.list': tList_, 't.save': tSave_, 't.del': tDel_, 't.order': tOrder_,
    't.contacts': tContacts_, 't.contactReply': tContactReply_,
    't.board': tBoard_, 't.postAnswer': tPostAnswer_, 't.postState': tPostState_, 't.commentState': tCommentState_,
    't.seatsShuffle': tSeatsShuffle_, 't.seatsApply': tSeatsApply_,
    't.students': tStudents_, 't.studentSave': tStudentSave_, 't.studentState': tStudentState_, 't.studentDel': tStudentDel_, 't.acadFeats': tAcadFeats_, 't.studentsPaste': tStudentsPaste_, 't.tokens': tTokens_, 't.tels': tTels_, 't.telSave': tTelSave_, 't.resetPw': tResetPw_, 't.newParent': tNewParent_,
    't.settings': tSettings_, 't.settingsSave': tSettingsSave_, 't.refresh': tRefresh_,
    't.viewAs': tViewAs_, 't.try': tTry_, 't.school': tSchool_, 't.schoolAll': tSchoolAll_, 't.done': tDone_, 't.doneList': tDoneList_, 't.neisFix': tNeisFix_,
    't.inbox': tInbox_, 't.inboxSet': tInboxSet_, 't.inboxPull': inboxPull_,
    't.accounts': tAccounts_, 't.accountsSave': tAccountsSave_, 't.accountsReset': tAccountsReset_, 't.accountReset': tAccountReset_, 't.accountsDel': tAccountsDel_,
    't.rooms': tRooms_, 't.chat': tChat_, 't.chatSend': tChatSend_, 't.attReqs': tAttReqs_, 't.attReqDo': tAttReqDo_,
    't.counsel': tCounsel_, 't.counselOpen': tCounselOpen_, 't.counselDel': tCounselDel_, 't.counselMemo': tCounselMemo_, 't.counselStart': tCounselStart_, 't.counselUnwait': tCounselUnwait_, 't.calEditor': tCalEditor_,
    't.crecs': tCrecs_, 't.crecSave': tCrecSave_, 't.crecDel': tCrecDel_, 't.one': tOne_,
    't.collects': tCollects_, 't.collectSave': tCollectSave_, 't.collectMark': tCollectMark_, 't.collectState': tCollectState_, 't.collectDel': tCollectDel_, 't.collectRemind': tCollectRemind_, 't.attDoc': tAttDoc_,
    't.praises': tPraises_, 't.praiseDo': tPraiseDo_, 't.praiseDel': tPraiseDel_,
    't.year': tYear_, 't.termStart': tTermStart_, 't.yearStart': tYearStart_, 't.yearBack': tYearBack_, 't.pastDel': tPastDel_, 't.purgeAdd': tPurgeAdd_,
  };
}

/* ───────── 첫 화면 ───────── */

function devCount_() {
  var c = { s: {}, p: {}, q: {}, k: {}, t: 0 };   // q : 학번 + 이름으로 들어온 학부모, k : 수업만 듣는 학생
  if (!MEMO_.past) devices_().forEach(function (d) { if (d.r === 't') c.t++; else if (c[d.r]) c[d.r][d.u] = (c[d.r][d.u] || 0) + 1; });
  if (MEMO_.tryOn) trySids_().forEach(function (sid) { c.s[sid] = c.s[sid] || 1; c.p[sid] = c.p[sid] || 1; });   // 연습 : 알림을 켠 것으로 친다
  return c;
}
function tHome_(req, who) {
  var day = today_();
  var dc = devCount_();
  var roster = roster_();
  var out = home_(req, who);
  out.contactsNew = rows_('contacts').filter(function (c) { return c.done !== 'O'; }).length;
  out.postsNew = rows_('posts').filter(function (p) { return p.board === '건의함' && p.state === SHOW_ && !p.answer; }).length;
  out.chatNew = tRooms_().unread;
  out.attNew = rows_('attreq').filter(function (a) { return (a.state || '신청') === '신청'; }).length;
  out.counselNext = rows_('counsel').filter(function (c) { return c.sid && isDay_(c.date) && c.date >= day; })
    .sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }).slice(0, 5).map(counselT_);
  out.counselWait = feat_('counsel') ? waiting_().length : 0;
  out.todos = rows_('todos').filter(function (t) { return t.done !== 'O' && t.due && t.due <= day; })
    .sort(function (a, b) { return a.due < b.due ? -1 : 1; }).slice(0, 10).map(todoOut_);
  var till = addDays_(day, 30);
  out.soonTodos = rows_('todos').filter(function (t) { return t.done !== 'O' && t.due > day && t.due <= till; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }).slice(0, 10).map(todoOut_);
  // 한 달 뒤 ~ 1년 안의 내 일정 (보일 개수를 늘려도 모자라지 않게. 학교 일정은 한 달까지만)
  var far = calendar_({ from: addDays_(till, 1), to: addDays_(day, 365), own: true }, who);
  out.later = far.events.filter(function (e) { return e.date > till; }).slice(0, 60);
  Object.keys(far.ord).forEach(function (d) { out.ord[d] = far.ord[d]; });
  out.notices = tNotices_().list.slice(0, 3);
  if (feat_('collect')) out.collects = collectSum_();
  if (feat_('praise')) out.praiseNew = prWait_().length;
  out.students = roster.length;
  out.devices = {
    s: roster.filter(function (s) { return dc.s[s.sid]; }).length,
    p: roster.filter(function (s) { return dc.p[s.sid]; }).length,
    t: dc.t,
  };
  return out;
}

/* ───────── 공지 ───────── */

/** 공지마다 읽음 수 { s: 학생 읽음, p: 학부모 읽음(학생 수 기준), sAns, pAns } */
function readStats_() {
  var out = {};
  rows_('reads').forEach(function (r) {
    var o = out[r.nid] = out[r.nid] || { s: {}, p: {}, sa: {}, pa: {} };
    var k = r.who === '학부모' ? 'p' : 's';
    o[k][r.sid] = 1;
    if (r.answer && r.answer !== '읽음') o[k + 'a'][r.sid] = 1;
  });
  return out;
}
/** 선생님께 보내는 공지 : 받는 사람을 자세히 (고른 학생이 몇 명인지까지) */
function briefT_(n) { var o = brief_(n, null); o.to = targetWord_(n.target); return o; }
function tNotices_() {
  var st = readStats_();
  var n = roster_().length, by = {};
  var list = rows_('notices').filter(function (x) { return x.state !== GONE_; }).sort(byTimeDesc_).map(function (x) {
    var o = briefT_(x);
    var s = st[x.id] || { s: {}, p: {}, sa: {}, pa: {} };
    o.state = x.state;
    o.live = noticeLive_(x);
    o.pushed = x.pushed;
    o.pick = pickTarget_(x.target);
    o.roles = noticeRoles_(x).join('');
    o.students = !subjTarget_(x.target) && !o.pick ? n : by[x.target] !== undefined ? by[x.target] : (by[x.target] = noticePeople_(x).length);
    var c = x.paper === 'O' ? paperOf_(x.id) : null;
    if (c) { var ppl = noticePeople_(x), skip = marks_(c.skip); o.col = { id: c.id, all: ppl.filter(function (p) { return skip[p.sid] === undefined; }).length, left: collectLeft_(c, ppl).length, closed: c.state === '끝' }; }
    o.sRead = Object.keys(s.s).length; o.pRead = Object.keys(s.p).length;
    o.sAns = Object.keys(s.sa).length; o.pAns = Object.keys(s.pa).length;
    return o;
  });
  return { list: list };
}

function cleanStamp_(v) {
  var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/.exec(String(v || '').trim());
  return m ? m[1] + ' ' + ('0' + m[2]).slice(-2) + ':' + m[3] : '';
}
function tNoticeSave_(req, who) {
  var n = req.notice || {};
  var title = str_(n.title, 80);
  if (!title) fail_('제목을 적어 주세요.');
  var row = {
    kind: n.kind === '가정통신문' ? '가정통신문' : '공지', title: title, body: text_(n.body, 6000),
    target: noticeTarget_(n),
    ack: ['확인', '동의'].indexOf(n.ack) >= 0 ? n.ack : '', due: isDay_(n.due) ? n.due : '', paper: feat_('collect') ? (n.paper && !n.ack ? 'O' : '') : undefined, important: n.important ? 'O' : '',
    publishAt: cleanStamp_(n.publishAt), updated: stamp_(),
    files: JSON.stringify((Array.isArray(n.files) ? n.files : []).slice(0, 5).filter(function (f) { return f && /^[A-Za-z0-9_-]{15,80}$/.test(String(f.id)); })
      .map(function (f) { return { id: String(f.id), name: str_(f.name, 100), size: +f.size || 0, type: str_(f.type, 80) }; })),
  };
  var id = str_(n.id, 20);
  var saved = withLock_(function () {
    if (id) {
      var was = find_('notices', id);
      if (!was) fail_('없는 공지입니다.');
      was = was.paper;
      var u = update_('notices', id, row);
      paperSync_(u, was !== 'O');
      return u;
    }
    row.state = SHOW_; row.created = stamp_(); row.pushed = '';
    var made = insert_('notices', row);
    paperSync_(made, true);
    return made;
  });
  var push = null;
  // 공지는 이미 올라갔다 : 알림을 못 보내도 오류로 하지 않는다 (다시 올려 같은 공지가 두 개가 되지 않게)
  if (saved.important === 'O' && !saved.pushed && noticeLive_(saved)) try { push = pushNotice_(saved); } catch (e) { console.error('공지 알림', e); push = { sent: 0, failed: 0, results: [], late: true }; }
  return { notice: briefT_(saved), push: push };
}

/** 공지 알림 보내기 (대상에 맞게) → 보냄 표시 */
function pushNotice_(n) {
  var title = appName_(), some = subjTarget_(n.target) || pickTarget_(n.target);
  var body = (n.kind === '가정통신문' ? '[가정통신문] ' : '[공지] ') + n.title;
  var res = pushTo_(some ? pairMatch_(pairs_(noticePeople_(n), noticeRoles_(n))) : match_({ roles: noticeRoles_(n) }), title, body, '#n/' + n.id);
  try { withLock_(function () { update_('notices', n.id, { pushed: 'O ' + stamp_() }); }); } catch (e) { console.error('공지 보냄 표시', e); }
  logSend_(title, body, '공지 대상 : ' + targetWord_(n.target), res);
  return summary_(res);
}
function summary_(res) { return { sent: res.sent, failed: res.failed, results: res.results }; }

/** 예약 공지 : 게시 시각이 지난 '알림' 공지를 보낸다 (15분마다) */
function publishDue_() {
  rows_('notices', true).filter(function (n) { return n.important === 'O' && !n.pushed && n.publishAt && noticeLive_(n); }).forEach(pushNotice_);
}

function tNoticeState_(req) {
  var st = [SHOW_, HIDE_, GONE_].indexOf(req.state) >= 0 ? req.state : null;
  if (!st) fail_('상태를 골라 주세요.');
  var row = withLock_(function () {
    var u = update_('notices', str_(req.id, 20), { state: st, updated: stamp_() }), c = u && st === GONE_ ? paperOf_(u.id) : null;
    if (c && c.state !== '끝') update_('collects', c.id, { state: '끝', doneAt: stamp_() });   // 공지를 지우면 걷기도 끝난다 (누가 냈는지는 남음)
    return u;
  });
  if (!row) fail_('없는 공지입니다.');
  return { notice: briefT_(row) };
}

/** 학생마다 읽음 · 답 (학생 · 학부모) 과 알림 기기 수 */
function tNoticeStatus_(req) {
  var n = find_('notices', str_(req.id, 20));
  if (!n) fail_('없는 공지입니다.');
  var dc = devCount_();
  var by = {};
  rows_('reads').forEach(function (r) { if (r.nid === n.id) by[r.sid + '|' + r.who] = { answer: r.answer, at: r.at }; });
  var nb = briefT_(n);
  nb.pushed = n.pushed; nb.pick = pickTarget_(n.target); nb.roles = noticeRoles_(n).join('');
  return {
    notice: nb, body: n.body,
    people: noticePeople_(n).map(function (s) {
      return { sid: s.sid, no: s.no, name: s.name, k: s.k, s: by[s.sid + '|학생'] || null, p: by[s.sid + '|학부모'] || null, sDev: dc[s.k ? 'k' : 's'][s.sid] || 0, pDev: dc.p[s.sid] || 0 };
    }),
  };
}

/** 아직 안 읽은 (확인 · 동의를 받는 공지면 아직 답 안 한) 사람에게만 다시 알림 */
function tRemind_(req) {
  var n = find_('notices', str_(req.id, 20));
  if (!n || !noticeLive_(n)) fail_('지금 보이는 공지만 다시 알릴 수 있습니다.');
  var done = {};
  rows_('reads').forEach(function (r) { if (r.nid === n.id && (!n.ack || r.answer !== '읽음')) done[r.sid + '|' + (r.who === '학부모' ? 'p' : 's')] = 1; });
  var pairs = pairs_(noticePeople_(n), noticeRoles_(n)).filter(function (x) { return !done[x.p.sid + '|' + x.r]; });
  return pushPairs_(pairs, '아직 ' + (n.ack ? '답하지' : '읽지') + ' 않은 ' + (n.kind || '공지') + ' : ' + n.title, '#n/' + n.id, '다시 알림');
}

/** 첨부 파일 올리기 (10MB 까지, 드라이브 폴더에 공개 링크 없이) */
function tUpload_(req) {
  var name = str_(req.name, 100).replace(/[\\\/:*?"<>|]/g, '_') || '첨부';
  var data = String(req.data || '');
  if (!data) fail_('파일이 비어 있습니다.');
  if (data.length > 14000000) fail_('파일이 너무 큽니다 (10MB 까지). PDF 로 줄여 주세요.');
  var bytes = Utilities.base64Decode(data);
  var blob = Utilities.newBlob(bytes, str_(req.type, 80) || 'application/octet-stream', name);
  var f = folder_().createFile(blob);
  return { file: { id: f.getId(), name: name, size: bytes.length, type: blob.getContentType() } };
}

/* ───────── 알림 보내기 ───────── */

/** to : 'all' 모두 · 'students' 학생 모두 · 'parents' 학부모 모두 · 'subj' 과목을 듣는 학생 (subjects) · 'pick' 골라서 (sids + who : 's' 학생 · 'p' 학부모 · 'sp' 둘 다) */
function tSend_(req) {
  var body = str_(req.body, 120);
  if (!body) fail_('알림 글을 적어 주세요.');
  var title = str_(req.title, 40) || appName_();
  var spec, toText;
  if (req.to === 'subj') {
    var t = cleanTarget_(SUBJ_TGT_ + (Array.isArray(req.subjects) ? req.subjects : []).join(','));
    return pushPairs_(pairs_(subjPeople_(subjTarget_(t)), ['s']), body, '#home', targetWord_(t), title);
  }
  if (req.to === 'all') { spec = { roles: ['s', 'p'] }; toText = '학생 · 학부모 모두'; }
  else if (req.to === 'students') { spec = { roles: ['s'] }; toText = '학생 모두'; }
  else if (req.to === 'parents') { spec = { roles: ['p'] }; toText = '학부모 모두'; }
  else if (req.to === 'pick') {
    if (!Array.isArray(req.sids) || !req.sids.length) fail_('받을 학생을 골라 주세요.');
    var ppl = anyPeople_(req.sids);
    if (!ppl.length) fail_('고른 학생이 명단에 없습니다. 새로 고쳐 주세요.');
    var pairs = pairs_(ppl, req.who === 'p' ? ['p'] : req.who === 'sp' ? ['s', 'p'] : ['s']);
    if (!pairs.length) fail_('수업 학생에게는 [학생]으로만 보낼 수 있습니다 (학부모 연결이 없습니다).');
    toText = ppl.slice(0, 8).map(label_).join(', ') + (ppl.length > 8 ? ' 외 ' + (ppl.length - 8) + '명' : '') +
      ' (' + (req.who === 'p' ? '학부모' : req.who === 'sp' ? '학생 · 학부모' : '학생') + ')';
    var one = pushTo_(pairMatch_(pairs), title, body, str_(req.url, 100) || '#home'), had = devCount_(), sum = summary_(one);
    logSend_(title, body, toText, one);
    sum.noDevice = pairs.filter(function (x) { return !had[x.p.k ? 'k' : x.r][x.p.sid]; }).map(function (x) { return label_(x.p) + (x.r === 'p' ? ' 학부모' : ''); });
    return sum;
  } else fail_('받을 사람을 골라 주세요.');
  var res = pushTo_(match_(spec), title, body, str_(req.url, 100) || '#home');
  logSend_(title, body, toText, res);
  var out = summary_(res);
  // 기기가 없는 사람 (따로 연락해야 함)
  var dc = devCount_();
  out.noDevice = [];
  roster_().forEach(function (s) {
    spec.roles.forEach(function (r) {
      if (spec.sids && spec.sids.indexOf(s.sid) < 0) return;
      if (!dc[r][s.sid]) out.noDevice.push(label_(s) + (r === 'p' ? ' 학부모' : ''));
    });
  });
  return out;
}

function tDevices_() {
  return {
    devices: devices_().map(function (d) {
      return { id: d.id, r: d.r, u: d.u, who: ownerName_(d), label: d.label, kind: kindOf_(d.endpoint), at: d.at, seen: d.seen, last: d.last || null, got: d.got || [] };
    }),
  };
}
function tSends_() {
  return { list: rows_('sends').sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 40) };
}

/* ───────── 출결 · 학급 일정 · 교무수첩 (같은 모양으로) ───────── */

var ATT_TYPES_ = ['결석', '지각', '조퇴', '결과'];
var ATT_REASONS_ = ['질병', '미인정', '기타', '출석인정'];
function noteOut_(n) { return { id: n.id, title: n.title, body: n.body, tag: n.tag, pinned: n.pinned === 'O', url: n.url || '', created: n.created, updated: n.updated }; }
/** 메모에 저장하는 링크 : 인터넷 주소만 (누르면 바로 열리므로 다른 모양은 받지 않는다) */
function link_(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return '';
  if (s.length > 2000 || !/^https?:\/\/[^\s<>"]+$/i.test(s)) fail_('링크 주소를 확인해 주세요. https:// 로 시작하는 인터넷 주소만 저장할 수 있습니다.');
  return s;
}
function todoOut_(t) { return { id: t.id, title: t.title, memo: t.memo, due: t.due, tag: t.tag, important: t.important === 'O', done: t.done === 'O', doneAt: t.doneAt, created: t.created }; }

var CRUD_ = {
  attendance: function (r) {
    var st = person_(str_(r.sid, 20));   // 전출 · 자퇴한 학생의 예전 기록도 고칠 수 있게
    if (!st) fail_('학생을 골라 주세요.');
    if (!isDay_(r.date)) fail_('날짜를 골라 주세요.');
    return {
      date: r.date, sid: st.sid, name: st.name, type: ATT_TYPES_.indexOf(r.type) >= 0 ? r.type : '결석',
      reason: ATT_REASONS_.indexOf(r.reason) >= 0 ? r.reason : '질병', period: str_(r.period, 20), doc: str_(r.doc, 20), memo: text_(r.memo, 300),
    };
  },
  events: function (r) {
    if (!isDay_(r.date)) fail_('날짜를 골라 주세요.');
    var title = str_(r.title, 60);
    if (!title) fail_('제목을 적어 주세요.');
    var time = str_(r.time, 5);
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail_('시각은 15:30 처럼 적어 주세요.');
    return { date: r.date, end: isDay_(r.end) && r.end > r.date ? r.end : '', title: title, body: text_(r.body, 3000), target: r.target === '선생님' ? '선생님' : '모두', time: time };
  },
  notes: function (r) {
    var o = { title: str_(r.title, 100) || '제목 없음', body: text_(r.body, 20000), tag: str_(r.tag, 20), pinned: r.pinned ? 'O' : '' };
    if (r.url !== undefined) o.url = link_(r.url);   // 안 보내면 그대로 둔다
    return o;
  },
  todos: function (r) {
    var title = str_(r.title, 100);
    if (!title) fail_('할 일을 적어 주세요.');
    return {
      title: title, memo: text_(r.memo, 2000), due: isDay_(r.due) ? r.due : '', tag: str_(r.tag, 20), important: r.important ? 'O' : '',
      done: r.done ? 'O' : '', doneAt: r.done ? (r.doneAt || stamp_()) : '',
    };
  },
};
function crudKey_(tab) { if (!CRUD_[tab]) fail_('알 수 없는 목록입니다.'); return tab; }

/** 끌어서 정한 차례 { 날짜 또는 'links' : [열쇠, …] } */
function orders_() {
  var out = {};
  rows_('dayord').forEach(function (o) { if (o.id && o.ids) try { out[o.id] = JSON.parse(o.ids); } catch (e) { /* 잘못 적힌 줄은 없는 것으로 */ } });
  return out;
}
/** { key : 날짜 · links, ids : [열쇠] } — 비우면 원래 차례(시각 차례)로 */
function tOrder_(req) {
  var key = str_(req.key, 12);
  if (!isDay_(key) && key !== 'links') fail_('차례를 바꿀 곳을 알 수 없습니다.');
  var ids = (Array.isArray(req.ids) ? req.ids : []).slice(0, 200).map(function (x) { return str_(x, 100); }).filter(String);
  var text = ids.length ? JSON.stringify(ids) : '';
  withLock_(function () { if (!update_('dayord', key, { ids: text })) insert_('dayord', { id: key, ids: text }); });
  return {};
}
function tList_(req) {
  var tab = crudKey_(req.tab);
  var list = rows_(tab);
  if (tab === 'attendance') {
    list = list.filter(function (a) {
      return (!isDay_(req.from) || a.date >= req.from) && (!isDay_(req.to) || a.date <= req.to) && (!req.sid || a.sid === String(req.sid));
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (+((person_(a.sid) || {}).no) || 0) - (+((person_(b.sid) || {}).no) || 0); });
    list = list.map(function (a) { var o = attOut_(a); o.sid = a.sid; o.name = a.name; o.no = (person_(a.sid) || {}).no || 0; o.memo = a.memo; o.by = a.by; o.check = a.check; return o; });
  } else if (tab === 'events') {
    list = list.filter(function (e) { return isDay_(e.date); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  } else if (tab === 'notes') {
    list = list.map(noteOut_).sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.updated < b.updated ? 1 : -1;
    });
  } else {
    // 끝낸 할 일은 지운다 (예전에 끝냄으로 표시만 한 것은 보이지 않게)
    list = list.map(todoOut_).filter(function (t) { return !t.done; }).sort(function (a, b) {
      return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : (a.created < b.created ? 1 : -1);
    });
  }
  return tab === 'notes' ? { list: list, ord: orders_().links || [] } : { list: list };
}
function tSave_(req) {
  var tab = crudKey_(req.tab);
  var r = req.row || {};
  var row = CRUD_[tab](r);
  var id = str_(r.id, 20);
  if (tab === 'notes') row.updated = stamp_();
  var saved = withLock_(function () {
    if (id) { var u = update_(tab, id, row); if (!u) fail_('없는 줄입니다. 새로 고쳐 주세요.'); return u; }
    if (tab === 'attendance') row.created = stamp_();
    if (tab === 'todos') row.created = stamp_();
    if (tab === 'notes') row.created = row.url ? stampSec_() : row.updated;   // 링크는 저장한 차례대로 보이므로 초까지
    if (tab === 'events') row.by = '선생님';
    return insert_(tab, row);
  });
  return { row: tab === 'todos' ? todoOut_(saved) : tab === 'notes' ? noteOut_(saved) : saved };
}
/**
 * 완료 (2026-12-22 선생님 요청) : 달력에서만 빠지고 자료는 남는다 → 교무수첩 [완료한 일]에서 보고 되돌리거나 지운다.
 * { tab : events · todos, id, done : true(완료) · false(되돌리기) }
 */
function tDone_(req) {
  var tab = req.tab === 'todos' ? 'todos' : 'events';
  var id = str_(req.id, 20);
  var done = req.done !== false;
  var row = withLock_(function () { return update_(tab, id, { done: done ? 'O' : '', doneAt: done ? stamp_() : '' }); });
  if (!row) fail_('없는 줄입니다. 새로 고쳐 주세요.');
  return { row: tab === 'todos' ? todoOut_(row) : doneEv_(row) };
}
function doneEv_(e) { return { id: e.id, date: e.date, end: e.end, time: e.time, title: e.title, body: e.body, kind: e.target === '선생님' ? '선생님만' : '학급', done: e.done === 'O', doneAt: e.doneAt }; }
/** 완료한 일 (일정 · 예전 할 일) : 최근에 완료한 것부터 300개 */
function tDoneList_() {
  var ev = rows_('events').filter(function (e) { return e.done === 'O'; }).map(function (e) { var o = doneEv_(e); o.tab = 'events'; return o; });
  var td = rows_('todos').filter(function (t) { return t.done === 'O'; }).map(function (t) {
    return { tab: 'todos', id: t.id, date: t.due, title: t.title, body: t.memo, kind: '할 일', done: true, doneAt: t.doneAt };
  });
  // 달력에서 뺀 학교 일정 (나이스) : 되돌리기만
  var nf = rows_('neisfix').filter(function (f) { return f.hide === 'O'; }).map(function (f) {
    return { tab: 'neis', id: f.key, date: f.date || f.key.slice(0, 10), title: f.title || f.key.slice(11), body: f.body, kind: '학교', done: true, doneAt: f.at };
  });
  return { list: ev.concat(td, nf).sort(function (a, b) { return (a.doneAt || '') < (b.doneAt || '') ? 1 : -1; }).slice(0, 300) };
}
function tDel_(req) {
  var tab = crudKey_(req.tab);
  var ok = withLock_(function () { return remove_(tab, str_(req.id, 20)); });
  if (!ok) fail_('없는 줄입니다. 새로 고쳐 주세요.');
  return {};
}

/* ───────── 연락 ───────── */

function tContacts_() {
  return {
    list: rows_('contacts').sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 300).map(function (c) {
      var o = contactOut_(c); o.sid = c.sid; o.name = c.name; o.no = (student_(c.sid) || {}).no || 0; return o;
    }),
  };
}
function tContactReply_(req) {
  var c = find_('contacts', str_(req.id, 20));
  if (!c) fail_('없는 연락입니다.');
  var reply = text_(req.reply, 300);
  var row = withLock_(function () { return update_('contacts', c.id, { done: req.done === false ? '' : 'O', reply: reply }); });
  if (reply && reply !== c.reply) {
    tell_(match_({ roles: [c.who === '학부모' ? 'p' : 's'], sids: [c.sid] }), '선생님 답 : ' + reply, '#contacts');
  }
  var o = contactOut_(row); o.sid = row.sid; o.name = row.name;
  return { contact: o };
}

/* ───────── 게시판 ───────── */

function tBoard_(req) {
  var board = BOARDS_.indexOf(req.board) >= 0 ? req.board : '건의함';
  var cm = rows_('comments');
  return {
    on: on_(settings_()[board]),
    list: rows_('posts').filter(function (p) { return p.board === board && p.state !== GONE_; }).sort(function (a, b) { return a.created < b.created ? 1 : -1; })
      .slice(0, 200).map(function (p) { var o = postOut_(p, cm.filter(function (c) { return c.pid === p.id && c.state !== GONE_; })); o.body = p.body; return o; }),
  };
}
function tPostAnswer_(req) {
  var p = find_('posts', str_(req.id, 20));
  if (!p || p.board !== '건의함') fail_('건의함 글에만 답합니다.');
  var answer = text_(req.answer, 1000);
  withLock_(function () { update_('posts', p.id, { answer: answer, answerAt: answer ? stamp_() : '' }); });
  if (answer) pushTo_(match_({ roles: ['s'], sids: [p.sid] }), appName_(), '건의함에 선생님 답이 달렸습니다 : ' + p.title, '#board');
  return post_({ id: p.id }, { r: 't' });
}
function tPostState_(req) {
  var st = [SHOW_, HIDE_].indexOf(req.state) >= 0 ? req.state : null;
  if (!st) fail_('상태를 골라 주세요.');
  if (!withLock_(function () { return update_('posts', str_(req.id, 20), { state: st }); })) fail_('없는 글입니다.');
  return {};
}
function tCommentState_(req) {
  var st = [SHOW_, HIDE_].indexOf(req.state) >= 0 ? req.state : null;
  if (!st) fail_('상태를 골라 주세요.');
  if (!withLock_(function () { return update_('comments', str_(req.id, 20), { state: st }); })) fail_('없는 댓글입니다.');
  return {};
}

/* ───────── 자리 바꾸기 ───────── */

function seatHistory_() {
  return rows_('seatlog').sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 2).map(function (s) { return seatParse_(s.grid); }).filter(Boolean);
}
function named_(grid) {
  return grid.map(function (row) { return row.map(function (v) { if (typeof v !== 'number') return v; var st = studentByNo_(v); return { no: v, name: st ? st.name : '' }; }); });
}
/** 섞어 보기 (저장하지 않는다) */
function tSeatsShuffle_() {
  var L = seatLayout_(settings_());
  var nos = roster_().map(function (s) { return s.no; }).filter(function (n) { return n > 0; });
  if (!nos.length) fail_('학생 명단에 번호가 있는 학생이 없습니다.');
  var names = {};
  roster_().forEach(function (s) { names[s.no] = s.name; });
  var res = seatShuffle_(nos, L, seatHistory_(), Math.random, names);
  return { grid: res.grid, named: named_(res.grid), problems: res.problems, warnings: res.warnings, rows: L.rows, cols: L.cols, pair: L.pair };
}
/** 정하기 : 시트 '자리' 탭에 교실 모양 그대로 쓰고 기록을 남긴다 (notify : 학생에게 알림) */
function tSeatsApply_(req) {
  var L = seatLayout_(settings_());
  var g = req.grid;
  if (!Array.isArray(g) || g.length !== L.rows) fail_('자리 모양이 설정과 다릅니다. 다시 섞어 보세요.');
  var seen = {};
  var grid = g.map(function (row) {
    if (!Array.isArray(row) || row.length !== L.cols) fail_('자리 모양이 설정과 다릅니다. 다시 섞어 보세요.');
    return row.map(function (v) {
      if (v === 'X') return 'X';
      if (v === null || v === '' || v === undefined) return null;
      var n = +v;
      if (!studentByNo_(n) || seen[n]) fail_(n + '번이 명단에 없거나 두 번 들어 있습니다.');
      seen[n] = 1;
      return n;
    });
  });
  withLock_(function () {
    var sh = book_().getSheetByName(SEAT_TAB_) || book_().insertSheet(SEAT_TAB_);
    sh.clear();
    var vals = grid.map(function (row) { return row.map(function (v) { return v === 'X' ? 'X' : v ? v + ' ' + studentByNo_(v).name : ''; }); });
    var rng = sh.getRange(1, 1, L.rows, L.cols);
    rng.setNumberFormat('@');
    rng.setValues(vals);
    insert_('seatlog', { at: stamp_(), grid: seatText_(grid), memo: str_(req.memo, 100) });
    delete MEMO_.seats;
    CacheService.getScriptCache().remove('seats');
    wrote_();
    seatGrid_();   // 바로 다시 그려 기억해 둔다 (학생이 열 때 기다리지 않게)
  });
  var push = null;
  if (req.notify) {
    var res = pushTo_(match_({ roles: ['s'] }), appName_(), '자리가 바뀌었습니다. 앱에서 내 자리를 확인하세요.', '#seats');
    logSend_(appName_(), '자리가 바뀌었습니다.', '학생 모두', res);
    push = summary_(res);
  }
  return { ok: true, push: push };
}

/* ───────── 학생 명단 ───────── */

function tStudents_() {
  var dc = devCount_();
  var eds = calEditors_();
  return {
    shell: SHELL_URL, parents: PARENT_URL, left: left_(),
    list: roster_().map(function (s) {
      var rec = MEMO_.past ? {} : pwRec_(s.sid);
      return {
        no: s.no, name: s.name, sid: s.sid, memo: s.memo, pw: rec.h ? '바꿈' : '처음 1234', calEdit: !!eds[s.sid],
        parentLink: s.pcode && !MEMO_.past ? PARENT_URL + '#p=' + s.pcode : '', sDev: dc.s[s.sid] || 0, pDev: dc.p[s.sid] || 0,
      };
    }),
  };
}

/** 한 줄에 '번호 이름 학번' → { list : [{ no, name, sid }], skipped : [못 읽은 줄] } */
function rosterLines_(text) {
  var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String).slice(0, 60);
  var parsed = [], skipped = [];
  lines.forEach(function (line) {
    var parts = line.split(/[\t,]+|\s+/).filter(String);
    var no = 0, sid = '', name = [];
    parts.forEach(function (p) {
      if (/^\d{4,10}$/.test(p) && !sid) sid = p;
      else if (/^\d{1,2}(번)?$/.test(p) && !no) no = parseInt(p, 10);
      else name.push(p);
    });
    name = name.join(' ').replace(/[^가-힣A-Za-z\s·]/g, '').trim().slice(0, 20);
    if (!sid || !name) skipped.push(line); else parsed.push({ no: no, name: name, sid: sid });
  });
  return { list: parsed, skipped: skipped };
}
/** 명단 붙여넣기 : 한 줄에 '번호 이름 학번' (엑셀에서 복사해도 됨). 학번이 같으면 번호 · 이름을 고친다 */
function tStudentsPaste_(req) {
  var read = tokOn_() ? tokLines_(req.text) : rosterLines_(req.text), parsed = read.list, skipped = read.skipped;
  if (!parsed.length) fail_('읽은 줄이 없습니다. 한 줄에 "번호 이름 학번" 으로 넣어 주세요.');
  var added = 0, updated = 0;
  withLock_(function () {
    var r = readSheet_('students'), have = {}, fresh = {}, list = [], patch = {};
    toObjs_('students', r).forEach(function (s) { have[s.sid] = s; });
    parsed.forEach(function (p) {
      var h = have[p.sid], f = fresh[p.sid];
      if (h && leftWord_(h.state)) skipped.push(p.name + ' (' + leftWord_(h.state) + '으로 바꾼 학생)');
      else if (h) { patch[p.sid] = { no: String(p.no || h.no), name: p.name }; updated++; }
      else if (f) { f.no = String(p.no || f.no); f.name = p.name; updated++; }   // 같은 학번이 두 번 : 나중 것으로
      else { list.push(fresh[p.sid] = { no: String(p.no || ''), name: p.name, sid: p.sid, pcode: randCode_(8, PARENT_ALPHA_), pw: '처음 1234', memo: '' }); added++; }
    });
    patchRows_('students', r, patch);
    insertRows_('students', r, list);
    delete MEMO_.roster;
  });
  return { added: added, updated: updated, skipped: skipped };
}

/* 학생 한 명 : 고치기 · 전출 · 자퇴 · 되돌리기 · 지우기 (12-22 선생님 요청). 우리 반 명단과 교과 계정을 한 번에 */

/** 바뀐 두 명단 (화면이 다시 묻지 않게) */
function peopleOut_() { delete MEMO_.roster; delete MEMO_.left; return { students: tStudents_(), accounts: tAccounts_() }; }
/** 그 학생 · 학부모 기기에 더는 알림이 가지 않게 */
function dropDevices_(sid) {
  devices_().forEach(function (d) { if (d.r !== 't' && d.u === sid) props_().deleteProperty(DEV_ + d.id); });
}
/** 교과 계정을 지운 학생들 : 수업 학생으로 받던 알림 기기만 (우리 반 학생 · 학부모 기기는 그대로). sids = { 학번: 1 } */
function dropClassDevices_(sids) {
  devices_().forEach(function (d) { if (d.r === 'k' && sids[d.u]) props_().deleteProperty(DEV_ + d.id); });
}
/** { sid, no, name, subjects : [과목] (있을 때만 교과 계정도) } */
function tStudentSave_(req) {
  var sid = str_(req.sid, 30), st = student_(sid);
  var ku = schoolOn_() ? schoolUser_(sid, true) : null;
  if (!st && !ku) fail_('없는 학생입니다. 새로 고쳐 주세요.');
  var name = str_(req.name, 20).replace(/[^가-힣A-Za-z\s·]/g, '').trim(), tok = tokOn_();   // 이름 보호 : 이름 · 번호는 선생님 기기에서만 고친다 (여기 와도 적지 않는다)
  if (!name && !tok) fail_('이름을 적어 주세요.');
  if (st && !tok) {
    var no = parseInt(req.no, 10);
    if (!(no > 0 && no < 100)) no = 0;
    withLock_(function () { update_('students', sid, { no: no ? String(no) : '', name: name }); delete MEMO_.roster; delete MEMO_.seats; });
    CacheService.getScriptCache().remove('seats');
  }
  if (Array.isArray(req.subjects) && schoolOn_()) tAccountsSave_({ how: 'set', list: [{ sid: sid, name: tok ? '' : name, subjects: req.subjects }] });
  else if (ku && !tok && ku.name !== name) tAccountsSave_({ how: 'add', list: [{ sid: sid, name: name, subjects: [] }] });
  return peopleOut_();
}
/** { sid, state : 전출 · 자퇴 · '' (되돌리기) } → 우리 반 명단과 교과 계정 모두. 학업 관리의 등수에서도 빠진다 */
function tStudentState_(req) {
  var sid = str_(req.sid, 30), state = leftWord_(req.state);
  if (req.state && !state) fail_('전출 · 자퇴 가운데 골라 주세요.');
  var st = person_(sid), ku = classUser_(sid);
  if (!st && !ku) fail_('없는 학생입니다. 새로 고쳐 주세요.');
  withLock_(function () {
    if (st) { update_('students', sid, { state: state, stateAt: state ? today_() : '' }); delete MEMO_.roster; delete MEMO_.left; }
    if (ku) schoolSetState_(sid, state);
    if (state) dropDevices_(sid);
  });
  console.log('학적 : ' + sid + ' → ' + (state || '되돌림'));
  return peopleOut_();
}
/** 잘못 넣은 학생 지우기 { sid, cls : 우리 반 명단에서, acc : 교과 계정도 }. 출결 · 대화 · 점수 같은 기록은 시트에 남는다 */
function tStudentDel_(req) {
  var sid = str_(req.sid, 30);
  if (!req.cls && !req.acc) fail_('무엇을 지울지 골라 주세요.');
  if (req.cls) {
    withLock_(function () {
      if (!remove_('students', sid)) fail_('명단에 없는 학생입니다. 새로 고쳐 주세요.');
      props_().deleteProperty(pwKey_(sid));   // 같은 학번을 다시 넣으면 처음 비밀번호(1234)부터
      dropDevices_(sid);
      delete MEMO_.roster; delete MEMO_.left;
    });
  }
  if (req.acc && schoolOn_() && classUser_(sid)) tAccountsDel_({ sids: [sid] });
  console.log('학생 지움 : ' + sid + (req.cls ? ' · 우리 반' : '') + (req.acc ? ' · 교과 계정' : ''));
  return peopleOut_();
}

/** 비밀번호를 처음(1234)으로 되돌리기 : 그 학생의 로그인한 기기는 모두 풀린다 */
/* 학부모 전화 (2026-12-24 선생님 요청 : 출결을 확인할 때 휴대폰에서 누르면 걸리게). 학생 탭의 '학부모 전화' 칸에만 두고, 이 두 요청에서만 오간다.
   학생 · 학부모 화면에는 보내지 않고, 선생님 화면도 기기에 저장하지 않는다 */
/** '1012345678' · '01012345678' → '010-1234-5678' (전화번호가 아니면 '') */
function telFix_(v) {
  var d = String(v || '').replace(/[^0-9+]/g, '');
  if (d.indexOf('+82') === 0) d = '0' + d.slice(3).replace(/^0/, '');
  if (/^1[0-9]\d{7,8}$/.test(d)) d = '0' + d;   // 엑셀이 맨 앞의 0 을 지운 것
  if (!/^0\d{8,11}$/.test(d)) return '';
  var a = d.indexOf('02') === 0 ? 2 : /^050\d{9}$/.test(d) ? 4 : 3;
  return d.slice(0, a) + '-' + d.slice(a, d.length - 4) + '-' + d.slice(-4);
}
/** '어머니 010-1234-5678, 아버지 …' → [{ who, tel }] (둘까지) */
function telRead_(v) {
  return String(v || '').split(/[,\n\/]/).map(function (x) {
    var m = /\+?\d[\d\s().-]{6,}\d/.exec(x), tel = m ? telFix_(m[0]) : '';
    return tel ? { who: str_(x.replace(m[0], ' ').replace(/[^가-힣A-Za-z\s]/g, ' ').replace(/\s+/g, ' '), 10), tel: tel } : null;
  }).filter(Boolean).slice(0, 2);
}
function tTels_() {
  var out = {};
  if (tokOn_()) return { tels: out };   // 이름 보호 : 전화는 선생님 기기에만 있다
  rows_('students').forEach(function (s) { if (!s.sid || leftWord_(s.state)) return; var l = telRead_(s.tel); if (l.length) out[s.sid] = l; });
  return { tels: out };
}
/** { list : [{ sid, tels : [{ who, tel }] }] } 비우면 지운다 */
function tTelSave_(req) {
  if (tokOn_()) fail_('이름 보호를 켠 학년에는 전화번호를 서버로 보내지 않습니다. 앱을 새로 고친 뒤 다시 해 주세요.');
  var patch = {}, bad = [], n = 0;
  (Array.isArray(req.list) ? req.list : []).slice(0, 60).forEach(function (x) {
    var st = student_(str_(x && x.sid, 30));
    if (!st) return;
    var l = (Array.isArray(x.tels) ? x.tels : []).slice(0, 2).filter(function (t) { return t && str_(t.tel); }).map(function (t) {
      var tel = telFix_(t.tel);
      if (!tel) bad.push(label_(st) + ' ' + str_(t.tel, 20));
      return (str_(t.who, 10).replace(/[^가-힣A-Za-z\s]/g, '') + ' ' + tel).trim();
    });
    patch[st.sid] = { tel: l.join(', ') }; n++;
  });
  if (bad.length) fail_('전화번호를 다시 봐 주세요 : ' + bad.slice(0, 3).join(' / '));
  if (n) withLock_(function () { patchRows_('students', readSheet_('students'), patch); delete MEMO_.roster; });
  return tTels_();
}
function tResetPw_(req) {
  var st = student_(str_(req.sid, 20));
  if (!st) fail_('없는 학생입니다.');
  withLock_(function () {
    var rec = pwRec_(st.sid);
    pwSave_(st.sid, '', rec.v + 1);
    update_('students', st.sid, { pw: '처음 1234 (되돌림 ' + stamp_() + ')' });
  });
  return {};
}
/** 학부모 링크 새로 만들기 : 예전 링크로 로그인한 기기는 풀린다 */
function tNewParent_(req) {
  var st = student_(str_(req.sid, 20));
  if (!st) fail_('없는 학생입니다.');
  var code = randCode_(8, PARENT_ALPHA_);
  withLock_(function () { update_('students', st.sid, { pcode: code }); delete MEMO_.roster; });
  return { parentLink: PARENT_URL + '#p=' + code };
}

/* ───────── 설정 ───────── */

function tSettings_() {
  if (rows_('settings').length && SETTINGS_.some(function (s) { return HIDE_SETTINGS_.indexOf(s[0]) < 0 && !rows_('settings').some(function (r) { return r.key === s[0]; }); })) {
    withLock_(ensureSettings_);
    delete MEMO_.settings;
  }
  var notes = {};
  SETTINGS_.forEach(function (s) { notes[s[0]] = s[2]; });
  return {
    list: rows_('settings').filter(function (r) { return HIDE_SETTINGS_.indexOf(r.key) < 0; }).map(function (r) { return { key: r.key, value: r.value, note: notes[r.key] || r.note }; }),
    sheet: book_().getUrl(), version: VERSION, purges: purges_().reverse(),
  };
}
function tSettingsSave_(req, who) {
  var v = req.values || {};
  var have = rows_('settings', true).map(function (r) { return r.key; });
  var known = {};
  SETTINGS_.forEach(function (s) { known[s[0]] = s; });
  var changed = 0;
  withLock_(function () {
    Object.keys(v).forEach(function (k) {
      var val = str_(v[k], k === '나이스 인증키' ? 64 : 400);
      if (have.indexOf(k) >= 0) update_('settings', k, { value: val });
      else if (known[k]) insert_('settings', { key: k, value: val, note: known[k][2] });   // 숨겨 둔 (예전) 항목도 고칠 수 있게
      else return;
      changed++;
    });
    delete MEMO_.settings;
  });
  if (v['학교 이름'] !== undefined || v['나이스 인증키'] !== undefined || v['학년'] !== undefined) neisClear_();
  CacheService.getScriptCache().remove('seats');
  return { changed: changed, me: meOf_(who) };   // 기능 · 홈 · 메뉴를 바꾸면 화면이 바로 다시 그린다
}
function tRefresh_() {
  forgetAll_();
  neisClear_();
  return {};
}

/* ───────── 학생 · 학부모 화면 보기 (진짜 자료는 읽기만, 누른 것은 연습으로만 : Try.js) ───────── */

/** { sid, as : 's' 학생 | 'p' 학부모 | 'k' 수업만 듣는 학생(예시 학생만) } → 2시간짜리 보기 표. 선생님 화면 안에서만 쓰고 주소에 넣지 않는다 */
function tViewAs_(req) {
  var as0 = req.as === 'p' || req.as === 'k' ? req.as : 's';
  if (req.sid === DEMO_SID_) return { viewToken: viewToken_(as0, DEMO_SID_), as: as0, sid: DEMO_SID_, name: DEMO_ST_.name, no: 0, minutes: VIEW_SEC_ / 60 };
  var st = student_(str_(req.sid, 20));
  if (!st) fail_('학생을 골라 주세요.');
  var as = req.as === 'p' ? 'p' : 's';
  console.log('화면 보기 : ' + (as === 'p' ? '학부모' : '학생') + ' ' + st.sid);
  return { viewToken: viewToken_(as, st.sid), as: as, sid: st.sid, name: st.name, no: st.no, minutes: VIEW_SEC_ / 60 };
}
