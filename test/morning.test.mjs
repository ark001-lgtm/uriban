// 시험 : 아침 할 일 알림 (2026-12-29 선생님 요청 : 알림만 보고 무슨 일인지 알게 짧게)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, withSchool, fakeSub, studentLogin, parentCode } from './fake-gas.mjs';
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

/* ───── 2026-12-31 검토에서 찾은 것 : 상담 알림 · 빠지던 일정 · 한 번 실패하면 그날 안 오던 것 ───── */
const run = (srv) => { srv.run('MEMO_ = {}; tick()'); };
const box = (srv, sub) => ok(srv.call('inbox', { endpoint: sub.endpoint })).msgs;
const booked = (opt) => {
  const x = start(opt), a = ok(studentLogin(x.srv, '20301')).token, p = ok(x.srv.call('parent', { code: parentCode(x.srv, '20302') })).token, b = ok(studentLogin(x.srv, '20303')).token;
  x.subs = { a: fakeSub(), p: fakeSub(), b: fakeSub() };
  ok(x.srv.call('subscribe', { sub: x.subs.a }, a)); ok(x.srv.call('subscribe', { sub: x.subs.p }, p)); ok(x.srv.call('subscribe', { sub: x.subs.b }, b));
  ok(x.srv.call('t.counselOpen', { date: '2027-03-05', time: '15:30', len: 20, count: 3, place: '상담실' }, x.T));
  const free = ok(x.srv.call('counsel', {}, a)).list; ok(x.srv.call('counselBook', { id: free[0].id, topic: '친구 문제' }, a)); ok(x.srv.call('counselBook', { id: free[1].id, topic: '진로' }, p));
  x.srv.log = (k) => box(x.srv, x.subs[k]).map((m) => m.body); return x;
};

test('상담 전날 저녁 7시 : 예약한 사람에게만, 자기 시각만 (주제는 적지 않음)', () => {
  const { srv, subs, last } = booked({ hideAlerts: true });
  at(srv, 4, 18, 50); run(srv); const t0 = last().mid; assert.equal(srv.log('a').filter((b) => /내일/.test(b)).length, 0, '7시 전에는 조용히');
  at(srv, 4, 19, 1); run(srv); at(srv, 4, 19, 16); run(srv);
  assert.deepEqual(srv.log('a').filter((b) => /내일/.test(b)), ['내일 (3/5) 15:30 선생님과 상담이 있습니다 · 장소 : 상담실'], '한 번만');
  assert.equal(box(srv, subs.a)[0].url, '#counsel');
  assert.deepEqual(srv.log('p').filter((b) => /내일/.test(b)), ['내일 (3/5) 15:50 선생님과 상담이 있습니다 · 장소 : 상담실'], '학부모가 예약한 것은 학부모에게');
  assert.equal(srv.log('b').filter((b) => /내일/.test(b)).length, 0, '예약하지 않은 학생에게는 가지 않음');
  assert.equal(last().mid, t0, '선생님께는 저녁에 보내지 않음 (아침에)');
  const sent = JSON.parse(srv.run("MEMO_ = {}; JSON.stringify(rows_('sends', true))")).filter((x) => /상담/.test(x.body)); assert.equal(sent.length, 1, '알림 기록은 한 줄'); assert.doesNotMatch(JSON.stringify(sent), /친구 문제|김하나/);
  assert.deepEqual(srv.errors, []);
});

test('상담 전날 알림 : 취소한 상담 · 상담 기능을 끈 때는 보내지 않는다', () => {
  const x = booked(), mine = ok(x.srv.call('t.counsel', {}, x.T)).list.filter((c) => c.sid); ok(x.srv.call('t.counselDel', { id: mine[0].id, sid: mine[0].sid }, x.T));
  at(x.srv, 4, 19, 1); run(x.srv); assert.equal(x.srv.log('a').filter((b) => /내일/.test(b)).length, 0); assert.equal(x.srv.log('p').filter((b) => /내일/.test(b)).length, 1);
  const y = booked(); ok(y.srv.call('t.settingsSave', { values: { '숨긴 기능': '상담' } }, y.T)); at(y.srv, 4, 19, 1); run(y.srv); assert.equal(y.srv.log('a').filter((b) => /내일/.test(b)).length, 0, '기능을 끔');
});

