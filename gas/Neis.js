/**
 * Neis.js — 나이스 교육정보 개방 포털 (open.neis.go.kr) 에서 학교 학사일정 · 급식을 가져온다
 *  · 인증키 없이도 되지만 한 번에 5건만 준다. 선생님이 무료 인증키를 받아 설정 탭에 넣으면 다 가져온다.
 *  · 달마다 6시간 기억해 둔다 (새벽에 한 번 새로 받는다).
 */
var NEIS_BASE_ = 'https://open.neis.go.kr/hub/';
var NEIS_GRADE_KEYS_ = ['ONE_GRADE_EVENT_YN', 'TW_GRADE_EVENT_YN', 'THREE_GRADE_EVENT_YN', 'FR_GRADE_EVENT_YN', 'FIV_GRADE_EVENT_YN', 'SIX_GRADE_EVENT_YN'];
var NEIS_NOISE_ = /^(토요휴업일)$/;

function neisYmd_(day) { return String(day).replace(/-/g, ''); }
function neisDay_(s) { s = String(s); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8); }

function neisHub_(svc, params, key, page) {
  var q = { Type: 'json', pIndex: String(page || 1), pSize: key ? '1000' : '5' };
  if (key) q.KEY = key;
  Object.keys(params).forEach(function (k) { q[k] = params[k]; });
  var url = NEIS_BASE_ + svc + '?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('나이스 서버 응답 오류 (' + res.getResponseCode() + ')');
  var d;
  try { d = JSON.parse(res.getContentText()); } catch (e) { throw new Error('나이스 응답을 읽지 못했습니다.'); }
  if (d.RESULT) {
    if (d.RESULT.CODE === 'INFO-200') return { rows: [], total: 0 };
    throw new Error('나이스 : ' + d.RESULT.MESSAGE + ' (' + d.RESULT.CODE + ')');
  }
  var part = d[svc];
  if (!Array.isArray(part)) return { rows: [], total: 0 };
  var head = (part[0] && part[0].head) || [];
  var result = (head.filter(function (h) { return h.RESULT; })[0] || {}).RESULT;
  if (result && result.CODE !== 'INFO-000') throw new Error('나이스 : ' + result.MESSAGE + ' (' + result.CODE + ')');
  var total = Number((head.filter(function (h) { return h.list_total_count; })[0] || {}).list_total_count) || 0;
  return { rows: (part[1] && part[1].row) || [], total: total };
}
function neisAll_(svc, params, key, maxPages) {
  var first = neisHub_(svc, params, key, 1);
  var rows = first.rows.slice();
  var per = key ? 1000 : 5;
  var pages = Math.min(Math.ceil(first.total / per), maxPages || 1);
  for (var p = 2; p <= pages; p++) rows = rows.concat(neisHub_(svc, params, key, p).rows);
  return rows;
}

/** 설정의 학교 이름 → { atpt, code } (스크립트 속성에 기억) */
function neisSchool_() {
  var c = settings_();
  var name = str_(c['학교 이름'], 40);
  if (!name) return null;
  var raw = props_().getProperty('neis:school');
  var s = raw ? JSON.parse(raw) : null;
  if (s && s.name === name) return s;
  var key = str_(c['나이스 인증키'], 64);
  var rows = neisHub_('schoolInfo', { SCHUL_NM: name }, key, 1).rows;
  if (!rows.length) throw new Error('나이스에서 "' + name + '" 학교를 찾지 못했습니다. 설정의 학교 이름을 정식 이름으로 쓰세요.');
  var r = rows.filter(function (x) { return x.SCHUL_NM === name; })[0] || rows[0];
  s = { name: name, atpt: r.ATPT_OFCDC_SC_CODE, code: r.SD_SCHUL_CODE };
  props_().setProperty('neis:school', JSON.stringify(s));
  return s;
}

function neisMonths_(from, to) {
  var out = [], m = from.slice(0, 7);
  while (m <= to.slice(0, 7) && out.length < 4) {
    out.push(m);
    var y = +m.slice(0, 4), mo = +m.slice(5, 7) + 1;
    if (mo > 12) { y++; mo = 1; }
    m = y + '-' + ('0' + mo).slice(-2);
  }
  return out;
}
function neisMonthEnd_(m) { var y = +m.slice(0, 4), mo = +m.slice(5, 7); return m + '-' + ('0' + new Date(Date.UTC(y, mo, 0)).getUTCDate()).slice(-2); }

