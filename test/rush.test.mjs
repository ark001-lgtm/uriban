// 시험 : 상담 예약에 한꺼번에 몰릴 때 (gas/Class.js 상담 예약 (선착순) · gas/Code.js 잠금 · 같은 요청 두 번)
//  가짜 서버는 시트에 쓴 것을 flush 하기 전에 잠금을 풀면 오류를 낸다 (fake-gas.mjs) : 모든 시험이 그것도 함께 본다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TMR = '2027-03-03';   // 가짜 서버의 지금 : 2027-03-02 09:00 (서울)
const NAMES = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소';

function klass(n = 4) {
  const roster = [...Array(n)].map((_, i) => `${i + 1}\t김${NAMES[i]}\t${20301 + i}`).join('\n');
  const { srv, T } = readyClass({ roster });
  const tok = [...Array(n)].map((_, i) => ok(studentLogin(srv, String(20301 + i))).token);
  const par = (i) => ok(srv.call('parent', { code: parentCode(srv, String(20301 + i)) })).token;
  const sub = fakeSub('https://web.push.apple.com/');
  ok(srv.call('subscribe', { sub, label: '선생님 폰' }, T));
  /** 그 기기에 새로 온 알림 (읽으면 비운다) */
  const take = (endpoint) => { const [k, v] = [...srv.props].find(([, x]) => x.includes(endpoint)), d = JSON.parse(v), m = d.inbox || []; srv.props.set(k, JSON.stringify({ ...d, inbox: [] })); return m; };
  const bell = (token) => { const s = fakeSub(); ok(srv.call('subscribe', { sub: s, label: 'x' }, token)); return () => take(s.endpoint).map((m) => m.body); };
  const alerts = () => take(sub.endpoint).map((m) => m.title + ' ' + m.body);
  const slots = (t = T) => ok(srv.call('t.counsel', {}, T)).list;
  const open = (o = {}) => ok(srv.call('t.counselOpen', { date: TMR, time: '15:00', len: 10, count: 3, ...o }, T));
  /** 다음 한 번, 잠금을 기다리는 사이에 끼어들기 */
  const during = (fn) => { srv.hooks.onLock = () => { srv.hooks.onLock = null; return fn(); }; };
  const cell = (id) => slots().find((c) => c.id === id);
  return { srv, T, tok, par, bell, alerts, slots, open, during, cell };
}

test('같은 시간을 둘이 누르면 : 먼저 닿은 한 명만 되고, 늦은 사람은 남은 시간을 바로 받는다', () => {
  const o = klass(); o.open();
  const [a, b] = o.slots();
  // 1번이 누르고 차례를 기다리는 사이에 2번이 먼저 예약
  o.during(() => { ok(o.srv.call('counselBook', { id: a.id, topic: '먼저' }, o.tok[1])); });
  const r = no(o.srv.call('counselBook', { id: a.id, topic: '나중' }, o.tok[0]), /방금 다른 사람이 예약/);
  assert.equal(r.counsel.list.find((c) => c.id === a.id).taken, true, '지금 목록이 함께 온다');
  assert.equal(r.counsel.list.filter((c) => !c.taken).length, 2);
  assert.equal(JSON.stringify(r).includes('김나'), false, '누가 예약했는지는 안 보인다');
  assert.equal(o.cell(a.id).sid, '20302'); assert.equal(o.cell(a.id).topic, '먼저');
  ok(o.srv.call('counselBook', { id: b.id }, o.tok[0]));
  assert.deepEqual(o.srv.errors, []);
});

