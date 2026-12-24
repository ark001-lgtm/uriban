// 시험 : 1:1 대화 · 출결 신청 · 상담 예약 · 학급 달력 지정인 · 예시 학생 화면 (gas/Class.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';   // 가짜 서버의 지금 : 2027-03-02 09:00 (서울)

function people() {
  const { srv, T } = readyClass();
  const tok = {
    kim: ok(studentLogin(srv, '20301')).token,
    lee: ok(studentLogin(srv, '20302')).token,
    kimP: ok(srv.call('parent', { code: parentCode(srv, '20301') })).token,
  };
  const sub = {};
  for (const k of Object.keys(tok)) { sub[k] = fakeSub(); ok(srv.call('subscribe', { sub: sub[k], label: k }, tok[k])); }
  sub.T = fakeSub('https://web.push.apple.com/');
  ok(srv.call('subscribe', { sub: sub.T, label: '선생님 폰' }, T));
  const inbox = (k) => ok(srv.call('inbox', { endpoint: sub[k].endpoint })).msgs.map((m) => m.body);
  return { srv, T, tok, inbox };
}

test('대화 : 학생 · 학부모는 선생님하고만, 자기 방만 본다, 읽음 표시, 알림', () => {
  const { srv, T, tok, inbox } = people();
  ok(srv.call('chatSend', { text: '선생님 질문 있어요' }, tok.kim));
  ok(srv.call('chatSend', { text: '내일 상담 될까요?' }, tok.kimP));
  ok(srv.call('chatSend', { text: '건의합니다' }, tok.lee));
  // 학생 방과 학부모 방은 따로, 다른 학생 것은 안 보임
  assert.deepEqual(ok(srv.call('chat', {}, tok.kim)).list.map((m) => m.text), ['선생님 질문 있어요']);
  assert.deepEqual(ok(srv.call('chat', {}, tok.kimP)).list.map((m) => m.text), ['내일 상담 될까요?']);
  assert.deepEqual(ok(srv.call('chat', {}, tok.lee)).list.map((m) => m.text), ['건의합니다']);
  // 선생님 : 방 3개, 안 읽은 3
  let rooms = ok(srv.call('t.rooms', {}, T));
  assert.equal(rooms.rooms.length, 3);
  assert.equal(rooms.unread, 3);
  assert.equal(ok(srv.call('t.home', {}, T)).chatNew, 3);
  assert.match(inbox('T').join('|'), /선생님 질문 있어요/);
  // 선생님이 열면 읽음, 답하면 그 사람 기기에만 알림
  const room = ok(srv.call('t.chat', { sid: '20301', who: 'p' }, T));
  assert.equal(room.list.length, 1);
  assert.equal(ok(srv.call('t.rooms', {}, T)).unread, 2);
  ok(srv.call('t.chatSend', { sid: '20301', who: 'p', text: '네, 3시에 오세요' }, T));
  assert.deepEqual(inbox('kimP'), ['선생님 : 네, 3시에 오세요']);
  assert.deepEqual(inbox('kim'), []);
  const mine = ok(srv.call('chat', {}, tok.kimP));
  assert.equal(mine.list[1].t, true);
  assert.ok(mine.read >= mine.list[0].at, '선생님이 읽은 곳');
  // 학생은 선생님 기능 · 다른 방을 못 씀
  no(srv.call('t.chat', { sid: '20302', who: 's' }, tok.kim), /선생님만/);
  no(srv.call('t.chatSend', { sid: '20302', who: 's', text: 'x' }, tok.kim), /선생님만/);
  // 끄면 못 보냄
  ok(srv.call('t.settingsSave', { values: { '연락 받기': '끔' } }, T));
  no(srv.call('chatSend', { text: '또' }, tok.kim), /받지 않습니다/);
  rooms = ok(srv.call('t.rooms', {}, T));
  assert.equal(rooms.on, false);
  assert.deepEqual(srv.errors, []);
});

