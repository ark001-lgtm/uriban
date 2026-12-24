// 시험 : 대화창 출결 알림 → 출결 표에 저절로, 학부모 전화 (12-24 선생님 요청, 1.13.0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyClass, fakeSub, studentLogin, parentCode } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const TODAY = '2027-03-02', TMR = '2027-03-03';
function all() {
  const { srv, T } = readyClass(); const s1 = ok(studentLogin(srv, '20301')).token, s2 = ok(studentLogin(srv, '20302')).token, p1 = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  const q1 = ok(srv.call('pname', { sid: '20301', name: '김하나' })).token;
  return { srv, T, s1, s2, p1, q1, att: () => ok(srv.call('t.list', { tab: 'attendance' }, T)).list };
}

test('대화창 출결 알림 : 보낸 말에 이어지거나 새 카드로, 표에는 한 줄만', () => {
  const { srv, T, s1, s2, p1, att } = all();
  const c0 = ok(srv.call('chat', {}, s1)); assert.equal(c0.att, true); assert.equal(c0.today, TODAY);
  // 말로 먼저 보내고 [네] → 그 말에 이어진다
  const m = ok(srv.call('chatSend', { text: '선생님 저 오늘 열이 나서 못 가요' }, s1)).msg;
  const r = ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서', mid: m.id }, s1)); assert.equal(r.msg.id, m.id); assert.equal(r.msg.att.type, '결석');
  let l = ok(srv.call('t.chat', { sid: '20301', who: 's' }, T)).list; assert.equal(l.length, 1); assert.equal(l[0].text, '선생님 저 오늘 열이 나서 못 가요'); assert.equal(l[0].att.state, '신청'); assert.equal(att().length, 1);
  // 단추로 알리면 카드가 새로 생긴다
  const b = ok(srv.call('attReqSend', { date: TMR, type: '지각', why: '집안 사정', period: '1', text: '병원에 들렀다 갑니다' }, s1)); assert.equal(b.msg.text, '[출결 알림] 3/3 지각 · 집안 사정 · 1교시 : 병원에 들렀다 갑니다');
  // 남의 말 · 선생님 말에는 이을 수 없다
  ok(srv.call('t.chatSend', { sid: '20302', who: 's', text: '무슨 일 있니?' }, T)); const tm = ok(srv.call('chat', {}, s2)).list[0].id;
  const x = ok(srv.call('attReqSend', { date: TODAY, type: '지각', why: '기타', mid: tm }, s2)); assert.notEqual(x.msg.id, tm); const y = ok(srv.call('attReqSend', { date: TMR, type: '지각', why: '기타', mid: m.id }, s2)); assert.notEqual(y.msg.id, m.id);
  // 선생님이 전화로 확인 → 카드와 표의 표시가 바뀐다
  const n = att().length; ok(srv.call('t.attReqDo', { id: r.req.id, ok: true, how: '전화' }, T)); assert.equal(att().length, n); assert.equal(att().find((a) => a.type === '결석').check, '전화 확인');
  assert.equal(ok(srv.call('chat', {}, s1)).list[0].att.state, '확인'); assert.equal(ok(srv.call('attendance', {}, s1)).list.find((a) => a.type === '결석').wait, undefined);
  // 학부모 방에는 학생 카드가 보이지 않는다
  assert.equal(ok(srv.call('chat', {}, p1)).list.length, 0); assert.deepEqual(srv.errors, []);
});

test('대화창 출결 알림 : 학생이 먼저 알린 것을 학부모가 또 알리면 학부모 확인이 된다', () => {
  const { srv, T, s1, p1, q1, att } = all();
  ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서', text: '비밀이에요' }, s1));
  const r = ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서', text: '열이 높습니다' }, p1)); assert.equal(r.both, true); assert.doesNotMatch(JSON.stringify(r), /비밀이에요/);
  assert.equal(att().length, 1); assert.equal(att()[0].check, '학부모 알림'); assert.equal(ok(srv.call('t.attReqs', {}, T)).list[0].check, '학부모 알림');
  const pc = ok(srv.call('chat', {}, p1)).list; assert.equal(pc.length, 1); assert.match(pc[0].text, /열이 높습니다/); assert.doesNotMatch(JSON.stringify(pc), /비밀이에요/);
  no(srv.call('attReqSend', { date: TODAY, type: '지각', why: '아파서' }, q1), /./);
});

