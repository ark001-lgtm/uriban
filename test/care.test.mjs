// 시험 : 상담 기록 · 학생 한 명 모아 보기 · 걷을 것 · 과목별 공지 · 대화 빨간 점 (12-22, 1.9.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode, withSchool, clientHash, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';
const kLogin = (srv, sid, pw) => ok(srv.call('login', { sid, h: clientHash(sid, pw), sh: sha(pw) })).token;
const inboxOf = (srv, sub) => ok(srv.call('inbox', { endpoint: sub.endpoint })).msgs.map((m) => m.body);
const sub = (srv, tok) => { const s = fakeSub(); ok(srv.call('subscribe', { sub: s }, tok)); return s; };
/** 우리 반 네 명 + 교과 계정 (20301 물리학, 20302 물리학 · 통합과학, 10101 통합과학, 10102 처음 비밀번호) */
function all(opt) {
  const { srv, T } = readyClass(opt);
  const school = withSchool(srv, { key: 'abc123teacherhash', subjects: ['역학과 에너지', '물리학', '통합과학'],
    users: [['u1', '20301', '김하나', sha('a1-pass'), '물리학'], ['u2', '20302', '이두리', sha('a2-pass'), '물리학,통합과학'], ['u3', '10101', '최수업', sha('k-pass-123'), '통합과학'],
      ['u4', '10102', '정처음', sha('1234'), '물리학'], ['u0', '00000', '테스트 학생', sha('x'), '']] });
  const S = (sid) => ok(studentLogin(srv, sid)).token, P = (sid) => ok(srv.call('parent', { code: parentCode(srv, sid) })).token;
  return { srv, T, S, P, ...school };
}

test('상담 기록 : 쓰기 · 고치기 · 지우기, 예약한 상담의 기록과 한 목록, 선생님만', () => {
  const { srv, T, S, P } = all();
  const a = ok(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, time: '12:30', with: '학생', way: '만나서', topic: '진로', text: '물리학과에 관심\n비밀이야기' } }, T)).row;
  assert.equal(a.no, 1); assert.equal(a.name, '김하나'); assert.equal(a.text, '물리학과에 관심\n비밀이야기');
  ok(srv.call('t.crecSave', { row: { sid: '10101', date: '2027-03-01', way: '전화', with: '이상한 값', text: '수업 태도' } }, T));
  no(srv.call('t.crecSave', { row: { sid: '99999', date: TODAY, text: 'x' } }, T), /학생을 골라/);
  no(srv.call('t.crecSave', { row: { sid: '20301', date: '어제', text: 'x' } }, T), /상담한 날/);
  no(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, time: '25:00', text: 'x' } }, T), /시각/);
  no(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, text: ' ' } }, T), /내용/);
  // 예약한 상담에 적은 기록도 같은 목록에
  ok(srv.call('t.counselOpen', { date: TMR, time: '16:00', len: 20, count: 2, place: '교무실' }, T));
  const s1 = S('20301'), slots = ok(srv.call('counsel', {}, s1)).list;
  ok(srv.call('counselBook', { id: slots[0].id, topic: '성적' }, s1));
  ok(srv.call('t.counselMemo', { id: slots[0].id, memo: '예약 메모' }, T));
  let l = ok(srv.call('t.crecs', {}, T)).list;
  assert.deepEqual(l.map((x) => [x.date, x.name, x.slot, x.way, x.with]), [[TMR, '김하나', true, '예약 상담', '학생'], [TODAY, '김하나', false, '만나서', '학생'], ['2027-03-01', '최수업', false, '전화', '학생']]);
  assert.equal(l[2].k, true);
  const e = ok(srv.call('t.crecSave', { row: { ...a, text: '고친 글' } }, T)).row;
  assert.equal(e.id, a.id); assert.equal(e.text, '고친 글');
  // 학생 · 학부모 · 수업 학생은 읽을 길이 없다
  const p = P('20301'), k = kLogin(srv, '10101', 'k-pass-123');
  for (const tok of [s1, p, k]) {
    for (const act of ['t.crecs', 't.one', 't.crecSave', 't.crecDel', 't.collects', 't.collectMark', 't.year', 't.yearStart', 't.yearBack']) no(srv.call(act, { sid: '20301' }, tok), /선생님만|우리 반 학생만/);
    for (const act of ['me', 'home', 'counsel', 'notices', 'chat', 'attendance', 'calendar']) assert.doesNotMatch(JSON.stringify(srv.call(act, {}, tok)), /예약 메모|고친 글|수업 태도/, act);
  }
  ok(srv.call('t.crecDel', { id: a.id }, T));
  no(srv.call('t.crecDel', { id: a.id }, T), /없는 기록/);
  assert.equal(ok(srv.call('t.crecs', {}, T)).total, 2);
  assert.deepEqual(srv.errors, []);
});

