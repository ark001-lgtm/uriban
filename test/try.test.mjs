// 시험 : 화면 보기에서 해 보는 연습 (gas/Try.js) — 진짜 기능이 그대로 돌되, 시트 · 속성 · 알림 · 진짜 화면은 하나도 바뀌지 않는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, clientHash, studentLogin, parentCode, fakeSub, withSchool, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false); if (re) assert.match(r.error, re); return r; };
/** 진짜 자료 전부 : 시트의 모든 칸 · 스크립트 속성 · 드라이브 · 바깥으로 보낸 요청 수 */
const all = (srv) => { const o = { files: [...srv.files.keys()].join(), sent: srv.fetched.filter((f) => !/open\.neis\.go\.kr/.test(f.url)).length }; for (const [id, b] of srv.books) for (const s of b.sheets) o[id + '/' + s.name] = JSON.stringify(s.data); for (const [k, v] of srv.props) o['속성 ' + k] = v; return o; };
const same = (srv, a0) => { const a = all(srv), bad = [...new Set([...Object.keys(a0), ...Object.keys(a)])].filter((k) => a[k] !== a0[k]); assert.deepEqual(bad.map((k) => k + ' : ' + String(a0[k]).slice(-200) + ' → ' + String(a[k]).slice(-200)), [], '진짜 자료는 하나도 바뀌지 않는다'); };
/** 진짜 기억 (연습 것 빼고) */
const mem = (srv) => new Map([...srv.cache.entries()].filter(([k]) => !k.startsWith('try')));
/** 앞에 있던 기억은 그대로이고, 새로 생긴 것(처음 읽은 탭)에도 연습한 것이 섞이지 않았다 */
const memSame = (srv, m0) => { const m = mem(srv); for (const [k, v] of m0) assert.equal(m.get(k), v, '기억 ' + k); for (const [k, v] of m) if (!m0.has(k)) { assert.match(k, /^(t:|seats|school-)/); assert.ok(!/연습 (말|답)|demo|선생님 질문/.test(v), k); } };
function ready(opt) {
  const { srv, T } = readyClass(Object.assign({ hideAlerts: true }, opt));
  const kim = ok(studentLogin(srv, '20301')).token, kimP = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  ok(srv.call('subscribe', { sub: fakeSub(), label: '선생님 폰' }, T)); ok(srv.call('subscribe', { sub: fakeSub(), label: '김하나 폰' }, kim)); ok(srv.call('subscribe', { sub: fakeSub(), label: '학부모 폰' }, kimP));
  const view = (sid, as) => { const v = ok(srv.call('t.viewAs', { sid, as }, T)).viewToken; return (a, b) => srv.call(a, b || {}, v); };
  const me = (sid, as) => (act, body) => srv.call('t.try', { sid, as, act: act || '', body: body || {} }, T);
  return { srv, T, kim, kimP, view, me };
}
const warm = (srv, ...ts) => { for (const t of ts) ok(srv.call('home', {}, t)); for (const a of ['notices', 'chat', 'attReqs', 'counsel', 'attendance', 'calendar']) ok(srv.call(a, {}, ts[1])); for (const a of ['t.rooms', 't.attReqs', 't.counsel', 't.notices']) ok(srv.call(a, {}, ts[0])); };

