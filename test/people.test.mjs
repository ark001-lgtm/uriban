// 시험 : 학적 (전출 · 자퇴 · 고치기 · 지우기) · 수업 학생 대화 · 학부모 출결 신청과 상담 · 다가오는 일정 · 공지 알림 고르기 · 학업 관리 기능 켜고 끄기 (12-22, 1.8.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';
const cell = (sh, sid, col) => { const head = sh.data[0]; const row = sh.data.find((r) => String(r[head.indexOf('학번')]) === sid); return row ? row[head.indexOf(col)] : undefined; };
const kLogin = (srv, sid, pw) => srv.call('login', { sid, h: clientHash(sid, pw), sh: sha(pw) });
const inboxOf = (srv, sub) => ok(srv.call('inbox', { endpoint: sub.endpoint })).msgs.map((m) => m.body);

function all() {
  const { srv, T } = readyClass();
  const school = withSchool(srv, { key: 'abc123teacherhash', subjects: ['역학과 에너지', '물리학', '통합과학'] });
  return { srv, T, ...school };
}

test('학생 고치기 : 번호 · 이름 · 과목을 한 번에, 우리 반 명단과 교과 계정이 같이 바뀐다', () => {
  const { srv, T, users } = all();
  const r = ok(srv.call('t.studentSave', { sid: '20301', no: '7', name: '김한나', subjects: ['역학과 에너지'] }, T));
  const kim = r.students.list.find((s) => s.sid === '20301');
  assert.equal(kim.no, 7); assert.equal(kim.name, '김한나');
  assert.equal(cell(users, '20301', '이름'), '김한나');
  assert.equal(cell(users, '20301', '수강과목'), '역학과 에너지');
  assert.equal(cell(users, '20301', '비밀번호'), sha('acct-pass-1'), '비밀번호는 그대로');
  // 수업만 듣는 학생
  ok(srv.call('t.studentSave', { sid: '10101', name: '최수엽', subjects: ['통합과학', '물리학'] }, T));
  assert.equal(cell(users, '10101', '이름'), '최수엽');
  // 과목을 안 보내면 이름만
  ok(srv.call('t.studentSave', { sid: '20301', no: 1, name: '김하나' }, T));
  assert.equal(cell(users, '20301', '이름'), '김하나');
  assert.equal(cell(users, '20301', '수강과목'), '역학과 에너지');
  no(srv.call('t.studentSave', { sid: '20301', name: ' ' }, T), /이름/);
  no(srv.call('t.studentSave', { sid: '99999', name: '없음' }, T), /없는 학생/);
  no(srv.call('t.studentSave', { sid: '20301', name: '가' }, ok(studentLogin(srv, '20302')).token), /선생님만/);
  assert.deepEqual(srv.errors, []);
});