test('캘린더 : 예약한 상담은 그 사람 캘린더에만 (다른 학생 · 같은 집 학부모 · 이름 학부모에게는 안 보임), 취소하면 사라진다', () => {
  const o = klass(); o.open();
  const [a] = o.slots(), P = o.par(0);
  const cal = (t) => ok(o.srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, t)).events.filter((e) => e.kind === '상담');
  ok(o.srv.call('counselBook', { id: a.id, topic: '진로' }, o.tok[0]));
  const mine = cal(o.tok[0]);
  assert.equal(mine.length, 1); assert.equal(mine[0].date, TMR); assert.match(mine[0].body, /진로/); assert.equal('cid' in mine[0], false);
  assert.equal(cal(o.tok[1]).length, 0); assert.equal(cal(P).length, 0);
  const q = ok(o.srv.call('pname', { sid: '20301', name: '김가' })).token;
  assert.equal(cal(q).length, 0);
  assert.equal(ok(o.srv.call('home', {}, o.tok[0])).week.some((e) => e.kind === '상담'), false, '홈에는 상담 칸이 따로 있어 겹치지 않게');
  ok(o.srv.call('counselCancel', { id: a.id }, o.tok[0]));
  assert.equal(cal(o.tok[0]).length, 0);
});

test('서른다섯 명이 열두 칸에 한꺼번에 : 열두 명만, 한 칸에 한 명, 한 사람에 한 칸, 나머지는 바로 까닭을 안다', () => {
  const o = klass(35); o.open({ count: 12 });
  const ids = o.slots().map((c) => c.id), out = [];
  // 앞사람이 차례를 기다리는 사이에 다음 사람이 또 누른다 (서른다섯 겹)
  const press = (i) => {
    if (i >= 35) return;
    o.srv.hooks.onLock = () => { o.srv.hooks.onLock = null; press(i + 1); };
    out[i] = o.srv.call('counselBook', { id: ids[(i * 7) % 12], topic: 't' + i }, o.tok[i]);
    if (out.filter(Boolean).length < 35 && !out[i + 1] && i + 1 < 35) press(i + 1);   // 기다리지 않고 답을 받았으면 그다음 사람
  };
  press(0);
  const done = out.map((r, i) => (r.ok ? i : -1)).filter((i) => i >= 0);
  assert.equal(out.filter(Boolean).length, 35); assert.equal(done.length, 12);
  const now = o.slots();
  assert.equal(now.length, 12); assert.equal(new Set(now.map((c) => c.sid)).size, 12, '모두 다른 학생');
  for (const i of done) { const c = now.find((x) => x.sid === String(20301 + i)); assert.equal(c.id, ids[(i * 7) % 12], '누른 칸 그대로'); assert.equal(c.topic, 't' + i); }
  for (const r of out) if (!r.ok) { assert.match(r.error, /방금 다른 사람이 예약/); assert.equal(r.counsel.list.length, 12); }
  // 선생님 폰은 한 번만 울리고, 나머지는 모아서 한 번
  assert.equal(o.alerts().length, 1);
  o.srv.advance(15 * 60000); o.srv.run('tick()');
  const late = o.alerts(); assert.equal(late.length, 1); assert.match(late[0], /더 들어왔습니다.*12건/);
  o.srv.advance(15 * 60000); o.srv.run('tick()'); assert.equal(o.alerts().length, 0, '한 번만');
  assert.deepEqual(o.srv.errors, []);
});

test('늦은 사람은 잠금을 잡지 않고 답을 받는다 (앞사람의 차례를 늦추지 않게)', () => {
  const o = klass(); o.open();
  const [a] = o.slots(); ok(o.srv.call('counselBook', { id: a.id }, o.tok[0]));
  let locks = 0; o.srv.hooks.onLock = () => { locks++; };
  no(o.srv.call('counselBook', { id: a.id }, o.tok[1]), /방금 다른 사람이/);
  assert.equal(locks, 0);
  o.srv.advance(1000); no(o.srv.call('counselBook', { id: a.id }, o.tok[1]));
  const reads = o.srv.reads; no(o.srv.call('counselBook', { id: a.id }, o.tok[2])); assert.equal(o.srv.reads, reads, '시트도 읽지 않는다');
});

