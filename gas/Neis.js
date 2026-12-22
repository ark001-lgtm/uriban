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

/** 학사일정 [{ date, title, body, off }] (우리 학년 행사 + 학년 표시가 없는 행사) */
function neisEvents_(from, to) {
  var school = neisSchool_();
  if (!school) return [];
  var c = settings_();
  var key = str_(c['나이스 인증키'], 64);
  var g = parseInt(c['학년'], 10) || 0;
  var cache = CacheService.getScriptCache();
  var out = [];
  neisMonths_(from, to).forEach(function (m) {
    var ck = 'neis:ev:' + neisGen_() + ':' + school.code + ':' + m;
    var hit = cache.get(ck);
    var list;
    if (hit) list = JSON.parse(hit);
    else {
      list = [];
      neisAll_('SchoolSchedule', { ATPT_OFCDC_SC_CODE: school.atpt, SD_SCHUL_CODE: school.code, AA_FROM_YMD: neisYmd_(m + '-01'), AA_TO_YMD: neisYmd_(neisMonthEnd_(m)) }, key, key ? 2 : 8)
        .forEach(function (r) {
          var title = String(r.EVENT_NM || '').trim();
          if (!title || NEIS_NOISE_.test(title)) return;
          var flags = NEIS_GRADE_KEYS_.map(function (k) { return String(r[k] || '').toUpperCase(); });
          list.push({ date: neisDay_(r.AA_YMD), title: title, body: String(r.EVENT_CNTNT || '').trim(), off: /휴업일|공휴일/.test(String(r.SBTR_DD_SC_NM || '')), g: flags.join('') });
        });
      try { cache.put(ck, JSON.stringify(list), 21600); } catch (e) { /* 크면 기억 안 함 */ }
    }
    list.forEach(function (e) {
      if (e.date < from || e.date > to) return;
      if (g >= 1 && g <= 6 && e.g && e.g.indexOf('Y') >= 0 && e.g.charAt(g - 1) !== 'Y') return;
      out.push({ date: e.date, title: e.title, body: e.body, off: e.off });
    });
  });
  return out;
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
      neisAll_('mealServiceDietInfo', { ATPT_OFCDC_SC_CODE: school.atpt, SD_SCHUL_CODE: school.code, MLSV_FROM_YMD: neisYmd_(m + '-01'), MLSV_TO_YMD: neisYmd_(neisMonthEnd_(m)) }, key, key ? 1 : 12)
        .forEach(function (r) {
          var day = neisDay_(r.MLSV_YMD);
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

/** 아침 7시 30분 : 오늘까지인 할 일을 선생님께 */
function todoPush_() {
  var day = today_();
  var due = rows_('todos', true).filter(function (t) { return t.done !== 'O' && t.due && t.due <= day; });
  var ev = rows_('events', true).filter(function (e) { return e.date === day && e.target === '선생님' && e.done !== 'O'; })
    .sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
  if (!due.length && !ev.length) return;
  var head = [ev.length ? '오늘 일정 ' + ev.length + '개' : '', due.length ? '할 일 ' + due.length + '개' : ''].filter(String).join(' · ');
  var body = ev.slice(0, 3).map(function (e) { return (e.time ? e.time + ' ' : '') + e.title; })
    .concat(due.slice(0, 3).map(function (t) { return '☐ ' + t.title; })).join(', ');
  pushTeacher_(head, body, '#todos');
}
