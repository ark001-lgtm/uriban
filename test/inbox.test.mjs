// 시험 : Claude 로 일정 넣기 — 「우리 반 일정함」 시트의 줄을 일정으로 (2026-12-22 선생님 요청)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, studentLogin } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const box = (srv) => srv.ctx.SpreadsheetApp.openById(srv.props.get('inbox')).getSheetByName('넣기');
const write = (sh, ...rows) => rows.forEach((r) => sh.data.push([...r, '', '', '', '', '', ''].slice(0, 6)));
const events = (srv, tok) => ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, tok)).events.map((e) => [e.date, e.time, e.title, e.kind, e.end].join('|'));

test('일정함 : 켜야 시트가 생기고, 적힌 줄이 나만 보기 일정으로 들어온다 (한 번만)', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  let x = ok(srv.call('t.inbox', {}, T));
  assert.deepEqual([x.on, x.made, x.url], [false, false, '']);
  assert.equal(ok(srv.call('t.inboxPull', {}, T)).off, true, '켜지 않으면 아무 일도 없다');
  assert.equal(srv.props.has('inbox'), false);
  x = ok(srv.call('t.inboxSet', { on: true }, T));
  assert.equal(x.on, true); assert.match(x.url, /^https:\/\/docs\.google\.com\/spreadsheets\/d\//);
  assert.equal(ok(srv.call('me', {}, T)).me.inbox, true);
  assert.equal('inbox' in ok(srv.call('me', {}, kim)).me, false, '학생에게는 알리지 않는다');
  const sh = box(srv);
  assert.deepEqual(sh.data[0], ['날짜', '시각', '제목', '자세히', '끝나는 날', '처리']);
  assert.equal(srv.book().getSheetByName('넣기'), null, '학생 자료 시트와는 다른 시트');
  write(sh, ['2027-03-05', '15:00', '학부모 상담', '3층 상담실'], ['2027. 3. 9', '오후 4시 30분', '교과 협의회'], ['2027년 3월 10일', '', '연수', '', '2027-03-12']);
  assert.deepEqual([ok(srv.call('t.inboxPull', {}, T))].map((r) => [r.n, r.ask]), [[3, 0]]);
  assert.deepEqual(events(srv, T), ['2027-03-05|15:00|학부모 상담|선생님만|', '2027-03-09|16:30|교과 협의회|선생님만|', '2027-03-10||연수|선생님만|2027-03-12']);
  assert.deepEqual(events(srv, kim), [], '학생에게는 보이지 않는다');
  assert.ok(sh.data.slice(1).every((r) => /^넣음 2027-03-02/.test(r[5])));
  assert.equal(ok(srv.call('t.inboxPull', {}, T)).n, 0, '두 번 넣지 않는다');
  assert.equal(events(srv, T).length, 3);
});

