/**
 * Praise.js — 학급 특색 활동 : [칭찬합니다] (2026-12-31 선생님 요청)
 *  · 학생이 친구를 칭찬하는 글을 쓰면 '기다림'이 되고, 선생님이 [올리기]를 눌러야 칭찬 보드에 보인다. 이름을 밝힐지 익명으로 할지는 쓰는 학생이 고른다.
 *  · 익명은 다른 학생에게만 익명이다. 선생님은 누가 썼는지 본다 (장난이나 상처 주는 글을 막으려고). 쓰는 화면에도 그렇게 적어 둔다.
 *  · 보드는 우리 반 학생과 선생님만 본다 (학부모 · 수업만 듣는 학생은 아님). 다른 학생의 학번은 화면에 보내지 않는다 (친구는 짧은 표시로 고른다).
 *  · 이름 보호를 켠 학년 : 서버에 이름이 없으므로 친구의 학번을 넣어 고르고, 학생 화면에는 '15번'으로 보인다 (번호는 그때그때 셈하고 적어 두지 않는다).
 *  앞으로 [20일 챌린지] 같은 활동을 더하면 선생님 메뉴 [학급 특색 활동 업무]에 나란히 넣는다.
 */
var PR_WAIT_ = '기다림', PR_BACK_ = '돌려줌';   // 올린 것은 SHOW_(보임), 올렸다가 내린 것은 HIDE_(숨김)
var PR_DAY_ = 3, PR_MIN_ = 5, PR_MAX_ = 300, PR_BOARD_ = 100;
/** 명단이 아직 없을 때 화면 보기의 연습에서만 쓰는 친구 */
var PR_DEMO_ = [{ no: 0, name: '예시 친구 1', sid: 'demo1' }, { no: 0, name: '예시 친구 2', sid: 'demo2' }];

/** 칭찬할 수 있는 친구 : 우리 반에서 나를 뺀 모두 */
function prFriends_(who) {
  var l = roster_().filter(function (s) { return s.sid !== who.sid; });
  return !l.length && MEMO_.tryOn ? PR_DEMO_ : l;
}
/** 화면에 주는 친구 표시 (학번은 로그인에 쓰는 것이라 다른 학생에게 보내지 않는다) */
function prKey_(sid) { return mac_('praise|' + yr_() + '|' + sid).replace(/[^A-Za-z0-9]/g, '').slice(0, 10); }
/** 이름 보호를 켠 학년 : { 토큰 : 번호 } (설정의 학년 · 반과 번호 1~45 로 셈해 본다. 이 요청 안에서만) */
function prNos_() {
  if (MEMO_.prNos) return MEMO_.prNos;
  var cfg = settings_(), g = parseInt(cfg['학년'], 10), c = parseInt(cfg['반'], 10), out = {}, two = function (n) { return ('0' + n).slice(-2); };
  if (g > 0 && c > 0) for (var n = 1; n <= 45; n++) out[tok_(String(g) + two(c) + two(n))] = n;
  return (MEMO_.prNos = out);
}
/** 학생 화면에 보일 이름 */
function prName_(sid, label) {
  if (isTok_(sid)) return prNos_()[sid] ? prNos_()[sid] + '번' : '우리 반 친구';
  var st = person_(sid);
  return st ? st.name : String(label || '').replace(/^\d+번 /, '');
}
/** 새것부터 (적힌 시각이 같으면 나중에 적힌 것이 먼저) */
function prNew_(list, k) { return list.slice().reverse().sort(function (a, b) { return a[k] === b[k] ? 0 : a[k] < b[k] ? 1 : -1; }); }
function prBoard_() { return prNew_(rows_('praises').filter(function (p) { return p.state === SHOW_; }), 'shownAt'); }
/** 기다리는 것은 먼저 쓴 것부터 */
function prWait_() { return prNew_(rows_('praises').filter(function (p) { return p.state === PR_WAIT_; }), 'at').reverse(); }
function prToday_(sid, rows) { var day = today_(); return rows.filter(function (p) { return p.sid === sid && String(p.at).slice(0, 10) === day; }).length; }

/* ───────── 학생 ───────── */

