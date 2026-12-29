// 시험 : 학생 명단 · 계정 한 화면 (교과 앱 계정 고치기) · 학생 비밀번호 새 보관 방식 (gas/School.js, 2026-12-22)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readyClass, studentLogin, withSchool, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const PEP = crypto.randomBytes(32).toString('hex');
const cell = (sh, sid, col) => { const head = sh.data[0]; const row = sh.data.find((r) => String(r[head.indexOf('학번')]) === sid); return row ? row[head.indexOf(col)] : undefined; };

test('계정 : 목록 (과목 · 처음 비밀번호 · 우리 반 표시), 연결이 없으면 꺼짐', () => {
  const { srv, T } = readyClass();
  const off = ok(srv.call('t.accounts', {}, T));
  assert.equal(off.on, false);
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['역학과 에너지', '물리학'] });
  const r = ok(srv.call('t.accounts', {}, T));
  assert.equal(r.on, true);
  assert.deepEqual(r.subjects, ['역학과 에너지', '물리학', '통합과학'], 'Subjects.gs 과목 + 시트에 있는 과목');
  assert.equal(r.list.length, 3, '테스트 학생 00000 은 빼고');
  const kim = r.list.find((x) => x.sid === '20301');
  assert.equal(kim.cls, '1', '우리 반 1번');
  assert.equal(kim.fresh, false);
  assert.deepEqual(kim.subjects, ['물리학']);
  assert.equal(r.list.find((x) => x.sid === '10102').fresh, true);
  assert.equal(r.list.find((x) => x.sid === '10101').cls, '');
  assert.ok(!JSON.stringify(r).includes(sha('acct-pass-1')), '비밀번호 값은 보내지 않는다');
  no(srv.call('t.accounts', {}, ok(studentLogin(srv, '20302')).token), /선생님만/);
});

test('계정 : 더하기 · 과목 바꾸기 · 1234 로 되돌리기 · 지우기', () => {
  const { srv, T } = readyClass();
  const { users } = withSchool(srv, { key: 'abc123teacherhash', subjects: ['역학과 에너지', '물리학', '통합과학'] });
  // 새 학생 : 처음 비밀번호 1234, 이름이 없으면 건너뜀
  let r = ok(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '20302', name: '이두리', subjects: ['역학과 에너지'] }, { sid: '20399', subjects: ['물리학'] }] }, T));
  assert.equal(r.added, 1);
  assert.equal(r.skipped.length, 1);
  assert.equal(cell(users, '20302', '비밀번호'), sha('1234'));
  assert.equal(cell(users, '20302', '수강과목'), '역학과 에너지');
  // 있는 학생 : 과목 더하기 · 빼기 · 이대로
  r = ok(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '20301', subjects: ['역학과 에너지'] }, { sid: '20302', subjects: ['역학과 에너지'] }] }, T));
  assert.equal(r.updated, 1, '이미 있는 과목은 그대로');
  assert.equal(cell(users, '20301', '수강과목'), '물리학,역학과 에너지');
  assert.equal(cell(users, '20301', '비밀번호'), sha('acct-pass-1'), '비밀번호는 그대로');
  ok(srv.call('t.accountsSave', { how: 'remove', list: [{ sid: '20301', subjects: ['물리학'] }, { sid: '20555', subjects: ['물리학'] }] }, T));
  assert.equal(cell(users, '20301', '수강과목'), '역학과 에너지');
  assert.equal(cell(users, '20555', '학번'), undefined, '빼기로는 새 계정을 만들지 않는다');
  ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: '10101', name: '최수업', subjects: [] }] }, T));
  assert.equal(cell(users, '10101', '수강과목'), '');
  no(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '20301', subjects: ['물리핵'] }] }, T), /없는 과목/);
  no(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '00000', name: '테스트', subjects: [] }] }, T), /학번/);
  // 되돌리기 · 지우기
  ok(srv.call('t.accountReset', { sid: '20301' }, T));
  assert.equal(cell(users, '20301', '비밀번호'), sha('1234'));
  no(srv.call('t.accountReset', { sid: '29999' }, T), /찾지 못했습니다/);
  r = ok(srv.call('t.accountsDel', { sids: ['20302', '00000'] }, T));
  assert.equal(r.deleted, 1, '테스트 학생은 지우지 않는다');
  assert.equal(cell(users, '20302', '학번'), undefined);
  assert.ok(cell(users, '00000', '학번'));
  const st = ok(studentLogin(srv, '20303')).token;
  no(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '20303', name: '박세나', subjects: [] }] }, st), /선생님만/);
  no(srv.call('t.accountsDel', { sids: ['20301'] }, st), /선생님만/);
});