test('대화 : 미리 보기(선생님의 학생 화면 보기)는 읽기만, 읽음을 남기지 않는다', () => {
  const { srv, T, tok } = people();
  ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '안녕' }, T));
  const v = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T)).viewToken;
  assert.equal(ok(srv.call('chat', {}, v)).list.length, 1);
  no(srv.call('chatSend', { text: 'x' }, v), /미리 보기/);
  assert.equal(ok(srv.call('t.chat', { sid: '20301', who: 's' }, T)).read, '', '학생은 아직 안 읽음');
  // 앱을 열 때 미리 받아 두는 것(many)은 읽은 것이 아니다. 대화 화면을 열어야 읽음
  assert.equal(ok(srv.call('many', { calls: [['me'], ['chat']] }, tok.kim)).results[1].list.length, 1);
  assert.equal(ok(srv.call('t.chat', { sid: '20301', who: 's' }, T)).read, '', '미리 받아 두기만 했으면 아직 안 읽음');
  ok(srv.call('chat', {}, tok.kim));
  assert.notEqual(ok(srv.call('t.chat', { sid: '20301', who: 's' }, T)).read, '');
});

test('출결 알림 : 오늘 · 내일만, 같은 알림은 한 번, 표에 바로 적히고, 반려 · 취소하면 빠짐', () => {
  const { srv, T, tok, inbox } = people();
  no(srv.call('attReqSend', { date: '2027-03-04', type: '결석', why: '아파서' }, tok.kim), /오늘이나 내일/);
  no(srv.call('attReqSend', { date: '2027-03-01', type: '결석', why: '아파서' }, tok.kim), /오늘이나 내일/);
  no(srv.call('attReqSend', { date: TODAY, type: '놀기', why: '아파서' }, tok.kim), /골라/);
  const a = ok(srv.call('attReqSend', { date: TMR, type: '결석', why: '아파서', text: '독감' }, tok.kim)).req;
  no(srv.call('attReqSend', { date: TMR, type: '결석', why: '아파서' }, tok.kim), /이미/);
  const b = ok(srv.call('attReqSend', { date: TODAY, type: '지각', why: '기타', period: '1' }, tok.lee)).req;
  assert.match(inbox('T').join('|'), /3\/3 결석 · 아파서 : 독감/);
  const wait = ok(srv.call('t.list', { tab: 'attendance' }, T)).list;   // 선생님이 누르지 않아도 적혀 있다
  assert.deepEqual(wait.map((x) => [x.date, x.name, x.type, x.reason, x.by, x.check]).sort(), [[TODAY, '이두리', '지각', '기타', '학생', '확인 전'], [TMR, '김하나', '결석', '질병', '학생', '확인 전']]);
  assert.equal(ok(srv.call('attendance', {}, tok.kim)).list[0].wait, true);
  assert.equal(ok(srv.call('attReqs', {}, tok.kim)).list.length, 1, '내 것만');
  assert.equal(ok(srv.call('t.home', {}, T)).attNew, 2);
  // 확인 → 출결 기록
  const r = ok(srv.call('t.attReqDo', { id: a.id, ok: true, reply: '푹 쉬어', att: { reason: '질병', doc: '미제출' } }, T)).req;
  assert.equal(r.state, '확인');
  const att = ok(srv.call('t.list', { tab: 'attendance' }, T)).list;
  assert.equal(att.length, 2, '한 번 더 적히지 않는다');
  const one = att.find((x) => x.name === '김하나');
  assert.deepEqual([one.date, one.type, one.reason, one.doc, one.check], [TMR, '결석', '질병', '미제출', '확인']);
  assert.match(inbox('kim')[0], /확인했습니다 · 푹 쉬어/);
  assert.equal(ok(srv.call('attendance', {}, tok.kim)).list.length, 1);
  no(srv.call('attReqCancel', { id: a.id }, tok.kim), /이미 확인/);
  // 확인한 것을 반려로 바꾸면 출결 기록도 지운다
  ok(srv.call('t.attReqDo', { id: a.id, ok: false, reply: '서류가 필요해요' }, T));
  assert.deepEqual(ok(srv.call('t.list', { tab: 'attendance' }, T)).list.map((x) => x.name), ['이두리']);
  // 학생 취소 · 남의 것 취소 안 됨
  no(srv.call('attReqCancel', { id: b.id }, tok.kim), /내 알림만/);
  ok(srv.call('attReqCancel', { id: b.id }, tok.lee));
  assert.equal(ok(srv.call('t.list', { tab: 'attendance' }, T)).list.length, 0, '취소하면 표에서도 빠진다');
  assert.match(inbox('T').join('|'), /3\/2 지각 알림을 취소했습니다/);
  assert.equal(ok(srv.call('t.attReqs', {}, T)).waiting, 0);
  // 끄면
  ok(srv.call('t.settingsSave', { values: { '출결 신청': '끔' } }, T));
  no(srv.call('attReqSend', { date: TODAY, type: '조퇴', why: '아파서' }, tok.kim), /받지 않습니다/);
  assert.deepEqual(srv.errors, []);
});

