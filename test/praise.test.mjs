// 시험 : 칭찬합니다 (Praise.js) — 선생님이 올려야 보이고, 익명은 다른 학생에게 이름 · 학번 어느 것도 새지 않는다 (2026-12-31, 1.23.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha, totp } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const sub = (srv, tok) => { const s = fakeSub(); ok(srv.call('subscribe', { sub: s }, tok)); return s; };
const inbox = (srv, s) => ok(srv.call('inbox', { endpoint: s.endpoint })).msgs.map((m) => m.body);
function world(opt) {
  const { srv, T } = readyClass(opt);
  const S = (sid) => ok(studentLogin(srv, sid)).token, P = (sid) => ok(srv.call('parent', { code: parentCode(srv, sid) })).token;
  const key = (tok, name) => ok(srv.call('praise', {}, tok)).friends.find((f) => f.name === name).k;
  const send = (tok, name, text, anon) => srv.call('praiseSend', { to: key(tok, name), text, anon }, tok);
  return { srv, T, S, P, key, send };
}

test('칭찬 : 쓰면 기다림 → 선생님이 올려야 보드에, 칭찬받은 학생에게만 알림', () => {
  const { srv, T, S, send } = world(), a = S('20301'), b = S('20302'), subA = sub(srv, a), subB = sub(srv, b);
  const r = ok(send(a, '이두리', '분리수거를 끝까지 해 줬어요', false));
  assert.equal(r.list.length, 0, '아직 보드에 없음'); assert.equal(r.mine[0].state, '기다림'); assert.equal(r.left, 2);
  assert.equal(ok(srv.call('praise', {}, b)).list.length, 0); assert.equal(ok(srv.call('t.home', {}, T)).praiseNew, 1);
  const w = ok(srv.call('t.praises', {}, T)).wait; assert.equal(w.length, 1); assert.equal(w[0].from, '1번 김하나'); assert.equal(w[0].toName, '2번 이두리');
  assert.deepEqual(inbox(srv, subB).filter((x) => /칭찬/.test(x)), [], '올리기 전에는 알림도 없음');
  const t = ok(srv.call('t.praiseDo', { ids: [w[0].id], act: 'show' }, T)); assert.equal(t.wait.length, 0); assert.equal(t.list.length, 1); assert.ok(!t.none.some((x) => x.sid === '20302')); assert.ok(t.none.some((x) => x.sid === '20301'));
  const seen = ok(srv.call('praise', {}, b)).list[0]; assert.equal(seen.to, '이두리'); assert.equal(seen.from, '김하나'); assert.equal(seen.me, true); assert.equal(ok(srv.call('praise', {}, a)).list[0].me, false);
  assert.equal(inbox(srv, subB).filter((x) => /칭찬/.test(x)).length, 1); assert.equal(inbox(srv, subA).filter((x) => /칭찬/.test(x)).length, 0);
  // 내렸다 다시 올려도 알림은 한 번
  ok(srv.call('t.praiseDo', { ids: [w[0].id], act: 'hide' }, T)); assert.equal(ok(srv.call('praise', {}, b)).list.length, 0);
  ok(srv.call('t.praiseDo', { ids: [w[0].id], act: 'show' }, T)); assert.equal(ok(srv.call('praise', {}, b)).list.length, 1); assert.equal(inbox(srv, subB).filter((x) => /칭찬/.test(x)).length, 1);
  no(srv.call('t.praiseDo', { ids: [w[0].id], act: 'show' }, T), /이미 처리/); no(srv.call('t.praiseDel', { id: w[0].id }, T), /먼저 내려/);
  ok(srv.call('t.praiseDo', { ids: [w[0].id], act: 'hide' }, T)); assert.equal(ok(srv.call('t.praiseDel', { id: w[0].id }, T)).off.length, 0);
});

