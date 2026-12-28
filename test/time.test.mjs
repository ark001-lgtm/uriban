// 시험 : 나이스 수업 시간표 (2026-12-28 선생님 요청) — 한 주 · 고른 수업 · 자기 반만 · 방학에 고르기 · 연습 화면
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, studentLogin, withSchool, sha } from './fake-gas.mjs';
import { fakeTimes } from './fake-time.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const on = (srv, T, v = {}) => ok(srv.call('t.settingsSave', { values: { '나이스 인증키': 'testkey', '학년': '2', '반': '3', ...v } }, T));
const at = (r, day, c, p) => [].concat(r.d[day][c][p - 1]).map((i) => r.n[i]);

test('선생님 : 한 주 전체를 한 번에 받고, 쪽이 나뉘어도 모두, 같은 주는 다시 묻지 않는다', () => {
  const F = fakeTimes(), { srv, T } = readyClass({ neis: F.neis }); on(srv, T);
  const r = ok(srv.call('t.timetable', { from: '2027-03-10' }, T));
  assert.equal(r.from, '2027-03-08', '그 주의 월요일'); assert.equal(r.on, true); assert.equal(r.cls, '2-3');
  assert.deepEqual(Object.keys(r.d).sort(), ['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12']);
  assert.equal(Object.keys(r.d['2027-03-08']).length, 36, '학교의 모든 반'); assert.ok(F.pages.length >= 2, '1000줄이 넘으면 다음 쪽도');
  assert.deepEqual(at(r, '2027-03-08', '2-3', 1), ['역학과 에너지A']); assert.equal(r.at, '2027-03-07');
  const n = F.pages.length; ok(srv.call('t.timetable', { from: '2027-03-12' }, T)); assert.equal(F.pages.length, n, '기억해 둔 것');
  assert.ok(JSON.stringify(r).length < 40000, '크기 ' + JSON.stringify(r).length);
});

test('내 수업 : 저장하면 그대로 돌아오고, 방학 · 시험 때 고르면 가까운 수업 주를 찾는다', () => {
  const F = fakeTimes({ off: ['2027-03-02', '2027-03-08'] }), { srv, T } = readyClass({ neis: F.neis }); on(srv, T);
  ok(srv.call('t.settingsSave', { values: { '내 시간표': '역학과 에너지A @ 2-3 2-4 ; 통합과학1 @ 1-5' } }, T));
  assert.equal(ok(srv.call('t.timetable', {}, T)).mine, '역학과 에너지A @ 2-3 2-4 ; 통합과학1 @ 1-5');
  const r = ok(srv.call('t.timetable', { from: '2027-03-15', pick: true }, T)); assert.equal(r.from, '2027-03-15', '수업이 있으면 그 주');
  const v = ok(srv.call('t.timetable', { from: '2027-07-26', pick: true }, T)); assert.equal(v.from, '2027-07-05', '여름방학 : 방학 전 수업 주'); assert.ok(v.n.includes('통합과학1'));
});

test('학생 · 학부모 : 자기 반 것만 · 수업만 듣는 학생은 학번의 반 · 먼 주는 못 봄', () => {
  const F = fakeTimes(), { srv, T } = readyClass({ neis: F.neis }); on(srv, T);
  const s = studentLogin(srv, '20301').token, me = ok(srv.call('me', {}, s)).me; assert.equal(me.tt, '2-3');
  const r = ok(srv.call('timetable', { from: '2027-03-03' }, s)); assert.equal(r.cls, '2-3'); assert.equal(r.d['2027-03-03'].length, 7); assert.equal(typeof r.d['2027-03-03'][0], 'string'); assert.ok(!r.n, '다른 반 것은 보내지 않는다');
  assert.equal(ok(srv.call('timetable', { from: '2027-09-01', cls: '1-1' }, s)).cls, '2-3', '반을 적어 보내도 자기 반'); assert.equal(ok(srv.call('timetable', { from: '2027-09-01' }, s)).from, '2027-03-01', '먼 주는 이번 주로');
  no(srv.call('t.timetable', {}, s)); no(srv.call('timetable', {}));
  assert.equal(ok(srv.run("ok_ = null; ({ ok: true, v: [ttClass_({ r: 'k', sid: '10512' }), ttClass_({ r: 'k', sid: 'abc' }), ttClass_({ r: 'k', sid: '20012' })].join() })")).v, '1-5,,');
});

