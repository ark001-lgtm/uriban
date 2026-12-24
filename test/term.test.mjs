// 시험 : 새 학기 시작 · 사본 · 지난 학기 열어 보기 (12-24 선생님 요청, 1.13.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';
const cells = (b) => JSON.stringify(b.sheets.map((s) => [s.name, s.data]));
/** 지워야 할 칸(학부모 코드 · 비밀번호 표시 · 인증키, tel 이면 전화도)만 비운 모습 */
const wiped = (b, tel) => JSON.stringify(b.sheets.map((s) => [s.name, s.data.map((r, i) => r.map((v, j) => {
  const head = s.data[0][j];
  if (s.name === '학생' && i && (head === '학부모 코드' || head === '비밀번호' || (tel && head === '학부모 전화'))) return '';
  return s.name === '설정' && i && head === '값' && r[0] === '나이스 인증키' ? '' : v;
}))]));
const cols = (b, h) => { const d = b.getSheetByName('학생').data, j = d[0].indexOf(h); assert.ok(j >= 0, h); return d.slice(1).map((r) => String(r[j] ?? '')); };
const keyOf = (b) => (b.getSheetByName('설정').data.find((r) => r[0] === '나이스 인증키') || [])[1] || '';
const pwProps = (srv) => [...srv.props.keys()].filter((x) => /^pw\d*:/.test(x));
const copyOf = (srv) => [...srv.books.values()].filter((b) => b.id.startsWith('copy') && !srv.trash.has(b.id)).pop();
/** 한 학기를 지낸 반 */
function lived(opt) {
  const { srv, T } = readyClass(opt);
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학'], users: [['u1', '20301', '김하나', sha('a1-pass'), '물리학'], ['u2', '10101', '최수업', sha('k-pass-123'), '물리학']] });
  let s1 = ok(studentLogin(srv, '20301')).token;
  s1 = ok(srv.call('password', { h: clientHash('20301', 'old-pass-1') }, s1)).token;
  const s2 = ok(studentLogin(srv, '20302')).token, p1code = parentCode(srv, '20301'), p1 = ok(srv.call('parent', { code: p1code })).token;
  const k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') })).token;
  for (const t of [s1, s2, p1, k, T]) ok(srv.call('subscribe', { sub: fakeSub() }, t));
  ok(srv.call('chatSend', { text: '하나의 지난 대화' }, s1)); srv.advance(1000); ok(srv.call('chatSend', { text: '두리의 지난 대화' }, s2)); ok(srv.call('chatSend', { text: '하나 어머니입니다' }, p1));
  srv.advance(1000); ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '선생님 답' }, T)); ok(srv.call('chat', {}, s1));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20301', type: '결석', memo: '비밀 메모' } }, T));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20302', type: '지각' } }, T));
  ok(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, text: '지난 상담' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '지난 공지', body: '첫 학기 글' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '기한 남은 공지', body: 'x', ack: '확인', due: '2027-03-09' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '예약해 둔 공지', body: 'x', publishAt: '2027-03-05 08:00' } }, T));
  ok(srv.call('t.save', { tab: 'notes', row: { title: '수업 메모', body: '남길 것' } }, T));
  ok(srv.call('t.save', { tab: 'todos', row: { title: '안 끝난 일', due: '2027-03-10' } }, T));
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-20', title: '앞으로의 일', target: '모두' } }, T));
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-02-20', title: '지난 일', target: '모두' } }, T));
  ok(srv.call('t.collectSave', { row: { title: '아직 걷는 동의서' } }, T));
  ok(srv.call('t.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '010-1111-2222' }] }] }, T));
  ok(srv.call('t.settingsSave', { values: { '나이스 인증키': 'neis-secret-key' } }, T));
  return { srv, T, s1, s2, p1, k, p1code, oldId: srv.props.get('sheet') };
}

test('새 학기 : 비밀번호 · 로그인 · 학부모 링크 · 알림 기기를 모두 지우고, 학생과 안 끝난 일은 이어진다', () => {
  const o = lived(), { srv, T, s1, s2, p1, k, oldId } = o, old = srv.books.get(oldId);
  const before = cells(old), want = { copy: wiped(old, true), old: wiped(old, false) };
  assert.ok(pwProps(srv).length && before.includes(o.p1code) && before.includes('neis-secret-key') && before.includes('010-1111-2222'));
  const y0 = ok(srv.call('t.year', {}, T)); assert.equal(y0.term, '2026학년도 2학기 2학년 3반', '3월에 누르면 지난 2학기'); assert.equal(y0.accounts, 2);
  const r = ok(srv.call('t.termStart', { label: '2027학년도 1학기 2학년 3반' }, T)), nid = srv.props.get('sheet'), live = srv.books.get(nid);
  assert.notEqual(nid, oldId); assert.equal(r.year.years.length, 1); assert.equal(r.year.years[0].kind, '학기'); assert.equal(r.year.years[0].copy, true); assert.equal(r.accounts, null);
  assert.equal(old.name, '우리 반 데이터 (2027학년도 1학기 2학년 3반 보관)'); assert.equal(live.name, '우리 반 데이터');
  // 사본과 보관한 시트 : 기록은 그대로, 보안 정보만 지워짐 (보관한 시트의 전화는 되돌리기를 위해 7일)
  const copy = copyOf(srv); assert.equal(cells(copy), want.copy); assert.equal(cells(old), want.old);
  assert.equal(copy.folder, '우리 반 지난 학기'); assert.equal(copy.name, '2027학년도 1학기 2학년 3반 사본 (2027-03-02 저장)'); assert.ok(copy.sheets.every((s) => s.warn === true), '고치기 전에 묻기');
  for (const b of [copy, old]) { assert.doesNotMatch(cells(b), /neis-secret-key|처음 1234|바꿈 20/); assert.ok(!cells(b).includes(o.p1code)); } assert.doesNotMatch(cells(copy), /010-1111/);
  // 비밀번호 · 로그인 · 링크 · 알림 기기 : 학생 · 학부모 · 수업 학생은 모두 처음부터, 선생님은 그대로
  assert.deepEqual(pwProps(srv), []); assert.deepEqual(srv.devs().map((d) => d.r), ['t']);
  for (const t of [s1, s2, p1, k]) assert.equal(no(srv.call('me', {}, t)).login, true); ok(srv.call('t.home', {}, T));
  no(srv.call('login', { sid: '20301', h: clientHash('20301', 'old-pass-1') }), /맞지 않습니다/); no(srv.call('parent', { code: o.p1code }), /맞지 않습니다/);
  const n1 = ok(studentLogin(srv, '20301')); assert.equal(n1.me.first, true); assert.equal(n1.me.past, undefined); assert.equal(n1.me.chatNew, 0, '읽은 곳은 그대로');
  const code = parentCode(srv, '20301'); assert.match(code, /^[A-Z0-9]{8}$/); assert.notEqual(code, o.p1code); ok(srv.call('parent', { code })); assert.equal(new Set(cols(live, '학부모 코드')).size, 4);
  assert.ok(cols(live, '비밀번호').every((x) => x === '처음 1234')); assert.equal(keyOf(live), 'neis-secret-key', '지금 시트에는 인증키가 이어짐');
  // 비밀번호를 다시 정하면 그 뒤로는 보통 때처럼
  const s9 = ok(srv.call('password', { h: clientHash('20301', 'new-pass-9') }, n1.token)).token; no(srv.call('me', {}, n1.token)); ok(srv.call('me', {}, s9)); ok(srv.call('login', { sid: '20301', h: clientHash('20301', 'new-pass-9') }));
  // 교과 계정을 고르지 않았으면 비밀번호는 그대로, 로그인만 다시
  ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  // 가져온 것
  assert.deepEqual(ok(srv.call('t.students', {}, T)).list.map((s) => s.name), ['김하나', '이두리', '박세나', '최네모']);
  assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, { 20301: [{ who: '어머니', tel: '010-1111-2222' }] });
  assert.deepEqual(ok(srv.call('t.list', { tab: 'notes' }, T)).list.map((x) => x.title), ['수업 메모']); assert.deepEqual(ok(srv.call('t.list', { tab: 'todos' }, T)).list.map((x) => x.title), ['안 끝난 일']);
  assert.deepEqual(ok(srv.call('t.notices', {}, T)).list.map((x) => x.title).sort(), ['기한 남은 공지', '예약해 둔 공지'].concat(srv.run("rows_('notices').filter(function (n) { return n.title === '아직 걷는 동의서'; }).length") ? ['아직 걷는 동의서'] : []).sort());
  assert.equal(srv.run("rows_('collects').length"), 1); assert.deepEqual(srv.run("rows_('events').map(function (e) { return e.title; }).join()"), '앞으로의 일');
  assert.equal(srv.run("rows_('attendance').length"), 0, '출결은 새로 시작'); assert.equal(srv.run("rows_('chat').length"), 4, '대화는 이어짐'); assert.equal(srv.run("rows_('crecs').length"), 1, '상담 기록도 이어짐');
  assert.deepEqual(srv.triggers.filter((t) => t.fn === 'onSheetEdit').map((t) => t.n), [nid, nid]);
  // 7일 뒤 새벽 : 보관한 시트의 전화까지 지운다. 지금 시트의 전화는 그대로
  srv.run('tick()'); assert.match(cells(old), /010-1111/); srv.now = Date.UTC(2027, 2, 9, 20, 5); srv.run('MEMO_ = {}; tick()');
  assert.equal(cells(old), want.copy); assert.match(cells(live), /010-1111/); assert.equal(JSON.parse(srv.props.get('years'))[0].clean, 2); assert.deepEqual(srv.errors.filter((e) => !/^neis /.test(e)), []);
});