test('차례가 오지 않으면 busy (아무것도 바뀌지 않음), 기다리는 사이에 차면 더 기다리지 않는다', () => {
  const o = klass(); o.open();
  const [a, b] = o.slots();
  let n = 0; o.srv.hooks.onLock = () => { n++; return 'busy'; };
  const t0 = o.srv.now, r = no(o.srv.call('counselBook', { id: a.id }, o.tok[0]), /몰려서/);
  assert.equal(r.busy, true); assert.ok(n >= 7 && o.srv.now - t0 < 16000, '12초쯤에서 그만 (' + (o.srv.now - t0) + ')');
  o.srv.hooks.onLock = null; assert.equal(o.cell(a.id).sid, '');
  // 두 번 못 잡는 사이에 다른 사람이 예약 → 바로 알려 줌
  n = 0;
  o.srv.hooks.onLock = () => { if (++n === 2) { const h = o.srv.hooks.onLock; o.srv.hooks.onLock = null; ok(o.srv.call('counselBook', { id: a.id }, o.tok[1])); o.srv.hooks.onLock = h; } return 'busy'; };
  no(o.srv.call('counselBook', { id: a.id }, o.tok[0]), /방금 다른 사람이/); assert.equal(n, 2);
  o.srv.hooks.onLock = null; ok(o.srv.call('counselBook', { id: b.id }, o.tok[0]));
});

test('답을 못 받아 같은 예약이 다시 와도 한 번 : 선생님 알림도 한 번, 찬 칸을 여러 번 눌러도 막히지 않는다', () => {
  const o = klass(); o.open({ count: 6 });
  const s = o.slots();
  ok(o.srv.call('counselBook', { id: s[0].id, topic: '진로' }, o.tok[0]));
  const again = ok(o.srv.call('counselBook', { id: s[0].id, topic: '진로' }, o.tok[0]));
  assert.equal(again.slot.mine, true); assert.equal(o.alerts().length, 1);
  for (let i = 0; i < 15; i++) no(o.srv.call('counselBook', { id: s[0].id }, o.tok[1]), /방금 다른 사람이/);
  ok(o.srv.call('counselBook', { id: s[1].id }, o.tok[1]));
  // 취소도 두 번 와도 된다
  ok(o.srv.call('counselCancel', { id: s[1].id }, o.tok[1])); ok(o.srv.call('counselCancel', { id: s[1].id }, o.tok[1]));
});

test('예약 받기 시작 시각 : 그 전에는 누구도 못 잡고, 지나면 저절로 열린다. 선생님이 당기거나 미룰 수 있다', () => {
  const o = klass();
  no(o.srv.call('t.counselOpen', { date: TMR, time: '15:00', openAt: '2027-03-03 15:00' }, o.T), /보다 늦습니다/);
  no(o.srv.call('t.counselOpen', { date: TMR, time: '15:00', openAt: '아무 때' }, o.T), /다시 골라/);
  o.open({ openAt: '2027-03-02T09:30' });
  const [a, b] = o.slots();
  assert.equal(a.openAt, '2027-03-02 09:30');
  assert.equal(ok(o.srv.call('counsel', {}, o.tok[0])).list[0].openAt, '2027-03-02 09:30');
  const home = ok(o.srv.call('home', {}, o.tok[0]));
  assert.deepEqual([home.counselFree, home.counselSoon, home.counselAll], [0, '2027-03-02 09:30', 3]);
  no(o.srv.call('counselBook', { id: a.id }, o.tok[0]), /아직 예약을 받기 전입니다. 3\/2 09:30부터/);
  o.srv.advance(30 * 60000 - 1000); no(o.srv.call('counselBook', { id: a.id }, o.tok[0]), /받기 전/);
  o.srv.advance(1000); const r = ok(o.srv.call('counselBook', { id: a.id }, o.tok[0]));
  assert.ok(r.now >= o.srv.now - 5, '서버 시계를 함께 보낸다'); assert.equal(r.slot.openAt, '');
  // 이미 받는 빈 시간을 미루기 → 예약한 사람은 그대로, 새로는 못 잡음
  no(o.srv.call('t.counselStart', { was: '2027-03-02 09:30', openAt: '' }, o.T), /그 사이 바뀌었습니다/);
  assert.equal(ok(o.srv.call('t.counselStart', { was: '', openAt: '2027-03-02 19:00' }, o.T)).n, 2);
  no(o.srv.call('counselBook', { id: b.id }, o.tok[1]), /19:00부터/);
  ok(o.srv.call('counselCancel', { id: a.id }, o.tok[0]));   // 예약한 사람은 언제든 취소
  assert.equal(ok(o.srv.call('t.counselStart', { was: '2027-03-02 19:00', openAt: '' }, o.T)).n, 2);
  ok(o.srv.call('counselBook', { id: b.id }, o.tok[1]));
  no(o.srv.call('t.counselStart', { was: '', openAt: '' }, o.tok[0]), /선생님만/);
  assert.deepEqual(o.srv.errors, []);
});