test('상담 기록 : 예약을 풀거나 취소하거나 시간을 지워도 기록은 남고, 다음 학생에게 섞이지 않는다', () => {
  const { srv, T, S } = all();
  ok(srv.call('t.counselOpen', { date: TMR, time: '16:00', len: 20, count: 3 }, T));
  const s1 = S('20301'), s2 = S('20302'), id = ok(srv.call('counsel', {}, s1)).list.map((x) => x.id);
  ok(srv.call('counselBook', { id: id[0], topic: '첫 주제' }, s1));
  ok(srv.call('t.counselMemo', { id: id[0], memo: '하나의 기록' }, T));
  ok(srv.call('t.counselDel', { id: id[0], keep: true }, T));   // 예약만 풀기
  ok(srv.call('counselBook', { id: id[0] }, s2));
  let slot = ok(srv.call('t.counsel', {}, T)).list.find((x) => x.id === id[0]);
  assert.equal(slot.sid, '20302'); assert.equal(slot.memo, '', '앞 학생의 기록이 보이지 않음');
  let l = ok(srv.call('t.crecs', {}, T)).list;
  assert.deepEqual(l.map((x) => [x.sid, x.text, x.topic, x.slot]), [['20301', '하나의 기록', '첫 주제', false]]);
  ok(srv.call('t.counselMemo', { id: id[0], memo: '두리의 기록' }, T));
  ok(srv.call('counselCancel', { id: id[0] }, s2));   // 학생이 취소
  ok(srv.call('counselBook', { id: id[1] }, s1));
  ok(srv.call('t.counselMemo', { id: id[1], memo: '지울 시간의 기록' }, T));
  ok(srv.call('t.counselDel', { id: id[1] }, T));     // 시간을 지움
  l = ok(srv.call('t.crecs', {}, T)).list;
  assert.deepEqual(l.map((x) => x.sid + ' ' + x.text).sort(), ['20301 지울 시간의 기록', '20301 하나의 기록', '20302 두리의 기록']);
  // 예전 판에서 풀린 예약에 남아 있던 메모 : 새로 예약한 학생 것이 되지 않고 이름 없이 남는다
  srv.run(`withLock_(function () { update_('counsel', '${id[2]}', { memo: '옛 메모' }); })`);
  ok(srv.call('counselBook', { id: id[2] }, s2));
  assert.equal(ok(srv.call('t.counsel', {}, T)).list.find((x) => x.id === id[2]).memo, '');
  const old = ok(srv.call('t.crecs', {}, T)).list.find((x) => x.text === '옛 메모');
  assert.equal(old.sid, ''); assert.equal(old.k, false); assert.match(old.name, /예약이 풀린/);
  ok(srv.call('t.crecSave', { row: { ...old, sid: '20303' } }, T));   // 학생을 골라 줄 수 있다
  assert.equal(ok(srv.call('t.crecs', {}, T)).list.find((x) => x.text === '옛 메모').name, '박세나');
  assert.deepEqual(srv.errors, []);
});