test('대화 연습 : 학생이 보내면 선생님 칸에 오고, 답장하면 그 화면에 보인다. 진짜에는 아무것도 없다', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  warm(srv, T, kim, kimP); const a0 = all(srv), m0 = mem(srv);
  const s = view('demo', 's'), t = me('demo', 's');
  assert.equal(ok(s('chat')).list.length, 0);
  const m = ok(s('chatSend', { text: '선생님 질문이 있어요', rid: 'abcdef123456' })).msg;
  assert.equal(m.text, '선생님 질문이 있어요');
  assert.equal(ok(s('chatSend', { text: '선생님 질문이 있어요', rid: 'abcdef123456' })).msg.id, m.id, '같은 번호로 두 번 와도 한 번');
  let st = ok(t()).state;
  assert.equal(st.chat.name, '예시 학생'); assert.deepEqual(st.chat.list.map((x) => [x.t, x.text]), [[false, '선생님 질문이 있어요']]);
  assert.deepEqual(st.log.map((x) => [x.r, x.body]), [['t', '새 대화가 왔습니다 (앱에서 확인)']], '선생님께 갈 알림 (내용 숨김 설정 그대로)');
  assert.ok(ok(s('chat')).read, '선생님이 열어 보았으니 읽음');
  st = ok(t('say', { text: '네, 말해 보세요' })).state;
  assert.equal(st.chat.list.length, 2); assert.deepEqual([st.log[0].r, st.log[0].who, st.log[0].body], ['s', '예시 학생', '선생님 : 네, 말해 보세요']);
  assert.equal(ok(s('me')).me.chatNew, 1, '새 대화 표시'); assert.equal(ok(s('many', { calls: [['chat']] })).results[0].list.length, 2);
  assert.equal(st.chat.read, '', '학생은 아직 안 읽음'); ok(s('chat')); assert.ok(ok(t()).state.chat.read, '열면 읽음'); assert.equal(ok(s('me')).me.chatNew, 0);
  // 학부모 방은 따로
  const p = view('demo', 'p'); assert.equal(ok(p('chat')).list.length, 0); ok(p('chatSend', { text: '학부모입니다' })); assert.equal(ok(me('demo', 'p')()).state.chat.list.length, 1); assert.equal(ok(t()).state.chat.list.length, 2);
  same(srv, a0); memSame(srv, m0);
  assert.equal(ok(srv.call('t.rooms', {}, T)).rooms.length, 0); assert.equal(ok(srv.call('chat', {}, kim)).list.length, 0);
  // 지우기
  st = ok(t('clear')).state; assert.equal(st.any, false); assert.equal(st.chat.list.length, 0); assert.equal(ok(s('chat')).list.length, 0);
  assert.deepEqual(srv.errors, []);
});

test('출결 연습 : 알리기 → 선생님 확인 · 돌려보내기 · 취소, 학생이 알린 것을 학부모가 확인', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  warm(srv, T, kim, kimP); const a0 = all(srv);
  const s = view('demo', 's'), p = view('demo', 'p'), t = me('demo', 's'), today = ok(s('attReqs')).today;
  const r = ok(s('attReqSend', { date: today, type: '지각', why: '아파서', text: '병원 들렀다 갈게요' }));
  assert.match(r.msg.text, /\[출결 알림\]/); assert.equal(ok(s('attendance')).list.length, 1); assert.equal(ok(s('attendance')).list[0].wait, true); assert.equal(ok(s('home')).attWait, 1);
  no(s('attReqSend', { date: today, type: '지각', why: '아파서' }), /이미 같은 알림/);
  assert.equal(ok(p('attReqSend', { date: today, type: '지각', why: '아파서' })).both, true, '학부모가 또 알리면 확인으로');
  let st = ok(t()).state; const card = st.chat.list.find((m) => m.att); assert.equal(card.att.state, '신청'); assert.ok(st.log.some((x) => x.r === 't'));
  st = ok(t('att', { id: card.att.id, ok: true, how: '전화' })).state; assert.equal(st.chat.list.find((m) => m.att).att.state, '확인'); assert.match(st.log[0].body, /선생님이 확인했습니다/); assert.equal(st.log[0].r, 's');
  assert.equal(ok(s('attReqs')).list[0].state, '확인'); assert.equal(ok(s('attendance')).list[0].wait, undefined);
  no(s('attReqCancel', { id: r.req.id }), /이미 확인한 것/);
  const r2 = ok(s('attReqSend', { date: today, type: '조퇴', why: '기타' })); ok(s('attReqCancel', { id: r2.req.id })); assert.equal(ok(s('attendance')).list.length, 1, '취소하면 표에서 빠짐');
  const r3 = ok(s('attReqSend', { date: today, type: '결석', why: '기타' })); ok(t('att', { id: r3.req.id, ok: false })); assert.equal(ok(s('attendance')).list.length, 1, '돌려보내면 빠짐');
  same(srv, a0); assert.equal(ok(srv.call('t.attReqs', {}, T)).list.length, 0); assert.equal(ok(srv.call('t.home', {}, T)).attNew, 0);
  assert.deepEqual(srv.errors, []);
});