test('다른 시간으로 바꾸기 : 새 시간을 잡은 다음 예전 것을 놓는다. 새 시간이 찼으면 예전 예약은 그대로', () => {
  const o = klass(); o.open();
  const [a, b, c] = o.slots();
  ok(o.srv.call('counselBook', { id: a.id, topic: '진로' }, o.tok[0]));
  no(o.srv.call('counselBook', { id: b.id }, o.tok[0]), /이미 예약한 상담/);
  // 바꾸려는 순간 다른 사람이 새 시간을 잡음
  o.during(() => { ok(o.srv.call('counselBook', { id: b.id }, o.tok[1])); });
  no(o.srv.call('counselBook', { id: b.id, move: a.id }, o.tok[0]), /방금 다른 사람이/);
  assert.equal(o.cell(a.id).sid, '20301', '예전 예약은 그대로');
  o.alerts(); o.srv.advance(61000); o.srv.cache.delete('cnspush');   // 알림을 모으는 1분이 지남
  const r = ok(o.srv.call('counselBook', { id: c.id, topic: '성적', move: a.id }, o.tok[0]));
  assert.deepEqual(r.counsel.list.map((x) => (x.mine ? '내 것' : x.taken ? '참' : '빔')), ['빔', '참', '내 것']);
  assert.equal(o.cell(a.id).sid, ''); assert.equal(o.cell(c.id).topic, '성적');
  assert.match(o.alerts().join(), /시간 바꿈.*15:00 → 3\/3 15:20/);
  // 답을 못 받아 다시 보낸 바꾸기
  ok(o.srv.call('counselBook', { id: c.id, topic: '성적', move: a.id }, o.tok[0])); assert.equal(o.slots().filter((x) => x.sid === '20301').length, 1);
  assert.deepEqual(o.srv.errors, []);
});

test('다 찼을 때 기다리기 : 빈 시간이 생기거나 새로 열면 기다리는 사람에게만 알림, 예약하면 빠진다', () => {
  const o = klass(); o.open({ count: 1 });
  const [a] = o.slots(), kid = o.bell(o.tok[1]), mom = o.par(2), pa = o.bell(mom), other = o.bell(o.tok[3]);
  ok(o.srv.call('counselBook', { id: a.id }, o.tok[0]));
  assert.equal(ok(o.srv.call('counselWait', { on: true }, o.tok[1])).counsel.wait, true);
  ok(o.srv.call('counselWait', { on: true }, o.tok[1])); ok(o.srv.call('counselWait', { on: true }, mom));
  const w = ok(o.srv.call('t.counsel', {}, o.T)).waits;
  assert.deepEqual(w.map((x) => x.name + x.by + x.dev), ['김나학생1', '김다학부모1'], '두 번 눌러도 한 줄');
  assert.equal(ok(o.srv.call('t.home', {}, o.T)).counselWait, 2);
  assert.equal(ok(o.srv.call('counsel', {}, o.tok[2])).wait, false, '학부모가 기다리는 것은 학생에게 안 보인다');
  ok(o.srv.call('counselCancel', { id: a.id }, o.tok[0]));
  assert.match(kid().join(), /빈 시간이 생겼습니다/); assert.match(pa().join(), /빈 시간이 생겼습니다/); assert.deepEqual(other(), []);
  ok(o.srv.call('counselBook', { id: a.id }, o.tok[1]));
  assert.deepEqual(ok(o.srv.call('t.counsel', {}, o.T)).waits.map((x) => x.name), ['김다']);
  assert.equal(o.open({ time: '17:00', count: 2 }).told, 1); assert.match(pa().join(), /새 상담 시간이 열렸습니다/); assert.deepEqual(kid(), []);
  // 선생님이 예약만 풀면 그 학생에게 취소 알림, 기다리는 사람에게 빈 시간 알림
  ok(o.srv.call('t.counselDel', { id: a.id, sid: '20302', keep: true }, o.T));
  assert.match(kid().join(), /취소되었습니다/); assert.match(pa().join(), /빈 시간이 생겼습니다/);
  ok(o.srv.call('counselWait', { on: false }, mom)); assert.equal(ok(o.srv.call('t.counsel', {}, o.T)).waits.length, 0);
  ok(o.srv.call('counselWait', { on: true }, mom)); ok(o.srv.call('t.counselUnwait', { id: ok(o.srv.call('t.counsel', {}, o.T)).waits[0].id }, o.T));
  assert.equal(ok(o.srv.call('counsel', {}, mom)).wait, false);
  no(o.srv.call('t.counselUnwait', { id: 'x' }, o.tok[0]), /선생님만/);
  assert.deepEqual(o.srv.errors, []);
});