test('상담 날 아침 : 선생님 알림에 시각 차례로 함께. 숨김이면 성만', () => {
  const x = booked({ hideAlerts: true });
  x.add('events', { date: '2027-03-05', title: '교무회의', time: '16:30', target: '선생님' }); x.add('events', { date: '2027-03-05', title: '학급 사진', time: '13:00', target: '모두' }); x.add('todos', { title: '생기부 점검', due: '2027-03-05' });
  at(x.srv, 5, 7, 31); run(x.srv);
  assert.equal(x.last().title, '오늘 상담 2 · 일정 2 · 할 일 1');
  assert.equal(x.last().body, '13:00 학급 사진 / 15:30 김○○ 상담 / 15:50 이○○ 학부모 상담 / 16:30 교무회의 / 생기부 점검');
  assert.equal(x.last().url, '#todos'); assert.deepEqual(x.srv.errors, []);
  const y = booked(); at(y.srv, 5, 7, 31); run(y.srv); assert.equal(y.last().title, '오늘 상담 2'); assert.equal(y.last().body, '15:30 김하나 상담 / 15:50 이두리 학부모 상담'); assert.equal(y.last().url, '#counsel');
});

test('여러 날 일정 : 둘째 날부터도 며칠째인지와 함께. 긴 일정(방학)은 첫날과 마지막 날만', () => {
  const { srv, last, add } = start(); add('events', { date: '2027-03-04', end: '2027-03-05', title: '출장', time: '09:00', target: '선생님' });
  add('events', { date: '2027-03-06', end: '2027-03-20', title: '긴 행사', target: '모두' });
  const body = (d) => { const was = (last() || {}).mid; at(srv, d, 7, 31); run(srv); const m = last(); return m && m.mid !== was ? m.body : ''; };
  assert.equal(body(4), '09:00 출장'); assert.equal(body(5), '출장(2일째)'); assert.equal(body(6), '긴 행사'); assert.equal(body(7), ''); assert.equal(body(19), ''); assert.equal(body(20), '긴 행사(15일째)'); assert.equal(body(21), '');
});

test('학급 달력을 끄면 함께 보는 일정은 아침 알림에도 없다', () => {
  for (const [off, want] of [['학급 달력', undefined], ['', '학급 사진']]) {
    const { srv, T, last, add } = start(); add('events', { date: '2027-03-05', title: '학급 사진', target: '모두' });
    ok(srv.call('t.settingsSave', { values: { '숨긴 기능': off } }, T)); at(srv, 5, 7, 31); run(srv); assert.equal((last() || {}).body, want);
  }
});

test('아침 알림이 한 번 실패하면 15분 뒤에 다시 보내고, 보낸 뒤에는 다시 보내지 않는다. 다섯 번 안 되면 그만', () => {
  const { srv, last, add } = start(); add('todos', { title: '생기부 점검', due: '2027-03-05' });
  const broken = () => srv.run('MEMO_ = {}; var r0 = rows_; rows_ = function (k, f) { if (k === "todos" && f) throw new Error("시트를 잠깐 못 읽음"); return r0(k, f); }; try { tick(); } finally { rows_ = r0; }');
  at(srv, 5, 7, 31); broken(); assert.equal(last(), undefined);
  at(srv, 5, 7, 46); run(srv); assert.equal(last().body, '생기부 점검'); const mid = last().mid;
  at(srv, 5, 8, 1); run(srv); assert.equal(last().mid, mid, '두 번 보내지 않음');
  at(srv, 6, 7, 31); for (let i = 0; i < 5; i++) broken(); run(srv); assert.equal(last().mid, mid, '계속 안 되면 그날은 그만');
  at(srv, 7, 7, 31); run(srv); assert.notEqual(last().mid, mid, '다음 날은 다시');
});