test('상담 연습 : 진짜로 연 시간을 연습으로 예약해도 진짜 학생은 그대로 예약할 수 있다', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  ok(srv.call('t.counselOpen', { date: '2027-03-05', time: '15:00', len: 20, count: 1, place: '상담실' }, T)); warm(srv, T, kim, kimP); const a0 = all(srv);
  const s = view('demo', 's'), p = view('demo', 'p'), t = me('demo', 's');
  const slot = ok(s('counsel')).list[0]; ok(s('counselBook', { id: slot.id, topic: '진로' }));
  assert.equal(ok(p('counsel')).list[0].taken, true, '학부모 화면에는 예약됨'); no(p('counselBook', { id: slot.id }), /방금 다른 사람/);
  ok(p('counselWait', { on: true })); let st = ok(t()).state; assert.deepEqual([st.book[0].topic, st.book[0].by, st.waits.join()], ['진로', '학생', '학부모']); assert.ok(st.log.some((x) => x.r === 't' && /상담/.test(x.body)));
  // 연습 시간 열기 → 기다리던 학부모에게 갈 알림 → 바꾸기 → 취소
  st = ok(t('slots')).state; assert.equal(st.free, 3); assert.ok(st.log.some((x) => x.r === 'p' && /새 상담 시간/.test(x.body)));
  const free = ok(s('counsel')).list.filter((c) => !c.mine && !c.taken); assert.equal(free.length, 3); assert.equal(new Date(free[0].date).getUTCDay() % 6 !== 0, true, '평일');
  ok(s('counselBook', { id: free[1].id, topic: '진로', move: slot.id })); assert.equal(ok(s('home')).counsel.id, free[1].id); assert.equal(ok(p('counsel')).list.filter((c) => c.taken).length, 1, '예전 시간은 풀림');
  ok(s('counselCancel', { id: free[1].id })); assert.equal(ok(s('home')).counsel, null);
  same(srv, a0);
  assert.equal(ok(srv.call('counsel', {}, kim)).list.length, 1, '진짜 학생에게 연습 시간은 보이지 않음'); ok(srv.call('counselBook', { id: slot.id, topic: '진짜' }, kim)); assert.equal(ok(srv.call('t.counsel', {}, T)).list[0].topic, '진짜');
  assert.deepEqual(srv.errors, []);
});

