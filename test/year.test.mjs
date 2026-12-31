// 시험 : 새 학년 준비 — 지난 기록은 그대로 보관, 새 시트로 바꾸기, 같은 학번의 새 학생에게 아무것도 새지 않기, 되돌리기 (12-22, 1.9.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02';
const NEW = '1\t새하나\t20301\n2\t새두리\t20302\n3\t새세나\t30105';
/** 한 해를 지낸 반 : 비밀번호 · 대화 · 출결 · 공지 · 자리 · 메모 · 일정이 있는 상태 */
function lived(opt) {
  const { srv, T } = readyClass(opt);
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학'], users: [['u1', '20301', '김하나', sha('a1-pass'), '물리학'], ['u2', '10101', '최수업', sha('k-pass-123'), '물리학']] });
  let s1 = ok(studentLogin(srv, '20301')).token;
  s1 = ok(srv.call('password', { h: clientHash('20301', 'old-pass-1') }, s1)).token;
  const s2 = ok(studentLogin(srv, '20302')).token, p1code = parentCode(srv, '20301'), p1 = ok(srv.call('parent', { code: p1code })).token;
  const k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') })).token;
  for (const t of [s1, s2, p1, k, T]) ok(srv.call('subscribe', { sub: fakeSub() }, t));
  ok(srv.call('chatSend', { text: '옛날 대화' }, s1)); srv.advance(1000); ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '선생님 답' }, T)); ok(srv.call('chat', {}, s1));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20301', type: '결석', memo: '비밀 메모' } }, T));
  ok(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, text: '옛 상담' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '옛 공지', body: 'x' } }, T));
  ok(srv.call('t.save', { tab: 'notes', row: { title: '수업 메모', body: '남길 것' } }, T));
  ok(srv.call('t.save', { tab: 'todos', row: { title: '안 끝난 일', due: '2027-03-10' } }, T));
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-20', title: '앞으로의 일', target: '모두' } }, T));
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-02-20', title: '지난 일', target: '모두' } }, T));
  ok(srv.call('t.settingsSave', { values: { '학급 달력 지정인': '1', '앱 이름': '물리쌤 반' } }, T));
  const oldId = srv.props.get('sheet');
  return { srv, T, s1, s2, p1, k, p1code, oldId };
}
/** 학부모 코드 · 비밀번호 표시 · 전화를 뺀 모습 */
const bare = (b) => JSON.stringify(b.sheets.map((s) => [s.name, s.data.map((r, i) => r.map((v, j) => (s.name === '학생' && i && /학부모 코드|비밀번호|학부모 전화/.test(s.data[0][j]) ? '' : v)))]));
const START = { label: '2026학년도 2학년 3반', grade: '3', cls: '1', text: NEW };

test('새 학년 : 미리 보기와 잘못 넣은 것 막기 (아무것도 바뀌지 않음)', () => {
  const { srv, T, s1, oldId } = lived();
  const y = ok(srv.call('t.year', {}, T));
  assert.equal(y.label, '2026학년도 2학년 3반', '3월에 누르면 지난 학년도'); assert.equal(y.students, 4); assert.deepEqual(y.years, []);
  assert.deepEqual(Object.fromEntries(y.counts), { '학생': 4, '출결': 1, '상담 기록': 1, '대화': 2, '공지': 1, '제출함': 0, '칭찬': 0 });
  no(srv.call('t.yearStart', { ...START, grade: '' }, T), /학년과 반/);
  no(srv.call('t.yearStart', { ...START, text: '이상한 글' }, T), /새 명단/);
  no(srv.call('t.yearStart', { ...START, text: NEW + '\n번호만 5' }, T), /읽지 못한 줄/);
  no(srv.call('t.yearStart', { ...START, text: NEW + '\n4 겹침 20301' }, T), /두 번/);
  no(srv.call('t.yearStart', START, s1), /선생님만/); no(srv.call('t.yearBack', { id: oldId }, s1), /선생님만/);
  assert.equal(srv.props.get('sheet'), oldId); assert.equal(srv.books.size, 2, '새 시트를 만들지 않음'); ok(srv.call('me', {}, s1));
  srv.now = Date.UTC(2026, 11, 28); assert.equal(ok(srv.call('t.year', {}, T)).label, '2026학년도 2학년 3반', '12월에 누르면 올해 학년도');
  assert.deepEqual(srv.errors, []);
});