test('칭찬 : 익명은 다른 학생에게 이름도 학번도 새지 않고, 선생님은 안다. 친구 목록에도 학번이 없다', () => {
  const { srv, T, S, send } = world(), a = S('20301'), b = S('20302');
  ok(send(a, '이두리', '발표할 때 떨지 않게 도와줬어요', true));
  const w = ok(srv.call('t.praises', {}, T)).wait[0]; assert.equal(w.anon, true); assert.equal(w.from, '1번 김하나');
  ok(srv.call('t.praiseDo', { ids: [w.id], act: 'show' }, T));
  const r = ok(srv.call('praise', {}, b)), all = JSON.stringify(r.list); assert.equal(r.list[0].from, ''); assert.ok(!/김하나|20301|1번/.test(all), all);
  assert.ok(!/203\d\d/.test(JSON.stringify(r)), '학번이 하나도 없음'); assert.ok(!r.friends.some((f) => f.name === '이두리'), '나는 고를 수 없음');
  const one = ok(srv.call('t.one', { sid: '20302' }, T)).praise; assert.equal(one.got.length, 1); assert.equal(one.sent, 0); assert.equal(ok(srv.call('t.one', { sid: '20301' }, T)).praise.sent, 1);
});

test('칭찬 : 돌려주기 · 거두기 · 하루 3개 · 잘못 쓴 것 막기 · 같은 요청 두 번', () => {
  const { srv, T, S, key, send } = world(), a = S('20301'), b = S('20302');
  no(send(a, '이두리', '굿', false), /조금 더/); no(srv.call('praiseSend', { to: 'zzz', text: '정말 멋졌어요' }, a), /골라 주세요/); no(srv.call('praiseSend', { to: key(b, '김하나'), text: '내가 나를 칭찬해요' }, a), /골라 주세요/);
  const rid = 'abcdefabcdef1', body = { to: key(a, '이두리'), text: '청소를 도와줬어요', rid };
  ok(srv.call('praiseSend', body, a)); ok(srv.call('praiseSend', body, a)); assert.equal(ok(srv.call('praise', {}, a)).mine.length, 1, '두 번 가지 않음');
  const id = ok(srv.call('praise', {}, a)).mine[0].id; no(srv.call('praiseCancel', { id }, b), /없는 칭찬/); assert.equal(ok(srv.call('praiseCancel', { id }, a)).mine.length, 0);
  for (let i = 0; i < 3; i++) ok(send(a, '이두리', '멋진 점 ' + i + '번째예요', false));
  no(send(a, '이두리', '네 번째 칭찬이에요', false), /하루에 3개/);
  const w = ok(srv.call('t.praises', {}, T)).wait; assert.deepEqual(w.map((x) => x.text.slice(5, 6)), ['0', '1', '2'], '먼저 쓴 것부터');
  ok(srv.call('t.praiseDo', { ids: [w[0].id], act: 'back', why: '친구가 부끄러워할 수 있어요' }, T));
  const m = ok(srv.call('praise', {}, a)).mine.find((x) => x.id === w[0].id); assert.equal(m.state, '돌려줌'); assert.equal(m.why, '친구가 부끄러워할 수 있어요'); no(srv.call('praiseCancel', { id: w[0].id }, a), /이미 선생님/);
  assert.equal(ok(srv.call('t.praiseDo', { ids: [w[1].id, w[2].id], act: 'show' }, T)).n, 2);
  srv.advance(24 * 3600e3); ok(send(S('20301'), '이두리', '다음 날은 또 쓸 수 있어요', false));
});

test('칭찬 : 학부모 · 수업 학생은 볼 수 없고, 숨기면 서버도 막는다. 선생님 기능은 선생님만', () => {
  const { srv, T, S, P } = world();
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학'], users: [['u1', '10101', '최수업', sha('k-pass-123'), '물리학'], ['u0', '00000', '테스트 학생', sha('x'), '']] });
  const p = P('20301'), a = S('20301'), k = ok(srv.call('login', { sid: '10101', h: clientHash('10101', 'k-pass-123'), sh: sha('k-pass-123') })).token;
  for (const act of ['praise', 'praiseSend', 'praiseCancel']) { no(srv.call(act, {}, p)); no(srv.call(act, {}, k)); }
  for (const act of ['t.praises', 't.praiseDo', 't.praiseDel']) for (const tok of [p, a, k]) no(srv.call(act, {}, tok), /선생님만|우리 반 학생만/);
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '칭찬합니다' } }, T)); no(srv.call('praise', {}, a), /쓰지 않는/); assert.equal(ok(srv.call('t.home', {}, T)).praiseNew, undefined);
});

