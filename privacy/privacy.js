/* 개인정보 처리방침 : 학교 이름 · 책임자 · 담당자 · 시행일 · 보관 기간만 서버에서 받아 채운다 (선생님 앱 [설정 → 개인정보 처리방침]에서 고침) */
(function () {
  'use strict';
  var KEEP = { '학년 끝': '그 학년도가 끝날 때까지', '1년': '학년이 끝나고 1년', '졸업까지': '졸업할 때까지' };
  function put(k, text, todo) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-f="' + k + '"]'), function (el) { el.textContent = text; el.classList.toggle('todo', !!todo); });
  }
  function note(text) { var d = document.getElementById('draft'); d.textContent = text; d.hidden = !text; }
  function day(s) { var p = s.split('-'); return +p[0] + '년 ' + +p[1] + '월 ' + +p[2] + '일'; }
  function fill(r) {
    put('school', r.school || '');
    put('keep', KEEP[r.keep] || KEEP['1년']);
    put('officer', r.officer || '아직 적지 않음', !r.officer);
    put('contact', r.contact || '아직 적지 않음', !r.contact);
    put('from', r.from ? day(r.from) + '부터 시행 (처음 만든 방침)' : '2026년 12월 29일 초안을 만듦. 시행일은 학교의 확인을 받은 뒤 적습니다.');
    note(r.from ? '' : '초안입니다. 학교의 확인을 받은 뒤 시행일을 적고 이 표시를 지웁니다.');
  }
  function fail() {
    put('officer', '지금 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요', true);
    put('contact', '지금 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요', true);
  }
  fetch(self.UB_EXEC, { method: 'POST', body: JSON.stringify({ action: 'privacy' }), redirect: 'follow', credentials: 'omit' })
    .then(function (r) { return r.json(); }).then(function (r) { if (r.ok) fill(r); else fail(); }).catch(fail);
})();
