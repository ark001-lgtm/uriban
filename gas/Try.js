/**
 * Try.js — [학생 · 학부모 화면 보기]에서 해 보는 '연습' (2026-12-28 선생님 요청 : 미리 보기에서 대화 · 출결 · 상담도 눌러 볼 수 있게)
 *  · 화면 보기 표(ro)로 온 요청은 학생 · 학부모가 쓰는 진짜 기능을 그대로 돌린다. 다만 쓰는 것은 모두 '연습 상자'(구글 기억 한 칸)에만 둔다.
 *      ① 시트       : 읽을 때 진짜 줄 위에 상자의 줄을 얹고, 쓸 때는 달라진 것만 상자에 (Data.js 의 rows_ · readSheet_ · insertRows_ · patchRows_ · remove_ · remember_)
 *      ② 스크립트 속성 : 읽은 곳 표시도 상자에만 (Code.js props_)
 *      ③ 알림       : 보내지 않는다. 누구에게 무엇이 갈 것인지만 적어 둔다 (Notify.js pushTo_)
 *      ④ 로그인     : 진짜 비밀번호는 보지도 바꾸지도 않고, 로그인 표를 만들지 않는다 (Auth.js password_ · issue_)
 *  · 상자는 마지막으로 쓴 뒤 6시간이면 저절로 비고, [연습 지우기]로 바로 비운다. 진짜 학생 · 학부모 · 선생님 화면에는 나오지 않는다.
 *  · 선생님 쪽 답장 · 확인은 t.try 로만 한다 : 진짜 요청(t.chatSend …)과 이름이 달라서 연습하던 것이 진짜로 나갈 수 없다.
 */
var TRY_KEY_ = 'trybox', TRY_LOG_ = 30;

/** 이 요청을 연습으로 돌린다. 여기까지 읽어 둔 것은 진짜 줄이므로 따로 옮겨 둔다. sid : 연습하는 학생 */
function tryStart_(sid) {
  MEMO_.tryReal = {};
  Object.keys(MEMO_).forEach(function (k) { if (k.indexOf('t:') === 0) { MEMO_.tryReal[k.slice(2)] = MEMO_[k]; delete MEMO_[k]; } });
  delete MEMO_.roster; delete MEMO_.left;
  MEMO_.trySid = String(sid);
  MEMO_.tryOn = true;
}
/** 연습일 때 기억 칸의 이름을 따로 (진짜 학생의 '너무 자주 보냄' 같은 것에 섞이지 않게) */
function tkey_(k) { return MEMO_.tryOn ? 'try:' + k : k; }

/* ───────── 상자 ─────────
 * { yr, t : { 탭 : { add : [새 줄], set : { ID : 바뀐 칸 }, del : [ID] } }, p : { 속성 : 값 }, log : [갈 알림] } */

function tryBox_() {
  if (!MEMO_.tryBox) {
    var b = cacheGet_(CacheService.getScriptCache(), TRY_KEY_);
    MEMO_.tryBox = b && b.yr === yr_() ? b : { yr: yr_(), t: {}, p: {}, log: [] };   // 학년이 바뀌었으면 버린다
  }
  return MEMO_.tryBox;
}
function trySave_() {
  if (!MEMO_.tryDirty) return;
  MEMO_.tryDirty = false;
  cachePut_(CacheService.getScriptCache(), TRY_KEY_, MEMO_.tryBox);
}
/** 잠금을 얻은 뒤 : 기다리는 사이에 다른 창에서 바뀐 상자를 다시 읽는다 */
function tryFresh_() {
  MEMO_.tryBox = null;
  Object.keys(MEMO_).forEach(function (k) { if (k.indexOf('t:') === 0) delete MEMO_[k]; });
}
/** 상자에 적기 (잠금 밖이면 잠그고). 차례가 안 오면 넘어간다 : 읽음 표시 · 알림 기록이라 없어도 된다 */
function tryPut_(fn) {
  var put = function () { fn(tryBox_()); MEMO_.tryDirty = true; };
  if (MEMO_.held) return put();
  try { withLock_(put); } catch (e) { if (!e || !e.more || !e.more.busy) throw e; }
}

/* ───────── ① 시트 ───────── */