test('일정함 : 잘못 적힌 줄도 버리지 않고 교무수첩에 넣는다 · 15분마다 저절로 · 끄면 멈춘다', () => {
  const { srv, T } = readyClass();
  ok(srv.call('t.inboxSet', { on: true }, T));
  const sh = box(srv);
  write(sh, ['내일', '', '날짜 없음'], ['2027-02-30', '', '없는 날'], ['2027-03-05', '점심때', '시각 이상'], ['2027-03-05', '', ''], ['2027-03-05', '', '끝이 앞', '', '2027-03-01'], ['2027-03-06', '9:00', '=1+1']);
  const r = ok(srv.call('t.inboxPull', {}, T));
  assert.deepEqual([r.n, r.ask], [6, 5]);
  assert.deepEqual(sh.data.slice(1).map((x) => (/확인 : (.*)$/.exec(x[5]) || ['', '없음'])[1]), ['날짜 (교무수첩 [날짜 없음]에 있음)', '날짜 (교무수첩 [날짜 없음]에 있음)', '시각', '제목', '끝나는 날', '없음']);
  assert.ok(sh.data.slice(1).every((x) => /^넣음 2027/.test(x[5])));
  const todos = ok(srv.call('t.list', { tab: 'todos' }, T)).list;
  assert.deepEqual(todos.map((t) => [t.title, t.due, t.memo].join('|')).sort(), ['날짜 없음||적힌 날짜 : 내일', '없는 날||적힌 날짜 : 2027-02-30']);
  const evs = ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, T)).events;
  assert.deepEqual(evs.map((e) => [e.date, e.time, e.title, e.end, e.body, e.kind].join('|')).sort(),
    ['2027-03-05||끝이 앞||적힌 끝나는 날 : 2027-03-01|선생님만', '2027-03-05||시각 이상||적힌 시각 : 점심때|선생님만', '2027-03-05||제목 없는 일정|||선생님만', "2027-03-06|09:00|'=1+1|||선생님만"].map((x) => x.replace("'=", evs.some((e) => e.title[0] === "'") ? "'=" : '=')).sort());
  assert.equal(ok(srv.call('t.inboxPull', {}, T)).n, 0, '두 번 넣지 않는다');
  write(sh, ['2027-03-08', '', '저절로 들어옴']);
  srv.run('tick()');
  assert.ok(events(srv, T).some((e) => /저절로 들어옴/.test(e)));
  ok(srv.call('t.inboxSet', { on: false }, T));
  write(sh, ['2027-03-09', '', '꺼져 있음']);
  assert.equal(ok(srv.call('t.inboxPull', {}, T)).n, 0);
  srv.run('tick()');
  assert.ok(!events(srv, T).some((e) => /꺼져 있음/.test(e)));
  const id = srv.props.get('inbox');
  ok(srv.call('t.inboxSet', { on: true }, T));
  assert.equal(srv.props.get('inbox'), id, '다시 켜면 같은 시트');
  assert.equal(ok(srv.call('t.inboxPull', {}, T)).n, 1);
});

test('일정함 : 해를 안 적은 날짜 · 먼 날짜도 교무수첩 목록에', () => {
  const { srv, T } = readyClass();
  ok(srv.call('t.inboxSet', { on: true }, T));
  write(box(srv), ['3/20', '', '해 없음'], ['12월 24일', '', '겨울'], ['1월 5일', '', '지난달이면 올해'], ['12.31', '', '새해로 넘어가면'], ['', '', '언젠가'], ['', '', '', '첫 줄이 제목\n둘째 줄']);
  const r = ok(srv.call('t.inboxPull', {}, T));
  assert.deepEqual([r.n, r.ask], [6, 2]);
  const own = ok(srv.call('calendar', { from: '2026-12-01', to: '2028-03-01', own: true }, T));
  assert.deepEqual(own.events.map((e) => e.date + ' ' + e.title), ['2027-01-05 지난달이면 올해', '2027-03-20 해 없음', '2027-12-24 겨울', '2027-12-31 새해로 넘어가면']);
  assert.deepEqual(ok(srv.call('t.list', { tab: 'todos' }, T)).list.map((t) => t.title).sort(), ['언젠가', '첫 줄이 제목']);
  // 홈 : 한 달 뒤의 내 일정은 later 로
  const home = ok(srv.call('t.home', {}, T));
  assert.deepEqual(home.later.map((e) => e.title), ['겨울', '새해로 넘어가면']); assert.ok(home.week.some((e) => e.title === '해 없음'));
  // 학생은 넓은 범위를 못 부른다 (두 달까지)
  const kim = ok(studentLogin(srv, '20301')).token;
  const c = ok(srv.call('calendar', { from: '2027-03-01', to: '2028-03-01', own: true }, kim)); assert.equal(c.to, '2027-05-02');
  assert.equal('later' in ok(srv.call('home', {}, kim)), false);
});

test('일정함 : 한 번에 30개까지 · 학생 · 학부모 · 로그인 안 한 사람은 못 씀', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  for (const a of ['t.inbox', 't.inboxSet', 't.inboxPull']) { no(srv.call(a, { on: true }, kim), /선생님만/); no(srv.call(a, { on: true }), /로그인/); }
  assert.equal(srv.props.has('inbox'), false);
  ok(srv.call('t.inboxSet', { on: true }, T));
  write(box(srv), ...Array.from({ length: 35 }, (_, i) => ['2027-03-05', '', '일정 ' + i]));
  let r = ok(srv.call('t.inboxPull', {}, T));
  assert.deepEqual([r.n, r.more], [30, true]);
  r = ok(srv.call('t.inboxPull', {}, T));
  assert.deepEqual([r.n, r.more], [5, false]);
});
