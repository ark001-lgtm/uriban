// 시험 : 이름 보호 (Token.js) — 켠 학년에는 서버 · 시트 · 기억 · 기록 어디에도 이름 · 학번 · 전화가 없고, 학생은 지금처럼 학번과 비밀번호로 쓴다 (12-28)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const HAKS = ['20301', '20302', '30105'], NAMES = ['새하나', '새두리', '새세나', '수업이', '한과학'];
const START = { label: '2026학년도 2학년 3반', grade: '3', cls: '1', text: HAKS.join('\n'), tok: true };
const TOK = /^S-[A-HJKMNP-Z2-9]{7}$/;
function begin(more = {}) {
  const { srv, T } = readyClass({ hideAlerts: true });
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학', '통합과학'], users: [['u1', '20301', '새하나', sha('a1-pass'), '물리학'], ['u2', '10215', '수업이', sha('k-pass-123'), '통합과학'],
    ['u3', '10102', '한과학', sha('1234'), '통합과학'], ['u0', '00000', '테스트 학생', sha('x'), '']] });
  const r = ok(srv.call('t.yearStart', { ...START, ...more }, T));
  const toks = ok(srv.call('t.tokens', { sids: [...HAKS, '10215', '10102'] }, T)).toks;
  return { srv, T, r, toks };
}
/** 이 앱의 지금 시트 · 스크립트 속성 · 기억(캐시) · 실행 기록에 남은 글 전부 (지난 학년 시트와 교과 앱 계정 시트는 뺀다) */
function left(srv) {
  const book = srv.books.get(srv.props.get('sheet'));
  return [['시트', JSON.stringify(book.sheets.map((s) => [s.name, s.data]))], ['속성', JSON.stringify([...srv.props])], ['기억', JSON.stringify([...srv.cache])], ['기록', srv.logs.join('\n')]];
}
function clean(srv, words) {
  for (const [where, all] of left(srv)) for (const w of words) assert.ok(!all.includes(w), where + '에 "' + w + '" 이(가) 남아 있음 : …' + all.slice(Math.max(0, all.indexOf(w) - 60), all.indexOf(w) + 40));
}

test('이름 보호 : 켜면 시트에는 토큰만 있고, 같은 학번은 늘 같은 토큰, 해가 다르면 다른 토큰', () => {
  const { srv, T, r, toks } = begin();
  assert.equal(r.year.tok, '2027'); assert.equal(ok(srv.call('me', {}, T)).me.tok, '2027');
  for (const h of HAKS) assert.match(toks[h], TOK);
  assert.equal(new Set(Object.values(toks)).size, 5);
  const st = ok(srv.call('t.students', {}, T)).list;
  assert.deepEqual(st.map((s) => s.sid).sort(), HAKS.map((h) => toks[h]).sort());
  assert.ok(st.every((s) => s.name === '@' + s.sid && !s.no), '이름 칸은 @토큰, 번호는 비움');
  assert.deepEqual(ok(srv.call('t.tokens', { sids: HAKS }, T)).toks, Object.fromEntries(HAKS.map((h) => [h, toks[h]])));
  assert.notEqual(srv.run(`tok_('20301', '2028')`), toks['20301']);
  // 새 반에 새로 온 학생 : 학번만 받는다. 이름이 섞여 오면 아무것도 하지 않고 멈춘다
  no(srv.call('t.studentsPaste', { text: '4\t새네모\t30107' }, T), /이름을 서버로 보내지 않/); no(srv.call('t.yearStart', { ...START, text: '1\t새하나\t20301' }, T), /이름을 서버로 보내지 않/);
  const add = ok(srv.call('t.studentsPaste', { text: '20301\n30107' }, T)); assert.deepEqual([add.added, add.updated], [1, 1]);
  assert.equal(ok(srv.call('t.students', {}, T)).list.length, 4);
  no(srv.call('t.tokens', { sids: HAKS }, ok(studentLogin(srv, '20302')).token), /선생님만/);
  assert.deepEqual(srv.errors, []);
});