/** 진짜 줄 (읽기만) */
function tryReal_(key) {
  var R = MEMO_.tryReal, mk = 't:' + key;
  if (R[key]) return R[key];
  var had = MEMO_[mk];
  delete MEMO_[mk];
  MEMO_.tryOn = false;
  try { R[key] = rows_(key); }
  finally { MEMO_.tryOn = true; if (had) MEMO_[mk] = had; else delete MEMO_[mk]; }
  return R[key];
}
/** 진짜 줄에 상자의 것을 얹은 목록 */
function tryRows_(key) {
  var mk = 't:' + key, d = tryBox_().t[key], idKey = TABS_[key].id || 'id';
  if (MEMO_[mk]) return MEMO_[mk];
  var list = tryReal_(key);
  if (d) {
    list = list.filter(function (o) { return !o[idKey] || d.del.indexOf(o[idKey]) < 0; }).map(function (o) {
      var c = o[idKey] ? d.set[o[idKey]] : null;
      return c ? Object.assign({}, o, c) : o;
    }).concat(d.add.map(function (o) { return Object.assign({}, o); }));
  }
  return (MEMO_[mk] = list);
}
/** readSheet_ 와 같은 모양. sh 가 없으므로 시트에는 쓸 수 없다 */
function trySheet_(key) {
  delete MEMO_['t:' + key];
  var cols = TABS_[key].cols, col = {};
  cols.forEach(function (c, i) { col[c[0]] = i; });
  return { sh: null, col: col, values: [cols.map(function (c) { return c[1]; })].concat(tryRows_(key).map(function (o) { return cols.map(function (c) { return o[c[0]] || ''; }); })) };
}
/** 쓴 뒤 : 진짜 줄과 달라진 것만 상자에 적는다 */
function tryKeep_(key, r) {
  var idKey = TABS_[key].id || 'id', list = MEMO_['t:' + key] = toObjs_(key, r), real = tryReal_(key), was = {}, now = {}, d = { add: [], set: {}, del: [] };
  real.forEach(function (o) { if (o[idKey]) was[o[idKey]] = o; });
  list.forEach(function (o) {
    var id = o[idKey], w = was[id], c = {};
    if (!id) return;
    now[id] = 1;
    if (!w) { d.add.push(o); return; }
    Object.keys(o).forEach(function (k) { if (o[k] !== w[k]) c[k] = o[k]; });
    if (Object.keys(c).length) d.set[id] = c;
  });
  Object.keys(was).forEach(function (id) { if (!now[id]) d.del.push(id); });
  tryPut_(function (b) { if (d.add.length || d.del.length || Object.keys(d.set).length) b.t[key] = d; else delete b.t[key]; });
  delete MEMO_.roster; delete MEMO_.left;
}

/* ───────── ② 스크립트 속성 ───────── */

function tryProps_() {
  var real = PropertiesService.getScriptProperties(), has = function (k) { return Object.prototype.hasOwnProperty.call(tryBox_().p, k); };
  return {
    getProperty: function (k) { return has(k) ? tryBox_().p[k] : real.getProperty(k); },
    getProperties: function () {
      var o = real.getProperties(), p = tryBox_().p;
      Object.keys(p).forEach(function (k) { if (p[k] === null) delete o[k]; else o[k] = p[k]; });
      return o;
    },
    setProperty: function (k, v) { tryPut_(function (b) { b.p[k] = String(v); }); },
    setProperties: function (o) { tryPut_(function (b) { Object.keys(o).forEach(function (k) { b.p[k] = String(o[k]); }); }); },
    deleteProperty: function (k) { tryPut_(function (b) { b.p[k] = null; }); },
  };
}

/* ───────── ③ 알림 ───────── */