test('상담 예약 : 선생님이 시간을 열고, 학생은 하나만 예약 · 취소, 남의 예약은 이름 없이', () => {
  const { srv, T, tok, inbox } = people();
  no(srv.call('t.counselOpen', { date: TMR, time: '25:00' }, T), /시각/);
  const o = ok(srv.call('t.counselOpen', { date: TMR, time: '15:00', len: 20, count: 3, place: '교무실' }, T));
  assert.equal(o.made, 3);
  assert.equal(ok(srv.call('t.counselOpen', { date: TMR, time: '15:40', len: 20, count: 2 }, T)).skipped, 1, '같은 시각은 두 번 안 만듦');
  ok(srv.call('t.counselOpen', { date: '2027-03-01', time: '15:00' }, T));   // 지난 시간
  const list = ok(srv.call('counsel', {}, tok.kim)).list;
  assert.deepEqual(list.map((c) => c.time), ['15:00', '15:20', '15:40', '16:00']);
  assert.equal(list[0].end, '15:20');
  ok(srv.call('counselBook', { id: list[0].id, topic: '진로' }, tok.kim));
  assert.match(inbox('T').join('|'), /3\/3 15:00 · 진로/);
  no(srv.call('counselBook', { id: list[1].id }, tok.kim), /이미 예약한/);
  no(srv.call('counselBook', { id: list[0].id }, tok.lee), /다른 사람이 예약/);
  const leeView = ok(srv.call('counsel', {}, tok.lee)).list[0];
  assert.equal(leeView.taken, true); assert.equal(leeView.topic, ''); assert.equal(leeView.name, undefined);
  assert.equal(ok(srv.call('home', {}, tok.kim)).counsel.time, '15:00');
  // 선생님 달력 · 홈에 보임 (학생 달력에는 안 보임)
  const tc = ok(srv.call('calendar', { from: TODAY, to: TMR }, T)).events.filter((e) => e.kind === '상담');
  assert.equal(tc.length, 1); assert.match(tc[0].title, /1번 김하나/);
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, tok.lee)).events.filter((e) => e.kind === '상담').length, 0);
  assert.equal(ok(srv.call('t.home', {}, T)).counselNext.length, 1);
  // 취소 → 다른 학생이 예약 → 선생님이 그 시간을 지우면 학생에게 알림
  no(srv.call('counselCancel', { id: list[0].id }, tok.lee), /내 예약만/);
  ok(srv.call('counselCancel', { id: list[0].id }, tok.kim));
  ok(srv.call('counselBook', { id: list[0].id }, tok.lee));
  ok(srv.call('t.counselMemo', { id: list[0].id, memo: '선생님만 보는 메모' }, T));
  assert.equal(ok(srv.call('counsel', {}, tok.lee)).list[0].memo, undefined, '메모는 학생에게 안 감');
  ok(srv.call('t.counselDel', { id: list[0].id }, T));
  assert.match(inbox('lee').join('|'), /15:00\) 이 취소되었습니다/);
  assert.equal(ok(srv.call('t.counsel', {}, T)).list.length, 4);
  // 지난 시간은 예약 못 함
  srv.advance(2 * 86400000);
  no(srv.call('counselBook', { id: list[1].id }, tok.kim), /지난 시간/);
  assert.deepEqual(srv.errors, []);
});