test('새 학기 : 교과 계정(학업 관리 · 에세이 · 실험) 비밀번호도 모두 1234 로, 테스트 학생은 그대로. 안 되어도 학기는 바뀌고 다시 할 수 있다', () => {
  const o = lived(), { srv, T, k } = o, pw = () => srv.school.users.data.slice(1).map((r) => r[3]);
  srv.school.users.getRange(4, 1, 1, 5).setValues([['u0', '00000', '테스트 학생', 'keep-me', '']]);
  const was = pw(); assert.equal(was.length, 3);
  srv.run("var realAll = schoolResetAll_; schoolResetAll_ = function () { throw new Error('시트 오류'); }");
  assert.equal(ok(srv.call('t.termStart', { accounts: true }, T)).accounts, -1); assert.deepEqual(pw(), was); assert.match(srv.errors.join(), /시트 오류/); srv.errors.length = 0; srv.run('schoolResetAll_ = realAll');
  no(srv.call('t.accountsReset', {}, T), /무엇을/); no(srv.call('t.accountsReset', { all: true }, k), /./);
  assert.equal(ok(srv.call('t.accountsReset', { all: true }, T)).accounts, 2); assert.deepEqual(pw(), [sha('1234'), sha('1234'), 'keep-me']);
  no(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }), /맞지 않습니다/); assert.equal(ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('1234') })).me.first, true);
  const o2 = lived(); assert.equal(ok(o2.srv.call('t.termStart', { accounts: true }, o2.T)).accounts, 2); assert.ok(o2.srv.school.users.data.slice(1).every((r) => r[3] === sha('1234'))); assert.deepEqual(o2.srv.errors, []); assert.deepEqual(srv.errors, []);
});

