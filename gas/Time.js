/**
 * Time.js — 나이스 수업 시간표 (2026-12-28 선생님 요청)
 *  · 나이스 교육정보 개방 포털의 학교 시간표(학년 · 반 · 날짜 · 교시마다 과목 이름)를 한 주씩 받아 6시간 기억한다. 학교가 공개한 자료라 선생님 · 학생 이름은 없다.
 *  · 선생님 이름이 없으므로 '내 시간표'는 선생님이 고른 과목과 반(설정 '내 시간표')을 화면에서 골라낸다. 그래서 수업이 바뀌면 저절로 따라 바뀐다.
 *  · 학생 · 학부모에게는 자기 반 것만 보낸다. 인증키가 없으면 나이스가 5줄만 주므로 쓰지 않는다 (틀린 시간표를 보이지 않게).
 */

/** 시간표를 쓸 수 있는지 : 기능을 켰고 학교 이름과 인증키가 있음 */
function ttOn_() {
  var c = settings_();
  return feat_('time') && !!str_(c['나이스 인증키'], 64) && !!str_(c['학교 이름'], 40);
}
/** 그날이 든 주의 월요일 */
function ttMon_(day) {
  var d = isDay_(day) ? day : today_(), w = new Date(d + 'T00:00:00Z').getUTCDay();
  return addDays_(d, w === 0 ? -6 : 1 - w);
}
/** 학생 · 학부모의 반 '2-3'. 수업만 듣는 학생은 학번(학년 1 · 반 2 · 번호 2글자)에서, 예시 학생은 설정의 반 (없으면 1-1) */
function ttClass_(who) {
  var c = settings_(), g = parseInt(c['학년'], 10), n = parseInt(c['반'], 10), mine = g && n ? g + '-' + n : '';
  if (who.sid === DEMO_SID_) return mine || '1-1';
  if (who.r !== 'k') return mine;
  if (who.ku && who.ku.cls !== undefined) return who.ku.cls;   // 이름 보호 : 토큰에는 반이 없다
  var m = /^([1-6])(\d{2})\d{2}$/.exec(String(who.sid));
  return m && +m[2] ? m[1] + '-' + (+m[2]) : '';
}