test('이름 보호 : 학생은 지금처럼 학번 + 비밀번호로 들어와 모두 쓴다. 다 쓴 뒤에도 서버에 이름 · 학번 · 전화가 없다', () => {
  const { srv, T, toks } = begin(); const day = srv.run('today_()'), later = srv.run(`addDays_(today_(), 2)`);
  // 학생 : 처음 1234 → 새 비밀번호 → 예전 것은 안 됨
  let r = ok(studentLogin(srv, '20301')); assert.equal(r.me.first, true); assert.equal(r.me.sid, toks['20301']); assert.equal(r.me.name, '@' + toks['20301']);
  const s1 = ok(srv.call('password', { h: clientHash('20301', 'new-pass-1') }, r.token)).token;
  no(studentLogin(srv, '20301'), /맞지 않/); r = ok(studentLogin(srv, '20301', 'new-pass-1')); assert.equal(r.me.first, false);
  no(srv.call('login', { sid: '20399', h: 'x', sh: sha('1234') }), /맞지 않/); no(srv.call('login', { sid: toks['20302'], h: 'x' }), /맞지 않/);
  const s2 = ok(studentLogin(srv, '20302')).token, p1 = ok(srv.call('parent', { code: parentCode(srv, toks['20301']) })).token;
  const k = ok(srv.call('login', { sid: '10215', h: 'x', sh: sha('k-pass-123') })); assert.equal(k.me.sid, toks['10215']); assert.equal(k.me.name, '@' + toks['10215']);
  for (const t of [s1, s2, p1, k.token, T]) ok(srv.call('subscribe', { sub: fakeSub() }, t));
  // 대화 · 출결 · 상담 · 공지 · 제출함 · 학급 달력
  ok(srv.call('chatSend', { text: '안녕하세요' }, s1)); ok(srv.call('chatSend', { text: '학부모입니다' }, p1)); ok(srv.call('chatSend', { text: '수업 질문' }, k.token)); srv.advance(1000);
  ok(srv.call('t.chatSend', { sid: toks['20301'], who: 's', text: '답' }, T)); ok(srv.call('t.chatSend', { sid: toks['10215'], who: 's', text: '답2' }, T));
  assert.deepEqual(ok(srv.call('chat', {}, k.token)).list.map((m) => m.text), ['수업 질문', '답2']);
  const q = ok(srv.call('attReqSend', { date: day, type: '결석', why: '질병', text: '병원' }, s1)); ok(srv.call('t.attReqs', {}, T));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: day, sid: toks['20302'], type: '지각' } }, T));
  ok(srv.call('t.counselOpen', { date: later, time: '15:30', len: 30, count: 2, place: '교무실' }, T));
  const slots = JSON.parse(srv.run(`JSON.stringify(rows_('counsel'))`)); ok(srv.call('counselBook', { id: slots[0].id, topic: '진로' }, s2)); assert.equal(ok(srv.call('t.counsel', {}, T)).list.find((c) => c.sid).name, '@' + toks['20302']);
  const n = ok(srv.call('t.noticeSave', { notice: { title: '골라서', body: 'x', ack: '확인', pick: { who: 'sp', sids: [toks['20301'], toks['10215']] } } }, T));
  const list = ok(srv.call('notices', {}, s1)).list; assert.ok(list.some((x) => x.title === '골라서')); assert.ok(!ok(srv.call('notices', {}, s2)).list.some((x) => x.title === '골라서'));
  ok(srv.call('answer', { id: list.find((x) => x.title === '골라서').id, answer: '확인' }, s1));
  ok(srv.call('t.collectSave', { row: { title: '가정통신문 회신', due: later } }, T));
  const c = ok(srv.call('t.collects', {}, T)).list[0]; const m = ok(srv.call('t.collectMark', { id: c.id, marks: { [toks['20301']]: 'O' } }, T)); assert.ok(m.row.done[toks['20301']], '제출 표시');
  ok(srv.call('t.calEditor', { sid: toks['20302'], on: true }, T)); ok(srv.call('calSave', { row: { date: later, title: '반 행사' } }, s2));
  ok(srv.call('t.crecSave', { row: { sid: toks['10215'], date: day, text: '상담 내용' } }, T)); ok(srv.call('t.one', { sid: toks['20301'] }, T)); ok(srv.call('t.one', { sid: toks['10215'] }, T));
  ok(srv.call('t.send', { to: 'pick', who: 'sp', sids: [toks['20301'], toks['20302']], body: '알림' }, T)); ok(srv.call('t.devices', {}, T)); ok(srv.call('t.rooms', {}, T)); ok(srv.call('t.home', {}, T));
  const v = ok(srv.call('t.viewAs', { sid: toks['20301'], as: 's' }, T)); assert.equal(ok(srv.call('home', {}, v.viewToken)).ok, true); ok(srv.call('t.resetPw', { sid: toks['20302'] }, T));
  // 전화는 받지 않는다
  no(srv.call('t.telSave', { list: [{ sid: toks['20301'], tels: [{ who: '어머니', tel: '010-1111-2222' }] }] }, T), /전화번호를 서버로 보내지 않/); assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, {});
  srv.run('tick()');
  clean(srv, [...NAMES, ...HAKS, '10215', '10102', '010-1111-2222']); assert.deepEqual(srv.errors, []);
  assert.ok(q.ok);
});