test('전출 · 자퇴 : 명단 · 로그인 · 알림에서 빠지고 기록은 남는다, 되돌리면 그대로', () => {
  const { srv, T, users } = all();
  const kim = ok(studentLogin(srv, '20301')).token, code = parentCode(srv, '20301');
  const par = ok(srv.call('parent', { code })).token;
  const sub = fakeSub(), subP = fakeSub();
  ok(srv.call('subscribe', { sub, label: '폰' }, kim));
  ok(srv.call('subscribe', { sub: subP, label: '폰' }, par));
  ok(srv.call('chatSend', { text: '전학 가요' }, kim));
  no(srv.call('t.studentState', { sid: '20301', state: '졸업' }, T), /전출 · 자퇴/);
  const r = ok(srv.call('t.studentState', { sid: '20301', state: '전출' }, T));
  assert.equal(r.students.list.length, 3);
  assert.deepEqual(r.students.left, [{ no: 1, name: '김하나', sid: '20301', state: '전출', at: TODAY }]);
  assert.equal(r.accounts.list.find((x) => x.sid === '20301').left, '전출');
  assert.equal(cell(srv.tab('학생'), '20301', '학적'), '전출');
  assert.equal(cell(users, '20301', '학적'), '전출', '계정 시트에 학적 열이 생긴다 (학업 관리가 읽는다)');
  // 들어올 수 없다 : 쓰던 표 · 새 로그인 · 교과 계정 · 학부모
  no(srv.call('me', {}, kim)); no(srv.call('me', {}, par));
  no(studentLogin(srv, '20301')); no(kLogin(srv, '20301', 'acct-pass-1')); no(srv.call('parent', { code }));
  // 알림이 가지 않는다 (그 학생 · 학부모 기기는 지운다)
  assert.deepEqual(ok(srv.call('t.devices', {}, T)).devices.filter((d) => /김하나/.test(d.who)), []);
  ok(srv.call('t.noticeSave', { notice: { title: '내일 소풍', important: true } }, T));
  // 대화 : 예전 것은 보이고 새로 보낼 수는 없다
  const room = ok(srv.call('t.rooms', {}, T)).rooms[0];
  assert.equal(room.left, '전출'); assert.equal(room.name, '김하나'); assert.equal(room.k, false);
  assert.equal(ok(srv.call('t.chat', { sid: '20301', who: 's' }, T)).list.length, 1);
  no(srv.call('t.chatSend', { sid: '20301', who: 's', text: '잘 가' }, T), /전출한 학생/);
  // 엑셀 · 붙여 넣기로 다시 들어오지 않는다
  assert.match(ok(srv.call('t.studentsPaste', { text: '1\t김하나\t20301' }, T)).skipped.join(), /전출/);
  // 되돌리기
  const b = ok(srv.call('t.studentState', { sid: '20301', state: '' }, T));
  assert.equal(b.students.list.length, 4); assert.equal(b.students.left.length, 0);
  assert.equal(cell(users, '20301', '학적'), '');
  ok(studentLogin(srv, '20301')); ok(srv.call('parent', { code }));
  assert.deepEqual(srv.errors, []);
});

test('전출 · 자퇴 : 수업만 듣는 학생도 (로그인 · 교과 앱 막힘)', () => {
  const { srv, T, users } = all();
  const k = ok(kLogin(srv, '10101', 'k-pass-123')).token;
  ok(srv.call('subject', { app: 'essay' }, k));
  ok(srv.call('t.studentState', { sid: '10101', state: '자퇴' }, T));
  assert.equal(cell(users, '10101', '학적'), '자퇴');
  no(srv.call('me', {}, k)); no(srv.call('subject', { app: 'essay' }, k)); no(kLogin(srv, '10101', 'k-pass-123'), /맞지 않습니다/);
  ok(srv.call('t.studentState', { sid: '10101', state: '' }, T));
  ok(kLogin(srv, '10101', 'k-pass-123'));
  no(srv.call('t.studentState', { sid: '10101', state: '전출' }, k), /선생님만|우리 반 학생만/);
  assert.deepEqual(srv.errors, []);
});

test('지우기 : 우리 반에서만 · 교과 계정까지, 출결 기록은 남는다', () => {
  const { srv, T, users } = all();
  ok(srv.call('t.save', { tab: 'attendance', row: { sid: '20301', date: TODAY, type: '결석', reason: '질병' } }, T));
  no(srv.call('t.studentDel', { sid: '20301' }, T), /무엇을 지울지/);
  let r = ok(srv.call('t.studentDel', { sid: '20301', cls: true }, T));
  assert.equal(r.students.list.length, 3);
  assert.ok(r.accounts.list.some((x) => x.sid === '20301'), '교과 계정은 그대로');
  assert.equal(ok(srv.call('t.list', { tab: 'attendance' }, T)).list.length, 1, '출결 기록은 남는다');
  r = ok(srv.call('t.studentDel', { sid: '20301', acc: true }, T));
  assert.equal(cell(users, '20301', '이름'), undefined);
  no(srv.call('t.studentDel', { sid: '20301', cls: true }, T), /명단에 없는/);
  assert.deepEqual(srv.errors, []);
});