test('한 명 모아 보기 : 출결 · 상담 · 대화 · 걷을 것 · 답 안 한 공지, 대화는 읽음으로 하지 않는다', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), p1 = P('20301');
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20301', type: '결석', reason: '질병', doc: '미제출', memo: '독감' } }, T));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20302', type: '지각' } }, T));
  ok(srv.call('attReqSend', { date: TMR, type: '조퇴', why: '아파서' }, s1));
  ok(srv.call('t.crecSave', { row: { sid: '20301', date: TODAY, text: '기록 하나' } }, T));
  ok(srv.call('t.crecSave', { row: { sid: '20302', date: TODAY, text: '남의 기록' } }, T));
  ok(srv.call('chatSend', { text: '선생님 안녕하세요' }, s1)); ok(srv.call('chatSend', { text: '학부모입니다' }, p1));
  const c = ok(srv.call('t.collectSave', { row: { title: '체험학습 동의서' } }, T)).row;
  ok(srv.call('t.noticeSave', { notice: { title: '동의해 주세요', body: 'x', target: '전체', ack: '동의' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '학부모만', body: 'x', target: '학부모', ack: '확인' } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '그냥 공지', body: 'x', target: '전체' } }, T));
  const o = ok(srv.call('t.one', { sid: '20301' }, T));
  assert.equal(o.who.name, '김하나'); assert.deepEqual(o.who.subjects, ['물리학']);
  assert.deepEqual(o.att.map((x) => [x.type, x.doc, x.memo, x.check]), [['조퇴', '', '학생 알림 · 아파서', '확인 전'], ['결석', '미제출', '독감', '']]); assert.equal(o.attWait, 1);
  assert.deepEqual(o.recs.map((x) => x.text), ['기록 하나']);
  assert.deepEqual(o.chat.map((x) => [x.who, x.total, x.unread, x.list[0].text]), [['s', 2, 2, '[출결 알림] 3/3 조퇴 · 아파서'], ['p', 1, 1, '학부모입니다']]);
  assert.equal(ok(srv.call('t.rooms', {}, T)).unread, 3, '모아 보기는 읽음으로 하지 않는다');
  assert.deepEqual(o.hand.map((x) => x.title).sort(), ['체험학습 동의서', '출결 서류 · 3/2 결석'].sort());
  assert.deepEqual(o.asks.map((x) => x.title + '/' + x.who).sort(), ['동의해 주세요/학부모', '동의해 주세요/학생', '학부모만/학부모']);
  const nid = o.asks.find((x) => x.title === '동의해 주세요').id;
  ok(srv.call('answer', { id: nid, answer: '동의' }, p1)); ok(srv.call('t.collectMark', { id: c.id, marks: { 20301: 'O' } }, T));
  const o2 = ok(srv.call('t.one', { sid: '20301' }, T));
  assert.deepEqual(o2.asks.map((x) => x.title + '/' + x.who).sort(), ['동의해 주세요/학생', '학부모만/학부모']);
  assert.equal(o2.hand.length, 1);
  // 수업만 듣는 학생 · 전출한 학생도
  const k = ok(srv.call('t.one', { sid: '10101' }, T));
  assert.equal(k.who.k, true); assert.equal(k.att, undefined); assert.equal(k.chat.length, 1); assert.deepEqual(k.who.subjects, ['통합과학']); assert.deepEqual(k.asks, []);
  ok(srv.call('t.studentState', { sid: '20302', state: '전출' }, T));
  assert.equal(ok(srv.call('t.one', { sid: '20302' }, T)).who.left, '전출');
  no(srv.call('t.one', { sid: '88888' }, T), /명단에 없는/);
  // 숨긴 기능은 빠진다
  ok(srv.call('t.settingsSave', { values: { '숨긴 기능': '상담, 대화, 걷을 것' } }, T));
  const h = ok(srv.call('t.one', { sid: '20301' }, T));
  assert.equal(h.recs, undefined); assert.equal(h.chat, undefined); assert.equal(h.hand, undefined); assert.ok(h.att);
  assert.deepEqual(srv.errors, []);
});