/** 연습에 나온 학생들 (지금 보는 학생 + 상자에 적힌 학생) */
function trySids_() {
  var out = {}, t = tryBox_().t;
  out[MEMO_.trySid] = 1;
  Object.keys(t).forEach(function (k) { t[k].add.forEach(function (o) { if (o.sid) out[o.sid] = 1; }); });
  return Object.keys(out);
}
/** 보내지 않고 적어 두기만 : 선생님과, 연습에 나온 학생 · 학부모 가운데 받을 사람 */
function tryPush_(match, title, body, url) {
  var to = [{ r: 't', u: 't', who: '선생님' }];
  trySids_().forEach(function (sid) {
    var st = student_(sid);
    if (st) to.push({ r: 's', u: sid, who: label_(st) }, { r: 'p', u: sid, who: label_(st) + ' 학부모' });
  });
  to = to.filter(function (d) { return match({ id: '', r: d.r, u: d.u, endpoint: '', label: '연습' }); });
  if (to.length) tryPut_(function (b) {
    to.forEach(function (d) { b.log.unshift({ id: newId_(8), at: stampSec_(), r: d.r, u: d.u, who: d.who, title: str_(title, 40) || appName_(), body: str_(body, 120), url: str_(url, 100) }); });
    b.log = b.log.slice(0, TRY_LOG_);
  });
  return { mid: '', sent: to.length, failed: 0, results: to.map(function (d) { return { id: '', r: d.r, u: d.u, who: d.who, label: '연습', kind: '연습', ok: true, code: 201, reason: '' }; }) };
}

/* ───────── ④ 비밀번호 ───────── */

function tryPwKey_(who) { return 'trypw:' + who.r + ':' + who.sid; }
/** 연습에서 비밀번호를 바꿔 보았는지 (화면이 '지금 비밀번호' 칸을 보일지 정한다) */
function tryPwSet_(who) { return !!tryBox_().p[tryPwKey_(who)]; }
/** 처음 비밀번호(1234)인 학생이 바꾸는 것부터 해 본다. 진짜 비밀번호는 읽지 않는다 */
function tryPassword_(req, who) {
  if (who.r === 'p') fail_('학생만 바꿀 수 있습니다.');
  var h = str_(req.h || req.sh, 80), old = str_(req.old || req.osh, 80), k = tryPwKey_(who);
  if (!/^[A-Za-z0-9_-]{43,64}$/.test(h)) fail_('새 비밀번호를 다시 넣어 주세요.');
  withLock_(function () {
    var was = tryBox_().p[k];
    if (was && was !== mac_(k + '|' + old)) fail_('지금 비밀번호가 맞지 않습니다. (연습에서 방금 정한 비밀번호를 넣으세요)');
    tryPut_(function (b) { b.p[k] = mac_(k + '|' + h); });
  });
  return {};
}

/* ───────── 선생님 쪽 (화면 보기 옆의 칸) ───────── */

/**
 * { sid, as : s 학생 · p 학부모 · k 수업 학생, act, body } → { state, … }
 *  act : '' 지금 모습 · say 답장 · att 출결 확인 · notice 연습 공지 · slots 연습 상담 시간 · praise 쓴 칭찬 올리기 · 돌려주기 · praised 친구가 이 학생을 칭찬한 것으로 · clear 연습 지우기
 */