/* ───────── 학사일정 ─────────
 * 2026-12-22 선생님 요청 : 겹쳐 나오는 것은 하나로 · 방학은 시작과 끝에만 · 쉬는 날은 날짜를 빨갛게 · 선생님이 고칠 수 있게
 */

/** 방학 (나이스는 방학을 날마다 한 줄씩 준다). '여름방학식' 같은 하루 행사는 아니다 */
var NEIS_VAC_ = /^(여름|겨울|봄|가을|학년말|학기말|하계|동계|춘계|단기)?방학(기간|중)?$/;
/** 같은 쉬는 날을 다르게 적은 것 → 한 이름으로 */
var NEIS_SAME_ = [
  [/성탄|기독탄신|크리스마스/, '성탄절'], [/^신정|1월1일|^새해(첫날)?$/, '신정'], [/석가탄신|부처님오신/, '부처님오신날'],
  [/^(삼일절|31절)/, '삼일절'], [/^(노동절|근로자의날)/, '노동절'],
];
function neisBare_(t) { return String(t).replace(/\([^)]*\)/g, '').replace(/[\s·.,‧ㆍ]/g, ''); }

/** 한 달치 [{ date, title, body, off, v(방학), g(학년 표시) }]. 6시간 기억 */
function neisMonth_(school, key, m) {
  var cache = CacheService.getScriptCache();
  var ck = 'neis:ev2:' + neisGen_() + ':' + school.code + ':' + m;
  var hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  var list = [], seen = {};
  // 인증키가 없으면 나이스는 몇 쪽을 달라고 해도 늘 첫 5줄만 준다 (여러 쪽을 이으면 같은 일정이 겹친다)
  neisAll_('SchoolSchedule', { ATPT_OFCDC_SC_CODE: school.atpt, SD_SCHUL_CODE: school.code, AA_FROM_YMD: neisYmd_(m + '-01'), AA_TO_YMD: neisYmd_(neisMonthEnd_(m)) }, key, key ? 2 : 1)
    .forEach(function (r) {
      var title = String(r.EVENT_NM || '').trim();
      if (!title || NEIS_NOISE_.test(title)) return;
      var kind = String(r.SBTR_DD_SC_NM || '');
      var v = NEIS_VAC_.test(neisBare_(title));
      var e = { date: neisDay_(r.AA_YMD), title: title, body: String(r.EVENT_CNTNT || '').trim(), off: !v && /휴업일|공휴일/.test(kind), v: v,
        g: NEIS_GRADE_KEYS_.map(function (k) { return String(r[k] || '').toUpperCase(); }).join('') };
      var id = e.date + '|' + title.replace(/\s/g, '') + '|' + e.g;
      if (seen[id]) { seen[id].off = seen[id].off || e.off; return; }   // 주간 · 야간처럼 똑같은 줄
      seen[id] = e;
      list.push(e);
    });
  try { cache.put(ck, JSON.stringify(list), CACHE_SEC_); } catch (e) { /* 크면 기억 안 함 */ }
  return list;
}
function neisMine_(e, g) { return !(g >= 1 && g <= 6 && e.g && e.g.indexOf('Y') >= 0 && e.g.charAt(g - 1) !== 'Y'); }
function neisNextMonth_(m, n) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7); }

/** 같은 날 겹친 것 하나로 : 이름이 같거나, 둘 다 쉬는 날이고 한 이름이 다른 이름을 품으면 (성탄절 · 기독탄신일(성탄절)) */
function neisMerge_(list) {
  var out = [], byDay = {};
  list.forEach(function (e) {
    var bare = e.off ? neisBare_(e.title) : e.title.replace(/\s/g, '');   // 쉬는 날만 괄호를 떼고 견준다 (지필평가(국어) · 지필평가(수학)은 다른 것)
    var same = e.off ? NEIS_SAME_.filter(function (s) { return s[0].test(bare); })[0] : null;
    var x = { date: e.date, title: same ? same[1] : e.title, body: e.body, off: e.off };
    var b = same ? same[1] : bare;
    var day = byDay[e.date] = byDay[e.date] || [];
    var twin = day.filter(function (y) { return y.b === b || (y.e.off && x.off && (y.b.indexOf(b) >= 0 || b.indexOf(y.b) >= 0)); })[0];
    if (twin) {
      twin.e.off = twin.e.off || x.off;
      if (!twin.e.body) twin.e.body = x.body;
      return;
    }
    day.push({ b: b, e: x });
    out.push(x);
  });
  return out;
}

