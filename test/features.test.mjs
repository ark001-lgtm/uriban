// 시험 : 기능 숨기기 · 완료(달력에서만 빠짐) · 예시 학생 교과 · 교과 업무 미리 열기 · 홈 급식 (2026-12-22 선생님 요청)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, studentLogin, parentCode, withSchool } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';

test('기능 숨기기 : 숨기면 학생 · 학부모에게 없는 것처럼 (서버도 막음), 다시 켜면 그대로', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  const kimP = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  let me = ok(srv.call('me', {}, kim)).me;
  assert.deepEqual(me.off, []);
  assert.equal(me.contact, true);
  // 대화 · 출결 · 상담 숨기기
  const r = ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '대화, 출결, 상담' } }, T));
  assert.deepEqual(r.me.off.sort(), ['att', 'chat', 'counsel'], '저장하면 바뀐 선생님 정보가 바로 온다');
  me = ok(srv.call('me', {}, kim)).me;
  assert.deepEqual(me.off.sort(), ['att', 'chat', 'counsel']);
  assert.equal(me.contact, false); assert.equal(me.att, false); assert.equal(me.counsel, false);
  no(srv.call('chat', {}, kim), /쓰지 않는 기능/);
  no(srv.call('chatSend', { text: '안녕' }, kim), /쓰지 않는 기능/);
  no(srv.call('attendance', {}, kim), /쓰지 않는 기능/);
  no(srv.call('attReqSend', { date: TODAY, type: '지각', reason: 'x' }, kim), /쓰지 않는 기능/);
  no(srv.call('counsel', {}, kim), /쓰지 않는 기능/);
  no(srv.call('attendance', {}, kimP), /쓰지 않는 기능/);
  no(srv.call('chat', {}, kimP), /쓰지 않는 기능/);
  const home = ok(srv.call('home', {}, kimP));
  assert.equal(home.att, undefined, '학부모 홈에 출결 줄이 없다');
  // 한꺼번에 받기(many)도 막힌다
  const many = srv.call('many', { calls: [['home'], ['chat'], ['attendance']] }, kim);
  if (many.ok) assert.ok(many.results.slice(1).every((x) => !x.ok), '숨긴 것은 받지 못한다');
  // 선생님은 그대로 쓸 수 있다 (예전 자료를 보려고)
  ok(srv.call('t.rooms', {}, T));
  // 다시 켜기
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '' } }, T));
  me = ok(srv.call('me', {}, kim)).me;
  assert.deepEqual(me.off, []);
  ok(srv.call('chat', {}, kim));
  ok(srv.call('attendance', {}, kim));
  assert.deepEqual(srv.errors, []);
});

test('기능 숨기기 : 학급 달력을 숨기면 학생에게 학급 일정이 안 보이고, 선생님 달력은 그대로', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  ok(srv.call('t.save', { tab: 'events', row: { date: TMR, title: '체육복 가져오기', target: '모두' } }, T));
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, kim)).events.filter((e) => e.title === '체육복 가져오기').length, 1);
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '학급 달력' } }, T));
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, kim)).events.filter((e) => e.title === '체육복 가져오기').length, 0);
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, T)).events.filter((e) => e.title === '체육복 가져오기').length, 1);
  no(srv.call('calSave', { row: { date: TMR, title: 'x' } }, kim));
  assert.deepEqual(srv.errors, []);
});

test('기능 숨기기 : 급식 · 교과 업무를 숨기면 홈 급식 · 수업 칸 · 교과 링크가 없다', () => {
  const { srv, T } = readyClass();
  withSchool(srv, { key: 'abc123teacherhash' });
  const kim = ok(studentLogin(srv, '20301')).token;
  assert.ok(ok(srv.call('me', {}, kim)).me.subjects.length, '켜져 있으면 수업 칸이 있다');
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '급식, 교과 업무' } }, T));
  const me = ok(srv.call('me', {}, kim)).me;
  assert.equal(me.meal, false);
  assert.deepEqual(me.subjects, []);
  const h = ok(srv.call('home', {}, kim));
  assert.ok(!h.meal && !h.mealNext, '급식을 가져오지 않는다');
  no(srv.call('subject', { app: 'essay' }, kim), /쓰지 않는 기능/);
  no(srv.call('t.school', { app: 'essay' }, T), /숨겨 두었습니다/);
  no(srv.call('t.schoolAll', {}, T), /숨겨 두었습니다/);
  assert.deepEqual(srv.errors, []);
});