test('수업 학생과 대화 : 비밀번호를 바꾼 학생만, 자기 방만, 알림은 그 학생에게만', () => {
  const { srv, T } = all();
  const subT = fakeSub('https://web.push.apple.com/');
  ok(srv.call('subscribe', { sub: subT, label: '선생님 폰' }, T));
  const k = ok(kLogin(srv, '10101', 'k-pass-123'));
  assert.equal(k.me.contact, true);
  const first = ok(kLogin(srv, '10102', '1234')).token;
  no(srv.call('chat', {}, first), /비밀번호를 바꾼 뒤/);
  no(srv.call('chatSend', { text: 'x' }, first), /비밀번호를 바꾼 뒤/);
  const sub = fakeSub(), subKim = fakeSub();
  ok(srv.call('subscribe', { sub, label: '폰' }, k.token));
  ok(srv.call('subscribe', { sub: subKim, label: '폰' }, ok(studentLogin(srv, '20301')).token));
  ok(srv.call('chatSend', { text: '수행평가 질문이요' }, k.token));
  assert.match(inboxOf(srv, subT).join('|'), /수행평가 질문/);
  const rooms = ok(srv.call('t.rooms', {}, T));
  assert.equal(rooms.unread, 1);
  assert.equal(rooms.rooms[0].k, true); assert.equal(rooms.rooms[0].name, '최수업'); assert.deepEqual(rooms.rooms[0].subjects, ['통합과학']);
  const c = ok(srv.call('t.chat', { sid: '10101', who: 's' }, T));
  assert.equal(c.list.length, 1); assert.equal(c.k, true); assert.equal(c.devices, 1);
  ok(srv.call('t.chatSend', { sid: '10101', who: 's', text: '교무실로 와요' }, T));
  assert.deepEqual(inboxOf(srv, sub), ['선생님 : 교무실로 와요']);
  assert.deepEqual(inboxOf(srv, subKim), []);
  assert.equal(ok(srv.call('many', { calls: [['chat']] }, k.token)).results[0].list.length, 2);
  // 학급 공지 알림은 수업 학생에게 가지 않는다
  ok(srv.call('t.noticeSave', { notice: { title: '학급 회의', important: true } }, T));
  assert.deepEqual(inboxOf(srv, sub), ['선생님 : 교무실로 와요']);
  assert.match(inboxOf(srv, subKim).join(), /학급 회의/);
  no(srv.call('t.chat', { sid: '10101', who: 'p' }, T), /없는 학생/);
  // 대화를 끄면 수업 학생도 못 쓴다
  ok(srv.call('t.settingsSave', { values: { '연락 받기': '끔' } }, T));
  assert.equal(ok(srv.call('me', {}, k.token)).me.contact, false);
  no(srv.call('chatSend', { text: '또' }, k.token), /받지 않습니다/);
  assert.deepEqual(srv.errors, []);
});