test('새 학기 : 비밀번호를 지우다가 멈춰도 지난 비밀번호로는 들어올 수 없고, 새벽에 마저 지운다', () => {
  const { srv, T, s1, oldId } = lived();
  srv.run("var realClean = yearClean_; yearClean_ = function () { throw new Error('시간 초과'); }"); ok(srv.call('t.termStart', {}, T)); srv.run('yearClean_ = realClean'); srv.errors.length = 0;
  assert.ok(pwProps(srv).length, '아직 남아 있음'); no(srv.call('login', { sid: '20301', h: clientHash('20301', 'old-pass-1') }), /맞지 않습니다/); no(srv.call('me', {}, s1)); assert.equal(ok(studentLogin(srv, '20301')).me.first, true);
  assert.equal(keyOf(srv.books.get(oldId)), 'neis-secret-key'); srv.now = Date.UTC(2027, 2, 2, 20, 5); srv.run('MEMO_ = {}; tick()');
  assert.deepEqual(pwProps(srv), []); assert.equal(keyOf(srv.books.get(oldId)), ''); assert.ok(cols(srv.books.get(oldId), '학부모 코드').every((x) => x === '')); assert.deepEqual(srv.errors.filter((e) => !/^neis /.test(e)), []);
});

test('새 학기 : 가져올 것 고르기 (대화 · 상담 기록 빼기, 출결 넣기), 확인 기다리는 출결은 늘 따라온다', () => {
  const { srv, T, s1, oldId } = lived();
  ok(srv.call('attReqSend', { date: TMR, type: '조퇴', why: '아파서' }, s1));
  ok(srv.call('t.termStart', { chat: false, recs: false }, T));
  assert.equal(srv.run("rows_('chat').length"), 0); assert.equal(srv.run("rows_('crecs').length"), 0);
  assert.deepEqual(JSON.parse(srv.run("JSON.stringify(rows_('attendance').map(function (a) { return a.type + a.check; }))")), ['조퇴확인 전']);
  assert.equal(ok(srv.call('t.attReqs', {}, T)).waiting, 1); const id = ok(srv.call('t.attReqs', {}, T)).list[0].id;
  ok(srv.call('t.attReqDo', { id, ok: true, how: '전화' }, T)); assert.equal(srv.run("rows_('attendance')[0].check"), '전화 확인');
  // 되돌리기 → 예전 시트가 통째로 돌아오고, 지금 것은 목록에 남는다
  const b = ok(srv.call('t.yearBack', { id: oldId }, T)); assert.equal(srv.props.get('sheet'), oldId); no(srv.call('me', {}, s1)); assert.equal(srv.run("rows_('chat').length"), 5);
  assert.equal(new Set(cols(srv.books.get(oldId), '학부모 코드')).size, 4); assert.equal(keyOf(srv.books.get(oldId)), 'neis-secret-key'); assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, { 20301: [{ who: '어머니', tel: '010-1111-2222' }] }); ok(studentLogin(srv, '20301')); ok(srv.call('parent', { code: parentCode(srv, '20301') }));
  assert.equal(b.year.years.length, 1); assert.equal(b.year.years[0].kind, '학기'); assert.equal(b.year.years[0].copy, false); assert.notEqual(b.year.years[0].name, '');
  assert.equal(ok(srv.call('t.attReqs', { past: b.year.years[0].k }, T)).waiting, 0, '사본이 없으면 그 시트를 읽기만 한다');
  const o2 = lived(); ok(o2.srv.call('t.termStart', { att: true }, o2.T)); assert.equal(o2.srv.run("rows_('attendance').length"), 2);
  assert.deepEqual(srv.errors, []);
});