test('걷을 것 : 낸 사람 표시(두 기기에서 함께) · 해당 없음 · 안 낸 사람에게만 알림 · 끝내기', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), s2 = S('20302'), p2 = P('20302'), d1 = sub(srv, s1), d2 = sub(srv, s2), dp2 = sub(srv, p2);
  no(srv.call('t.collectSave', { row: { title: ' ' } }, T), /무엇을/);
  const c = ok(srv.call('t.collectSave', { row: { title: '체험학습 동의서', due: '2027-03-05', note: '도장' } }, T)).row;
  assert.equal(c.target, '우리 반'); assert.equal(c.share, false);
  // 한 기기는 1번, 다른 기기는 3번을 눌러도 서로 지우지 않는다
  ok(srv.call('t.collectMark', { id: c.id, marks: { 20301: 'O' } }, T));
  let r = ok(srv.call('t.collectMark', { id: c.id, marks: { 20303: 'O', 20304: '-', 'x y': 'O' } }, T)).row;
  assert.deepEqual(r.done, { 20301: '3/2', 20303: '3/2' }); assert.deepEqual(r.skip, { 20304: '' });
  // 처음에는 학생 화면에 안 보인다
  assert.deepEqual(ok(srv.call('home', {}, s2)).hand, []);
  ok(srv.call('t.collectSave', { row: { ...c, share: true } }, T));
  assert.deepEqual(ok(srv.call('home', {}, s2)).hand.map((x) => [x.title, x.due, x.note]), [['체험학습 동의서', '2027-03-05', '도장']]);
  assert.equal(ok(srv.call('home', {}, p2)).hand.length, 1);
  assert.deepEqual(ok(srv.call('home', {}, s1)).hand, [], '낸 학생에게는 안 보임');
  assert.equal(ok(srv.call('t.home', {}, T)).collects.first.left, 1);
  let m = ok(srv.call('t.collectRemind', { id: c.id, who: 's' }, T));
  assert.equal(m.people, 1); assert.equal(m.sent, 1);
  assert.match(inboxOf(srv, d2)[0], /체험학습 동의서 \(3\/5까지\)/); assert.deepEqual(inboxOf(srv, d1), []); assert.deepEqual(inboxOf(srv, dp2), []);
  m = ok(srv.call('t.collectRemind', { id: c.id, who: 'sp' }, T));
  assert.equal(m.people, 2); assert.equal(inboxOf(srv, dp2).length, 1);
  // 표시 지우기 · 모두 냄 · 끝내기
  r = ok(srv.call('t.collectMark', { id: c.id, marks: { 20301: '', 20302: 'O' } }, T)).row;
  assert.deepEqual(Object.keys(r.done).sort(), ['20302', '20303']);
  ok(srv.call('t.collectMark', { id: c.id, marks: { 20301: 'O' } }, T));
  no(srv.call('t.collectRemind', { id: c.id, who: 's' }, T), /모두 냈습니다/);
  r = ok(srv.call('t.collectState', { id: c.id }, T)).row; assert.equal(r.closed, true);
  assert.equal(ok(srv.call('t.home', {}, T)).collects.n, 0);
  r = ok(srv.call('t.collectState', { id: c.id, closed: false }, T)).row; assert.equal(r.closed, false); assert.equal(Object.keys(r.done).length, 3, '끝내도 표시는 남음');
  ok(srv.call('t.collectDel', { id: c.id }, T)); no(srv.call('t.collectDel', { id: c.id }, T), /없는 것/);
  assert.deepEqual(srv.errors, []);
});

