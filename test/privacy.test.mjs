// 시험 : 개인정보 처리방침 · 지난 학기 보관 기간 · 지우기 · 파기 기록 · 개인정보 요청 (2026-12-29 학운위 점검표)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readyClass, studentLogin, parentCode } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('처리방침에 채울 것 : 로그인 없이 보이고, 학생 정보는 하나도 없다', () => {
  const { srv, T } = readyClass();
  let r = ok(srv.call('privacy', {}));
  assert.deepEqual(Object.keys(r).sort(), ['contact', 'from', 'keep', 'now', 'officer', 'ok', 'school', 'version'].filter((k) => k in r).sort());
  assert.equal(r.officer, ''); assert.equal(r.contact, ''); assert.equal(r.from, ''); assert.equal(r.keep, '1년');
  ok(srv.call('t.settingsSave', { values: { '개인정보 보호책임자': '교감 · 031-000-0000', '개인정보 담당자': '과학과 교무실 · 031-000-0001', '처리방침 시행일': '2027-03-02', '지난 학기 보관': '졸업까지' } }, T));
  r = ok(srv.call('privacy', {}));
  assert.equal(r.officer, '교감 · 031-000-0000'); assert.equal(r.contact, '과학과 교무실 · 031-000-0001'); assert.equal(r.from, '2027-03-02'); assert.equal(r.keep, '졸업까지');
  assert.doesNotMatch(JSON.stringify(r), /이두리|박세나|최네모|2030\d/);
  ok(srv.call('t.settingsSave', { values: { '처리방침 시행일': '곧', '지난 학기 보관': '영원히' } }, T));
  r = ok(srv.call('privacy', {})); assert.equal(r.from, '', '날짜가 아니면 초안으로'); assert.equal(r.keep, '1년', '모르는 값이면 1년');
  assert.deepEqual(srv.errors, []);
});

test('보관이 끝나는 날 : 학년도의 끝(2월 말)부터', () => {
  const { srv, T } = readyClass();
  const until = (at, name, rule) => { ok(srv.call('t.settingsSave', { values: { '지난 학기 보관': rule } }, T)); return srv.run(`MEMO_ = {}; keepUntil_({ at: '${at}', name: '${name}' })`); };
  assert.equal(until('2027-03-02', '2026학년도 2학년 3반', '학년 끝'), '2027-02-28');
  assert.equal(until('2027-03-02', '2026학년도 2학년 3반', '1년'), '2028-02-29');
  assert.equal(until('2027-03-02', '2026학년도 2학년 3반', '졸업까지'), '2028-02-29', '2학년 → 다음 해가 3학년');
  assert.equal(until('2027-03-02', '2026학년도 1학년 3반', '졸업까지'), '2029-02-28');
  assert.equal(until('2026-08-20', '2026학년도 1학기 3학년 1반', '졸업까지'), '2027-02-28', '여름에 끝낸 1학기도 그 학년도의 끝까지');
  assert.equal(until('2026-08-20', '2026학년도 1학기 우리 반', '졸업까지'), '2028-02-29', '학년을 모르면 1년');
});