test('공지 답 · 학급 달력 · 비밀번호 연습', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  const n = ok(srv.call('t.noticeSave', { notice: { kind: '공지', title: '진짜 공지', target: '전체', body: '내용', ack: '확인' } }, T)).notice; warm(srv, T, kim, kimP); const a0 = all(srv);
  const s = view('demo', 's'), t = me('demo', 's');
  assert.equal(ok(s('home')).unread, 1); ok(s('notice', { id: n.id })); assert.equal(ok(s('home')).unread, 0, '열면 읽음 (연습)'); ok(s('answer', { id: n.id, answer: '확인' }));
  let st = ok(t('notice')).state; assert.deepEqual(st.answers.map((a) => [a.title, a.answer]), [['진짜 공지', '확인']]); assert.deepEqual(st.log.map((x) => x.r).sort(), ['p', 's'], '학생 · 학부모에게 갈 알림');
  const list = ok(s('notices')).list; assert.equal(list.length, 2); const pr = list.find((x) => /연습/.test(x.title)); assert.equal(pr.ack, '동의'); ok(s('answer', { id: pr.id, answer: '동의 안 함' })); assert.equal(ok(s('notice', { id: pr.id })).notice.answer, '동의 안 함');
  // 학급 달력 : 예시 학생은 지정인
  assert.equal(ok(s('me')).me.calEdit, true); const e = ok(s('calSave', { row: { date: '2027-03-04', title: '체육복 챙기기' } })).row; assert.ok(ok(s('calendar', { from: '2027-03-01', to: '2027-03-31' })).events.some((x) => x.title === '체육복 챙기기' && x.mine));
  ok(s('calSave', { row: { id: e.id, date: '2027-03-05', title: '체육복 꼭' } })); st = ok(t()).state; assert.deepEqual(st.cal.map((x) => [x.date, x.title]), [['2027-03-05', '체육복 꼭']]); ok(s('calDel', { id: e.id })); assert.equal(ok(t()).state.cal.length, 0);
  // 비밀번호 : 처음(1234)에서 바꾸기 → 그다음에는 방금 정한 것을 물어본다
  assert.equal(ok(s('me')).me.tryPw, false); const r = ok(s('password', { h: clientHash('demo', 'aaaa1111') })); assert.equal(r.token, undefined, '로그인 표를 만들지 않는다'); assert.equal(ok(s('me')).me.tryPw, true);
  no(s('password', { old: clientHash('demo', 'bbbb'), h: clientHash('demo', 'cccc1111') }), /지금 비밀번호가 맞지/); ok(s('password', { old: clientHash('demo', 'aaaa1111'), h: clientHash('demo', 'cccc1111') }));
  no(view('demo', 'p')('password', { h: clientHash('demo', 'aaaa1111') }), /학생만/);
  same(srv, a0); assert.equal(ok(srv.call('notices', {}, kim)).list.length, 1, '진짜 학생에게 연습 공지는 없음'); assert.ok(!ok(srv.call('t.noticeStatus', { id: n.id }, T)).people.some((x) => x.s));
  no(srv.call('login', { sid: 'demo', h: clientHash('demo', 'cccc1111') })); no(srv.call('login', { sid: 'demo', first: '1234' })); assert.deepEqual(srv.errors, []);
});

test('명단의 학생으로 연습해도 그 학생에게는 아무것도 가지 않는다', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  ok(srv.call('chatSend', { text: '진짜 말' }, kim)); ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '진짜 답' }, T)); warm(srv, T, kim, kimP); const a0 = all(srv), m0 = mem(srv);
  const s = view('20301', 's'), t = me('20301', 's');
  assert.equal(ok(s('chat')).list.length, 2, '진짜 대화 위에'); ok(s('chatSend', { text: '연습 말' })); ok(t('say', { text: '연습 답' })); ok(t('notice')); ok(t('slots')); ok(s('counselBook', { id: ok(s('counsel')).list[0].id }));
  ok(s('password', { h: clientHash('20301', 'zzzz1111') })); ok(s('attReqSend', { date: '2027-03-02', type: '결석', why: '아파서' })); no(s('calSave', { row: { date: '2027-03-04', title: 'x' } }), /선생님이 고른/);
  assert.deepEqual(ok(s('chat')).list.map((m) => m.text).slice(0, 4), ['진짜 말', '진짜 답', '연습 말', '연습 답']);
  same(srv, a0); memSame(srv, m0); assert.deepEqual(ok(srv.call('chat', {}, kim)).list.map((m) => m.text), ['진짜 말', '진짜 답']); assert.equal(ok(srv.call('attendance', {}, kim)).list.length, 0); assert.equal(ok(srv.call('counsel', {}, kim)).list.length, 0);
  ok(srv.call('login', { sid: '20301', h: clientHash('20301', '1234'), first: '1234' }));
  // 연습하는 동안 진짜 말이 더 와도 연습에 같이 보인다
  ok(srv.call('chatSend', { text: '진짜 새 말' }, kim)); assert.ok(ok(t()).state.chat.list.some((m) => m.text === '진짜 새 말'));
  assert.deepEqual(srv.errors, []);
});