test('학급 달력 : 선생님 + 지정인만 넣고, 지정인은 자기 것만 고치고 지운다, 선생님만 일정은 학생에게 안 보임', () => {
  const { srv, T, tok, inbox } = people();
  no(srv.call('calSave', { row: { date: TMR, title: '체육복' } }, tok.kim), /선생님이 고른/);
  assert.equal(ok(srv.call('me', {}, tok.kim)).me.calEdit, false);
  ok(srv.call('t.calEditor', { sid: '20301', on: true }, T));
  assert.equal(ok(srv.call('me', {}, tok.kim)).me.calEdit, true);
  assert.equal(ok(srv.call('t.students', {}, T)).list.find((s) => s.sid === '20301').calEdit, true);
  const e = ok(srv.call('calSave', { row: { date: TMR, time: '08:30', title: '체육복', body: '준비물 https://example.com/a', target: '선생님' } }, tok.kim)).row;
  assert.equal(e.target, '모두', '지정인은 학급 달력에만');
  assert.match(inbox('T').join('|'), /3\/3 체육복/);
  const ev = ok(srv.call('calendar', { from: TODAY, to: TMR }, tok.lee)).events.find((x) => x.id === e.id);
  assert.equal(ev.by, '1번 김하나'); assert.equal(ev.mine, undefined);
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, tok.kim)).events.find((x) => x.id === e.id).mine, true);
  // 선생님 일정은 지정인이 못 고침
  const t = ok(srv.call('t.save', { tab: 'events', row: { date: TMR, title: '학부모 상담 준비', target: '선생님' } }, T)).row;
  assert.equal(t.by, '선생님');
  no(srv.call('calSave', { row: { id: t.id, date: TMR, title: '바꿈' } }, tok.kim), /내가 넣은/);
  no(srv.call('calDel', { id: t.id }, tok.kim), /내가 넣은/);
  assert.equal(ok(srv.call('calendar', { from: TODAY, to: TMR }, tok.kim)).events.filter((x) => x.kind === '선생님만').length, 0);
  ok(srv.call('calSave', { row: { id: e.id, date: TMR, title: '체육복 (긴팔)' } }, tok.kim));
  ok(srv.call('calDel', { id: e.id }, tok.kim));
  // 지정을 풀면 못 넣음, 예전 표는 그대로여도
  ok(srv.call('t.calEditor', { sid: '20301', on: false }, T));
  no(srv.call('calSave', { row: { date: TMR, title: 'x' } }, tok.kim), /선생님이 고른/);
  no(srv.call('calSave', { row: { date: TMR, title: 'x' } }, tok.kimP), /선생님이 고른/);
  assert.deepEqual(srv.errors, []);
});

test('화면 보기 : 명단이 비어 있어도 예시 학생으로 볼 수 있다 (보기만)', () => {
  const { srv, T } = readyClass({ roster: '1\t한사람\t29999' });
  const v = ok(srv.call('t.viewAs', { sid: 'demo', as: 's' }, T));
  assert.equal(v.name, '예시 학생');
  const me = ok(srv.call('me', {}, v.viewToken)).me;
  assert.equal(me.name, '예시 학생'); assert.equal(me.first, false);
  ok(srv.call('home', {}, v.viewToken));
  ok(srv.call('chat', {}, v.viewToken));
  no(srv.call('chatSend', { text: 'x' }, v.viewToken), /미리 보기/);
  const p = ok(srv.call('t.viewAs', { sid: 'demo', as: 'p' }, T)).viewToken;
  ok(srv.call('home', {}, p));
  no(srv.call('login', { sid: 'demo', h: 'x' }), /맞지 않습니다|학번/);
  assert.deepEqual(srv.errors, []);
});