test('학부모(링크)도 출결 신청 · 상담 예약 : 저마다 하나, 적은 말은 서로 안 보임, 이름으로 들어온 학부모는 안 됨', () => {
  const { srv, T } = all();
  const kim = ok(studentLogin(srv, '20301')).token, lee = ok(studentLogin(srv, '20302')).token;
  const par = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  const subP = fakeSub(), subS = fakeSub();
  ok(srv.call('subscribe', { sub: subP, label: '폰' }, par)); ok(srv.call('subscribe', { sub: subS, label: '폰' }, kim));
  const me = ok(srv.call('me', {}, par)).me;
  assert.equal(me.att, true); assert.equal(me.counsel, true);
  // 출결 신청
  const a = ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서', text: '열이 납니다' }, par)).req;
  assert.equal(a.by, '학부모');
  no(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서' }, kim), /학부모님이 같은 알림/);
  const seen = ok(srv.call('attReqs', {}, kim)).list;
  assert.equal(seen.length, 1); assert.equal(seen[0].mine, false); assert.equal(seen[0].text, '', '학부모가 적은 말은 학생에게 안 보인다');
  assert.equal(ok(srv.call('attReqs', {}, par)).list[0].text, '열이 납니다');
  assert.equal(ok(srv.call('attReqs', {}, lee)).list.length, 0);
  no(srv.call('attReqCancel', { id: a.id }, kim), /내 알림만/);
  assert.equal(ok(srv.call('t.attReqs', {}, T)).list[0].by, '학부모');
  assert.equal(ok(srv.call('home', {}, par)).attWait, 1);
  ok(srv.call('t.attReqDo', { id: a.id, ok: true, reply: '쾌유를 빕니다', att: { reason: '질병' } }, T));
  assert.match(inboxOf(srv, subP).join(), /확인했습니다/); assert.deepEqual(inboxOf(srv, subS), []);
  assert.equal(ok(srv.call('t.list', { tab: 'attendance' }, T)).list[0].memo, '학부모 알림 · 아파서 : 열이 납니다');
  // 상담 : 학생과 학부모가 따로 하나씩
  ok(srv.call('t.counselOpen', { date: TMR, time: '15:00', len: 20, count: 3 }, T));
  const list = ok(srv.call('counsel', {}, par)).list;
  assert.equal(ok(srv.call('home', {}, par)).counselFree, 3);
  ok(srv.call('counselBook', { id: list[0].id, topic: '진로 걱정' }, par));
  const kv = ok(srv.call('counsel', {}, kim)).list[0];
  assert.equal(kv.mine, false); assert.equal(kv.taken, true); assert.equal(kv.topic, '');
  no(srv.call('counselBook', { id: list[0].id }, kim), /다른 사람이 예약/);
  no(srv.call('counselCancel', { id: list[0].id }, kim), /내 예약만/);
  ok(srv.call('counselBook', { id: list[1].id }, kim));
  no(srv.call('counselBook', { id: list[2].id }, par), /이미 예약한/);
  assert.equal(ok(srv.call('home', {}, par)).counsel.time, '15:00'); assert.equal(ok(srv.call('home', {}, kim)).counsel.time, '15:20');
  assert.deepEqual(ok(srv.call('t.counsel', {}, T)).list.map((c) => c.by), ['학부모', '학생', '']);
  assert.match(ok(srv.call('calendar', { from: TMR, to: TMR }, T)).events.filter((e) => e.kind === '상담')[0].title, /김하나 학부모/);
  ok(srv.call('t.counselDel', { id: list[0].id }, T));
  assert.match(inboxOf(srv, subP).join(), /취소되었습니다/); assert.deepEqual(inboxOf(srv, subS), []);
  assert.deepEqual(srv.errors, []);
});

test('다가오는 일정 : 한 달 안의 행사와 할 일이 홈에', () => {
  const { srv, T } = all();
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-25', title: '학부모 총회', target: '모두' } }, T));
  ok(srv.call('t.save', { tab: 'todos', row: { title: '시험 문제 내기', due: '2027-03-12' } }, T));
  ok(srv.call('t.save', { tab: 'todos', row: { title: '먼 일', due: '2027-05-12' } }, T));
  const h = ok(srv.call('t.home', {}, T));
  assert.ok(h.week.some((e) => e.title === '학부모 총회'));
  assert.deepEqual(h.soonTodos.map((t) => t.title), ['시험 문제 내기']);
  assert.equal(h.todos.length, 0, '오늘까지의 할 일은 예전 그대로 따로');
});

test('교과 계정을 지우면 : 수업 학생의 알림 기기는 지워지고, 우리 반 학생의 기기는 그대로', () => {
  const { srv, T } = all();
  const devs = () => ok(srv.call('t.devices', {}, T)).devices.length;
  const before = devs();
  ok(srv.call('subscribe', { sub: fakeSub(), label: '폰' }, ok(kLogin(srv, '10101', 'k-pass-123')).token));
  ok(srv.call('subscribe', { sub: fakeSub(), label: '폰' }, ok(studentLogin(srv, '20301')).token));
  assert.equal(devs(), before + 2);
  ok(srv.call('t.studentDel', { sid: '10101', acc: true }, T));
  assert.equal(devs(), before + 1, '한 명 지우기');
  ok(srv.call('t.accountsDel', { sids: ['20301'] }, T));
  assert.equal(devs(), before + 1, '우리 반 학생은 교과 계정만 지워도 기기가 남는다');
  assert.deepEqual(srv.errors, []);
});

test('공지 : 알림을 안 보내기로 하면 보내지 않고, 보낸 적이 있는지 알려 준다', () => {
  const { srv, T } = all();
  const kim = ok(studentLogin(srv, '20301')).token, sub = fakeSub();
  ok(srv.call('subscribe', { sub, label: '폰' }, kim));
  const a = ok(srv.call('t.noticeSave', { notice: { title: '조용한 공지', important: false } }, T));
  assert.equal(a.push, null); assert.deepEqual(inboxOf(srv, sub), []);
  assert.equal(ok(srv.call('t.noticeStatus', { id: a.notice.id }, T)).notice.pushed, '');
  ok(srv.call('t.noticeSave', { notice: { id: a.notice.id, title: '조용한 공지', important: true } }, T));
  assert.equal(inboxOf(srv, sub).length, 1);
  assert.match(ok(srv.call('t.noticeStatus', { id: a.notice.id }, T)).notice.pushed, /^O 2027/);
  ok(srv.call('t.noticeSave', { notice: { id: a.notice.id, title: '고친 공지', important: true } }, T));
  assert.equal(inboxOf(srv, sub).length, 1, '고쳐도 두 번 보내지 않는다');
});

test('학업 관리 기능 켜고 끄기 : 계정 시트에 적고, 학생에게 보이는 설명도 바뀐다', () => {
  const { srv, T, auth } = all();
  const k = ok(kLogin(srv, '10101', 'k-pass-123')).token;
  assert.deepEqual(ok(srv.call('t.acadFeats', {}, T)).off, []);
  ok(srv.call('t.acadFeats', { off: ['materials', 'nope'] }, T));
  const row = auth.data.find((r) => r[0] === 'academic_off');
  assert.deepEqual(JSON.parse(row[1]), ['materials']);
  assert.ok(auth.data.some((r) => r[0] === 'teacher_password'), '비밀번호 줄은 그대로');
  const app = () => ok(srv.call('me', {}, k)).me.subjects.find((a) => a.id === 'academic');
  assert.equal(app().desc, '과제 · 성적 · 생활기록부');
  assert.deepEqual(ok(srv.call('me', {}, T)).me.acadOff, ['materials']);
  ok(srv.call('t.acadFeats', { off: ['materials', 'assignments', 'scores', 'records'] }, T));
  assert.equal(app(), undefined, '모두 끄면 학생에게 학업 관리가 안 보인다');
  ok(srv.call('t.acadFeats', { off: [] }, T));
  assert.ok(app());
  assert.equal(auth.data.filter((r) => r[0] === 'academic_off').length, 1);
  no(srv.call('t.acadFeats', { off: [] }, k), /선생님만|우리 반 학생만/);
  // 연결이 없으면
  const alone = readyClass();
  assert.equal(ok(alone.srv.call('t.acadFeats', {}, alone.T)).on, false);
});

test('닫은 홈 안내 : 서버에 두어 다른 기기에서도 안 뜨고, 다시 켤 수 있다', () => {
  const { srv, T } = all();
  assert.equal(ok(srv.call('me', {}, T)).me.tipsOff, '');
  assert.equal(ok(srv.call('t.settingsSave', { values: { '닫은 홈 안내': '명단,알림' } }, T)).me.tipsOff, '명단,알림');
  assert.equal(ok(srv.call('me', {}, T)).me.tipsOff, '명단,알림');
  ok(srv.call('t.settingsSave', { values: { '닫은 홈 안내': '' } }, T));
  assert.equal(ok(srv.call('me', {}, T)).me.tipsOff, '');
  assert.equal(ok(srv.call('me', {}, ok(studentLogin(srv, '20301')).token)).me.tipsOff, undefined);
});