test('칭찬 : 화면 보기는 연습으로만 (명단이 비어도), 진짜 보드에는 남지 않음', () => {
  const { srv, T, S } = world(), v = ok(srv.call('t.viewAs', { sid: 'demo', as: 's' }, T)).viewToken, tr = (act, body) => ok(srv.call('t.try', { sid: 'demo', as: 's', act, body }, T)).state;
  const f = ok(srv.call('praise', {}, v)).friends; assert.ok(f.length > 0);
  ok(srv.call('praiseSend', { to: f[0].k, text: '연습으로 칭찬해요', anon: true }, v));
  let st = tr(''); assert.equal(st.praises.length, 1); assert.equal(st.praises[0].state, '기다림');
  st = tr('praise', { id: st.praises[0].id, ok: true }); assert.equal(st.praises[0].state, '보임'); assert.equal(ok(srv.call('praise', {}, v)).list.length, 1);
  st = tr('praised'); assert.ok(st.log.some((l) => /친구가 나를 칭찬/.test(l.body))); assert.ok(ok(srv.call('praise', {}, v)).list.some((x) => x.me && x.from === ''));
  assert.equal(ok(srv.call('t.praises', {}, T)).list.length, 0); assert.equal(ok(srv.call('praise', {}, S('20301'))).list.length, 0);
  // 명단이 비어 있으면 예시 친구
  for (const s of ok(srv.call('t.students', {}, T)).list) ok(srv.call('t.studentDel', { sid: s.sid, cls: true }, T));
  assert.match(ok(srv.call('praise', {}, v)).friends[0].name, /예시 친구/); assert.equal(ok(srv.call('t.praises', {}, T)).students, 0);
});

test('칭찬 : 아침 알림에 기다리는 칭찬 수, 새 학기에는 보드를 새로 시작하고 지난 학기에서 봄', () => {
  const { srv, T, S, send } = world({ now: Date.parse('2027-07-19T10:00:00+09:00') }), t = sub(srv, T), a = S('20301');
  ok(send(a, '이두리', '올라갈 칭찬이에요', false)); ok(srv.call('t.praiseDo', { ids: [ok(srv.call('t.praises', {}, T)).wait[0].id], act: 'show' }, T)); ok(send(a, '이두리', '아직 기다리는 칭찬이에요', true));
  srv.now = Date.parse('2027-07-20T07:35:00+09:00'); srv.run('tick()'); assert.ok(inbox(srv, t).some((x) => /칭찬 1개 확인/.test(x)), JSON.stringify(inbox(srv, t)));
  const T2 = ok(srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123'), otp: totp(srv.otpSecret, srv.now) })).token, y = ok(srv.call('t.termStart', { label: '2027학년도 1학기 2학년 3반' }, T2)).year;
  const now = ok(srv.call('t.praises', {}, T2)); assert.equal(now.list.length, 0); assert.equal(now.wait.length, 1, '아직 안 본 것은 가져감');
  assert.equal(ok(srv.call('t.praises', { past: y.years[0].k }, T2)).list.length, 1); no(srv.call('t.praiseDo', { ids: ['x'], act: 'show', past: y.years[0].k }, T2), /보기만/);
});

test('칭찬 : 이름 보호를 켠 학년에는 학번으로 고르고, 화면에는 번호로만. 시트에 이름 · 학번이 남지 않음', () => {
  const { srv, T } = readyClass(); withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학'], users: [['u0', '00000', '테스트 학생', sha('x'), '']] });
  ok(srv.call('t.yearStart', { label: '지난해', grade: '3', cls: '1', text: '30101\n30105', tok: true }, T));
  const a = ok(studentLogin(srv, '30101')).token, b = ok(studentLogin(srv, '30105')).token, r = ok(srv.call('praise', {}, a)); assert.equal(r.hak, true); assert.deepEqual(r.friends, []);
  no(srv.call('praiseSend', { hak: '30199', text: '없는 친구예요 정말' }, a), /없는 학번/); no(srv.call('praiseSend', { hak: '30101', text: '나를 칭찬합니다' }, a), /다른 친구/);
  ok(srv.call('praiseSend', { hak: '30105', text: '책을 정리해 줬어요', anon: false }, a)); const w = ok(srv.call('t.praises', {}, T)).wait[0]; assert.match(w.toName, /^@@S-/);
  ok(srv.call('t.praiseDo', { ids: [w.id], act: 'show' }, T)); const s = ok(srv.call('praise', {}, b)).list[0]; assert.equal(s.to, '5번'); assert.equal(s.from, '1번'); assert.equal(s.me, true);
  const book = srv.books.get(srv.props.get('sheet')), tab = JSON.stringify(book.sheets.find((x) => x.name === '칭찬합니다').data); assert.ok(!/3010\d/.test(tab), tab);
});
