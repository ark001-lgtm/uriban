// 시험 : 새 학기 시작 · 사본 · 지난 학기 열어 보기 (12-24 선생님 요청, 1.13.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';
const cells = (b) => JSON.stringify(b.sheets.map((s) => [s.name, s.data]));
/** 한 학기를 지낸 반 */
function lived(opt) {
  const { srv, T } = readyClass(opt);
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학'], users: [['u1', '20301', '김하나', sha('a1-pass'), '물리학'], ['u2', '10101', '최수업', sha('k-pass-123'), '물리학']] });
  let s1 = ok(studentLogin(srv, '20301')).token;
  s1 = ok(srv.call('password', { h: clientHash('20301', 'old-pass-1') }, s1)).token;
  const s2 = ok(studentLogin(srv, '20302')).token, p1code = parentCode(srv, '20301'), p1 = ok(srv.call('parent', { code: p1code })).token;
  const q1 = ok(srv.call('pname', { sid: '20301', name: '김하나' })).token, k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') })).token;
  for (const t of [s1, s2, p1, q1, k, T]) ok(srv.call('subscribe', { sub: fakeSub() }, t));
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
  return { srv, T, s1, s2, p1, q1, k, p1code, oldId: srv.props.get('sheet') };
}

test('새 학기 : 학생 · 비밀번호 · 로그인 · 학부모 링크 · 알림 기기가 그대로 이어지고, 안 끝난 일만 가져온다', () => {
  const o = lived(), { srv, T, s1, s2, p1, q1, k, oldId } = o;
  const devs = [...srv.props.keys()].filter((x) => x.startsWith('dev:')).length, before = cells(srv.books.get(oldId));
  const y0 = ok(srv.call('t.year', {}, T)); assert.equal(y0.term, '2026학년도 2학기 2학년 3반', '3월에 누르면 지난 2학기');
  const r = ok(srv.call('t.termStart', { label: '2027학년도 1학기 2학년 3반' }, T)), nid = srv.props.get('sheet');
  assert.notEqual(nid, oldId); assert.equal(r.year.years.length, 1); assert.equal(r.year.years[0].kind, '학기'); assert.equal(r.year.years[0].copy, true);
  assert.equal(cells(srv.books.get(oldId)), before, '쓰던 시트는 한 칸도 바뀌지 않음'); assert.equal(srv.books.get(oldId).name, '우리 반 데이터 (2027학년도 1학기 2학년 3반 보관)'); assert.equal(srv.books.get(nid).name, '우리 반 데이터');
  // 사본 : 드라이브 폴더 안에, 똑같이, 저장한 날짜 이름으로
  const copy = [...srv.books.values()].find((b) => b.id.startsWith('copy'));
  assert.equal(cells(copy), before); assert.equal(copy.folder, '우리 반 지난 학기'); assert.equal(copy.name, '2027학년도 1학기 2학년 3반 사본 (2027-03-02 저장)'); assert.ok(copy.sheets.every((s) => s.warn === true), '고치기 전에 묻기');
  // 로그인한 채로 이어진다
  for (const t of [s1, s2, p1, q1, k]) ok(srv.call('me', {}, t));
  ok(srv.call('login', { sid: '20301', h: clientHash('20301', 'old-pass-1') })); ok(srv.call('parent', { code: o.p1code }));
  assert.equal([...srv.props.keys()].filter((x) => x.startsWith('dev:')).length, devs, '알림 기기 그대로');
  // 가져온 것
  assert.deepEqual(ok(srv.call('t.students', {}, T)).list.map((s) => s.name), ['김하나', '이두리', '박세나', '최네모']);
  assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, { 20301: [{ who: '어머니', tel: '010-1111-2222' }] });
  assert.deepEqual(ok(srv.call('t.list', { tab: 'notes' }, T)).list.map((x) => x.title), ['수업 메모']); assert.deepEqual(ok(srv.call('t.list', { tab: 'todos' }, T)).list.map((x) => x.title), ['안 끝난 일']);
  assert.deepEqual(ok(srv.call('t.notices', {}, T)).list.map((x) => x.title).sort(), ['기한 남은 공지', '예약해 둔 공지'].concat(srv.run("rows_('notices').filter(function (n) { return n.title === '아직 걷는 동의서'; }).length") ? ['아직 걷는 동의서'] : []).sort());
  assert.equal(srv.run("rows_('collects').length"), 1); assert.deepEqual(srv.run("rows_('events').map(function (e) { return e.title; }).join()"), '앞으로의 일');
  assert.equal(srv.run("rows_('attendance').length"), 0, '출결은 새로 시작'); assert.equal(srv.run("rows_('chat').length"), 4, '대화는 이어짐'); assert.equal(srv.run("rows_('crecs').length"), 1, '상담 기록도 이어짐');
  assert.equal(ok(srv.call('me', {}, s1)).me.chatNew, 0, '읽은 곳도 그대로'); assert.deepEqual(srv.triggers.filter((t) => t.fn === 'onSheetEdit').map((t) => t.n), [nid, nid]);
  srv.run('tick()'); assert.deepEqual(srv.errors, []);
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
  const b = ok(srv.call('t.yearBack', { id: oldId }, T)); assert.equal(srv.props.get('sheet'), oldId); ok(srv.call('me', {}, s1)); assert.equal(srv.run("rows_('chat').length"), 5);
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
  const st = ok(c('t.students')); assert.equal(st.list.length, 4); assert.ok(st.list.every((s) => !s.parentLink));
  // 쓰기 · 설정 · 전화 · 로그인 자료는 안 된다
  for (const a of ['many', 'me', 't.save', 't.del', 't.noticeSave', 't.viewAs', 't.accounts', 't.devices', 't.inbox', 't.chatSend', 't.settingsSave', 't.settings', 't.termStart', 't.yearBack', 't.tels', 't.telSave', 't.attReqDo', 't.crecSave', 't.resetPw', 'home', 't.home', 'subscribe', 't.year', 't.newParent']) assert.equal(c(a, {}).ok, false, a);
  no(c('t.save', { tab: 'notes', row: { title: 'x' } }), /보기만/); no(srv.call('past', { past: '없는것' }, T2), /찾지 못했습니다/); no(srv.call('past', {}, T2), /골라/);
  assert.equal(cells(copy), snap); assert.equal(propsOf(), p0, '읽은 곳 표시도 남기지 않음'); assert.deepEqual(srv.errors, []);
  // 옛 모양의 시트(나중에 생긴 열 · 탭이 없음)도 만들지 않고 읽는다
  copy.sheets = copy.sheets.filter((s) => s.name !== '상담 기록'); const at = copy.sheets.find((s) => s.name === '출결'); at.data = at.data.map((r) => r.slice(0, r.length - 2)); srv.cache.clear();
  assert.equal(ok(c('t.crecs')).total, 0); assert.equal(ok(c('t.list', { tab: 'attendance' })).list.length, 2); assert.equal(copy.sheets.some((s) => s.name === '상담 기록'), false);
});