test('새 학기 : 사본이나 새 시트를 만들지 못하면 아무것도 바뀌지 않는다', () => {
  let bad = 0; const { srv, T, s1, oldId } = lived({ copy: () => { if (bad === 1) throw new Error('드라이브 꽉 참'); }, create: () => { if (bad === 2) throw new Error('드라이브 꽉 참'); } });
  const live = () => [...srv.books.keys()].filter((id) => !srv.trash.has(id));
  const n0 = live().length;
  for (bad of [1, 2]) { no(srv.call('t.termStart', {}, T), /바뀐 것이 없습니다/); assert.equal(srv.props.get('sheet'), oldId); assert.equal(live().length, n0, '만들다 만 것은 휴지통으로'); assert.equal(srv.props.get('years') || '', ''); }
  // 사본이 한 칸이라도 다르면 멈춘다
  bad = 0; srv.run("var realText = bookText_, nth = 0; bookText_ = function (ss) { return realText(ss).concat([String(nth++)]); }");
  no(srv.call('t.termStart', {}, T), /바뀐 것이 없습니다/); assert.equal(live().length, n0); srv.run('bookText_ = realText');
  ok(srv.call('chatSend', { text: '계속 씀' }, s1)); ok(srv.call('t.termStart', {}, T)); assert.equal(srv.props.get('sheet') === oldId, false);
});

test('새 학기 : 바뀌는 순간에 들어와 있던 요청은 옛 시트에 쓰지 못한다 (학년 표시가 그대로여도)', () => {
  const { srv, T, oldId } = lived();
  ok(srv.call('t.termStart', {}, T)); const snap = cells(srv.books.get(oldId));
  srv.run(`LAST_ = ''; MEMO_ = {}; yr_(); MEMO_.book = SpreadsheetApp.openById('${oldId}'); try { withLock_(function () { insert_('chat', { text: '늦은 글' }); }); } catch (e) { LAST_ = e.message; }`);
  assert.match(srv.ctx.LAST_, /새 학기로 바뀌었습니다/); assert.equal(cells(srv.books.get(oldId)), snap);
});