test('선생님이 지우는 순간 학생이 예약하면 : 지우지 않고 알려 준다. 취소가 다른 사람의 예약을 지우지 않는다', () => {
  const o = klass(); o.open();
  const [a, b] = o.slots();
  o.during(() => { ok(o.srv.call('counselBook', { id: a.id }, o.tok[0])); });
  const r = no(o.srv.call('t.counselDel', { id: a.id, sid: '' }, o.T), /방금 김가 학생이 예약한 시간/); assert.equal(r.changed, true);
  assert.equal(o.cell(a.id).sid, '20301');
  // 1번이 취소를 누른 사이에 선생님이 풀고 2번이 잡음
  o.during(() => { ok(o.srv.call('t.counselDel', { id: a.id, sid: '20301', keep: true }, o.T)); ok(o.srv.call('counselBook', { id: a.id }, o.tok[1])); });
  no(o.srv.call('counselCancel', { id: a.id }, o.tok[0]), /내 예약만/); assert.equal(o.cell(a.id).sid, '20302', '2번 예약은 그대로');
  // 1번 상담 기록을 적는 사이에 다른 학생 칸이 됨 → 남의 칸에 적지 않는다
  ok(o.srv.call('counselBook', { id: b.id }, o.tok[0]));
  o.during(() => { ok(o.srv.call('counselCancel', { id: b.id }, o.tok[0])); ok(o.srv.call('counselBook', { id: b.id }, o.tok[2])); });
  no(o.srv.call('t.counselMemo', { id: b.id, sid: '20301', memo: '1번 이야기' }, o.T), /방금 김다 학생이 예약한/); assert.equal(o.cell(b.id).memo, '');
  ok(o.srv.call('t.counselMemo', { id: b.id, sid: '20303', memo: '3번 이야기' }, o.T)); assert.equal(o.cell(b.id).memo, '3번 이야기');
  assert.deepEqual(o.srv.errors, []);
});

test('상담 시간 열기 : 조금이라도 겹치는 칸은 건너뛰고 (같은 때에 두 명이 오지 않게), 열두 칸도 한 번에 쓴다', () => {
  const o = klass(); assert.equal(o.open({ time: '16:30', len: 20, count: 2 }).made, 2);   // 16:30 · 16:50 (17:10 까지)
  const r = o.open({ time: '16:00', len: 40, count: 2 });   // 16:00~16:40 (겹침) · 16:40~17:20 (겹침)
  assert.deepEqual([r.made, r.skipped], [0, 2]);
  const x = o.open({ time: '17:10', len: 10, count: 12 }); assert.deepEqual([x.made, x.skipped], [12, 0]);
  no(o.srv.call('t.counselOpen', { date: TMR, time: '23:30', len: 20, count: 3 }, o.T), /밤 12시/);
  assert.equal(o.slots().length, 14);
});