test('비밀번호 새 보관 : 예전 값도 받고, 켜면 로그인 때 새 방식으로, 바꾼 비밀번호도 새 방식, 1234 는 그대로', () => {
  const { srv } = readyClass();
  const { users } = withSchool(srv, { key: 'abc123teacherhash', pepper: PEP });
  // 끈 채로(PW_UPGRADE_ = false) : 예전 값 그대로
  srv.run('PW_UPGRADE_ = false');
  const k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  assert.equal(cell(users, '10101', '비밀번호'), sha('k-pass-123'));
  // 켜면 : 로그인에 성공할 때 h1$… 로
  srv.run('PW_UPGRADE_ = true');
  srv.cache.delete('school-users');
  const k2 = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  const stored = cell(users, '10101', '비밀번호');
  assert.match(stored, /^h1\$[0-9a-f]{16}\$[0-9a-f]{64}$/);
  assert.ok(!stored.includes(sha('k-pass-123')));
  ok(srv.call('me', {}, k2.token));
  no(srv.call('me', {}, k.token), /비밀번호가 바뀌어서/, '예전 표는 한 번 다시 로그인');
  ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  no(srv.call('login', { sid: '10101', h: 'x', sh: sha('nope') }), /맞지 않습니다/);
  assert.equal(srv.call('login', { sid: '10101', h: 'x', sh: stored }).token, undefined, '시트 값으로는 들어올 수 없다');
  no(srv.call('login', { sid: '10101', h: 'x', sh: stored.slice(-64) }), /맞지 않습니다/);
  // 비밀번호 바꾸기 : 새 방식으로, 지금 비밀번호 확인도 새 방식으로
  const k3 = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  no(srv.call('password', { sh: sha('next-pass-77'), osh: sha('wrong') }, k3.token), /지금 비밀번호/);
  const np = ok(srv.call('password', { sh: sha('next-pass-77'), osh: sha('k-pass-123') }, k3.token));
  assert.match(cell(users, '10101', '비밀번호'), /^h1\$/);
  ok(srv.call('me', {}, np.token));
  ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('next-pass-77') }));
  // 1234 는 새 방식으로 바꾸지 않는다 (처음 비밀번호 표시 · 1234 로 되돌리기)
  const f = ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('1234') }));
  assert.equal(f.me.first, true);
  assert.equal(cell(users, '10102', '비밀번호'), sha('1234'));
  // 열쇠가 다르면(잘못 올림) 새 방식 비밀번호는 맞지 않는다 → 1234 로 되돌리면 다시 들어온다
  srv.run(`EDU_PEPPER_ = '${'0'.repeat(64)}'`);
  srv.cache.delete('school-users');
  no(srv.call('login', { sid: '10101', h: 'x', sh: sha('next-pass-77') }), /맞지 않습니다/);
});

test('우리 반 학생이 처음 비밀번호를 바꾸면 교과 앱 계정의 1234 도 함께 바뀐다 (남이 학번 + 1234 로 못 들어가게). 이미 따로 정한 것은 그대로', () => {
  const { srv } = readyClass(); withSchool(srv, { pepper: PEP, users: [['u1', '20301', '김하나', sha('1234'), '물리학'], ['u2', '20302', '이두리', sha('own-pass-1'), '물리학'], ['u0', '00000', '테스트 학생', sha('x'), '']] });
  const pw = (sid, v, more) => ok(srv.call('password', { h: 'A'.repeat(42) + sid.slice(-1), sh: sha(v), ...more }, ok(studentLogin(srv, sid)).token));
  pw('20301', 'mine-77-x'); assert.match(cell(srv.school.users, '20301', '비밀번호'), /^h1\$/); assert.equal(srv.run(`pwOk_(schoolUser_('20301', true).hash, '${sha('mine-77-x')}')`), true);
  pw('20302', 'mine-88-x'); assert.equal(cell(srv.school.users, '20302', '비밀번호'), sha('own-pass-1'), '이미 정한 교과 비밀번호는 바꾸지 않는다');
  pw('20303', 'mine-99-x'); assert.equal(cell(srv.school.users, '20303', '비밀번호'), undefined, '교과 계정이 없는 학생은 그대로'); assert.equal(cell(srv.school.users, '00000', '비밀번호'), sha('x')); assert.deepEqual(srv.errors, []);
});