test('걷을 것 : 출결 서류(미제출)를 한 곳에서, 수업에서 걷는 것은 그 과목 학생에게만', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), p1 = P('20301'), k = kLogin(srv, '10101', 'k-pass-123');
  const d1 = sub(srv, s1), dk = sub(srv, k), dp = sub(srv, p1);
  const a = ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20301', type: '결석', doc: '미제출' } }, T)).row;
  let l = ok(srv.call('t.collects', {}, T));
  assert.deepEqual(l.docs.map((x) => [x.no, x.name, x.type, x.date]), [[1, '김하나', '결석', TODAY]]);
  assert.match(ok(srv.call('home', {}, s1)).hand[0].title, /출결 서류 · 3\/2 결석/);
  assert.equal(ok(srv.call('t.home', {}, T)).collects.docs, 1);
  ok(srv.call('t.collectRemind', { docs: true, who: 'p' }, T));
  assert.match(inboxOf(srv, dp)[0], /출결 서류/); assert.deepEqual(inboxOf(srv, d1), []);
  no(srv.call('t.attDoc', { id: a.id, doc: '몰라' }, T), /골라/);
  ok(srv.call('t.attDoc', { id: a.id, doc: '제출' }, T));
  assert.equal(ok(srv.call('t.collects', {}, T)).docs.length, 0); assert.deepEqual(ok(srv.call('home', {}, s1)).hand, []);
  no(srv.call('t.collectRemind', { docs: true }, T), /모두 냈습니다/);
  // 수업 (통합과학 : 우리 반 20302 + 수업만 듣는 10101)
  no(srv.call('t.collectSave', { row: { title: 'x', target: '수업:없는 과목' } }, T), /과목을/);
  const c = ok(srv.call('t.collectSave', { row: { title: '실험 보고서', target: '수업:통합과학', share: true } }, T)).row;
  l = ok(srv.call('t.collects', {}, T));
  assert.deepEqual(l.groups[c.target].map((x) => [x.sid, x.k]), [['20302', false], ['10101', true]]); assert.equal(l.groups['우리 반'].length, 4);
  assert.deepEqual(ok(srv.call('me', {}, k)).me.hand.map((x) => x.title), ['실험 보고서']);
  assert.deepEqual(ok(srv.call('home', {}, s1)).hand, []); assert.equal(ok(srv.call('home', {}, S('20302'))).hand.length, 1);
  const m = ok(srv.call('t.collectRemind', { id: c.id, who: 'sp' }, T));
  assert.equal(m.people, 2, '학부모에게는 보내지 않는다'); assert.equal(inboxOf(srv, dk).length, 1);
  assert.deepEqual(srv.errors, []);
});