/** 방학 기간 [{ title, from, to }] : 주말 · 공휴일로 끊긴 것은 잇고 (10일까지), 달을 넘어가면 앞뒤 달도 본다 */
function neisVacs_(school, key, months, g) {
  var GAP = 10, by = {};
  var add = function (m) {
    var any = false;
    neisMonth_(school, key, m).forEach(function (e) { if (e.v && neisMine_(e, g)) { (by[neisBare_(e.title)] = by[neisBare_(e.title)] || {})[e.date] = 1; any = true; } });
    return any;
  };
  months.forEach(add);
  var all = function () { var d = []; Object.keys(by).forEach(function (t) { d = d.concat(Object.keys(by[t])); }); return d.sort(); };
  var first = months[0], last = months[months.length - 1], i, d;
  for (i = 0; key && i < 3 && (d = all()).length && d[0] <= addDays_(first + '-01', GAP); i++) { first = neisNextMonth_(first, -1); if (!add(first)) break; }
  for (i = 0; key && i < 3 && (d = all()).length && d[d.length - 1] >= addDays_(neisMonthEnd_(last), -GAP); i++) { last = neisNextMonth_(last, 1); if (!add(last)) break; }
  var out = [];
  Object.keys(by).forEach(function (t) {
    var run = null;
    Object.keys(by[t]).sort().forEach(function (day) {
      if (run && day <= addDays_(run.to, GAP)) { run.to = day; return; }
      run = { title: t, from: day, to: day };
      out.push(run);
    });
  });
  return out;
}

/**
 * 학사일정 [{ date, title, body, off(쉬는 날), nk(나이스 원래 날짜|이름), fixed(선생님이 고침) }]
 *  우리 학년 행사 + 학년 표시가 없는 행사. 선생님이 고친 것 · 뺀 것은 '학사일정 고침' 탭에 따로 두고 여기서 바꿔 낀다
 */
function neisEvents_(from, to) {
  var fixes = {}, moved = [];
  rows_('neisfix').forEach(function (f) {
    if (!f.key) return;
    fixes[f.key] = 1;
    if (f.hide !== 'O' && isDay_(f.date) && f.date >= from && f.date <= to) moved.push({ date: f.date, title: f.title, body: f.body, off: f.off === 'O', nk: f.key, fixed: true });
  });
  return neisBase_(from, to).filter(function (e) { return !fixes[e.nk]; }).concat(moved).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}
/** 나이스에서 온 그대로 (겹친 것 · 방학만 다듬음) */
function neisBase_(from, to) {
  var school = neisSchool_();
  if (!school) return [];
  var c = settings_();
  var key = str_(c['나이스 인증키'], 64);
  var g = parseInt(c['학년'], 10) || 0;
  var months = neisMonths_(from, to);
  var list = [], vac = false;
  months.forEach(function (m) {
    neisMonth_(school, key, m).forEach(function (e) {
      if (!neisMine_(e, g)) return;
      if (e.v) { vac = true; return; }
      if (e.date >= from && e.date <= to) list.push(e);
    });
  });
  var out = neisMerge_(list);
  if (vac) {
    neisVacs_(school, key, months, g).forEach(function (v) {
      var one = !key || v.from === v.to;   // 인증키가 없으면 몇 줄만 와서 끝을 알 수 없다
      if (v.from >= from && v.from <= to) out.push({ date: v.from, title: v.title + (one ? '' : ' 시작'), body: one ? '' : mdKo_(v.from) + ' ~ ' + mdKo_(v.to), off: false });
      if (!one && v.to >= from && v.to <= to) out.push({ date: v.to, title: v.title + ' 끝', body: mdKo_(v.from) + ' ~ ' + mdKo_(v.to), off: false });
    });
  }
  out.forEach(function (e) { e.nk = e.date + '|' + e.title; });
  return out;
}

/**
 * 학사일정 고치기 (선생님) { nk, date, title, body, off } · 달력에서 빼기 { nk, hide: true } · 다시 넣기 { nk, hide: false } · 원래대로 { nk, reset: true }
 *  나이스 자료는 그대로 두고 우리 앱에서 보이는 것만 바꾼다. 학생 · 학부모 달력에도 똑같이 보인다
 */