test('이름 보호 : 교과 앱 계정은 학번으로 찾아 고치고, 교과 앱 링크도 학번으로 (교과 앱은 아직 그대로)', () => {
  const { srv, T, toks } = begin(); const users = () => srv.school.users.data.slice(1).map((r) => r.map(String));
  const row = (h) => users().find((r) => r[1] === h);
  const a = ok(srv.call('t.accounts', {}, T)); assert.deepEqual(a.list.map((x) => [x.sid, x.hak, x.name, x.cls]), [[toks['20301'], '20301', '새하나', '·'], [toks['10215'], '10215', '수업이', ''], [toks['10102'], '10102', '한과학', '']]);
  const s = ok(srv.call('login', { sid: '20301', h: clientHash('20301', '1234'), first: '1234' })); assert.ok(s.me.subjects.length, '교과 앱 단추');
  assert.match(ok(srv.call('subject', { app: 'essay' }, s.token)).url, /#sso=sso1\.essay\.20301\./);
  const k0 = ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('1234') })); assert.equal(k0.me.first, true); const k1 = ok(srv.call('password', { sh: sha('kk-pass-77') }, k0.token)).token;
  assert.match(row('10102')[3], /^h1\$/); ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('kk-pass-77') })); assert.match(ok(srv.call('subject', { app: 'academic' }, k1)).url, /\.10102\./);
  // 고치기 · 새 계정 · 1234 · 전출 · 지우기
  ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: '10215', subjects: ['물리학'] }, { sid: '20302', name: '새두리', subjects: ['물리학'] }] }, T)); assert.equal(row('10215')[4], '물리학'); assert.equal(row('20302')[2], '새두리');
  ok(srv.call('t.studentSave', { sid: toks['20301'], hak: '20301', name: '새하늘', subjects: ['통합과학'] }, T)); assert.deepEqual([row('20301')[2], row('20301')[4]], ['새하늘', '통합과학']);
  ok(srv.call('t.studentSave', { sid: toks['30105'] }, T)); no(srv.call('t.studentSave', { sid: toks['10215'] }, T), /이름을 적어/); ok(srv.call('t.studentSave', { sid: toks['10215'], name: '수업희' }, T)); assert.equal(row('10215')[2], '수업희');
  ok(srv.call('t.accountReset', { sid: toks['10102'] }, T)); assert.equal(row('10102')[3], sha('1234'));
  ok(srv.call('t.studentState', { sid: toks['20301'], state: '전출' }, T)); assert.equal(row('20301')[5], '전출'); no(srv.call('login', { sid: '20301', h: 'x', sh: sha('a1-pass') }), /맞지 않/);
  ok(srv.call('t.studentState', { sid: toks['20301'], state: '' }, T)); ok(srv.call('t.studentDel', { sid: toks['20301'], cls: true, acc: true }, T)); assert.equal(row('20301'), undefined);
  assert.equal(ok(srv.call('t.accountsDel', { sids: [toks['10215'], '10102'] }, T)).deleted, 2); assert.deepEqual(users().map((r) => r[1]), ['00000', '20302']);
  clean(srv, [...NAMES, '새하늘', '수업희', ...HAKS, '10215', '10102']); assert.deepEqual(srv.errors, []);
});