test('지난 학기 열어 보기 : 학생 · 학부모는 같은 학년도의 자기 것만, 수업만 듣는 학생은 없음', () => {
  const { srv, T, s1, s2, p1, q1, k } = lived();
  ok(srv.call('t.termStart', { chat: false }, T));
  const key = ok(srv.call('me', {}, s1)).me.past[0].k; assert.equal(ok(srv.call('me', {}, p1)).me.past.length, 1); assert.equal(ok(srv.call('me', {}, q1)).me.past.length, 1); assert.equal(ok(srv.call('me', {}, k)).me.past, undefined);
  const c = (a, t, x) => srv.call(a, { ...x, past: key }, t);
  const info = ok(c('past', s1)); assert.equal(info.counts, undefined); assert.equal(info.url, undefined, '시트 주소는 선생님에게만');
  assert.match(JSON.stringify(ok(c('chat', s1))), /하나의 지난 대화/); assert.doesNotMatch(JSON.stringify(ok(c('chat', s1))), /두리의|어머니입니다/);
  assert.match(JSON.stringify(ok(c('chat', p1))), /어머니입니다/); assert.doesNotMatch(JSON.stringify(ok(c('chat', p1))), /하나의 지난 대화/);
  assert.equal(ok(c('attendance', s2)).list.length, 1); assert.doesNotMatch(JSON.stringify(ok(c('attendance', s1))), /비밀 메모/); assert.match(JSON.stringify(ok(c('notices', q1))), /지난 공지/);
  for (const a of ['chatSend', 'attReqSend', 'counselBook', 'answer', 'password', 'read', 'home', 'contacts', 'counsel', 't.students', 't.rooms']) assert.equal(c(a, s1, { text: 'x' }).ok, false, a);
  no(c('chat', q1), /./); no(c('attendance', q1), /./); no(c('past', k), /우리 반 학생만/);
  const view = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T)); no(c('past', view.viewToken), /화면 보기/); assert.equal(ok(srv.call('me', {}, view.viewToken)).me.past, undefined);
  // 이름이 바뀐(다른 사람이 된) 학번은 못 본다
  srv.run("withLock_(function () { patchRows_('students', readSheet_('students'), { '20302': { name: '다른사람' } }); })"); srv.cache.clear();
  no(c('chat', s2), /명단에 없습니다/);
  // 학년이 바뀌면 같은 학번이라도 지난 학년 것은 학생에게 열리지 않는다
  ok(srv.call('t.yearStart', { label: '', grade: 3, cls: 1, text: '1\t김하나\t20301' }, T));
  const n1 = ok(studentLogin(srv, '20301')).token; assert.equal(ok(srv.call('me', {}, n1)).me.past, undefined); no(c('chat', n1), /찾지 못했습니다/);
  const mine = ok(srv.call('me', {}, T)).me.past; assert.equal(mine.length, 2, '선생님은 모두'); assert.match(mine[0].name, /학년도/); assert.match(JSON.stringify(ok(srv.call('t.chat', { past: key, sid: '20301', who: 's' }, T))), /하나의 지난 대화/);
  assert.deepEqual(srv.errors, []);
});

test('지난 학기 : 선생님이 지금 숨긴 기능은 지난 학기에서도 학생 · 학부모에게 보이지 않는다', () => {
  const o = lived(), { srv, T, s1, p1 } = o; ok(srv.call('t.termStart', { label: '2027학년도 1학기 2학년 3반' }, T));
  const k = ok(srv.call('me', {}, s1)).me.past[0].k; ok(srv.call('chat', { past: k }, s1)); ok(srv.call('attendance', { past: k }, p1));
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '대화, 출결' } }, T));
  for (const t of [s1, p1]) { no(srv.call('chat', { past: k }, t), /쓰지 않는 기능/); no(srv.call('attendance', { past: k }, t), /쓰지 않는 기능/); const i = ok(srv.call('past', { past: k }, t)); assert.ok(i.off.includes('chat') && i.off.includes('att')); ok(srv.call('notices', { past: k }, t)); }
  ok(srv.call('t.rooms', { past: k }, T)); assert.deepEqual(srv.errors, []);
});
