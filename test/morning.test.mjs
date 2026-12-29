// 시험 : 아침 할 일 알림 (2026-12-29 선생님 요청 : 알림만 보고 무슨 일인지 알게 짧게)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, withSchool, fakeSub } from './fake-gas.mjs';
const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const at = (srv, day, h, m) => { srv.now = Date.UTC(2027, 2, day, h - 9, m); };
const start = (opt) => { const x = readyClass(opt), sub = fakeSub(); ok(x.srv.call('subscribe', { sub }, x.T)); x.last = () => ok(x.srv.call('inbox', { endpoint: sub.endpoint })).msgs[0]; x.add = (tab, row) => ok(x.srv.call('t.save', { tab, row }, x.T)); return x; };

test('숨김이어도 할 일과 일정이 보이고, 학생 이름만 가린다', () => {
  const { srv, last, add } = start({ hideAlerts: true });
  add('events', { date: '2027-03-05', title: '교무회의', time: '10:00', target: '선생님' });
  add('todos', { title: '김하나 상담 일지', due: '2027-03-03' });
  add('todos', { title: '생기부 점검', due: '2027-03-05' });
  add('todos', { title: '아직 먼 일', due: '2027-03-09' });
  at(srv, 5, 7, 31); srv.run('MEMO_ = {}; tick()');
  const m = last();
  assert.equal(m.title, '오늘 일정 1 · 할 일 2');
  assert.equal(m.body, '10:00 교무회의 / 생기부 점검 / 김○○ 상담 일지(2일 지남)');
  assert.equal(m.url, '#todos'); assert.deepEqual(srv.errors, []);
});

test('보임이면 이름도 그대로, 일정이 없으면 할 일만', () => {
  const { srv, last, add } = start();
  add('todos', { title: '김하나 상담 일지', due: '2027-03-05' });
  at(srv, 5, 7, 31); srv.run('MEMO_ = {}; tick()');
  assert.equal(last().title, '오늘 할 일 1'); assert.equal(last().body, '김하나 상담 일지');
});

test('많거나 길면 줄이고 몇 개 더 있는지 적는다. 할 일이 없으면 보내지 않는다', () => {
  const { srv, last, add } = start({ hideAlerts: true });
  for (let i = 1; i <= 9; i++) add('todos', { title: i + '번째로 해야 하는 아주 길고 자세한 할 일 제목입니다 꼭', due: '2027-03-05', important: i === 9 });
  at(srv, 4, 7, 31); srv.run('MEMO_ = {}; tick()'); assert.equal(last(), undefined, '할 일이 없으면 조용히');
  at(srv, 5, 7, 31); srv.run('MEMO_ = {}; tick()');
  const m = last(); assert.equal(m.title, '오늘 할 일 9'); assert.match(m.body, /^9번째로/, '중요한 것이 먼저'); assert.match(m.body, /… 외 \d개$/); assert.ok(m.body.length <= 110, m.body);
  const shown = m.body.split(' / ').length, more = +/외 (\d)개$/.exec(m.body)[1]; assert.equal(shown + more, 9);
});

test('수업만 듣는 학생의 이름도 가리고, 다른 알림(대화)은 지금처럼 숨긴다', () => {
  const { srv, last, add } = start({ hideAlerts: true }); withSchool(srv);
  const k = JSON.parse(srv.run('MEMO_ = {}; JSON.stringify(schoolUsers_(true))')).find((u) => /^[가-힣]{2,5}$/.test(u.name));
  add('todos', { title: k.name + ' 재시험', due: '2027-03-05' });
  at(srv, 5, 7, 31); srv.run('MEMO_ = {}; tick()');
  assert.equal(last().body, k.name[0] + '○○ 재시험');
  srv.run(`MEMO_ = {}; pushTeacher_('대화 · 김하나', '비밀 내용', '#chat/20301/s')`);
  assert.equal(last().body, '새 대화가 왔습니다 (앱에서 확인)');
});