test('이름 보호 : 켜지 않으면 지금과 같고, 되돌리면 그 학년의 방식으로 돌아간다. 새 학기에는 이어진다', () => {
  const { srv, T } = readyClass({ hideAlerts: true });
  assert.equal(ok(srv.call('t.year', {}, T)).tokAble, false, '비밀 열쇠가 없으면 켤 수 없음'); no(srv.call('t.yearStart', START, T), /비밀 열쇠/); no(srv.call('t.tokens', { sids: ['20301'] }, T), /켠 학년이 아닙/);
  withSchool(srv); assert.equal(ok(srv.call('t.year', {}, T)).tokAble, true);
  const y0 = ok(srv.call('t.yearStart', { ...START, tok: true }, T)); const t1 = ok(srv.call('t.tokens', { sids: ['20301'] }, T)).toks['20301'];
  ok(srv.call('t.termStart', { label: '1학기' }, T)); assert.equal(ok(srv.call('me', {}, T)).me.tok, '2027'); assert.equal(ok(srv.call('t.tokens', { sids: ['20301'] }, T)).toks['20301'], t1, '학기가 바뀌어도 같은 토큰'); ok(studentLogin(srv, '20301'));
  // 같은 해에 한 번 더 시작하면 토큰이 겹치지 않게 다른 학년도 표시로
  ok(srv.call('t.yearStart', { ...START, label: '다시', tok: undefined }, T)); assert.equal(ok(srv.call('me', {}, T)).me.tok, '2027-2', '안 고르면 지금 방식을 잇는다'); assert.notEqual(ok(srv.call('t.tokens', { sids: ['20301'] }, T)).toks['20301'], t1);
  // 끄고 시작 · 처음 학년으로 되돌리기
  ok(srv.call('t.yearStart', { ...START, label: '끔', tok: false, text: '1\t김하나\t20301' }, T)); assert.equal(ok(srv.call('me', {}, T)).me.tok, ''); assert.equal(ok(srv.call('t.students', {}, T)).list[0].name, '김하나'); ok(studentLogin(srv, '20301')); assert.throws(() => clean(srv, ['김하나']), /남아 있음/, '뒤지는 시험이 이름을 제대로 찾아내는지');
  ok(srv.call('t.yearBack', { id: y0.year.years[0].id }, T)); assert.equal(ok(srv.call('me', {}, T)).me.tok, ''); assert.deepEqual(ok(srv.call('t.students', {}, T)).list.map((s) => s.name), ['김하나', '이두리', '박세나', '최네모']); ok(studentLogin(srv, '20303'));
  assert.deepEqual(srv.errors, []);
});

test('이름 보호 : 우리 반 명단이 비어 있어도 켤 수 있고, 명단은 나중에 넣어도 이름이 서버에 가지 않는다 (12-28)', () => {
  const { srv, T, r } = begin({ text: '' });
  assert.equal(r.year.tok, '2027'); assert.equal(ok(srv.call('t.students', {}, T)).list.length, 0);
  ok(srv.call('t.studentsPaste', { text: HAKS.join('\n') }, T));
  const list = ok(srv.call('t.students', {}, T)).list; assert.equal(list.length, 3); list.forEach((s) => assert.match(s.sid, TOK));
  const s = ok(srv.call('login', { sid: '20301', h: clientHash('20301', '1234'), first: '1234' })); assert.ok(s.token);
  clean(srv, [...NAMES, ...HAKS]); assert.deepEqual(srv.errors, []);
});