test('학부모 학번 + 이름 로그인 : 공지 · 일정만, 출결 · 대화 · 읽음은 안 됨, 한 명에게 보내는 알림은 안 받음', () => {
  const { srv, T, tok, inbox } = people();
  assert.equal(ok(srv.call('hello', {})).pname, true, '기본은 켬');
  no(srv.call('pname', { sid: '20301', name: '김둘' }), /맞지 않습니다/);
  const q = ok(srv.call('pname', { sid: '20301', name: ' 김 하나 ' })).token;   // 띄어쓰기는 상관없음
  const me = ok(srv.call('me', {}, q)).me;
  assert.equal(me.role, 'q'); assert.equal(me.lite, true); assert.equal(me.name, '김하나');
  // 공지 : 학부모 공지는 보이고, 열어도 읽음을 남기지 않음
  const n = ok(srv.call('t.noticeSave', { notice: { title: '가정통신문 1', body: '내용', target: '학부모', kind: '가정통신문' } }, T)).notice;
  assert.ok(ok(srv.call('notices', {}, q)).list.some((x) => x.id === n.id));
  ok(srv.call('notice', { id: n.id }, q));
  assert.equal(srv.tab('공지 확인').getLastRow(), 1, '읽음 줄이 생기지 않음');
  ok(srv.call('calendar', {}, q));
  const home = ok(srv.call('home', {}, q));
  assert.equal(home.att, undefined, '홈에 출결 없음');
  // 막히는 것
  for (const a of ['attendance', 'chat', 'chatSend', 'answer', 'attReqs', 'counsel', 'contacts', 'password', 'calSave', 'seats']) {
    no(srv.call(a, { text: 'x', id: n.id }, q), /학부모 링크/);
  }
  const many = ok(srv.call('many', { calls: [['home', {}], ['attendance', {}]] }, q));
  assert.equal(many.results[0].ok, true); assert.equal(many.results[1].ok, false);
  // 알림 : 모두에게 보내는 것은 받고, 김하나 학부모에게만 보내는 것은 링크 학부모만
  const sq = fakeSub(); ok(srv.call('subscribe', { sub: sq, label: 'q' }, q));
  const qbox = () => ok(srv.call('inbox', { endpoint: sq.endpoint })).msgs.map((m) => m.body);
  ok(srv.call('t.send', { to: 'parents', body: '학부모 모두에게' }, T));
  ok(srv.call('t.send', { to: 'pick', sids: ['20301'], who: 'p', body: '김하나 학부모님께만' }, T));
  assert.deepEqual(qbox(), ['학부모 모두에게']);
  assert.ok(inbox('kimP').includes('김하나 학부모님께만'));
  // 선생님이 끄면 바로 끝
  ok(srv.call('t.settingsSave', { values: { '학부모 이름 로그인': '끔' } }, T));
  no(srv.call('home', {}, q), /학부모 링크/);
  no(srv.call('pname', { sid: '20301', name: '김하나' }), /들어올 수 없습니다/);
  // 학생 이름이 바뀌면 예전 표는 끝
  ok(srv.call('t.settingsSave', { values: { '학부모 이름 로그인': '켬' } }, T));
  const q2 = ok(srv.call('pname', { sid: '20302', name: '이두리' })).token;
  ok(srv.call('t.studentsPaste', { text: '2\t이두나\t20302' }, T));
  no(srv.call('home', {}, q2), /다시 로그인/);
  assert.deepEqual(srv.errors, []);
});

test('학부모 학번 + 이름 : 한 학번에 5번 틀리면 10분 막음', () => {
  const { srv } = readyClass();
  for (let i = 0; i < 5; i++) no(srv.call('pname', { sid: '20303', name: '아무개' }), /맞지 않습니다/);
  no(srv.call('pname', { sid: '20303', name: '박세나' }), /잠시 막았습니다/);
  ok(srv.call('pname', { sid: '20304', name: '최네모' }));
});

test('선생님 알림 : 기본은 이름 · 내용 없이 (수업 화면에 떠도 안전), 보임으로 바꾸면 내용', () => {
  const { srv, T } = readyClass({ hideAlerts: true });
  const s = ok(studentLogin(srv, '20301')).token;
  const sub = fakeSub('https://web.push.apple.com/');
  ok(srv.call('subscribe', { sub, label: '선생님 폰' }, T));
  const box = () => ok(srv.call('inbox', { endpoint: sub.endpoint })).msgs.map((m) => m.title + ' : ' + m.body);
  ok(srv.call('chatSend', { text: '비밀 이야기' }, s));
  ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서', text: '독감' }, s));
  const got = box().join('|');
  assert.doesNotMatch(got, /김하나|비밀 이야기|독감/);
  assert.match(got, /새 대화가 왔습니다/); assert.match(got, /출결 알림이 왔습니다/);
  ok(srv.call('t.settingsSave', { values: { '선생님 알림 내용': '보임' } }, T));
  ok(srv.call('chatSend', { text: '두 번째' }, s));
  assert.match(box().join('|'), /김하나.*두 번째|두 번째/);
});