test('같은 요청이 두 번 와도 한 번만 (번호가 같으면) : 대화 · 출결 신청. 실패한 것은 다시 할 수 있다', () => {
  const o = klass(), rid = 'abcdefgh12345678';
  const m1 = ok(o.srv.call('chatSend', { text: '안녕하세요', rid }, o.tok[0])).msg, m2 = ok(o.srv.call('chatSend', { text: '안녕하세요', rid }, o.tok[0])).msg;
  assert.equal(m1.id, m2.id); assert.equal(ok(o.srv.call('chat', {}, o.tok[0])).list.length, 1); assert.equal(o.alerts().length, 1);
  ok(o.srv.call('chatSend', { text: '안녕하세요', rid: rid.slice(0, 15) + '9' }, o.tok[0])); assert.equal(ok(o.srv.call('chat', {}, o.tok[0])).list.length, 2, '번호가 다르면 다른 말');
  ok(o.srv.call('chatSend', { text: '저는 2번', rid }, o.tok[1])); assert.equal(ok(o.srv.call('chat', {}, o.tok[1])).list[0].text, '저는 2번', '다른 사람의 같은 번호는 상관없다');
  o.srv.hooks.onLock = () => 'busy'; assert.equal(no(o.srv.call('chatSend', { text: '또', rid: 'zzzzzzzzzzzz1234' }, o.tok[2])).busy, true);
  o.srv.hooks.onLock = null; ok(o.srv.call('chatSend', { text: '또', rid: 'zzzzzzzzzzzz1234' }, o.tok[2])); assert.equal(ok(o.srv.call('chat', {}, o.tok[2])).list.length, 1);
  const row = { date: '2027-03-02', type: '지각', why: '병원 진료', rid: 'attattattatt1234' };
  ok(o.srv.call('attReqSend', row, o.tok[0])); ok(o.srv.call('attReqSend', row, o.tok[0])); assert.equal(ok(o.srv.call('attReqs', {}, o.tok[0])).list.length, 1);
});

test('긴 메모(한글 2만 자)도 두 번 저장되지 않고, 저장이 오류로 보이지 않는다', () => {
  const o = klass(), rid = 'memomemomemo1234', body = '가'.repeat(20000);
  for (let i = 0; i < 4; i++) ok(o.srv.call('t.save', { tab: 'notes', row: { title: '긴 메모 ' + i, body }, rid: rid + i }, o.T));
  ok(o.srv.call('t.save', { tab: 'notes', row: { title: '긴 메모 0', body }, rid: rid + 0 }, o.T));
  o.srv.advance(1000); const list = ok(o.srv.call('t.list', { tab: 'notes' }, o.T)).list; assert.equal(list.length, 4); assert.equal(list[0].body.length, 20000);
  o.srv.advance(1000); const n = o.srv.reads; ok(o.srv.call('t.list', { tab: 'notes' }, o.T)); assert.equal(o.srv.reads, n, '큰 목록도 기억에서 읽는다');
  const words = '긴 답'.repeat(20000);   // 답이 100KB 를 넘으면 : 했다는 것만 기억
  o.srv.ctx.LONG = words; o.srv.run("var REAL_ = teacherActions_; teacherActions_ = function () { var a = REAL_(); a['t.send'] = function () { return { x: LONG }; }; return a; }");
  ok(o.srv.call('t.send', { rid: 'longlonglong1234' }, o.T)); no(o.srv.call('t.send', { rid: 'longlonglong1234' }, o.T), /이미 저장했습니다/);
});

