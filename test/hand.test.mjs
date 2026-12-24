// 1.12.0 서버 시험 : 하루 안의 차례 · 링크 차례 · 공지와 이어진 걷을 것 · 앱에서 답 받는 공지
import test from 'node:test'; import assert from 'node:assert/strict';
import { readyClass, studentLogin, parentCode, withSchool } from './fake-gas.mjs';
const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false); if (re) assert.match(r.error, re); return r; };
const setup = () => { const { srv, T } = readyClass(); return { srv, T, s1: ok(studentLogin(srv, '20301')).token, s2: ok(studentLogin(srv, '20302')).token, p1: ok(srv.call('parent', { code: parentCode(srv, '20301') })).token }; };
const D = '2027-03-10', MON = { from: '2027-03-01', to: '2027-03-31' };

test('하루 안의 차례 : 저장 · 되돌리기, 학생에게는 보이는 일정의 것만', () => {
  const { srv, T, s1, p1 } = setup();
  const ev = (title, x) => ok(srv.call('t.save', { tab: 'events', row: { date: D, title, ...x } }, T)).row.id;
  const a = ev('가'), b = ev('나'), mine = ev('나만', { target: '선생님' }), ids = ['t:abc', 'e:' + b, 'n:' + D + '|학교 일정', 'e:' + mine, 'e:' + a];
  ok(srv.call('t.order', { key: D, ids }, T));
  assert.deepEqual(ok(srv.call('calendar', MON, T)).ord[D], ids);
  assert.deepEqual(ok(srv.call('t.home', {}, T)).ord[D], ids);
  for (const who of [s1, p1]) { const r = ok(srv.call('calendar', MON, who)); assert.deepEqual(r.ord[D], ['e:' + b, 'e:' + a]); assert.ok(!JSON.stringify(r).includes(mine), '나만 보는 일정은 흔적도 없다'); }
  assert.deepEqual(ok(srv.call('calendar', { from: '2027-04-01', to: '2027-04-30' }, T)).ord, {});
  ok(srv.call('t.order', { key: D, ids: [] }, T)); assert.deepEqual(ok(srv.call('calendar', MON, T)).ord, {});
  assert.equal(srv.book().getSheetByName('차례').data.filter((r) => r[0] === D).length, 1, '같은 날은 한 줄만');
  no(srv.call('t.order', { key: '아무거나', ids }, T), /차례/); no(srv.call('t.order', { key: D, ids }, s1)); no(srv.call('t.order', { key: D, ids }, p1));
});
test('링크 차례', () => {
  const { srv, T } = setup();
  const id = ['가', '나', '다'].map((title) => ok(srv.call('t.save', { tab: 'notes', row: { title, url: 'https://example.com/' + encodeURIComponent(title) } }, T)).row.id).reverse();
  ok(srv.call('t.order', { key: 'links', ids: id }, T)); assert.deepEqual(ok(srv.call('t.list', { tab: 'notes' }, T)).ord, id);
});
test('종이로 걷는 공지 : 올리면 걷을 것이 저절로, 고치면 함께, 안 낸 사람에게만 보인다', () => {
  const { srv, T, s1, s2, p1 } = setup();
  const save = (x) => ok(srv.call('t.noticeSave', { notice: { title: '개인정보 동의서', body: '서명해서 내 주세요', target: '전체', important: false, ...x } }, T)).notice;
  const n = save({ paper: true, due: '2027-03-12' });
  let c = ok(srv.call('t.collects', {}, T)); assert.equal(c.list.length, 1);
  let col = c.list[0]; assert.equal(col.nid, n.id); assert.equal(col.due, '2027-03-12'); assert.equal(col.roles, 'sp'); assert.equal(c.groups[col.target].length, 4);
  const hand = (t) => ok(srv.call('home', {}, t)).hand;
  assert.deepEqual(hand(s1).map((x) => [x.nid, x.title, x.due]), [[n.id, '개인정보 동의서', '2027-03-12']]); assert.equal(hand(p1).length, 1);
  assert.equal(ok(srv.call('notice', { id: n.id }, s1)).notice.handed, false); assert.equal(ok(srv.call('notice', { id: n.id }, s1)).notice.paper, true);
  ok(srv.call('t.collectMark', { id: col.id, marks: { 20301: 'O' } }, T));
  assert.equal(hand(s1).length, 0); assert.equal(hand(p1).length, 0); assert.equal(hand(s2).length, 1); assert.equal(ok(srv.call('notice', { id: n.id }, s1)).notice.handed, true);
  assert.deepEqual(ok(srv.call('t.notices', {}, T)).list[0].col, { id: col.id, all: 4, left: 3, closed: false });
  // 고치면 걷을 것도 함께. 걷을 것에서는 못 고친다
  save({ id: n.id, title: '개인정보 활용 동의서', paper: true, due: '2027-03-15' });
  col = ok(srv.call('t.collects', {}, T)).list[0]; assert.equal(col.title, '개인정보 활용 동의서'); assert.equal(col.due, '2027-03-15'); assert.equal(Object.keys(col.done).length, 1);
  no(srv.call('t.collectSave', { row: { id: col.id, title: '딴것' } }, T), /공지에서/);
  // 종이로 안 걷게 바꾸면 : 표시가 있으니 끝낸 것으로 남는다. 다시 걷으면 이어진다
  save({ id: n.id, paper: false }); col = ok(srv.call('t.collects', {}, T)).list[0]; assert.equal(col.closed, true); assert.equal(hand(s2).length, 0);
  save({ id: n.id, paper: true }); assert.equal(ok(srv.call('t.collects', {}, T)).list.length, 1);
  // 표시가 없는 것은 깨끗이 없어진다
  const m = save({ title: '표시 없음', paper: true }); save({ id: m.id, title: '표시 없음', paper: false }); assert.ok(!ok(srv.call('t.collects', {}, T)).list.some((x) => x.title === '표시 없음'));
});
test('다시 걷기로 바꾸면 걷는 중으로 돌아온다 · 공지를 지우면 걷기도 끝난다 · 걷기만 지워도 공지는 남는다', () => {
  const { srv, T, s1 } = setup();
  const n = ok(srv.call('t.noticeSave', { notice: { title: '신청서', target: '학생', important: false, paper: true } }, T)).notice;
  let col = ok(srv.call('t.collects', {}, T)).list[0]; assert.equal(col.roles, 's');
  ok(srv.call('t.collectMark', { id: col.id, marks: { 20302: 'O' } }, T));
  ok(srv.call('t.noticeSave', { notice: { id: n.id, title: '신청서', target: '학생', important: false, paper: false } }, T)); assert.equal(ok(srv.call('t.collects', {}, T)).list[0].closed, true);
  ok(srv.call('t.noticeSave', { notice: { id: n.id, title: '신청서', target: '학생', important: false, paper: true } }, T)); assert.equal(ok(srv.call('t.collects', {}, T)).list[0].closed, false);
  ok(srv.call('t.noticeState', { id: n.id, state: '숨김' }, T)); assert.equal(ok(srv.call('home', {}, s1)).hand.length, 0, '숨긴 공지의 낼 것은 안 보인다');
  ok(srv.call('t.noticeState', { id: n.id, state: '보임' }, T)); assert.equal(ok(srv.call('home', {}, s1)).hand.length, 1);
  ok(srv.call('t.noticeState', { id: n.id, state: '지움' }, T)); col = ok(srv.call('t.collects', {}, T)).list[0]; assert.equal(col.closed, true); assert.equal(col.nid, ''); assert.equal(ok(srv.call('home', {}, s1)).hand.length, 0);
  const k = ok(srv.call('t.noticeSave', { notice: { title: '걷기만 지움', target: '전체', important: false, paper: true } }, T)).notice;
  ok(srv.call('t.collectDel', { id: ok(srv.call('t.collects', {}, T)).list.find((x) => x.nid === k.id).id }, T));
  const left = ok(srv.call('t.notices', {}, T)).list.find((x) => x.id === k.id); assert.equal(left.paper, false); assert.equal(left.col, undefined);
});
test('앱에서 답 받는 공지 : 걷을 것에 함께 모이고, 한 집에서 한 명이라도 답하면 온 것', () => {
  const { srv, T, s1, p1 } = setup();
  const n = ok(srv.call('t.noticeSave', { notice: { title: '체험학습 참가', target: '전체', ack: '동의', paper: true, due: '2027-03-09', important: false } }, T)).notice;
  assert.equal(n.paper || '', '', '답을 받는 공지는 종이로 걷지 않는다');
  const asks = () => ok(srv.call('t.collects', {}, T)).asks;
  assert.deepEqual([asks()[0].nid, asks()[0].all, asks()[0].left, asks()[0].due], [n.id, 4, 4, '2027-03-09']);
  assert.equal(ok(srv.call('t.home', {}, T)).collects.first.left, 4);
  ok(srv.call('answer', { id: n.id, answer: '동의' }, p1)); assert.equal(asks()[0].left, 3); ok(srv.call('answer', { id: n.id, answer: '동의' }, s1)); assert.equal(asks()[0].left, 3);
  assert.equal(ok(srv.call('notices', {}, s1)).list[0].due, '2027-03-09');
});
test('종이로 걷는 공지의 알림 : 안 낸 사람에게만, 누르면 그 공지로', () => {
  const { srv, T } = setup();
  const n = ok(srv.call('t.noticeSave', { notice: { title: '학부모 총회 신청', target: '학부모', important: false, paper: true } }, T)).notice;
  const col = ok(srv.call('t.collects', {}, T)).list[0]; assert.equal(col.roles, 'p');
  ok(srv.call('t.collectMark', { id: col.id, marks: { 20301: 'O', 20302: 'O' } }, T));
  assert.equal(ok(srv.call('t.collectRemind', { id: col.id, who: 's' }, T)).people, 2); assert.ok(n.id);
});
test('걷을 것을 꺼도 공지에 적어 둔 것은 그대로 (다시 켜면 이어진다)', () => {
  const { srv, T, s1 } = setup();
  const n = ok(srv.call('t.noticeSave', { notice: { title: '안내장', target: '전체', important: false, paper: true } }, T)).notice;
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '걷을 것' } }, T));
  assert.equal(ok(srv.call('home', {}, s1)).hand.length, 0);
  ok(srv.call('t.noticeSave', { notice: { id: n.id, title: '안내장 (고침)', target: '전체', important: false } }, T));
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '' } }, T)); assert.equal(ok(srv.call('t.collects', {}, T)).list.length, 1); assert.equal(ok(srv.call('home', {}, s1)).hand.length, 1);
});
test('학번 + 이름 학부모에게는 냈는지 알려 주지 않는다', () => {
  const { srv, T } = setup();
  const n = ok(srv.call('t.noticeSave', { notice: { title: '안내장', target: '전체', important: false, paper: true } }, T)).notice;
  ok(srv.call('t.collectMark', { id: ok(srv.call('t.collects', {}, T)).list[0].id, marks: { 20301: 'O' } }, T));
  const q = srv.call('pname', { sid: '20301', name: '김하나' }); if (!q.ok) return assert.fail(q.error);
  assert.equal(ok(srv.call('notice', { id: n.id }, q.token)).notice.handed, false); assert.equal(ok(srv.call('home', {}, q.token)).hand, undefined);
});