test('인증키가 없거나 시간표를 숨기면 : 나이스에 묻지 않고, 학생 메뉴에도 없음', () => {
  const F = fakeTimes(), { srv, T } = readyClass({ neis: F.neis }); const s = studentLogin(srv, '20301').token;
  const r = ok(srv.call('t.timetable', {}, T)); assert.equal(r.on, false); assert.deepEqual(r.d, {}); assert.equal(ok(srv.call('me', {}, s)).me.tt, ''); assert.equal(F.pages.length, 0);
  on(srv, T, { '숨긴 기능': '시간표' }); no(srv.call('timetable', {}, s), /쓰지 않는/); assert.equal(ok(srv.call('me', {}, T)).me.tt, false); assert.equal(F.pages.length, 0);
});

test('나이스가 안 되거나 아직 안 올라왔을 때 · 겹친 줄 · 이상한 줄', () => {
  let down = true; const F = fakeTimes({ extra: [{ ALL_TI_YMD: '20270308', GRADE: '2', CLASS_NM: '03', PERIO: '1', ITRT_CNTNT: '세계사' }, { ALL_TI_YMD: '20270308', GRADE: '2', CLASS_NM: '3', PERIO: '1', ITRT_CNTNT: '역학과 에너지A' }, { ALL_TI_YMD: '20270308', GRADE: '', CLASS_NM: '3', PERIO: '1', ITRT_CNTNT: '이상' }, { ALL_TI_YMD: '20270308', GRADE: '2', CLASS_NM: '3', PERIO: '99', ITRT_CNTNT: '이상' }] });
  const { srv, T } = readyClass({ neis: (u) => (down && /Timetable/.test(u) ? 'throw' : F.neis(u)) }); on(srv, T); const s = studentLogin(srv, '20301').token;
  assert.ok(ok(srv.call('t.timetable', {}, T)).err); assert.match(ok(srv.call('timetable', {}, s)).err, /조금 뒤에/); down = false;
  const r = ok(srv.call('t.timetable', { from: '2027-03-08' }, T)); assert.ok(!r.err); assert.deepEqual(at(r, '2027-03-08', '2-3', 1).sort(), ['세계사', '역학과 에너지A'].sort(), '한 칸에 둘이면 둘 다'); assert.ok(!r.n.includes('이상'));
  const n = F.pages.length, e = ok(srv.call('t.timetable', { from: '2027-12-27' }, T)); assert.deepEqual(e.n, [], '아직 없는 주'); ok(srv.call('t.timetable', { from: '2027-12-27' }, T)); assert.equal(F.pages.length, n + 1, '없는 주도 잠깐 기억');
});

test('화면 보기(연습)에서도 시간표가 보이고, 미리 받아 두기가 된다', () => {
  const F = fakeTimes(), { srv, T } = readyClass({ neis: F.neis }); on(srv, T);
  const tok = ok(srv.call('t.viewAs', { sid: 'demo', as: 's' }, T)).viewToken; assert.equal(ok(srv.call('timetable', {}, tok)).cls, '2-3');
  srv.advance ? srv.advance(7 * 3600e3) : (srv.now += 7 * 3600e3); srv.run('warm_()'); const n = F.pages.length; ok(srv.call('t.timetable', { from: '2027-03-08' }, T)); assert.equal(F.pages.length, n, '다음 주도 미리 받아 둠');
});
