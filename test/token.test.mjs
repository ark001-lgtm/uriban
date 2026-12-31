// 시험 : 이름 보호 (Token.js) — 켠 학년에는 서버 · 시트 · 기억 · 기록 어디에도 이름 · 학번 · 전화가 없고, 학생은 지금처럼 학번과 비밀번호로 쓴다 (12-28)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha, totp } from './fake-gas.mjs';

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
  // 지난 학년 계정은 하나도 쓸 수 없다 → 새 학년의 계정은 학번과 과목만 보내 새로 (이름은 선생님 기기에만)
  assert.deepEqual(ok(srv.call('t.accounts', {}, T)).list, []);
  if (more.accounts !== false) ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: '20301', subjects: ['물리학'] }, { sid: '10102', subjects: ['통합과학'] }, { sid: '10215', subjects: ['통합과학'] }] }, T));
  return { srv, T, r, toks };
}
/** 날이 바뀌면 선생님은 다시 로그인한다 */
const readyLogin = (srv) => ok(srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123'), otp: totp(srv.otpSecret, srv.now) })).token;
/** 교과 계정 시트의 줄들 { 칸 이름 : 값 } */
const accts = (srv) => { const [h, ...v] = srv.school.users.data; return v.map((r) => Object.fromEntries(h.map((k, i) => [String(k), String(r[i] ?? '')]))); };
/** 이 앱의 지금 시트 · 스크립트 속성 · 기억(캐시) · 실행 기록에 남은 글 전부 (지난 학년 시트와, 7일 뒤 지울 지난 학년 교과 계정은 뺀다) */
function left(srv) {
  const book = srv.books.get(srv.props.get('sheet')), now = accts(srv).filter((r) => r['학년도'] === srv.run('tokSalt_()'));
  return [['이번 학년 교과 계정', JSON.stringify(now)], ['교과 설정', JSON.stringify(srv.school.auth.data)], ['시트', JSON.stringify(book.sheets.map((s) => [s.name, s.data]))], ['속성', JSON.stringify([...srv.props])], ['기억', JSON.stringify([...srv.cache])], ['기록', srv.logs.join('\n')]];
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
  no(srv.call('login', { sid: '10215', h: 'x', sh: sha('k-pass-123') }), /맞지 않/);   // 지난 학년의 비밀번호로는 들어올 수 없다
  const k = ok(srv.call('login', { sid: '10215', h: 'x', sh: sha('1234') })); assert.equal(k.me.first, true); k.token = ok(srv.call('password', { sh: sha('k-new-99') }, k.token)).token; assert.equal(k.me.sid, toks['10215']); assert.equal(k.me.name, '@' + toks['10215']);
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

test('이름 보호 : 교과 앱 계정도 토큰으로 (학번 · 반만 받고 이름은 받지 않는다), 링크도 토큰으로', () => {
  const { srv, T, toks } = begin(); const row = (h) => accts(srv).find((r) => r['학번'] === toks[h]);
  assert.deepEqual(ok(srv.call('t.accounts', {}, T)).list.map((x) => [x.sid, x.name, x.ban, x.cls, x.fresh]), [[toks['20301'], '@' + toks['20301'], '3학년 1반', '·', true], [toks['10102'], '@' + toks['10102'], '1학년 1반', '', true], [toks['10215'], '@' + toks['10215'], '1학년 2반', '', true]]);
  assert.deepEqual([row('10215')['이름'], row('10215')['학년도'], row('10215')['반'], row('10215')['비밀번호']], ['@' + toks['10215'], '2027', '1학년 2반', sha('1234')]);
  assert.equal(JSON.parse(srv.school.auth.data.find((r) => r[0] === 'edu_tok')[1]), '2027', '세 앱에 알림');
  no(srv.call('t.accountsSave', { how: 'add', list: [{ sid: '10301', name: '새학생', subjects: [] }] }, T), /이름을 서버로 보내지 않/);
  const s = ok(srv.call('login', { sid: '20301', h: clientHash('20301', '1234'), first: '1234' })); assert.ok(s.me.subjects.length, '교과 앱 단추');
  assert.match(ok(srv.call('subject', { app: 'essay' }, s.token)).url, new RegExp('#sso=sso1\\.assess\\.' + toks['20301'] + '\\.'));
  const k0 = ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('1234') })); assert.equal(k0.me.first, true); const k1 = ok(srv.call('password', { sh: sha('kk-pass-77') }, k0.token)).token;
  assert.match(row('10102')['비밀번호'], /^h1\$/); ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('kk-pass-77') })); assert.ok(ok(srv.call('subject', { app: 'academic' }, k1)).url.includes('.' + toks['10102'] + '.'));
  // 고치기(학번으로도 토큰으로도) · 새 계정 · 1234 · 전출 · 지우기
  ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: toks['10215'], subjects: ['물리학'] }, { sid: '20302', subjects: ['물리학'] }] }, T)); assert.equal(row('10215')['수강과목'], '물리학'); assert.deepEqual([row('20302')['이름'], row('20302')['반']], ['@' + toks['20302'], '3학년 1반']);
  const lost = ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: 'S-ABCDEFG', subjects: [] }] }, T)); assert.deepEqual([lost.added, lost.skipped.length], [0, 1], '모르는 토큰으로는 계정을 만들지 않는다');
  ok(srv.call('t.studentSave', { sid: toks['20301'], subjects: ['통합과학'] }, T)); assert.deepEqual([row('20301')['이름'], row('20301')['수강과목']], ['@' + toks['20301'], '통합과학']);
  ok(srv.call('t.studentSave', { sid: toks['10215'], name: '수업희' }, T)); assert.equal(row('10215')['이름'], '@' + toks['10215'], '이름이 와도 적지 않는다');
  ok(srv.call('t.accountReset', { sid: toks['10102'] }, T)); assert.equal(row('10102')['비밀번호'], sha('1234'));
  ok(srv.call('t.studentState', { sid: toks['20301'], state: '전출' }, T)); assert.equal(row('20301')['학적'], '전출'); no(srv.call('login', { sid: '20301', h: 'x', sh: sha('1234') }), /맞지 않/);
  ok(srv.call('t.studentState', { sid: toks['20301'], state: '' }, T)); ok(srv.call('t.studentDel', { sid: toks['20301'], cls: true, acc: true }, T)); assert.equal(row('20301'), undefined);
  assert.equal(ok(srv.call('t.accountsDel', { sids: [toks['10215'], '10102'] }, T)).deleted, 2); assert.deepEqual(accts(srv).filter((r) => r['학년도']).map((r) => r['학번']), [toks['20302']]);
  clean(srv, [...NAMES, '새하늘', '수업희', '새학생', ...HAKS, '10215', '10102']); assert.deepEqual(srv.errors, []);
});