function tNeisFix_(req) {
  var nk = str_(req.nk, 90);
  if (!isDay_(nk.slice(0, 10)) || nk.charAt(10) !== '|') fail_('어느 일정인지 알 수 없습니다. 새로 고쳐 주세요.');
  var row = null;
  if (!req.reset) {
    var old = rows_('neisfix').filter(function (f) { return f.key === nk; })[0];
    if (req.hide === true) {
      row = { key: nk, date: old ? old.date : '', title: old ? old.title : '', body: old ? old.body : '', off: old ? old.off : '', hide: 'O', at: stamp_() };   // 고친 적이 없으면 비워 둔다
    } else if (req.hide === false) {
      if (old && old.date) row = { hide: '', at: stamp_() };   // 고친 것은 고친 대로 다시 보인다
    } else {
      if (!isDay_(req.date)) fail_('날짜를 골라 주세요.');
      var title = str_(req.title, 60);
      if (!title) fail_('제목을 적어 주세요.');
      row = { key: nk, date: req.date, title: title, body: text_(req.body, 3000), off: req.off ? 'O' : '', hide: '', at: stamp_() };
    }
  }
  withLock_(function () {
    var had = toObjs_('neisfix', readSheet_('neisfix')).filter(function (f) { return f.key === nk; });
    if (row && had.length) return update_('neisfix', had[0].id, row);
    if (row) return insert_('neisfix', row);
    had.forEach(function (f) { remove_('neisfix', f.id); });
  });
  return { nk: nk };
}