test('과목별 공지 : 그 과목을 듣는 학생(우리 반 · 수업만)에게만 보이고 알림도 그 학생들에게만', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), s3 = S('20303'), p1 = P('20301'), k = kLogin(srv, '10101', 'k-pass-123');
  const d1 = sub(srv, s1), d3 = sub(srv, s3), dp = sub(srv, p1), dk = sub(srv, k);
  no(srv.call('t.noticeSave', { notice: { title: 'x', target: '수업:' } }, T), /과목을/);
  no(srv.call('t.noticeSave', { notice: { title: 'x', target: '수업:없는 과목' } }, T), /과목을/);
  const a = ok(srv.call('t.noticeSave', { notice: { title: '물리 수행', body: '가져오세요', target: '수업:물리학,없는 과목', ack: '확인', important: true } }, T));
  assert.equal(a.notice.target, '수업:물리학', '없는 과목은 뺀다');
  ok(srv.call('t.noticeSave', { notice: { title: '통합 수행', body: 'x', target: '수업:통합과학', important: true } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '모두에게', body: 'x', target: '전체' } }, T));
  const titles = (tok) => ok(srv.call('notices', {}, tok)).list.map((x) => x.title).sort().join();
  assert.equal(titles(s1), '모두에게,물리 수행'); assert.equal(titles(s3), '모두에게'); assert.equal(titles(p1), '모두에게', '학부모에게는 안 보임');
  assert.equal(titles(k), '통합 수행', '수업만 듣는 학생은 과목 공지만');
  assert.equal(inboxOf(srv, d1).length, 1); assert.deepEqual(inboxOf(srv, d3), []); assert.deepEqual(inboxOf(srv, dp), []); assert.match(inboxOf(srv, dk)[0], /통합 수행/);
  // 주소를 알아도 남의 과목 공지는 못 연다
  const pid = a.notice.id;
  no(srv.call('notice', { id: pid }, s3), /없거나/); no(srv.call('notice', { id: pid }, p1), /없거나/); no(srv.call('notice', { id: pid }, k), /없거나/); no(srv.call('answer', { id: pid, answer: '확인' }, k), /없거나/);
  assert.equal(ok(srv.call('notice', { id: pid }, s1)).notice.body, '가져오세요');
  // 읽음 표 : 듣는 학생만 (우리 반 2명 + 수업만 1명)
  let st = ok(srv.call('t.noticeStatus', { id: pid }, T));
  assert.deepEqual(st.people.map((x) => [x.sid, x.k]), [['20301', false], ['20302', false], ['10102', true]]);
  assert.equal(st.people[0].s.answer, '읽음'); assert.equal(st.people[0].sDev, 1);
  assert.equal(ok(srv.call('t.notices', {}, T)).list.find((x) => x.id === pid).students, 3);
  ok(srv.call('answer', { id: pid, answer: '확인' }, s1));
  const m = ok(srv.call('t.remind', { id: pid }, T)); assert.equal(m.people, 2); assert.deepEqual(m.noDevice, ['2번 이두리', '정처음']);
  // 수강 과목을 바꾸면 바로
  ok(srv.call('t.accountsSave', { how: 'set', list: [{ sid: '20301', name: '김하나', subjects: ['통합과학'] }] }, T));
  assert.equal(titles(s1), '모두에게,통합 수행');
  // 알림만 보내기도 과목으로
  const q = ok(srv.call('t.send', { to: 'subj', subjects: ['통합과학'], body: '내일 실험복' }, T)); assert.equal(q.people, 3); assert.equal(q.sent, 2);
  assert.match(inboxOf(srv, dk)[0], /실험복/); no(srv.call('t.send', { to: 'subj', subjects: [], body: 'x' }, T), /과목을/);
  // 예약 공지 · 되돌아온 '수업:' (과목이 빈 것)은 아무에게도 안 보인다
  srv.run(`withLock_(function () { update_('notices', '${pid}', { target: '수업:' }); })`);
  for (const t of [s1, s3, p1, k]) assert.doesNotMatch(titles(t), /물리 수행/);
  assert.deepEqual(srv.errors, []);
});

test('학생 골라서 : 우리 반이 아니라 수업만 듣는 학생도 고를 수 있다 (공지 · 알림 · 읽음 표 · 다시 알림)', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), p1 = P('20301'), k = kLogin(srv, '10101', 'k-pass-123'), k2 = kLogin(srv, '10102', '1234');
  const dk = sub(srv, k), d1 = sub(srv, s1);
  const n = ok(srv.call('t.noticeSave', { notice: { title: '보충 안내', body: '내용', pick: { who: 'sp', sids: ['10101', '20301', '77777'] }, important: true, ack: '확인' } }, T)).notice;
  assert.equal(n.to, '고른 학생 · 학부모 2명');
  const titles = (tok) => ok(srv.call('notices', {}, tok)).list.map((x) => x.title).join();
  assert.equal(titles(k), '보충 안내'); assert.equal(titles(s1), '보충 안내'); assert.equal(titles(p1), '보충 안내'); assert.equal(titles(k2), '', '고르지 않은 수업 학생에게는 안 보임');
  no(srv.call('notice', { id: n.id }, k2), /없거나/);
  assert.equal(inboxOf(srv, dk).length, 1); assert.equal(inboxOf(srv, d1).length, 1);
  assert.doesNotMatch(JSON.stringify(ok(srv.call('notice', { id: n.id }, k))), /20301|고름 학생/, '다른 학생의 학번이 없음');
  ok(srv.call('answer', { id: n.id, answer: '확인' }, k));
  const st = ok(srv.call('t.noticeStatus', { id: n.id }, T)); assert.deepEqual(st.people.map((x) => [x.sid, x.k]), [['20301', false], ['10101', true]]); assert.equal(st.people[1].s.answer, '확인'); assert.equal(st.people[1].sDev, 1);
  assert.equal(ok(srv.call('t.remind', { id: n.id }, T)).people, 2, '수업 학생은 답했고, 하나와 하나 학부모만 남음');
  // 알림만 보내기
  const r = ok(srv.call('t.send', { to: 'pick', sids: ['10101', '10102', '20301'], who: 'sp', body: '교무실로' }, T));
  assert.equal(r.sent, 2); assert.match(inboxOf(srv, dk)[0], /교무실로/); assert.equal(r.noDevice.length, 2); assert.ok(r.noDevice.some((x) => /하나 학부모/.test(x)));
  no(srv.call('t.send', { to: 'pick', sids: ['10101'], who: 'p', body: 'x' }, T), /학부모 연결이 없습니다/);
  assert.deepEqual(ok(srv.call('t.one', { sid: '10101' }, T)).asks, []); assert.deepEqual(srv.errors, []);
});