test('지난 학기 지우기 : 선생님만, 사본과 옛 시트만 휴지통으로 가고 지금 기록은 그대로, 파기 기록에 남는다', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  ok(srv.call('t.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '결석', reason: '질병' } }, T));
  const T2 = ok(srv.call('t.termStart', { label: '2026학년도 2학기 2학년 3반', chat: true, recs: true }, T)).token || T;
  const y = ok(srv.call('t.year', {}, T2)).years[0];
  assert.equal(y.until, '2028-02-29'); assert.equal(y.over, false);
  no(srv.call('t.pastDel', { id: y.id }, kim)); no(srv.call('t.pastDel', { id: y.id }));
  no(srv.call('t.pastDel', { id: '없는것' }, T2), /찾지 못/);
  const now = srv.props.get('sheet'), before = JSON.stringify(srv.books.get(now).sheets.map((s) => s.data));
  const saved = JSON.parse(srv.props.get('years'))[0];
  const r = ok(srv.call('t.pastDel', { id: y.id }, T2));
  assert.equal(r.missing, 0); assert.deepEqual(r.year.years, []);
  assert.ok(srv.trash.has(saved.id) && srv.trash.has(saved.copy), '사본과 보관한 시트가 휴지통에'); assert.ok(!srv.trash.has(now), '지금 시트는 그대로');
  assert.equal(JSON.stringify(srv.books.get(now).sheets.map((s) => s.data)), before);
  assert.equal(ok(srv.call('me', {}, T2)).me.past, undefined, '지난 학기 고르기도 사라짐');
  let log = ok(srv.call('t.settings', {}, T2)).purges;
  assert.equal(log.length, 1); assert.match(log[0].what, /우리 반 앱 · 2026학년도 2학기/); assert.match(log[0].why, /먼저/);
  no(srv.call('t.purgeAdd', { what: ' ' }, T2), /무엇을/);
  log = ok(srv.call('t.purgeAdd', { what: '학업 관리 · 2026학년도 3학년 과제' }, T2)).purges;
  assert.equal(log.length, 2); assert.equal(log[0].what, '학업 관리 · 2026학년도 3학년 과제', '새것이 위'); assert.match(log[0].why, /기간/);
  for (let i = 0; i < 60; i++) ok(srv.call('t.purgeAdd', { what: '가'.repeat(60) + i }, T2));
  assert.ok(Buffer.byteLength(srv.props.get('purges')) < 9000, '속성 하나의 한계(9KB)를 넘지 않음');
  assert.deepEqual(srv.errors, []);
});

test('보관 기간이 지난 학기는 표시되고, 저절로 지워지지는 않는다', () => {
  const { srv, T } = readyClass();
  ok(srv.call('t.termStart', { label: '2026학년도 2학기 2학년 3반' }, T));
  srv.advance(2 * 366 * 86400000);
  srv.run('MEMO_ = {}; tick()');
  const y = JSON.parse(srv.run('MEMO_ = {}; JSON.stringify(tYear_())')).years;
  assert.equal(y.length, 1, '선생님이 지우기 전에는 남아 있음'); assert.equal(y[0].over, true);
});

test('개인정보 요청은 선생님과의 대화로 간다 (학생 · 학부모)', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token, par = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  ok(srv.call('chatSend', { text: '[개인정보 요청 · 열람] 앱에 있는 정보를 보여 주세요' }, kim));
  ok(srv.call('chatSend', { text: '[개인정보 요청 · 정정] 3월 5일 출결' }, par));
  const rooms = JSON.stringify(ok(srv.call('t.rooms', {}, T)));
  assert.match(rooms, /개인정보 요청/);
});

test('처리방침 화면 : 필수기준 다섯 가지가 모두 있고, 화면 · 서비스 워커 · 교과 앱이 같은 곳을 가리킨다', () => {
  const p = read('privacy/index.html'), text = p.replace(/<[^>]+>/g, ' ');
  for (const w of ['처리 목적', '처리하는 항목과 보유 기간', '파기 절차와 방법', '제3자 제공', '처리 위탁과 국외 보관', '안전하게 지키는 방법', '열람', '정정', '삭제', '처리정지', '만 14세 미만', '법정대리인의 동의', '보호책임자', '담당자']) assert.ok(text.includes(w), w);
  for (let i = 1; i <= 12; i++) assert.ok(p.includes(`id="a${i}">제${i}조`), '제' + i + '조');
  assert.doesNotMatch(p + read('privacy/privacy.js'), /[가-힣]+고등학교|[\w.]+@[a-z]+\.[a-z]+/, '학교 이름 · 개인 정보는 공개 저장소에 두지 않는다');
  assert.match(read('s/app.js'), /PRIV_URL = '\.\.\/privacy\/'/);
  for (const k of ['s', 't', 'p']) assert.match(read(k + '/sw.js'), /-v31'/);
});
