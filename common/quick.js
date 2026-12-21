// 빠른 추가 : "내일 3시 학부모 상담 #상담 !" 같은 한 줄에서 날짜 · 시각 · 분류 · 중요를 알아본다 (선생님 교무수첩)
// UB.quick(글, 오늘 'YYYY-MM-DD') → { title, date, end, time, tag, important }
(function (root) {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function day(s) { return new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))); }
  function add(s, n) { var d = day(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function real(y, m, d) { var t = new Date(Date.UTC(y, m - 1, d)); return m >= 1 && m <= 12 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; }
  function dow(s) { return day(s).getUTCDay(); }   // 0 일요일

  var WEEK = '일월화수목금토';
  var DATE = '(?:오늘|내일|모레|글피|(?:(?:이번|다음|다다음)\\s*주|담주|이번주|다음주)?\\s*[일월화수목금토](?:요일|욜)|\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일|\\d{1,2}[/.]\\d{1,2}|\\d{1,3}\\s*일\\s*(?:뒤|후)|\\d{1,2}\\s*일)';
  var TAIL = '(?:까지|에는|에|은|는|부터)?';

  /** 월 · 일만 있을 때 : 올해로 보되, 한 달 넘게 지난 날이면 내년 */
  function monthDay(today, m, d) {
    var y = +today.slice(0, 4);
    if (!real(y, m, d)) { if (real(y + 1, m, d)) y++; else return ''; }
    var s = y + '-' + pad(m) + '-' + pad(d);
    if (s < add(today, -31) && real(y + 1, m, d)) s = (y + 1) + s.slice(4);
    return s;
  }
  /** 날짜 말 하나 → 'YYYY-MM-DD'. base : 범위 끝("24일~26일")을 앞 날짜 기준으로 볼 때 */
  function oneDate(word, today, base) {
    var w = word.replace(/\s+/g, '');
    var m;
    if (w === '오늘') return today;
    if (w === '내일') return add(today, 1);
    if (w === '모레') return add(today, 2);
    if (w === '글피') return add(today, 3);
    if ((m = /^(\d{1,3})일(?:뒤|후)$/.exec(w))) return add(today, +m[1]);
    if ((m = /^(이번주|다음주|담주|다다음주)?([일월화수목금토])(?:요일|욜)$/.exec(w))) {
      var want = WEEK.indexOf(m[2]);
      if (!m[1]) { var gap = (want - dow(today) + 7) % 7; return add(today, gap); }   // 오늘부터 가장 가까운 그 요일
      var monday = add(today, -((dow(today) + 6) % 7));                                  // 이번 주 월요일 (주는 월요일부터)
      var weeks = m[1] === '이번주' ? 0 : m[1] === '다다음주' ? 2 : 1;
      return add(monday, weeks * 7 + (want + 6) % 7);
    }
    if ((m = /^(\d{1,2})월(\d{1,2})일$/.exec(w)) || (m = /^(\d{1,2})[/.](\d{1,2})$/.exec(w))) return monthDay(today, +m[1], +m[2]);
    if ((m = /^(\d{1,2})일$/.exec(w))) {
      var from = base || today;
      var y = +from.slice(0, 4), mo = +from.slice(5, 7), d = +m[1];
      if (!real(y, mo, d) || pad(d) < from.slice(8, 10)) { mo++; if (mo > 12) { mo = 1; y++; } }   // 이미 지난 날이면 다음 달
      return real(y, mo, d) ? y + '-' + pad(mo) + '-' + pad(d) : '';
    }
    return '';
  }

  function quick(text, today) {
    var out = { title: '', date: '', end: '', time: '', tag: '', important: false };
    var s = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
    var m;

    // #분류
    if ((m = /\s#([^\s#]{1,20})(?=\s)/.exec(s))) { out.tag = m[1]; s = s.replace(m[0], ' '); }
    // ! 또는 ⭐ (따로 떨어져 있을 때) → 중요
    if ((m = /\s(?:!|⭐)(?=\s)/.exec(s))) { out.important = true; s = s.replace(m[0], ' '); }

    // 시각 : 오후 3시 반 · 3시 30분 · 15:30 (오전 · 오후가 없고 1~7시면 오후로 본다)
    if ((m = /\s(오전|오후|아침|낮|저녁|밤)?\s?(\d{1,2})시(?:\s?(\d{1,2})분|\s?반)?(?:에|부터|까지)?(?=\s)/.exec(s))) {
      var hr = +m[2], mi = m[3] ? +m[3] : /반/.test(m[0]) ? 30 : 0;
      var ap = m[1] || '';
      if (/오후|저녁|밤/.test(ap) && hr < 12) hr += 12;
      else if (/오전|아침/.test(ap) && hr === 12) hr = 0;
      else if (!ap && hr >= 1 && hr <= 7) hr += 12;
      if (hr <= 23 && mi <= 59) { out.time = pad(hr) + ':' + pad(mi); s = s.replace(m[0], ' '); }
    } else if ((m = /\s([01]?\d|2[0-3]):([0-5]\d)(?:에|부터|까지)?(?=\s)/.exec(s))) {
      out.time = pad(+m[1]) + ':' + m[2]; s = s.replace(m[0], ' ');
    }

    // 날짜 (범위 ~ 도 된다)
    var re = new RegExp('\\s(' + DATE + ')(?:\\s?(?:~|부터)\\s?(' + DATE + '))?' + TAIL + '(?=\\s)');
    if ((m = re.exec(s))) {
      var a = oneDate(m[1], today);
      if (a) {
        out.date = a;
        var b = m[2] ? oneDate(m[2], today, a) : '';
        if (b && b > a) out.end = b;
        s = s.replace(m[0], ' ');
      }
    }

    out.title = s.replace(/\s+/g, ' ').trim();
    return out;
  }

  if (typeof module === 'object' && module.exports) module.exports = quick;
  else (root.UB = root.UB || {}).quick = quick;
})(this);