test('설정 : 홈 칸 · 메뉴 칸은 선생님 정보로만 (학생에게는 보내지 않음)', () => {
  const { srv, T } = readyClass();
  const r = ok(srv.call('t.settingsSave', { values: { '홈 칸': '달력, 메모, 급식', '메뉴 칸': '공지 · 가정통신문, 교무수첩' } }, T));
  assert.equal(r.me.homeCards, '달력, 메모, 급식');
  assert.equal(r.me.menuItems, '공지 · 가정통신문, 교무수첩');
  const kim = ok(studentLogin(srv, '20301')).token;
  const me = ok(srv.call('me', {}, kim)).me;
  assert.equal(me.homeCards, undefined); assert.equal(me.menuItems, undefined);
  assert.deepEqual(srv.errors, []);
});

test('완료 : 달력에서만 빠지고 자료는 남음 → [완료한 일], 되돌리기 · 지우기', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  const mine = ok(srv.call('t.save', { tab: 'events', row: { date: TMR, title: '생기부 마감', target: '선생님' } }, T)).row;
  const cls = ok(srv.call('t.save', { tab: 'events', row: { date: TMR, title: '학급 회의', target: '모두' } }, T)).row;
  const todo = ok(srv.call('t.save', { tab: 'todos', row: { title: '예전 할 일', due: TMR } }, T)).row;
  const ids = (tok) => ok(srv.call('calendar', { from: TODAY, to: TMR }, tok)).events.map((e) => e.id);
  assert.ok(ids(T).includes(mine.id) && ids(T).includes(cls.id));
  ok(srv.call('t.done', { tab: 'events', id: mine.id, done: true }, T));
  ok(srv.call('t.done', { tab: 'events', id: cls.id, done: true }, T));
  ok(srv.call('t.done', { tab: 'todos', id: todo.id, done: true }, T));
  assert.ok(!ids(T).includes(mine.id), '선생님 달력에서 빠짐');
  assert.ok(!ids(kim).includes(cls.id), '학생 달력에서도 빠짐');
  const list = ok(srv.call('t.doneList', {}, T)).list;
  assert.deepEqual(list.map((x) => x.title).sort(), ['생기부 마감', '예전 할 일', '학급 회의']);
  assert.ok(list.every((x) => x.doneAt), '완료 시각이 남는다');
  no(srv.call('t.doneList', {}, kim), /선생님만/);
  no(srv.call('t.done', { tab: 'events', id: mine.id, done: false }, kim), /선생님만/);
  // 되돌리기 : 달력에 다시
  ok(srv.call('t.done', { tab: 'events', id: mine.id, done: false }, T));
  assert.ok(ids(T).includes(mine.id));
  assert.equal(ok(srv.call('t.doneList', {}, T)).list.length, 2);
  // 지우기 : 자료까지
  ok(srv.call('t.del', { tab: 'events', id: cls.id }, T));
  assert.deepEqual(ok(srv.call('t.doneList', {}, T)).list.map((x) => x.title), ['예전 할 일']);
  no(srv.call('t.done', { tab: 'notes', id: 'x', done: true }, T));
  assert.deepEqual(srv.errors, []);
});

test('예시 학생 : 모든 교과를 듣는 것으로, 열면 테스트 학생 화면 (보기만)', () => {
  const { srv, T } = readyClass();
  withSchool(srv, { key: 'abc123teacherhash' });
  const v = ok(srv.call('t.viewAs', { sid: 'demo', as: 's' }, T)).viewToken;
  const me = ok(srv.call('me', {}, v)).me;
  assert.deepEqual(me.subjects.map((a) => a.id).sort(), ['academic', 'essay', 'experiment']);
  assert.ok(me.subjects.every((a) => a.test));
  const r = ok(srv.call('subject', { app: 'essay' }, v));
  assert.equal(r.test, true);
  assert.match(r.url, /^https:\/\/script\.google\.com\/macros\/s\/AKfycbESSAY\/exec\?hub=essay\.test\./, '테스트 학생 링크');
  // 진짜 학생은 테스트 링크를 받지 못한다
  const kim = ok(studentLogin(srv, '20301')).token;
  assert.ok(!ok(srv.call('me', {}, kim)).me.subjects.some((a) => a.test));
  assert.deepEqual(srv.errors, []);
});

