/**
 * 이름 보호 (2026-12-28 선생님 요청 : "익명 토큰으로 바꿔서 내보낸다던지")
 *
 *  · 켠 학년에는 이 서버와 시트에 학생 이름 · 번호 · 학번 · 학부모 전화를 두지 않고, 토큰(S-7F3K2QM)만 둔다.
 *    이름표(토큰 ↔ 학번 · 이름 · 전화)는 선생님 기기에만 있다 (common/names.js 가 잠가서 저장).
 *  · 토큰 = HMAC(비밀 열쇠 EDU_PEPPER, 학년도 | 학번) 의 앞부분. 같은 학번은 늘 같은 토큰이라, 학생은 지금처럼 학번과 비밀번호로 들어온다 :
 *    서버는 받은 학번을 그 자리에서 토큰으로 바꿔 찾고, 학번은 적어 두지 않는다. 이름표를 잃어버려도 명단을 다시 고르면 되살아난다.
 *  · 학년도마다 토큰이 다르다 → 해가 바뀌면 같은 학번의 새 학생과 섞이지 않는다.
 *  · 켜고 끄는 것은 [새 학년 시작]에서만 (Year.js). 쓰던 명단을 도중에 바꾸지 않는다. 어느 학년에 켰는지는 스크립트 속성 tok = { 학년 표시 : 학년도 }.
 *  · 시트의 이름 칸 : '@S-7F3K2QM' = 이름, '@@S-7F3K2QM' = 번호와 이름. 화면이 이름표로 바꿔 보인다 (학번 칸의 토큰에는 @ 이 없다).
 *  · 교과 앱의 계정 시트(edu_users)에는 아직 학번과 이름이 있다. 읽는 곳(schoolUsers_)에서 바로 토큰으로 바꿔, 이 앱에는 적지 않는다.
 *  주의 : EDU_PEPPER 가 바뀌면 토큰이 모두 달라져 아무도 들어오지 못한다. 바꾸지 말 것.
 */
function tokMap_() {
  if (MEMO_.tok === undefined) {
    var raw = props_().getProperty('tok');
    MEMO_.tok = raw ? JSON.parse(raw) : {};
  }
  return MEMO_.tok;
}
/** 지금 보는 학년의 학년도 ('' 이면 이름 보호를 켜지 않은 학년) */
function tokSalt_() { return tokMap_()[yr_()] || ''; }
function tokOn_() { return !!tokSalt_(); }
function isTok_(v) { return /^S-[A-HJKMNP-Z2-9]{7}$/.test(String(v)); }
/** 학번이나 토큰의 모양인지 */
function isSid_(v) { return /^\d{4,10}$/.test(String(v)) || isTok_(v); }
function tok_(hak, salt) {
  var key = pepper_(), out = 'S-';
  if (!key) fail_('서버의 비밀 열쇠가 없어 학번을 확인할 수 없습니다. 선생님께 말씀드려 주세요.');
  var b = Utilities.computeHmacSha256Signature('tok1|' + (salt || tokSalt_()) + '|' + hak, key);
  for (var i = 0; i < 7; i++) out += PARENT_ALPHA_.charAt((b[i] & 255) % PARENT_ALPHA_.length);
  return out;
}
/** 학생이 넣은 학번 → 이 학년의 학번 칸에 적힌 값 (이름 보호를 켰으면 토큰) */
function sidIn_(sid) { return tokOn_() && /^\d{4,10}$/.test(sid) ? tok_(sid) : sid; }
/** 새로 켤 때 쓰는 학년도 : 11월부터는 다음 해 */
function tokYear_() { var d = today_(); return String(+d.slice(0, 4) + (+d.slice(5, 7) >= 11 ? 1 : 0)); }

/** 선생님 : 학번들 → 토큰 { sids : [학번] } → { toks : { 학번 : 토큰 } }. 적어 두지 않는다 */
function tTokens_(req) {
  if (!tokOn_()) fail_('이름 보호를 켠 학년이 아닙니다.');
  var out = {};
  (Array.isArray(req.sids) ? req.sids : []).slice(0, 400).forEach(function (s) { s = str_(s, 12); if (/^\d{4,10}$/.test(s)) out[s] = tok_(s); });
  return { toks: out };
}
/** 이름 보호를 켠 학년의 명단 : 한 줄에 학번 하나만 받는다. 이름이 섞여 오면 읽지 않고 멈춘다 */
function tokLines_(text, salt) {
  var seen = {}, list = [];
  String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String).slice(0, 60).forEach(function (hak) {
    if (!/^\d{4,10}$/.test(hak)) fail_('이름 보호를 켠 학년에는 이름을 서버로 보내지 않습니다. 앱을 새로 고친 뒤 다시 해 주세요.');
    var t = tok_(hak, salt);
    if (seen[t] && seen[t] !== hak) fail_('두 학번이 같은 토큰이 되었습니다. 이 명단은 이름 보호로 넣을 수 없습니다.');
    if (!seen[t]) list.push({ no: 0, name: '@' + t, sid: t });
    seen[t] = hak;
  });
  return { list: list, skipped: [] };
}
/** 교과 앱 계정의 줄 : 이 앱 안에서는 토큰으로. hak · real(계정 시트의 학번 · 이름)은 기억(캐시)에 두지 않는다 */
function tokUser_(u) {
  if (isTok_(u.sid)) { u.hak = u.sid; return u; }
  var m = /^([1-6])(\d{2})\d{2}$/.exec(u.sid);
  u.hak = u.sid; u.real = u.name;
  u.cls = m && +m[2] ? m[1] + '-' + (+m[2]) : '';   // 반 시간표에 쓴다
  u.sid = tok_(u.hak); u.name = '@' + u.sid;
  return u;
}
/** 토큰 → 교과 앱 계정 시트의 학번 (계정이 없으면 ''). 이름 보호를 켜지 않았으면 받은 그대로 */
function hakMap_() {
  var m = {};
  if (tokOn_()) schoolUsers_(true).forEach(function (u) { m[u.sid] = u.hak; });
  return m;
}
function hak_(sid, map) { return isTok_(sid) ? (map || hakMap_())[sid] || '' : sid; }