/** 그날 새벽 4시 30분 (한국 시간. 시험하는 컴퓨터의 시간대와 상관없이) */
const kst430 = (t) => Math.floor((t + 9 * 36e5) / 864e5) * 864e5 - 9 * 36e5 + 4.5 * 36e5;

test('이름 보호 : 지난 학년의 교과 계정은 7일 동안 두었다가 지운다. 그 안에 되돌리면 그대로 살아난다', () => {
  const o = begin(), { srv } = o; const relog = () => (o.T = readyLogin(srv));
  const old = () => accts(srv).filter((r) => !r['학년도'] && r['학번'] !== '00000').length, cut = ok(srv.call('t.year', {}, o.T)).acctCut;
  assert.equal(old(), 3); assert.equal(cut, srv.run('addDays_(today_(), 7)'));
  const night = (n) => { srv.advance(n * 864e5); srv.now = kst430(srv.now); srv.run('tick()'); };
  night(3); assert.equal(old(), 3, '사흘 뒤에는 그대로');
  // 되돌리기 : 예전 계정으로 다시 들어오고, 새 학년 계정은 쓸 수 없다. 다시 7일
  relog(); ok(srv.call('t.yearBack', { id: ok(srv.call('t.year', {}, o.T)).years[0].id }, o.T));
  assert.equal(JSON.parse(srv.school.auth.data.find((r) => r[0] === 'edu_tok')[1]), ''); assert.equal(ok(srv.call('t.accounts', {}, o.T)).list.length, 3); ok(srv.call('login', { sid: '10215', h: 'x', sh: sha('k-pass-123') }));
  assert.equal(ok(srv.call('t.accounts', {}, o.T)).list[1].name, '수업이');
  night(8); assert.deepEqual(accts(srv).map((r) => r['학번']), ['20301', '10215', '10102', '00000'], '안 쓰는 학년(토큰)의 계정만 지운다'); relog(); assert.equal(ok(srv.call('t.year', {}, o.T)).acctCut, '');
  // 켠 채로 7일이 지나면 : 지난 학년의 이름 · 학번 · 비밀번호가 사라진다
  const p = begin(); p.srv.advance(8 * 864e5); p.srv.now = kst430(p.srv.now); p.srv.run('tick()');
  assert.deepEqual(accts(p.srv).map((r) => r['학번']).sort(), ['00000', p.toks['20301'], p.toks['10102'], p.toks['10215']].sort()); clean(p.srv, [...NAMES, ...HAKS, '10215', '10102']);
  assert.ok(!JSON.stringify(p.srv.school.users.data).match(/새하나|수업이|한과학|20301|10215/)); assert.deepEqual([...srv.errors, ...p.srv.errors].filter((e) => !/^neis/.test(e)), []);   // 급식은 시험에서 받지 않는다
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