test('알림을 보낸 뒤의 뒷일이 안 되어도 : 공지는 하나, 알림은 한 번, 오류로 보이지 않는다', () => {
  const o = klass(), bell = o.bell(o.tok[0]);
  // 공지를 저장한 다음 알림 차례가 오지 않음 → 올린 것은 올린 것
  let n = 0; o.srv.hooks.onLock = () => (++n > 1 ? 'busy' : undefined);
  const r = ok(o.srv.call('t.noticeSave', { notice: { title: '급한 공지', body: 'x', target: '전체', important: true } }, o.T));
  o.srv.hooks.onLock = null; assert.equal(r.push.late, true); assert.equal(ok(o.srv.call('t.notices', {}, o.T)).list.length, 1); assert.deepEqual(bell(), []);
  assert.equal(o.srv.errors.length, 1); o.srv.errors.length = 0;
  // 알림은 갔는데 기록을 못 적음 → 보낸 것은 보낸 것
  n = 0; o.srv.hooks.onLock = () => (++n > 1 ? 'busy' : undefined);
  assert.equal(ok(o.srv.call('t.send', { to: 'students', body: '내일 뵙겠습니다' }, o.T)).sent, 1); o.srv.hooks.onLock = null; assert.equal(bell().length, 1);
});

test('앱을 열 때 알림 등록 : 바뀐 것이 없으면 차례를 기다리지 않는다', () => {
  const o = klass(), sub = fakeSub(); let locks = 0;
  ok(o.srv.call('subscribe', { sub, label: '폰' }, o.tok[0])); o.srv.hooks.onLock = () => { locks++; };
  ok(o.srv.call('subscribe', { sub, label: '폰' }, o.tok[0])); assert.equal(locks, 0);
  ok(o.srv.call('subscribe', { sub, label: '폰' }, o.tok[1])); assert.equal(locks, 1, '다른 사람이 로그인하면 바꾼다');
  assert.equal(o.srv.devs().filter((d) => d.endpoint === sub.endpoint)[0].u, '20302');
  o.srv.advance(7 * 3600000); ok(o.srv.call('subscribe', { sub, label: '폰' }, o.tok[1])); assert.equal(locks, 2, '오래되면 다시');
});

test('명단 붙여넣기 : 한 번에 쓰고, 같은 학번이 두 번이면 나중 것, 있던 학생은 고친다', () => {
  const o = klass(2); const r0 = o.srv.reads;
  const r = ok(o.srv.call('t.studentsPaste', { text: '1 김가나 20301\n9 새학생 20309\n5 다섯 20305\n6 다섯이 20305' }, o.T));
  assert.deepEqual([r.added, r.updated, r.skipped.length], [2, 2, 0]); assert.ok(o.srv.reads - r0 <= 3, '시트 읽기 ' + (o.srv.reads - r0));
  assert.deepEqual(ok(o.srv.call('t.students', {}, o.T)).list.map((s) => s.no + s.name + s.sid), ['1김가나20301', '2김나20302', '6다섯이20305', '9새학생20309']);
  ok(studentLogin(o.srv, '20309'));
  assert.deepEqual(o.srv.errors, []);
});

test('출결 신청 : 선생님이 확인하는 순간 학생이 취소하면 출결에 적지 않는다', () => {
  const o = klass();
  const r = ok(o.srv.call('attReqSend', { date: '2027-03-02', type: '지각', why: '병원 진료' }, o.tok[0])).row || ok(o.srv.call('attReqs', {}, o.tok[0])).list[0];
  o.during(() => { ok(o.srv.call('attReqCancel', { id: r.id }, o.tok[0])); });
  no(o.srv.call('t.attReqDo', { id: r.id, act: 'ok' }, o.T), /방금 취소된/);
  assert.equal(ok(o.srv.call('attendance', {}, o.tok[0])).list.length, 0);
  ok(o.srv.call('attReqCancel', { id: r.id }, o.tok[0]));   // 두 번 와도 된다
});

test('공지를 모두가 한꺼번에 열어 차례가 안 와도 글은 보인다', () => {
  const o = klass();
  const n = ok(o.srv.call('t.noticeSave', { notice: { title: '내일 준비물', body: '색연필', target: '전체' } }, o.T)).notice;
  o.srv.hooks.onLock = () => 'busy';
  assert.equal(ok(o.srv.call('notice', { id: n.id }, o.tok[0])).notice.body, '색연필');
  o.srv.hooks.onLock = null;
  assert.equal(ok(o.srv.call('notice', { id: n.id }, o.tok[0])).notice.read, true);
  assert.deepEqual(o.srv.errors, []);
});