test('대화창 출결 알림 : 선생님이 이미 적어 둔 것은 지우거나 겹쳐 적지 않는다, 대화를 꺼도 기록은 된다', () => {
  const { srv, T, s1, att } = all();
  ok(srv.call('t.save', { tab: 'attendance', row: { date: TODAY, sid: '20301', type: '결석', memo: '어머니와 통화' } }, T));
  const r = ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서' }, s1)); assert.equal(att().length, 1);
  ok(srv.call('attReqCancel', { id: r.req.id }, s1)); assert.equal(att().length, 1, '선생님이 적은 줄은 남는다'); assert.equal(att()[0].memo, '어머니와 통화');
  // 고쳐서 확인
  const b = ok(srv.call('attReqSend', { date: TMR, type: '결석', why: '아파서' }, s1)); ok(srv.call('t.attReqDo', { id: b.req.id, ok: true, att: { type: '지각', reason: '기타', period: '2' } }, T));
  assert.deepEqual(att().filter((a) => a.date === TMR).map((a) => [a.type, a.period, a.check]), [['지각', '2', '확인']]);
  // 표에서 그 줄을 지웠어도 확인할 수 있다
  const d = ok(srv.call('attReqSend', { date: TODAY, type: '조퇴', why: '아파서' }, s1)); ok(srv.call('t.del', { tab: 'attendance', id: att().find((a) => a.type === '조퇴').id }, T)); ok(srv.call('t.attReqDo', { id: d.req.id, ok: true }, T)); assert.equal(att().filter((a) => a.type === '조퇴').length, 1);
  srv.run("chatOn_ = function () { return false; }"); const c = ok(srv.call('attReqSend', { date: TODAY, type: '결과', why: '기타' }, s1)); assert.equal(c.msg, null); assert.ok(att().some((a) => a.type === '결과'));
  assert.deepEqual(srv.errors, []);
});

test('학부모 전화 : 선생님만, 번호 모양을 맞춰 두 개까지, 다른 요청에는 섞이지 않는다', () => {
  const { srv, T, s1, s2, p1, q1 } = all();
  no(srv.call('t.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '1234' }] }] }, T), /전화번호를 다시/);
  const r = ok(srv.call('t.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '01012345678' }, { who: '아버지', tel: '+82 10-8765-4321' }] }, { sid: '20302', tels: [{ who: '', tel: 1033334444 }] }, { sid: '없음', tels: [{ tel: '01000000000' }] }] }, T));
  assert.deepEqual(r.tels, { 20301: [{ who: '어머니', tel: '010-1234-5678' }, { who: '아버지', tel: '010-8765-4321' }], 20302: [{ who: '', tel: '010-3333-4444' }] });
  assert.equal(srv.run("[telFix_('0212345678'), telFix_('031-123-4567'), telFix_('050712345678'), telFix_('=1+1'), telFix_('')].join()"), '02-1234-5678,031-123-4567,0507-1234-5678,,');
  srv.cache.clear(); assert.deepEqual(ok(srv.call('t.tels', {}, T)).tels, r.tels, '시트에서 다시 읽어도 같다');
  for (const t of [s1, s2, p1, q1]) { no(srv.call('t.tels', {}, t), /선생님만|학부모 링크/); no(srv.call('t.telSave', { list: [] }, t), /선생님만|학부모 링크/); }
  ok(srv.call('attReqSend', { date: TODAY, type: '결석', why: '아파서' }, s1));
  const leak = /1234-5678|8765-4321|3333-4444|01012345678/;
  for (const [t, acts] of [[s1, ['me', 'home', 'chat', 'attendance', 'attReqs', 'contacts', 'board', 'calendar']], [p1, ['me', 'home', 'chat', 'attendance']], [q1, ['me', 'home']]]) for (const a of acts) assert.doesNotMatch(JSON.stringify(srv.call(a, {}, t)), leak, a);
  for (const a of ['t.home', 't.students', 't.attReqs', 't.rooms', 't.crecs', 'me']) assert.doesNotMatch(JSON.stringify(ok(srv.call(a, {}, T))), leak, a + ' : 기기에 저장되는 화면에는 넣지 않는다');
  assert.doesNotMatch(JSON.stringify(ok(srv.call('t.one', { sid: '20301' }, T))), leak);
  const v = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T)); no(srv.call('t.tels', {}, v.viewToken), /./);
  // 명단을 다시 붙여 넣어도 번호는 남고, 비우면 지운다
  ok(srv.call('t.studentSave', { sid: '20301', no: 1, name: '김하나' }, T)); assert.equal(ok(srv.call('t.tels', {}, T)).tels['20301'].length, 2);
  assert.equal(ok(srv.call('t.telSave', { list: [{ sid: '20301', tels: [] }] }, T)).tels['20301'], undefined); assert.deepEqual(srv.errors, []);
});