test('교과 업무 미리 열기 : 세 앱 링크를 한 번에, 우리 반 모양(skin=ub)으로', () => {
  const { srv, T } = readyClass();
  withSchool(srv, { key: 'abc123teacherhash' });
  const r = ok(srv.call('t.schoolAll', {}, T));
  assert.deepEqual(Object.keys(r.links).sort(), ['academic', 'essay', 'experiment']);
  for (const k of Object.keys(r.links)) assert.match(r.links[k], /\?hub=[^&]+&skin=ub$/);
  const one = ok(srv.call('t.school', { app: 'academic' }, T));
  assert.match(one.url, /&skin=ub$/);
  const kim = ok(studentLogin(srv, '20301')).token;
  no(srv.call('t.schoolAll', {}, kim), /선생님만/);
  assert.deepEqual(srv.errors, []);
});

test('메모의 링크 (12-24) : 인터넷 주소만 저장, 글만 고치면 주소는 그대로, 선생님만', () => {
  const { srv, T } = readyClass();
  const n = ok(srv.call('t.save', { tab: 'notes', row: { title: '채점표', url: ' https://example.com/a?b=1 ' } }, T)).row;
  assert.equal(n.url, 'https://example.com/a?b=1'); assert.equal(n.title, '채점표');
  assert.equal(ok(srv.call('t.save', { tab: 'notes', row: { id: n.id, title: '새 이름' } }, T)).row.url, 'https://example.com/a?b=1', '주소를 안 보내면 그대로');
  assert.equal(ok(srv.call('t.save', { tab: 'notes', row: { title: '그냥 메모', body: 'x' } }, T)).row.url, '');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'example.com', 'https://a b', 'https://a"onclick', 'file:///c:/x', 'https://' + 'a'.repeat(2100)]) no(srv.call('t.save', { tab: 'notes', row: { title: 'x', url: bad } }, T));
  assert.equal(ok(srv.call('t.list', { tab: 'notes' }, T)).list.length, 2, '잘못된 주소는 하나도 저장되지 않음');
  // 예전 시트(링크 칸이 없던 메모 표)에도 칸이 저절로 생긴다
  const o = readyClass(), sh = o.srv.book().getSheetByName('메모');
  sh.data = [sh.data[0].filter((x) => x !== '링크'), ...sh.data.slice(1)];
  const m = ok(o.srv.call('t.save', { tab: 'notes', row: { title: '옛 시트', url: 'https://example.org' } }, o.T)).row;
  assert.equal(ok(o.srv.call('t.list', { tab: 'notes' }, o.T)).list.find((x) => x.id === m.id).url, 'https://example.org');
  assert.equal(o.srv.book().getSheetByName('메모').data[0].includes('링크'), true);
});

test('시간표를 없애며 설정에 남은 것도 한 번 지운다 (12-28)', () => {
  const { srv, T } = readyClass();
  const sh = srv.tab('설정'), get = (k) => (sh.data.find((r) => r[0] === k) || [])[1];
  srv.run(`insert_('settings', { key: '내 시간표', value: '물리학 @ 2-3, 2-4', note: 'x' })`);
  srv.run(`patchRows_('settings', readSheet_('settings'), { '홈 칸': { value: '달력, 오늘 시간표, 메모' }, '홈 칸 아이패드': { value: '교과 업무, -오늘 시간표' }, '홈 크기': { value: '달력:8x520, 오늘 시간표:4x300 | 메모:5' }, '빠른 실행': { value: '시간표, 수업 자료' }, '숨긴 기능': { value: '급식' } })`);
  assert.ok(srv.call('t.settings', {}, T).ok); srv.run('tick()');
  assert.equal(get('내 시간표'), undefined);
  assert.deepEqual(['홈 칸', '홈 칸 아이패드', '홈 크기', '빠른 실행', '숨긴 기능'].map(get), ['달력, 메모', '교과 업무', '달력:8x520 | 메모:5', '수업 자료', '급식']);
  assert.doesNotMatch(JSON.stringify(sh.data), /시간표/);
  assert.match(srv.call('t.timetable', {}, T).error, /알 수 없는/); assert.equal(srv.errors.length, 0);
});
