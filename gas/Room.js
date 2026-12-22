/**
 * Room.js — 학생 · 학부모가 쓰는 기능 (선생님도 일부 같이 씀)
 *  누가 무엇을 보나 : 공지는 대상(전체 · 학생 · 학부모)에 맞는 것만, 출결 · 연락은 자기(자기 아이) 것만,
 *  건의함은 자기가 쓴 글과 선생님 답만, 자유게시판은 학생끼리 실명, 자리는 학생은 반 전체 · 학부모는 자기 아이 자리만.
 */
function userActions_() {
  return {
    me: function (req, who) { return { me: meOf_(who) }; },
    home: home_, notices: notices_, notice: notice_, answer: answer_, file: file_, calendar: calendar_,
    attendance: myAttendance_, contact: contact_, contacts: myContacts_,
    board: board_, post: post_, write: write_, comment: comment_, delMine: delMine_,
    seats: seats_, subscribe: subscribe_, unsubscribe: unsubscribe_, pushTest: pushTest_, password: password_, subject: subject_,
    chat: chat_, chatSend: chatSend_, attReqs: attReqs_, attReqSend: attReqSend_, attReqCancel: attReqCancel_,
    counsel: counsel_, counselBook: counselBook_, counselCancel: counselCancel_, calSave: calSave_, calDel: calDel_,
  };
}
function whoWord_(r) { return r === 'p' ? '학부모' : '학생'; }

/* ───────── 공지 ───────── */

function noticeLive_(n) { return n.state === SHOW_ && (!n.publishAt || parseStamp_(n.publishAt) <= Date.now()); }
function targetOk_(n, r) {
  if (r === 't') return true;
  var t = n.target || '전체';
  if (t === '학생') return r === 's';
  if (t === '학부모') return r === 'p' || r === 'q';
  return true;
}
function noticeTime_(n) { return n.publishAt || n.created || ''; }
function byTimeDesc_(a, b) { return noticeTime_(a) < noticeTime_(b) ? 1 : noticeTime_(a) > noticeTime_(b) ? -1 : 0; }
function visible_(who) {
  return rows_('notices').filter(function (n) { return noticeLive_(n) && targetOk_(n, who.r); }).sort(byTimeDesc_);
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
function brief_(n, read) {
  return {
    id: n.id, kind: n.kind || '공지', title: n.title, at: noticeTime_(n), target: n.target || '전체', ack: n.ack || '',
    important: n.important === 'O', files: files_(n).length, read: !!read, answer: read && read.answer !== '읽음' ? read.answer : '',
  };
}
function notices_(req, who) {
  var reads = myReads_(who);
  // 최근 30개는 내용까지 : 앱이 공지를 열 때 기다리지 않게 (열면 '읽음'은 따로 남긴다)
  return { list: visible_(who).slice(0, 150).map(function (n, i) {
    var b = brief_(n, reads[n.id]);
    if (i < 30) { b.body = n.body; b.fileList = fileList_(n); }
    return b;
  }) };
}
function canSee_(n, who) { return n && n.state !== GONE_ && (who.r === 't' || (noticeLive_(n) && targetOk_(n, who.r))); }

/** 공지 하나 (학생 · 학부모가 열면 읽음으로 적는다) */
function notice_(req, who) {
  var n = find_('notices', str_(req.id, 20));
  if (!canSee_(n, who)) fail_('없거나 내려간 공지입니다.');
  var mine = myReads_(who)[n.id];
  if (!mine && who.r !== 't' && who.r !== 'q' && !who.ro) {   // 이름으로 들어온 학부모는 읽음을 남기지 않는다 (진짜 학부모의 읽음과 섞이지 않게)
    mine = withLock_(function () {
      var again = toObjs_('reads', readSheet_('reads')).filter(function (r) { return r.nid === n.id && r.sid === who.sid && r.who === whoWord_(who.r); })[0];
      return again || insert_('reads', { nid: n.id, sid: who.sid, name: who.name, who: whoWord_(who.r), answer: '읽음', at: stamp_() });
    });
  }
  var out = brief_(n, mine);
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
    var row = toObjs_('reads', readSheet_('reads')).filter(function (r) { return r.nid === n.id && r.sid === who.sid && r.who === w; })[0];
    if (row) update_('reads', row.id, { answer: a, at: stamp_(), name: who.name });
    else insert_('reads', { nid: n.id, sid: who.sid, name: who.name, who: w, answer: a, at: stamp_() });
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
  if (addDays_(from, 62) < to) to = addDays_(from, 62);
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
  var out = { from: from, to: to };
  try {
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
  out.notices = list.slice(0, 5).map(function (n) { return brief_(n, reads[n.id]); });
  out.unread = who.r === 't' || who.r === 'q' ? 0 : list.filter(function (n) { return !reads[n.id]; }).length;
  var cal = calendar_({ from: day, to: addDays_(day, 30), meal: true }, who);   // 다가오는 일정 : 한 달 (12-22 선생님 요청)
  out.week = cal.events;
  out.meal = cal.meals ? cal.meals[day] || [] : null;
  if (cal.mealError) out.mealError = cal.mealError;
  // 오늘 급식이 없으면 (주말 · 방학) 다음에 급식이 있는 날
  if (cal.meals && !out.meal.length) {
    var next = Object.keys(cal.meals).sort().filter(function (d) { return d > day && cal.meals[d].length; })[0];
    if (next) out.mealNext = { date: next, list: cal.meals[next] };
  }
  if ((who.r === 's' || who.r === 'p') && counselOn_()) {
    var now = Date.now();
    var slots = rows_('counsel').filter(function (c) { return isDay_(c.date) && slotStart_(c) > now; }).sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; });
    out.counsel = slots.filter(function (c) { return mineRow_(c, who); }).map(function (c) { return counselMine_(c, who); })[0] || null;
    out.counselFree = slots.filter(function (c) { return !c.sid; }).length;
  }
  if ((who.r === 's' || who.r === 'p') && attReqOn_()) {
    out.attWait = rows_('attreq').filter(function (a) { return a.sid === who.sid && (a.state || '신청') === '신청'; }).length;
  }
  if (who.r === 's' || who.r === 'p') out.seat = mySeat_(who);
  if ((who.r === 's' || who.r === 'p') && feat_('att')) {
    out.att = rows_('attendance').filter(function (a) { return a.sid === who.sid; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })
      .slice(0, 3).map(attOut_);
  }
  return out;
}

/* ───────── 출결 · 연락 ───────── */

function attOut_(a) { return { id: a.id, date: a.date, type: a.type, reason: a.reason, period: a.period, doc: a.doc }; }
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
  cache.put('seats', JSON.stringify(out), CACHE_SEC_);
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