test('새 학년 : 지난 기록은 한 글자도 안 바뀌고, 새 반은 빈 기록에서 시작한다', () => {
  const { srv, T, s1, s2, p1, k, p1code, oldId } = lived();
  ok(srv.call('t.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '010-1111-2222' }] }] }, T)); const snap = bare(srv.books.get(oldId));
  const r = ok(srv.call('t.yearStart', START, T));
  assert.equal(r.added, 3); assert.equal(r.year.years.length, 1); assert.equal(r.year.years[0].name, START.label); assert.equal(r.year.years[0].students, 4);
  assert.deepEqual(r.students.list.map((s) => s.name), ['새하나', '새두리', '새세나']);
  const nid = srv.props.get('sheet');
  assert.notEqual(nid, oldId); assert.equal(bare(srv.books.get(oldId)), snap, '지난 기록은 그대로'); assert.ok(!JSON.stringify(srv.books.get(oldId).sheets.map((s) => s.data)).includes(p1code), '보안 정보만 지움');
  assert.equal(srv.books.get(oldId).name, '우리 반 데이터 (2026학년도 2학년 3반 보관)'); assert.equal(srv.books.get(nid).name, '우리 반 데이터');
  // 새 반 : 설정은 이어지고 (학년 · 반만 새로), 메모 · 안 끝난 일 · 앞으로의 일정만 가져온다
  const set = Object.fromEntries(ok(srv.call('t.settings', {}, T)).list.map((x) => [x.key, x.value]));
  assert.equal(set['앱 이름'], '물리쌤 반'); assert.equal(set['학년'], '3'); assert.equal(set['반'], '1'); assert.equal(set['학급 달력 지정인'], '');
  const h = ok(srv.call('t.home', {}, T));
  assert.equal(h.students, 3); assert.equal(h.chatNew, 0); assert.deepEqual(h.notices, []); assert.deepEqual(h.week.filter((e) => e.kind === '학급').map((e) => e.title), ['앞으로의 일']);
  assert.deepEqual(ok(srv.call('t.list', { tab: 'notes' }, T)).list.map((x) => x.title), ['수업 메모']); assert.deepEqual(ok(srv.call('t.list', { tab: 'todos' }, T)).list.map((x) => x.title), ['안 끝난 일']);
  assert.deepEqual(ok(srv.call('t.list', { tab: 'attendance' }, T)).list, []); assert.deepEqual(ok(srv.call('t.crecs', {}, T)).list, []); assert.deepEqual(ok(srv.call('t.rooms', {}, T)).rooms, []);
  // 지난 학생 · 학부모 · 수업 학생의 로그인은 모두 풀린다. 선생님은 그대로
  for (const t of [s1, s2, p1, k]) assert.equal(no(srv.call('me', {}, t)).login, true);
  no(srv.call('parent', { code: p1code }), /맞지 않습니다/);
  assert.deepEqual(srv.devs().map((d) => d.r).sort(), ['t'], '지난 학생 · 학부모 기기에는 새 소식이 가지 않음');
  // 같은 학번(20301)의 새 학생 : 지난 비밀번호로는 안 되고 1234 부터. 지난 학생의 것은 하나도 안 보인다
  no(srv.call('login', { sid: '20301', h: clientHash('20301', 'old-pass-1') }), /맞지 않습니다/);
  const n1 = ok(studentLogin(srv, '20301')); assert.equal(n1.me.name, '새하나'); assert.equal(n1.me.first, true); assert.equal(n1.me.cls, '3학년 1반');
  for (const a of ['me', 'home', 'notices', 'chat', 'attendance', 'attReqs', 'counsel', 'calendar']) assert.doesNotMatch(JSON.stringify(ok(srv.call(a, {}, n1.token))), /옛|비밀 메모|선생님 답|김하나/, a);
  // 교과 계정(20301 김하나)은 지난 학생 것 : 이름이 다르므로 새 학생에게 이어지지 않는다
  assert.deepEqual(n1.me.subjects, []); no(srv.call('subject', { app: 'academic' }, n1.token), /지난 학년/);
  ok(srv.call('t.noticeSave', { notice: { title: '물리 공지', body: 'x', target: '수업:물리학' } }, T)); assert.deepEqual(ok(srv.call('notices', {}, n1.token)).list, []);
  assert.equal(ok(srv.call('t.accounts', {}, T)).list.find((x) => x.sid === '20301').other, '새하나');
  ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: '20301', name: '새하나', subjects: ['물리학'] }] }, T));
  assert.equal(ok(srv.call('me', {}, n1.token)).me.subjects.length, 2, '교과 계정을 새 학생으로 고치면 이어진다'); assert.equal(ok(srv.call('notices', {}, n1.token)).list.length, 1);
  // 새로 쓰는 것은 새 시트에만
  ok(srv.call('chatSend', { text: '새 대화' }, n1.token)); assert.equal(srv.books.get(oldId).getSheetByName('대화').data.length, 3); assert.equal(srv.books.get(nid).getSheetByName('대화').data.length, 2);
  assert.deepEqual(srv.triggers.filter((t) => t.fn === 'onSheetEdit').map((t) => t.n), [nid, nid], '시트를 고치면 알아채는 것도 새 시트에');
  srv.run('tick()'); assert.deepEqual(srv.errors, []);
});