/** 급식 메뉴 다듬기 : 알레르기 번호 (1.2.5.) 와 기호를 뺀다 */
function neisDish_(s) {
  return String(s).replace(/\(\s*[\d.\s]+\)/g, '').replace(/(\d{1,2}\.)+\s*$/, '').replace(/[*#]+/g, '').replace(/\s+/g, ' ').trim();
}
/** 급식 { 'YYYY-MM-DD': [{ type, dishes, cal }] } */
function neisMeals_(from, to) {
  var school = neisSchool_();
  if (!school) return {};
  var key = str_(settings_()['나이스 인증키'], 64);
  var cache = CacheService.getScriptCache();
  var out = {};
  var order = { 조식: 0, 중식: 1, 석식: 2 };
  neisMonths_(from, to).forEach(function (m) {
    var ck = 'neis:meal:' + neisGen_() + ':' + school.code + ':' + m;
    var hit = cache.get(ck);
    var days;
    if (hit) days = JSON.parse(hit);
    else {
      days = {};
      neisAll_('mealServiceDietInfo', { ATPT_OFCDC_SC_CODE: school.atpt, SD_SCHUL_CODE: school.code, MLSV_FROM_YMD: neisYmd_(m + '-01'), MLSV_TO_YMD: neisYmd_(neisMonthEnd_(m)) }, key, 1)
        .forEach(function (r) {
          var day = neisDay_(r.MLSV_YMD);
          if ((days[day] || []).some(function (x) { return x.type === String(r.MMEAL_SC_NM || '급식'); })) return;   // 겹친 줄
          var dishes = String(r.DDISH_NM || '').split(/<br\s*\/?>/i).map(neisDish_).filter(String);
          (days[day] = days[day] || []).push({ type: String(r.MMEAL_SC_NM || '급식'), dishes: dishes, cal: String(r.CAL_INFO || '').trim() });
        });
      Object.keys(days).forEach(function (k) {
        days[k].sort(function (a, b) { return (order[a.type] === undefined ? 9 : order[a.type]) - (order[b.type] === undefined ? 9 : order[b.type]); });
      });
      try { cache.put(ck, JSON.stringify(days), 21600); } catch (e) { /* 크면 기억 안 함 */ }
    }
    Object.keys(days).forEach(function (d) { if (d >= from && d <= to) out[d] = days[d]; });
  });
  return out;
}

/** 학교 정보와 기억한 일정 · 급식을 버린다 (설정을 바꿨을 때 · [다시 불러오기]) : 기억 이름에 붙는 판 번호를 올린다 */
function neisClear_() {
  props_().deleteProperty('neis:school');
  props_().setProperty('neis:gen', String((+props_().getProperty('neis:gen') || 0) + 1));
}
function neisGen_() { return props_().getProperty('neis:gen') || '0'; }

/** 저녁 7시 : 내일 학급 일정이 있으면 학생 · 학부모에게 (나이스 휴업일 · 공휴일도) */
function tomorrowPush_() {
  var day = addDays_(today_(), 1);
  if (!feat_('classcal')) return;
  var items = rows_('events', true).filter(function (e) {
    var end = isDay_(e.end) && e.end > e.date ? e.end : e.date;
    return e.target !== '선생님' && e.done !== 'O' && isDay_(e.date) && e.date <= day && end >= day;
  }).map(function (e) { return e.title; });
  try { neisEvents_(day, day).forEach(function (e) { if (e.off || items.length) items.push(e.title); }); } catch (e) { /* 나이스가 안 되면 학급 일정만 */ }
  if (!items.length) return;
  var body = '내일 (' + day.slice(5).replace('-', '/') + ') : ' + items.slice(0, 4).join(', ');
  var res = pushTo_(match_({ roles: ['s', 'p'] }), appName_(), body, '#cal');
  logSend_(appName_(), body, '내일 일정 (저절로)', res);
}

/** 아침 7시 30분 : 오늘 할 일을 선생님께. 알림만 봐도 무슨 일인지 알게 짧게 적는다 (12-29 선생님 요청)
 *   제목 '오늘 일정 1 · 할 일 3'   내용 '10:00 교무회의 / 생기부 점검 / 상담 일지(2일 지남) 외 1개' */
function todoPush_() {
  var day = today_();
  var due = rows_('todos', true).filter(function (t) { return t.done !== 'O' && t.due && t.due <= day; })
    .sort(function (a, b) { return (b.due === day) - (a.due === day) || (b.important === 'O') - (a.important === 'O') || (a.due < b.due ? 1 : a.due > b.due ? -1 : 0); });   // 오늘까지 → 중요한 것 → 얼마 안 지난 것
  var shared = feat_('classcal');
  var ev = rows_('events', true).filter(function (e) { return e.done !== 'O' && (e.target === '선생님' || shared) && nthDay_(e, day); });
  var cs = feat_('counsel') ? rows_('counsel', true).filter(function (c) { return c.sid && c.date === day; }) : [];
  var pr = feat_('praise') ? prWait_().length : 0;   // 올리기를 기다리는 칭찬
  if (!due.length && !ev.length && !cs.length && !pr) return;
  var hide = str_(settings_()['선생님 알림 내용']) !== '보임', names = hide ? knownNames_() : [];
  var short = function (s, n) { s = str_(s); names.forEach(function (x) { s = s.split(x).join(x.charAt(0) + '○○'); }); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
  // 일정과 상담은 시각 차례로 (시각 없는 것 먼저)
  var today = ev.map(function (e) { var n = nthDay_(e, day); return { time: n > 1 ? '' : e.time || '', text: short(e.title, 22) + (n > 1 ? '(' + n + '일째)' : '') }; })
    .concat(cs.map(function (c) { return { time: c.time, text: counselWho_(c, hide) + ' 상담' }; }))
    .sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
  var all = today.map(function (x) { return (x.time ? x.time + ' ' : '') + x.text; })
    .concat(due.map(function (t) { return short(t.title, 22) + (t.due < day ? '(' + daysPast_(t.due, day) + '일 지남)' : ''); })).concat(pr ? ['칭찬 ' + pr + '개 확인'] : []);
  var body = '', n = 0;
  while (n < all.length && (body + ' / ' + all[n]).length <= 100) body += (n ? ' / ' : '') + all[n++];
  if (n < all.length) body += ' 외 ' + (all.length - n) + '개';
  pushTeacher_('오늘 ' + [cs.length ? '상담 ' + cs.length : '', ev.length ? '일정 ' + ev.length : '', due.length ? '할 일 ' + due.length : '', pr && !today.length && !due.length ? '칭찬 ' + pr : ''].filter(String).join(' · '), body,
    due.length || ev.length ? '#todos' : cs.length ? '#counsel' : '#praise', '', true);
}
/** 오늘이 그 일정의 며칠째인가 (아니면 0). 7일보다 긴 일정(방학 등)은 첫날과 마지막 날만 : 아침마다 울리지 않게 */
function nthDay_(e, day) {
  if (!isDay_(e.date) || e.date > day) return 0;
  var end = isDay_(e.end) && e.end > e.date ? e.end : e.date;
  if (day > end || (daysPast_(e.date, end) >= 7 && day !== e.date && day !== end)) return 0;
  return daysPast_(e.date, day) + 1;
}
function daysPast_(from, to) { return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000); }
/** 알림에서 가릴 이름 : 우리 반과 교과 계정의 학생 (긴 이름부터) */
function knownNames_() {
  var out = {}, put = function (x) { var n = str_(x.name, 30); if (/^[가-힣]{2,5}$/.test(n)) out[n] = 1; };
  rows_('students', true).forEach(put);
  if (schoolOn_()) try { schoolUsers_().forEach(put); } catch (e) { console.error('교과 계정 읽기', e); }
  return Object.keys(out).sort(function (a, b) { return b.length - a.length; });
}

/** '2027-03-24' → '3월 24일' */
function mdKo_(d) { var p = String(d).split('-'); return (+p[1]) + '월 ' + (+p[2]) + '일'; }