test('지난 학기 열어 보기 : 선생님은 그때 모습 그대로, 읽기만. 사본과 기록은 한 칸도 바뀌지 않는다', () => {
  const { srv, T, oldId } = lived();
  assert.equal(ok(srv.call('me', {}, T)).me.past, undefined, '아직 지난 학기가 없음');
  ok(srv.call('t.termStart', { label: '2027학년도 1학기 2학년 3반', chat: false, recs: false }, T)); srv.advance(100 * 86400e3);
  const T2 = srv.run("issue_('t', 't', teacher_().v)"), past = ok(srv.call('me', {}, T2)).me.past;
  assert.deepEqual(past.map((p) => [p.name, p.saved]), [['2027학년도 1학기 2학년 3반', '2027-03-02 09:00']]); const k = past[0].k; assert.ok(!JSON.stringify(past).includes(oldId), '시트 ID 는 보내지 않음');
  const copy = [...srv.books.values()].find((b) => b.id.startsWith('copy')), snap = cells(copy), propsOf = () => JSON.stringify([...srv.props].filter(([x]) => !/^(daily|neis|used|otp|rl)/.test(x)));
  const p0 = propsOf(), c = (a, x) => srv.call(a, { ...x, past: k }, T2);
  const info = ok(c('past')); assert.equal(info.name, '2027학년도 1학기 2학년 3반'); assert.equal(info.saved, '2027-03-02 09:00'); assert.equal(info.today, TODAY); assert.equal(Object.fromEntries(info.counts)['출결'], 2);
  assert.deepEqual(ok(c('t.list', { tab: 'attendance' })).list.map((a) => a.name).sort(), ['김하나', '이두리']); assert.equal(ok(srv.call('t.list', { tab: 'attendance' }, T2)).list.length, 0, '지금 것은 섞이지 않음');
  assert.ok(ok(c('t.notices')).list.some((n) => n.title === '지난 공지')); const nid = ok(c('t.notices')).list.find((n) => n.title === '지난 공지').id; assert.match(JSON.stringify(ok(c('notice', { id: nid }))), /첫 학기 글/); ok(c('t.noticeStatus', { id: nid }));
  const rooms = ok(c('t.rooms')); assert.equal(rooms.unread, 0); assert.ok(rooms.rooms.length >= 3); assert.match(JSON.stringify(ok(c('t.chat', { sid: '20301', who: 's' }))), /하나의 지난 대화/);
  assert.equal(ok(c('t.crecs')).total, 1); assert.equal(ok(c('t.collects')).list.length, 1); assert.match(JSON.stringify(ok(c('calendar', { month: '2027-03' }))), /앞으로의 일/); assert.match(JSON.stringify(ok(c('t.one', { sid: '20301' }))), /지난 상담/);
  const st = ok(c('t.students')); assert.equal(st.list.length, 4); assert.doesNotMatch(JSON.stringify(st), /010-1111/); assert.ok(st.list.every((s) => !s.parentLink));
  // 쓰기 · 설정 · 전화 · 로그인 자료는 안 된다
  for (const a of ['many', 'me', 't.save', 't.del', 't.noticeSave', 't.viewAs', 't.accounts', 't.devices', 't.inbox', 't.chatSend', 't.settingsSave', 't.settings', 't.termStart', 't.yearBack', 't.tels', 't.telSave', 't.attReqDo', 't.crecSave', 't.resetPw', 'home', 't.home', 'subscribe', 't.year', 't.newParent']) assert.equal(c(a, {}).ok, false, a);
  no(c('t.save', { tab: 'notes', row: { title: 'x' } }), /보기만/); no(srv.call('past', { past: '없는것' }, T2), /찾지 못했습니다/); no(srv.call('past', {}, T2), /골라/);
  assert.equal(cells(copy), snap); assert.equal(propsOf(), p0, '읽은 곳 표시도 남기지 않음'); assert.deepEqual(srv.errors, []);
  // 옛 모양의 시트(나중에 생긴 열 · 탭이 없음)도 만들지 않고 읽는다
  copy.sheets = copy.sheets.filter((s) => s.name !== '상담 기록'); const at = copy.sheets.find((s) => s.name === '출결'); at.data = at.data.map((r) => r.slice(0, r.length - 2)); srv.cache.clear();
  assert.equal(ok(c('t.crecs')).total, 0); assert.equal(ok(c('t.list', { tab: 'attendance' })).list.length, 2); assert.equal(copy.sheets.some((s) => s.name === '상담 기록'), false);
});

test('지난 학기는 선생님만 : 학생 · 학부모 · 수업 학생 · 화면 보기로는 열 수 없다', () => {
  const { srv, T } = lived();
  ok(srv.call('t.termStart', {}, T)); const key = ok(srv.call('me', {}, T)).me.past[0].k;
  const s = ok(studentLogin(srv, '20301')).token, p = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token, k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') })).token;
  const v = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T)).viewToken;
  for (const t of [s, p, k, v]) { assert.equal(ok(srv.call('me', {}, t)).me.past, undefined); for (const a of ['past', 'chat', 'notices', 'notice', 'attendance', 'calendar', 'home', 't.students', 't.rooms']) no(srv.call(a, { past: key }, t), /선생님만/); }
  ok(srv.call('past', { past: key }, T));
  ok(srv.call('t.yearStart', { label: '', grade: 3, cls: 1, text: '1\t김하나\t20301' }, T)); assert.equal(ok(srv.call('me', {}, T)).me.past.length, 2, '선생님은 모두'); assert.match(JSON.stringify(ok(srv.call('t.chat', { past: key, sid: '20301', who: 's' }, T))), /하나의 지난 대화/);
  assert.deepEqual(srv.errors, []);
});