test('공지 대상 고르기 : 고른 학생 · 학부모에게만 보이고, 누구를 골랐는지는 선생님만 안다', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), s2 = S('20302'), s3 = S('20303'), p1 = P('20301'), p2 = P('20302'), k = kLogin(srv, '10101', 'k-pass-123');
  const q1 = ok(srv.call('pname', { sid: '20301', name: '김하나' })).token;
  const d1 = sub(srv, s1), d3 = sub(srv, s3), dp = sub(srv, p1), dq = sub(srv, q1);
  no(srv.call('t.noticeSave', { notice: { title: 'x', pick: { who: 's', sids: [] } } }, T), /받을 학생/);
  no(srv.call('t.noticeSave', { notice: { title: 'x', pick: { who: 's', sids: ['99999'] } } }, T), /받을 학생/);
  no(srv.call('t.noticeSave', { notice: { title: 'x', pick: { who: 'p', sids: ['10101'] } } }, T), /받을 학생/);   // 수업 학생은 학부모 연결이 없다
  const n = ok(srv.call('t.noticeSave', { notice: { title: '둘만', body: '내용', pick: { who: 's', sids: ['20301', '20302', '20301', '99999'] }, important: true, ack: '확인' } }, T)).notice;
  assert.equal(n.to, '고른 학생 2명');
  ok(srv.call('t.noticeSave', { notice: { title: '하나네', body: '상담 안내', pick: { who: 'sp', sids: ['20301'] }, important: true } }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '두리 학부모', body: 'x', pick: { who: 'p', sids: ['20302'] } } }, T));
  const titles = (tok) => ok(srv.call('notices', {}, tok)).list.map((x) => x.title).sort().join();
  assert.equal(titles(s1), '둘만,하나네'); assert.equal(titles(s2), '둘만'); assert.equal(titles(s3), ''); assert.equal(titles(p1), '하나네'); assert.equal(titles(p2), '두리 학부모');
  assert.equal(titles(q1), '', '학번과 이름으로 들어온 학부모에게는 안 보임'); assert.equal(titles(k), '');
  no(srv.call('notice', { id: n.id }, s3), /없거나/); no(srv.call('notice', { id: n.id }, p1), /없거나/); no(srv.call('answer', { id: n.id, answer: '확인' }, s3), /없거나/);
  for (const [a, b] of [['notices', {}], ['home', {}], ['notice', { id: n.id }]]) assert.doesNotMatch(JSON.stringify(ok(srv.call(a, b, s1))), /20302|고름 학생/, a + ' : 다른 학생의 학번이 없음');
  assert.equal(inboxOf(srv, d1).length, 2); assert.deepEqual(inboxOf(srv, d3), []); assert.equal(inboxOf(srv, dp).length, 1); assert.deepEqual(inboxOf(srv, dq), []);
  const l = ok(srv.call('t.notices', {}, T)).list.find((x) => x.id === n.id); assert.deepEqual(l.pick, { who: 's', sids: ['20301', '20302'] }); assert.equal(l.students, 2);
  const st = ok(srv.call('t.noticeStatus', { id: n.id }, T)); assert.deepEqual(st.people.map((x) => x.sid), ['20301', '20302']); assert.equal(st.notice.roles, 's');
  ok(srv.call('answer', { id: n.id, answer: '확인' }, s1)); assert.equal(ok(srv.call('t.remind', { id: n.id }, T)).people, 1);
  // 모아 보기 : 그 학생이 받는 것만
  assert.deepEqual(ok(srv.call('t.one', { sid: '20302' }, T)).asks.map((x) => x.title + '/' + x.who), ['둘만/학생']); assert.deepEqual(ok(srv.call('t.one', { sid: '20303' }, T)).asks, []);
  // 대상을 나중에 바꿀 수 있고, 알아볼 수 없는 대상은 아무에게도 안 보인다
  ok(srv.call('t.noticeSave', { notice: { id: n.id, title: '둘만', body: '내용', target: '학생' } }, T)); assert.equal(titles(s3), '둘만');
  srv.run(`withLock_(function () { update_('notices', '${n.id}', { target: '고름20301' }); })`);
  assert.doesNotMatch(titles(s1) + titles(s3), /둘만/);
  assert.deepEqual(srv.errors, []);
});