test('새 학년 되돌리기 : 지난 기록 · 읽은 곳 · 전화가 그대로 돌아오고, 비밀번호는 1234 부터 · 학부모 링크는 새로', () => {
  const { srv, T, s1, oldId } = lived();
  ok(srv.call('t.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '010-1111-2222' }] }] }, T));
  ok(srv.call('t.yearStart', START, T));
  const nid = srv.props.get('sheet'); let n1 = ok(studentLogin(srv, '20301')).token;
  n1 = ok(srv.call('password', { h: clientHash('20301', 'new-pass-9') }, n1)).token; ok(srv.call('chatSend', { text: '새 대화' }, n1));
  no(srv.call('t.yearBack', { id: 'x' }, T), /찾지 못했습니다/);
  const b = ok(srv.call('t.yearBack', { id: oldId }, T));
  assert.equal(srv.props.get('sheet'), oldId); assert.deepEqual(b.students.list.map((s) => s.name), ['김하나', '이두리', '박세나', '최네모']);
  assert.deepEqual(b.year.years.map((x) => [x.id, x.students]), [[nid, 3]]); assert.equal(srv.books.get(oldId).name, '우리 반 데이터');
  assert.equal(no(srv.call('me', {}, n1)).login, true, '새 학년 학생의 로그인은 풀림');
  no(srv.call('login', { sid: '20301', h: clientHash('20301', 'new-pass-9') }), /맞지 않습니다/);
  no(srv.call('login', { sid: '20301', h: clientHash('20301', 'old-pass-1') }), /맞지 않습니다/); const o1 = ok(studentLogin(srv, '20301')); assert.equal(o1.me.first, true); assert.match(parentCode(srv, '20301'), /^[A-Z0-9]{8}$/);
  assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, { 20301: [{ who: '어머니', tel: '010-1111-2222' }] }, '7일 안에 되돌리면 전화도 그대로'); assert.equal(o1.me.name, '김하나'); assert.equal(o1.me.chatNew, 0, '읽은 곳도 그대로');
  no(srv.call('me', {}, s1)); assert.match(JSON.stringify(ok(srv.call('chat', {}, o1.token))), /옛날 대화/); assert.equal(ok(srv.call('t.list', { tab: 'attendance' }, T)).list.length, 1);
  // 다시 새 학년으로 (방금 만든 시트로 되돌아가기)
  ok(srv.call('t.yearBack', { id: nid }, T)); assert.equal(ok(studentLogin(srv, '20301')).me.name, '새하나');
  // 되돌릴 시트를 채우지 못하면 아무것도 바뀌지 않는다
  srv.run("var realFix = fixCols_; fixCols_ = function () { throw new Error('시트 오류'); }"); no(srv.call('t.yearBack', { id: oldId }, T), /바뀐 것이 없습니다/); srv.run('fixCols_ = realFix'); srv.errors.length = 0; assert.equal(srv.props.get('sheet'), nid); assert.equal(ok(srv.call('t.home', {}, T)).students, 3);
  assert.deepEqual(srv.errors, []);
});

test('새 학년 : 만들다가 막히면 아무것도 바뀌지 않는다', () => {
  let bad = false; const o = lived({ create: () => { if (bad) throw new Error('드라이브 꽉 참'); } }); const { srv, T, s1, oldId } = o;
  const keep = JSON.stringify([...srv.props].filter(([k]) => !/^daily|^neis|^keepFolder/.test(k)));
  bad = true; no(srv.call('t.yearStart', START, T), /바뀐 것이 없습니다/); bad = false;
  assert.equal(srv.props.get('sheet'), oldId); assert.equal(JSON.stringify([...srv.props].filter(([k]) => !/^daily|^neis|^keepFolder/.test(k))), keep); ok(srv.call('me', {}, s1));
  // 새 시트를 채우다가 막힌 때 : 만들던 시트는 휴지통으로, 앱은 예전 시트 그대로
  srv.run("var realFill = fillTab_; fillTab_ = function (k, o) { if (k === 'events') throw new Error('쓰기 실패'); realFill(k, o); }");
  no(srv.call('t.yearStart', START, T), /바뀐 것이 없습니다/); assert.equal(srv.trash.size, 3, '만들던 시트와 사본 두 개 (앞의 것 하나, 이번 것 하나)'); assert.equal(srv.props.get('sheet'), oldId);
  srv.run('fillTab_ = realFill'); ok(srv.call('chatSend', { text: '계속 씀' }, s1)); assert.equal(srv.books.get(oldId).getSheetByName('대화').data.length, 4);
  assert.equal(ok(srv.call('t.home', {}, T)).students, 4); ok(srv.call('t.yearStart', START, T));
});

test('새 학년 : 바뀌는 순간에 들어와 있던 요청은 새 시트에 쓰지 못하고, 옛 내용을 기억에 남기지 않는다', () => {
  const { srv, T, oldId } = lived();
  // 예전 학년으로 로그인을 확인한 뒤 바뀐 것을 흉내
  const cur = srv.props.get('yr') || '';
  srv.run(`yr_(); book_(); roster_(); props_().setProperty('yr', '7'); try { withLock_(function () { throw new Error('실행됨'); }); } catch (e) { LAST_ = e.message; }`);
  assert.match(srv.ctx.LAST_, /새 학년으로 바뀌었습니다/); srv.run(`props_().setProperty('yr', '${cur}')`);
  ok(srv.call('t.yearStart', START, T)); srv.cache.clear();
  srv.run(`MEMO_.book = SpreadsheetApp.openById('${oldId}'); rows_('students'); seatGrid_();`);   // 옛 시트를 보고 있던 요청
  assert.equal(srv.cache.get('t:students'), undefined); assert.equal(srv.cache.get('seats'), undefined);
  assert.deepEqual(ok(srv.call('t.students', {}, T)).list.map((s) => s.name), ['새하나', '새두리', '새세나']);
});

test('새 학년 : 명단 없이 시작하고 나중에 넣기 · 가져오지 않기 · 지난 비밀번호와 두 해 전 읽은 곳 지우기', () => {
  const { srv, T } = lived();
  const r = ok(srv.call('t.yearStart', { grade: 1, cls: 5, notes: false, events: false }, T));
  assert.equal(r.added, 0); assert.equal(ok(srv.call('t.home', {}, T)).students, 0); assert.deepEqual(ok(srv.call('t.list', { tab: 'notes' }, T)).list, []);
  assert.equal(r.year.years[0].name, '2026학년도 2학년 3반');
  ok(srv.call('t.studentsPaste', { text: NEW }, T)); let s = ok(studentLogin(srv, '20301')).token; ok(srv.call('password', { h: clientHash('20301', 'second-year') }, s));
  assert.deepEqual([...srv.props.keys()].filter((k) => /^pw\d*:/.test(k)), ['pw2:20301'], '지난 학년 비밀번호는 없음'); assert.ok([...srv.props.keys()].some((k) => k.startsWith('cr:')));
  srv.advance(366 * 86400e3); const T2 = srv.run(`issue_('t', 't', teacher_().v)`);
  const r3 = ok(srv.call('t.yearStart', { ...START, label: '' }, T2)); assert.equal(r3.year.years.length, 2); assert.equal(r3.year.years[0].name, '2027학년도 1학년 5반');
  assert.ok(![...srv.props.keys()].some((k) => /^pw\d*:/.test(k) || k.startsWith('cr:')));
});
