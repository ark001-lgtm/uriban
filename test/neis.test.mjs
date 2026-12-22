// 시험 : 나이스 학사일정 (2026-12-22 선생님 요청) — 쉬는 날 · 겹친 것 하나로 · 방학은 시작과 끝만 · 고치기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, studentLogin } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const head = (n) => ({ head: [{ list_total_count: n }, { RESULT: { CODE: 'INFO-000' } }] });
const YYY = { ONE_GRADE_EVENT_YN: 'Y', TW_GRADE_EVENT_YN: 'Y', THREE_GRADE_EVENT_YN: 'Y' };
const days = (a, b) => { const o = []; for (let d = new Date(a + 'T00:00:00Z'); d <= new Date(b + 'T00:00:00Z'); d = new Date(+d + 864e5)) o.push(d.toISOString().slice(0, 10)); return o; };

/** 진짜 나이스처럼 : 달 범위로 거르고, 열쇠가 없으면 몇 쪽이든 늘 첫 5줄 */
function school(rows) {
  const calls = [];
  const neis = (url) => {
    const q = new URL(url).searchParams;
    if (/schoolInfo/.test(url)) return { schoolInfo: [head(1), { row: [{ SCHUL_NM: '평택여자고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
    if (/SchoolSchedule/.test(url)) {
      calls.push(q.get('AA_FROM_YMD'));
      const all = rows.filter((r) => r.AA_YMD >= q.get('AA_FROM_YMD') && r.AA_YMD <= q.get('AA_TO_YMD')).sort((a, b) => a.AA_YMD - b.AA_YMD);
      if (!all.length) return { RESULT: { CODE: 'INFO-200', MESSAGE: '없음' } };
      const n = +q.get('pSize'), p = +q.get('pIndex');
      return { SchoolSchedule: [head(all.length), { row: q.get('KEY') ? all.slice((p - 1) * n, p * n) : all.slice(0, 5) }] };
    }
    if (/mealServiceDietInfo/.test(url)) return { mealServiceDietInfo: [head(12), { row: [{ MLSV_YMD: '20270302', MMEAL_SC_NM: '중식', DDISH_NM: '쌀밥' }] }] };
    return { RESULT: { CODE: 'INFO-200' } };
  };
  return { neis, calls };
}
const row = (day, name, kind = '해당없음', more = {}) => ({ AA_YMD: day.replace(/-/g, ''), EVENT_NM: name, SBTR_DD_SC_NM: kind, EVENT_CNTNT: '', ...YYY, ...more });
const winter = [
  row('2026-12-24', '2차지필고사(국어)'), row('2026-12-24', '2차지필고사(수학)'),
  row('2026-12-25', '성탄절', '공휴일', { DGHT_CRSE_SC_NM: '주간' }), row('2026-12-25', '성탄절', '휴업일', { DGHT_CRSE_SC_NM: '야간' }), row('2026-12-25', '기독탄신일(성탄절)', '공휴일'),
  row('2026-12-30', '겨울방학식'),
  // 방학 : 날마다 한 줄 (신정 · 일요일은 빠져 있음)
  ...days('2026-12-31', '2027-02-28').filter((d) => d !== '2027-01-01' && new Date(d + 'T00:00:00Z').getUTCDay() !== 0).map((d) => row(d, '겨울방학', '휴업일')),
  row('2027-01-01', '신정', '공휴일'), row('2027-01-01', '1월 1일', '공휴일'),
  row('2027-01-02', '토요휴업일', '휴업일'),
  row('2027-03-01', '삼일절', '공휴일'), row('2027-03-02', '개학식'), row('2027-03-05', '재량휴업일', '휴업일'),
];
const show = (r) => r.events.filter((e) => e.kind === '학교').map((e) => e.date.slice(5) + ' ' + e.title + (e.off ? '*' : ''));
const month = (srv, tok, ym, end) => ok(srv.call('calendar', { from: ym + '-01', to: ym + '-' + end }, tok));
const withKey = (srv, T) => ok(srv.call('t.settingsSave', { values: { '나이스 인증키': 'testkey', '학년': '2' } }, T));

test('나이스 : 겹친 쉬는 날은 하나로, 방학은 시작과 끝에만 (달을 넘어가도)', () => {
  const { neis } = school(winter);
  const { srv, T } = readyClass({ neis });
  withKey(srv, T);
  assert.deepEqual(show(month(srv, T, '2026-12', '31')), ['12-24 2차지필고사(국어)', '12-24 2차지필고사(수학)', '12-25 성탄절*', '12-30 겨울방학식', '12-31 겨울방학 시작']);
  assert.deepEqual(show(month(srv, T, '2027-01', '31')), ['01-01 신정*'], '1월 한가운데에는 방학이 안 써진다');
  assert.deepEqual(show(month(srv, T, '2027-02', '28')), ['02-27 겨울방학 끝']);
  assert.deepEqual(show(month(srv, T, '2027-03', '31')), ['03-01 삼일절*', '03-02 개학식', '03-05 재량휴업일*']);
  const start = month(srv, T, '2026-12', '31').events.find((e) => /방학 시작/.test(e.title));
  assert.equal(start.body, '2026-12-31 ~ 2027-02-27', '누르면 기간이 보인다');
});

test('나이스 : 방학이 달 끝에서 끝나거나 하루뿐일 때 · 두 번으로 나뉜 방학', () => {
  const { neis } = school([...days('2027-01-04', '2027-01-20').map((d) => row(d, '겨울방학', '휴업일')), ...days('2027-02-12', '2027-02-28').map((d) => row(d, '봄 방학', '휴업일')), row('2027-05-04', '단기방학', '휴업일')]);
  const { srv, T } = readyClass({ neis });
  withKey(srv, T);
  assert.deepEqual(show(month(srv, T, '2027-01', '31')), ['01-04 겨울방학 시작', '01-20 겨울방학 끝']);
  assert.deepEqual(show(month(srv, T, '2027-02', '28')), ['02-12 봄방학 시작', '02-28 봄방학 끝']);
  assert.deepEqual(show(month(srv, T, '2027-05', '31')), ['05-04 단기방학']);
});

test('나이스 : 인증키가 없을 때 같은 첫 5줄이 겹쳐 나오지 않는다 (급식도)', () => {
  const { neis, calls } = school(winter);
  const { srv, T } = readyClass({ neis });
  const dec = show(month(srv, T, '2026-12', '31'));
  assert.deepEqual(dec, ['12-24 2차지필고사(국어)', '12-24 2차지필고사(수학)', '12-25 성탄절*']);
  assert.equal(calls.filter((m) => m === '20261201').length, 1, '한 번만 부른다');
  const c = ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31', meal: true }, T));
  assert.equal(c.meals['2027-03-02'].length, 1);
});

test('나이스 일정 고치기 : 날짜 · 이름 · 쉬는 날, 빼기, 원래대로 (학생에게도 똑같이)', () => {
  const { neis } = school(winter);
  const { srv, T } = readyClass({ neis });
  withKey(srv, T);
  const kim = ok(studentLogin(srv, '20301')).token;
  const mar = (tok) => show(month(srv, tok, '2027-03', '31'));
  const find = (re) => month(srv, T, '2027-03', '31').events.find((e) => re.test(e.title));
  const open = find(/개학식/);
  assert.equal(open.nk, '2027-03-02|개학식');
  assert.equal(month(srv, kim, '2027-03', '31').events.some((e) => 'nk' in e || 'fixed' in e), false, '학생에게는 고치기 정보가 안 간다');
  no(srv.call('t.neisFix', { nk: open.nk, date: '2027-03-03', title: 'x' }, kim), /선생님만/);
  // 고치기 : 다른 날로 · 이름 · 쉬는 날
  ok(srv.call('t.neisFix', { nk: open.nk, date: '2027-03-03', title: '개학식 (연기)', body: '하루 늦춤', off: false }, T));
  assert.deepEqual(mar(kim), ['03-01 삼일절*', '03-03 개학식 (연기)', '03-05 재량휴업일*']);
  assert.equal(find(/연기/).fixed, true);
  assert.equal(find(/연기/).nk, open.nk, '다시 고쳐도 같은 일정');
  ok(srv.call('t.neisFix', { nk: open.nk, date: '2027-04-02', title: '개학식', off: true }, T));
  assert.deepEqual(mar(kim), ['03-01 삼일절*', '03-05 재량휴업일*'], '다른 달로 옮기면 이 달에서 빠진다');
  assert.deepEqual(show(month(srv, kim, '2027-04', '30')), ['04-02 개학식*'], '옮긴 달에 보인다');
  // 빼기 → 완료한 일에서 되돌리기
  ok(srv.call('t.neisFix', { nk: '2027-03-05|재량휴업일', hide: true }, T));
  assert.deepEqual(mar(kim), ['03-01 삼일절*']);
  const done = ok(srv.call('t.doneList', {}, T)).list;
  assert.deepEqual(done.map((x) => [x.tab, x.title, x.date]), [['neis', '재량휴업일', '2027-03-05']]);
  ok(srv.call('t.neisFix', { nk: done[0].id, reset: true }, T));
  // 원래대로
  ok(srv.call('t.neisFix', { nk: open.nk, reset: true }, T));
  assert.deepEqual(mar(kim), ['03-01 삼일절*', '03-02 개학식', '03-05 재량휴업일*']);
  // 잘못된 값
  no(srv.call('t.neisFix', { nk: '아무거나', hide: true }, T));
  no(srv.call('t.neisFix', { nk: open.nk, date: '3월', title: '개학' }, T), /날짜/);
  no(srv.call('t.neisFix', { nk: open.nk, date: '2027-03-02', title: ' ' }, T), /제목/);
});

test('나이스 : 선생님 화면에 나온 그대로 (신정이 같은 이름으로 두 번, 겨울방학이 토 · 일요일까지 날마다)', () => {
  const { neis } = school([row('2026-12-25', '성탄절', '공휴일'), row('2026-12-25', '성탄절', '휴업일'), row('2027-01-01', '신정', '공휴일'), row('2027-01-01', '신정', '휴업일'),
    ...days('2027-01-08', '2027-02-28').map((d) => row(d, '겨울방학', '휴업일'))]);
  const { srv, T } = readyClass({ neis });
  srv.call('t.settingsSave', { values: { '나이스 인증키': 'k' } }, T);
  assert.deepEqual(show(month(srv, T, '2026-12', '31')), ['12-25 성탄절*']);
  assert.deepEqual(show(month(srv, T, '2027-01', '31')), ['01-01 신정*', '01-08 겨울방학 시작']);
  assert.deepEqual(show(month(srv, T, '2027-02', '28')), ['02-28 겨울방학 끝']);
});