function tTry_(req, who) {
  var as = req.as === 'p' ? 'p' : 's', sid = str_(req.sid, 20), act = str_(req.act, 20), body = req.body && typeof req.body === 'object' ? req.body : {}, out = {};
  if (!feat_('view')) fail_('화면 보기를 숨겨 두었습니다. [설정 → 기능 켜고 끄기]에서 켜세요.');
  if (sid !== DEMO_SID_ && !student_(sid)) fail_('학생을 골라 주세요.');
  tryStart_(sid);
  if (act === 'clear') { CacheService.getScriptCache().remove(TRY_KEY_); tryFresh_(); }
  else if (act === 'say') out = once_({ rid: req.rid }, who, 't.chatSend', function () { return tChatSend_({ sid: sid, who: as, text: body.text }); });
  else if (act === 'att') out = tAttReqDo_({ id: body.id, ok: body.ok === true, how: body.how, reply: body.reply });
  else if (act === 'notice') out = tryNotice_(req.as === 'k', who);
  else if (act === 'slots') out = trySlots_();
  else if (act === 'praise') tPraiseDo_({ ids: [body.id], act: body.ok === true ? 'show' : 'back' });
  else if (act === 'praised') tryPraised_(sid);
  else if (act) fail_('알 수 없는 연습입니다. 앱을 새로 고쳐 주세요.');
  out.state = tryState_(sid, as);
  return out;
}
/** 연습 가정통신문 (동의) · 수업 학생이면 그 과목 공지 (확인) */
function tryNotice_(k, who) {
  var subs = k ? subjNames_() : [];
  if (k && !subs.length) fail_('과목이 없어서 연습 공지를 보낼 수 없습니다.');
  return { notice: tNoticeSave_({ notice: k
    ? { kind: '공지', title: '[연습] 다음 시간 준비물', body: '계산기와 자를 가져오세요.\n읽었으면 [확인했습니다]를 눌러 주세요.', target: SUBJ_TGT_ + subs[0], ack: '확인', important: true }
    : { kind: '가정통신문', title: '[연습] 현장체험학습 참가 동의서', body: '날짜와 장소를 읽고 동의 여부를 골라 주세요.', target: '전체', ack: '동의', due: addDays_(today_(), 3), important: true } }, who).notice };
}
/** 친구가 이 학생을 칭찬했고 선생님이 올린 것으로 */
function tryPraised_(sid) {
  if (!feat_('praise')) fail_('[칭찬합니다]를 숨겨 두었습니다. [설정 → 기능 켜고 끄기]에서 켜세요.');
  var id = withLock_(function () {
    return insert_('praises', { at: stamp_(), sid: PR_DEMO_[0].sid, name: PR_DEMO_[0].name, to: sid, toName: label_(student_(sid)), text: '모둠 활동 때 다른 친구 의견을 끝까지 들어 주고 정리해 줘서 고마웠어요.', anon: 'O', state: PR_WAIT_, shownAt: '', why: '' }).id;
  });
  tPraiseDo_({ ids: [id], act: 'show' });
}
/** 연습 상담 시간 : 다음 평일 16:00 부터 20분씩 3개 (그날 이미 연 시간과 겹치면 그다음 평일) */
function trySlots_() {
  if (!counselOn_()) fail_('상담 예약을 받지 않는 중입니다. [상담]에서 켜면 연습할 수 있습니다.');
  for (var i = 1; i <= 14; i++) {
    var day = addDays_(today_(), i), w = new Date(parseStamp_(day) + 12 * 3600000).getUTCDay();
    if (w === 0 || w === 6) continue;
    var r = tCounselOpen_({ date: day, time: '16:00', len: 20, count: 3, place: '교무실' });
    if (r.made) return { made: r.made, date: day };
  }
  fail_('앞으로 2주의 16시가 모두 열려 있습니다. 이미 연 상담 시간으로 연습해 주세요.');
}
/** 선생님께 보일 지금 모습 : 이 사람과의 대화 · 갈 알림 · 예약 · 답 · 넣은 일정 */
function tryState_(sid, as) {
  var b = tryBox_(), w = roomWord_(as), mine = function (key) { return (b.t[key] ? b.t[key].add : []).filter(function (o) { return o.sid === sid; }); };
  var chat = chatOn_() ? tChat_({ sid: sid, who: as }) : null;
  b = tryBox_();
  var reads = {};
  (b.t.reads ? Object.keys(b.t.reads.set) : []).forEach(function (id) { var o = find_('reads', id); if (o && o.sid === sid) reads[id] = o; });
  mine('reads').forEach(function (o) { reads[o.id] = o; });
  return {
    chat: chat, log: b.log,
    book: rows_('counsel').filter(function (c) { return c.sid === sid && slotComing_(c); }).sort(slotSort_).map(counselT_),
    waits: waiting_().filter(function (x) { return x.sid === sid; }).map(byWord_),
    free: rows_('counsel').filter(function (c) { return !c.sid && slotComing_(c); }).length, counsel: counselOn_(),
    answers: Object.keys(reads).map(function (id) { var o = reads[id], n = find_('notices', o.nid); return { id: id, who: o.who, answer: o.answer, at: o.at, title: n ? n.title : '' }; }).sort(function (x, y) { return x.at < y.at ? 1 : -1; }),
    cal: (b.t.events ? b.t.events.add : []).filter(function (e) { return e.by === sid; }).map(function (e) { return { id: e.id, date: e.date, time: e.time, title: e.title }; }),
    praise: feat_('praise'), praises: as === 's' ? mine('praises').map(prOut_) : [],
    room: w, any: !!(b.log.length || Object.keys(b.t).length || Object.keys(b.p).some(function (k) { return k.indexOf('trypw:') === 0; })),
  };
}