test('수업만 듣는 학생의 화면 : 예시 학생으로만, 대화 · 과목 공지', () => {
  const { srv, T, view, me } = ready(); withSchool(srv, { key: 'abc123teacherhash', pepper: '' }); ok(srv.call('t.home', {}, T)); ok(srv.call('t.accounts', {}, T)); const a0 = all(srv);
  const k = view('demo', 'k'), t = me('demo', 'k'), m = ok(k('me')).me; assert.equal(m.role, 'k'); assert.equal(m.first, false); assert.equal(m.contact, true); assert.ok(m.subjects.length);
  ok(k('chatSend', { text: '수업 질문' })); let st = ok(t()).state; assert.equal(st.chat.list[0].text, '수업 질문'); ok(t('say', { text: '답' })); assert.equal(ok(k('chat')).list.length, 2);
  ok(t('notice')); const n = ok(k('notices')).list.find((x) => /준비물/.test(x.title)); assert.ok(n); ok(k('answer', { id: n.id, answer: '확인' }));
  ok(k('password', { sh: sha('k-pass-999') })); no(k('home'), /우리 반 학생만/); no(k('attReqSend', { date: '2027-03-02', type: '결석', why: '기타' }), /우리 반 학생만/);
  no(srv.call('t.viewAs', { sid: '10101', as: 'k' }, T), /학생을 골라/);
  same(srv, a0); assert.deepEqual(srv.errors, []);
});

test('연습은 선생님만 · 2시간 · 6시간 · 새 학년이면 비운다', () => {
  const { srv, T, kim, kimP, view, me } = ready();
  for (const x of [kim, kimP]) no(srv.call('t.try', { sid: 'demo' }, x), /선생님만/); no(srv.call('t.try', { sid: '99999' }, T), /학생을 골라/); no(srv.call('t.try', { sid: 'demo', act: 'nope' }, T), /알 수 없는 연습/);
  const s = view('demo', 's'); ok(s('chatSend', { text: 'a' })); assert.equal(ok(me('demo', 's')()).state.chat.list.length, 1);
  no(srv.call('t.chat', { sid: 'demo', who: 's' }, T), /명단에 없는/); no(srv.call('t.chatSend', { sid: 'demo', who: 's', text: 'x' }, T), /명단에 없는/);
  for (const k of [...srv.cache.keys()].filter((x) => x.startsWith('trybox'))) srv.cache.delete(k); assert.equal(ok(s('chat')).list.length, 0, '기억이 비면 연습도 빈다');
  { const y = ready(), ys = y.view('demo', 's'); ok(ys('chatSend', { text: '지난 학년 연습' })); ok(y.srv.call('t.yearStart', { label: '', grade: 3, cls: 1, text: '1\t김하나\t20301' }, y.T)); assert.equal(ok(y.view('demo', 's')('chat')).list.length, 0, '새 학년이면 비운다'); }
  ok(s('chatSend', { text: 'b' })); srv.advance(2 * 3600e3 + 1000); no(s('chat'), /미리 보기 시간이 끝났습니다/);
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '화면 보기' } }, T)); no(srv.call('t.try', { sid: 'demo' }, T), /숨겨/);
  assert.deepEqual(srv.errors, []);
});

test('두 창에서 동시에 : 차례를 기다리는 사이에 온 말이 없어지지 않는다', () => {
  const { srv, view, me } = ready(), s = view('demo', 's'), t = me('demo', 's');
  let once = true; srv.hooks.onLock = () => { if (once) { once = false; ok(t('say', { text: '먼저 온 답' })); } };
  ok(s('chatSend', { text: '내 말' })); srv.hooks.onLock = null;
  assert.deepEqual(ok(s('chat')).list.map((m) => m.text).sort(), ['내 말', '먼저 온 답']); assert.deepEqual(srv.errors, []);
});