/** 보드 · 내가 쓴 칭찬 · 고를 친구 */
function praise_(req, who) {
  if (who.r !== 's') fail_('학생만 볼 수 있습니다.');
  var all = rows_('praises'), board = prBoard_(), hak = tokOn_();
  return {
    list: board.slice(0, PR_BOARD_).map(function (p) {
      return { id: p.id, to: prName_(p.to, p.toName), from: p.anon === 'O' ? '' : prName_(p.sid, p.name), me: p.to === who.sid, text: p.text, at: String(p.shownAt).slice(0, 10) };
    }),
    total: board.length,
    mine: prNew_(all.filter(function (p) { return p.sid === who.sid; }), 'at').slice(0, 20).map(function (p) {
      return { id: p.id, to: prName_(p.to, p.toName), text: p.text, anon: p.anon === 'O', state: p.state, why: p.why, at: String(p.at).slice(0, 10) };
    }),
    friends: hak ? [] : prFriends_(who).map(function (s) { return { k: prKey_(s.sid), no: s.no, name: s.name }; }),
    hak: hak, left: Math.max(0, PR_DAY_ - prToday_(who.sid, all)), day: PR_DAY_, max: PR_MAX_,
  };
}
/** 칭찬 쓰기 { to : 친구 표시 또는 hak : 학번, text, anon } → 선생님이 올릴 때까지 기다림 */
function praiseSend_(req, who) {
  if (who.r !== 's') fail_('학생만 쓸 수 있습니다.');
  var text = text_(req.text, PR_MAX_), key = str_(req.to, 12), hak = str_(req.hak, 12), st;
  if (tokOn_()) {
    if (!/^\d{4,10}$/.test(hak)) fail_('칭찬할 친구의 학번을 넣어 주세요.');
    st = student_(tok_(hak));
    if (!st) fail_('우리 반에 없는 학번입니다. 다시 확인해 주세요.');
  } else {
    st = prFriends_(who).filter(function (s) { return prKey_(s.sid) === key; })[0];
    if (!st) fail_('칭찬할 친구를 골라 주세요.');
  }
  if (st.sid === who.sid) fail_('다른 친구를 칭찬해 주세요.');
  if (text.length < PR_MIN_) fail_('어떤 점을 칭찬하는지 조금 더 적어 주세요.');
  withLock_(function () {
    var all = toObjs_('praises', readSheet_('praises'));
    if (prToday_(who.sid, all) >= PR_DAY_) fail_('칭찬은 하루에 ' + PR_DAY_ + '개까지 쓸 수 있어요. 내일 또 써 주세요.');
    insert_('praises', { at: stamp_(), sid: who.sid, name: label_(student_(who.sid)), to: st.sid, toName: label_(st), text: text, anon: req.anon === true ? 'O' : '', state: PR_WAIT_, shownAt: '', why: '' });
  });
  return praise_({}, who);
}
/** 아직 올라가지 않은 내 칭찬 거두기 */
function praiseCancel_(req, who) {
  var id = str_(req.id, 20);
  withLock_(function () {
    var p = toObjs_('praises', readSheet_('praises')).filter(function (x) { return x.id === id; })[0];
    if (!p || p.sid !== who.sid) fail_('없는 칭찬입니다. 새로 고쳐 주세요.');
    if (p.state !== PR_WAIT_) fail_('이미 선생님이 확인한 칭찬입니다.');
    remove_('praises', id);
  });
  return praise_({}, who);
}

/* ───────── 선생님 ───────── */

function prOut_(p) {
  return { id: p.id, at: p.at, sid: p.sid, from: p.name, to: p.to, toName: p.toName, text: p.text, anon: p.anon === 'O', state: p.state, shownAt: p.shownAt, why: p.why };
}
/** 기다리는 것 · 보드 · 내린 것과 돌려준 것 · 아직 칭찬을 받지 못한 학생 */
function tPraises_() {
  var all = rows_('praises'), got = {}, board = prBoard_();
  board.forEach(function (p) { got[p.to] = (got[p.to] || 0) + 1; });
  return {
    wait: prWait_().map(prOut_), list: board.slice(0, 300).map(prOut_),
    off: prNew_(all.filter(function (p) { return p.state === HIDE_ || p.state === PR_BACK_; }), 'at').slice(0, 100).map(prOut_),
    none: roster_().filter(function (s) { return !got[s.sid]; }).map(function (s) { return { sid: s.sid, name: label_(s) }; }), students: roster_().length,
  };
}
/** { ids, act : show 보드에 올리기 · back 올리지 않기(why 는 쓴 학생에게 보임) · hide 보드에서 내리기 }. 처음 올릴 때만 칭찬받은 학생에게 알림이 간다 */
function tPraiseDo_(req) {
  var ids = (Array.isArray(req.ids) ? req.ids : []).slice(0, 100).map(function (x) { return str_(x, 20); }), act = str_(req.act, 10), why = str_(req.why, 100), first = [], n = 0;
  if (['show', 'back', 'hide'].indexOf(act) < 0) fail_('무엇을 할지 골라 주세요.');
  withLock_(function () {
    var r = readSheet_('praises'), patch = {}, now = stamp_();
    toObjs_('praises', r).forEach(function (p) {
      if (ids.indexOf(p.id) < 0) return;
      if (act === 'show' && p.state !== SHOW_) {
        patch[p.id] = { state: SHOW_, why: '', shownAt: p.shownAt || now };
        if (!p.shownAt) first.push(p.to);
      } else if (act === 'back' && p.state === PR_WAIT_) patch[p.id] = { state: PR_BACK_, why: why };
      else if (act === 'hide' && p.state === SHOW_) patch[p.id] = { state: HIDE_ };
    });
    n = Object.keys(patch).length;
    if (n) patchRows_('praises', r, patch);
  });
  if (!n) fail_('이미 처리한 칭찬입니다. 새로 고쳐 주세요.');
  if (first.length) try { pushTo_(match_({ roles: ['s'], sids: first }), appName_(), '친구가 나를 칭찬했어요. 눌러서 읽어 보세요.', '#praise'); } catch (e) { console.error('칭찬 알림', e); }
  var out = tPraises_();
  out.n = n;
  return out;
}
/** 아예 지우기 (올렸다 내린 것 · 돌려준 것만) */
function tPraiseDel_(req) {
  var id = str_(req.id, 20);
  withLock_(function () {
    var p = toObjs_('praises', readSheet_('praises')).filter(function (x) { return x.id === id; })[0];
    if (!p) fail_('없는 칭찬입니다. 새로 고쳐 주세요.');
    if (p.state !== HIDE_ && p.state !== PR_BACK_) fail_('보드에서 먼저 내려 주세요.');
    remove_('praises', id);
  });
  return tPraises_();
}