test('대화 빨간 점 : 선생님이 보낸 말을 아직 안 봤으면 수가 오고, 열면 0', () => {
  const { srv, T, S, P } = all();
  const s1 = S('20301'), s2 = S('20302'), p1 = P('20301'), k = kLogin(srv, '10101', 'k-pass-123');
  const n = (tok) => ok(srv.call('me', {}, tok)).me.chatNew;
  assert.equal(n(s1), 0);
  srv.advance(1000); ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '하나야' }, T)); srv.advance(1000); ok(srv.call('t.chatSend', { sid: '20301', who: 's', text: '내일 보자' }, T)); ok(srv.call('t.chatSend', { sid: '10101', who: 's', text: '수업 이야기' }, T));
  assert.equal(n(s1), 2); assert.equal(n(s2), 0); assert.equal(n(p1), 0, '학부모 방은 따로'); assert.equal(n(k), 1);
  ok(srv.call('many', { calls: [['chat', {}]] }, s1)); assert.equal(n(s1), 2, '미리 받아 두기는 읽음이 아님');
  assert.equal(ok(srv.call('home', {}, s1)).me.chatNew, 2);
  ok(srv.call('chat', {}, s1)); assert.equal(n(s1), 0);
  srv.advance(1000); ok(srv.call('chatSend', { text: '네' }, s1)); assert.equal(n(s1), 0, '내가 보낸 말은 세지 않음');
  assert.equal(ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('1234') })).me.chatNew, 0);
  ok(srv.call('t.settingsSave', { values: { '연락 받기': '끔' } }, T)); assert.equal(n(k), 0, '대화를 끄면 점도 없음');
  assert.deepEqual(srv.errors, []);
});

test('시트의 줄이 다 차도(1000줄) 이어서 쓴다', () => {
  const { srv, S } = all(); const s1 = S('20301');
  const sh = srv.tab('대화'); ok(srv.call('chatSend', { text: '하나' }, s1));
  const head = sh.data[0]; while (sh.data.length < 1000) sh.data.push(head.map((_, j) => (j === 0 ? 'x' + sh.data.length : j === 1 ? '2027-01-01 00:00:00' : 'z')));
  srv.cache.clear();
  ok(srv.call('chatSend', { text: '천 번째 다음' }, s1)); ok(srv.call('chatSend', { text: '그다음' }, s1));
  assert.equal(ok(srv.call('chat', {}, s1)).list.length, 3); assert.deepEqual(srv.errors, []);
});