/** 한 주(월~금) 학교 전체 → { n : [과목 이름], d : { 날짜 : { '2-3' : [1교시 과목 번호, 2교시, …] } }, at : 나이스가 올린 날 }. 빈 교시는 -1, 한 칸에 둘이면 [번호, 번호] */
function ttWeek_(mon) {
  var school = neisSchool_();
  if (!school) return null;
  var cache = CacheService.getScriptCache(), ck = 'neis:tt:' + neisGen_() + ':' + school.code + ':' + mon;
  var hit = cacheGet_(cache, ck);
  if (hit) return hit;
  var svc = /초등학교$/.test(school.name) ? 'elsTimetable' : /중학교$/.test(school.name) ? 'misTimetable' : 'hisTimetable';
  var out = { n: [], d: {}, at: '' }, at = {};
  neisAll_(svc, { ATPT_OFCDC_SC_CODE: school.atpt, SD_SCHUL_CODE: school.code, TI_FROM_YMD: neisYmd_(mon), TI_TO_YMD: neisYmd_(addDays_(mon, 4)) }, str_(settings_()['나이스 인증키'], 64), 5).forEach(function (r) {
    var g = parseInt(r.GRADE, 10), p = parseInt(r.PERIO, 10), name = String(r.ITRT_CNTNT || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    var c = String(r.CLASS_NM || r.CLRM_NM || '').trim().replace(/^0+(?=\d)/, '');
    if (!g || !c || !(p >= 1 && p <= 12) || !name || !/^\d{8}$/.test(String(r.ALL_TI_YMD))) return;
    var day = neisDay_(r.ALL_TI_YMD), key = g + '-' + c, i = at['=' + name];
    if (i === undefined) { i = at['=' + name] = out.n.length; out.n.push(name); }
    if (String(r.LOAD_DTM || '') > out.at) out.at = String(r.LOAD_DTM);
    var d = out.d[day] = out.d[day] || {}, l = d[key] = d[key] || [];
    while (l.length < p) l.push(-1);
    var was = l[p - 1];
    if (was === -1) l[p - 1] = i;
    else if ([].concat(was).indexOf(i) < 0) l[p - 1] = [].concat(was, i);
  });
  out.at = /^\d{8}/.test(out.at) ? neisDay_(out.at) : '';
  if (out.n.length) cachePut_(cache, ck, out);
  else { try { cache.putAll(obj_(ck, '1', ck + ':0', JSON.stringify(out)), 3600); } catch (e) { /* 기억하지 못해도 된다 */ } }   // 아직 안 올라온 주는 한 시간만
  return out;
}
function obj_(a, x, b, y) { var o = {}; o[a] = x; o[b] = y; return o; }

/** 수업이 제대로 있는 주인지 (방학 · 시험 주간이 아닌) : 과목을 고를 때 쓴다 */
var TT_OFF_ = /방학|휴업|휴일|공휴|재량|개교기념/, TT_EXAM_ = /고사|평가\(|시험/;
function ttFull_(w) {
  var good = 0;
  Object.keys(w.d).forEach(function (day) {
    var seen = {}, d = w.d[day];
    Object.keys(d).forEach(function (c) { d[c].forEach(function (i) { [].concat(i).forEach(function (x) { if (x >= 0 && !TT_OFF_.test(w.n[x]) && !TT_EXAM_.test(w.n[x])) seen[x] = 1; }); }); });
    if (Object.keys(seen).length >= 8) good++;
  });
  return good >= 3;
}

/** 선생님 : { from, pick } → 학교 전체 한 주와 내가 고른 수업. pick 이면 수업이 제대로 있는 가장 가까운 주를 찾아 준다 (방학 · 시험 때도 고를 수 있게) */
function tTimetable_(req) {
  var mon = ttMon_(req.from), c = settings_();
  var out = { from: mon, on: ttOn_(), mine: str_(c['내 시간표'], 1000), cls: ttClass_({ r: 't' }), n: [], d: {}, at: '' };
  if (!out.on) return out;
  try {
    var w = ttWeek_(mon);
    if (req.pick === true) {
      for (var i = 1; i <= 7 && !(w && ttFull_(w)); i++) {
        var x = ttWeek_(addDays_(mon, -7 * i));
        if (x && ttFull_(x)) { w = x; out.from = addDays_(mon, -7 * i); }
      }
    }
    if (w) { out.n = w.n; out.d = w.d; out.at = w.at; }
  } catch (e) { out.err = String(e.message || e); }
  return out;
}
/** 학생 · 학부모 : { from } → 우리 반 한 주 { cls, d : { 날짜 : [1교시 과목, …] } }. 앞뒤 4주까지만 */
function timetable_(req, who) {
  var now = ttMon_(today_()), mon = ttMon_(req.from), cls = ttClass_(who);
  if (mon < addDays_(now, -28) || mon > addDays_(now, 28)) mon = now;
  var out = { from: mon, cls: cls, d: {}, at: '' };
  if (!cls || !ttOn_()) return out;
  try {
    var w = ttWeek_(mon);
    if (w) {
      out.at = w.at;
      Object.keys(w.d).forEach(function (day) {
        var l = w.d[day][cls];
        if (l) out.d[day] = l.map(function (i) { return i === -1 ? '' : [].concat(i).map(function (x) { return w.n[x]; }).join(' / '); });
      });
    }
  } catch (e) { out.err = '시간표를 잠깐 불러오지 못했습니다. 조금 뒤에 다시 열어 주세요.'; console.error('시간표', e); }
  return out;
}
/** 미리 받아 두기 : 이번 주와 다음 주 */
function ttWarm_() {
  if (!ttOn_()) return;
  var mon = ttMon_(today_());
  ttWeek_(mon); ttWeek_(addDays_(mon, 7));
}
