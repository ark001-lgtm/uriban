// 기기에 남는 것 · F12 막기 시험 (2026-12-28). 브라우저 없이 common/ub.js 를 가짜 창에서 돌린다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const CODE = fs.readFileSync(new URL('../common/ub.js', import.meta.url), 'utf8');

function store(d = {}) {
  return {
    d,
    getItem: (k) => (Object.hasOwn(d, k) ? d[k] : null),
    setItem: (k, v) => { d[k] = String(v); },
    removeItem: (k) => { delete d[k]; },
    key: (i) => Object.keys(d)[i] ?? null,
    get length() { return Object.keys(d).length; },
  };
}
/** 앱 하나를 연 창. local 은 기기에 남는 곳(창을 닫아도), session 은 이 창에만 */
function open(app, local, session = store()) {
  const on = {}, logs = [];
  const self = {
    UB: { APP: app }, localStorage: local, sessionStorage: session, location: { search: '', origin: 'https://x', href: 'https://x/' },
    navigator: { userAgent: '', onLine: true }, addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); },
    matchMedia: () => ({ matches: true, addEventListener() {} }), console: { log: (...a) => logs.push(a.join(' ')) },
    document: { documentElement: { setAttribute() {}, removeAttribute() {}, classList: { add() {}, toggle() {} } }, addEventListener() {}, querySelector: () => null, body: null, head: null },
    setTimeout, clearTimeout, TextEncoder, TextDecoder, URL,
  };
  self.self = self; self.window = self; self.parent = self;
  vm.runInNewContext(CODE, self);
  const fire = (type, ev) => { const e = Object.assign({ stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } }, ev); (on[type] || []).forEach((f) => f(e)); return e; };
  return { UB: self.UB, fire, logs, session };
}
const text = (s) => JSON.stringify(s.d);

test('선생님 앱 : 받아 둔 명단 · 상담은 창에만 있고 기기에 남지 않는다', () => {
  const dev = store(), a = open('t', dev);
  a.UB.setToken('T1');
  a.UB.save('t.students', { list: [{ name: '김하나', phone: '010-1111-2222' }] });
  a.UB.save('t.crecs', { list: [{ text: '상담 내용' }] });
  assert.equal(a.UB.saved('t.students').data.list[0].name, '김하나');   // 이 창에서는 바로 보인다
  assert.equal(a.UB.savedAll('t.').length, 2);
  assert.doesNotMatch(text(dev), /김하나|010-1111|상담 내용|T1/);
  const b = open('t', dev);   // 창을 닫았다 다시 열면
  assert.equal(b.UB.token(), '');
  assert.equal(b.UB.saved('t.students'), null);
});

test('선생님 앱 : 예전 판이 기기에 남긴 것은 열 때 지운다', () => {
  const dev = store({ 'uriban:t:s:t.students': JSON.stringify({ o: 'x', at: 1, data: { list: ['김하나'] } }), 'uriban:theme': 'dark', 'uriban:t:cal:home': 'week' });
  open('t', dev);
  assert.deepEqual(Object.keys(dev.d).sort(), ['uriban:t:cal:home', 'uriban:theme']);
});

for (const app of ['s', 'p']) {
  test(app + ' 앱 : 대화 · 출결 · 상담 · 자리표 · 글 내용은 창에만, 홈은 출결 · 상담을 빼고 기기에', () => {
    const dev = store({ ['uriban:' + app + ':s:chat']: JSON.stringify({ o: '', at: 1, data: { list: ['예전 대화'] } }) });
    const a = open(app, dev);
    assert.doesNotMatch(text(dev), /예전 대화/);
    a.UB.setToken('S1');
    const put = { chat: '대화글', attendance: '결석글', attReqs: '신청글', counsel: '상담글', contacts: '연락글', seats: '친구이름', 'notice{"id":"1"}': '공지본문', 'post{"id":"1"}': '게시글', 'board{}': '게시판' };
    for (const k of Object.keys(put)) a.UB.save(k, { v: put[k] });
    a.UB.save('home', { me: { name: '김하나' }, week: ['시험'], att: [{ type: '조퇴' }], attWait: 1, counsel: { memo: '비밀' }, counselSoon: '내일' });
    a.UB.save('notices', { list: [{ title: '제목' }] });
    for (const k of Object.keys(put)) { assert.equal(a.UB.saved(k).data.v, put[k]); assert.ok(!text(dev).includes(put[k]), k); }
    assert.doesNotMatch(text(dev), /조퇴|비밀|내일/);
    assert.equal(a.UB.saved('home').data.att.length, 1);   // 이 창에서는 온전한 것
    const b = open(app, dev);   // 다시 열면 : 로그인은 그대로, 홈은 바로 보이고, 새로 받는다
    assert.equal(b.UB.token(), 'S1');
    assert.deepEqual([...b.UB.saved('home').data.week], ['시험']);
    assert.equal(b.UB.saved('home').at, 0);
    assert.equal(b.UB.saved('notices').data.list[0].title, '제목');
    assert.equal(b.UB.saved('chat'), null);
    b.UB.stale('notices');
    assert.equal(b.UB.saved('notices').at, 0);
    b.UB.setToken('');   // 로그아웃 : 모두 지운다
    assert.equal(Object.keys(dev.d).filter((k) => k.includes(':s:')).length, 0);
  });
}

test('F12 · 개발자 도구 · 소스 보기 · 저장 글쇠를 막고, 다른 글쇠는 그대로 둔다', () => {
  const a = open('s', store());
  const hit = (ev) => a.fire('keydown', ev).prevented;
  for (const ev of [{ code: 'F12', key: 'F12' }, { keyCode: 123 }, { ctrlKey: true, shiftKey: true, code: 'KeyI' }, { ctrlKey: true, shiftKey: true, code: 'KeyJ' },
    { ctrlKey: true, shiftKey: true, code: 'KeyC' }, { metaKey: true, altKey: true, code: 'KeyI' }, { metaKey: true, altKey: true, code: 'KeyU' }, { ctrlKey: true, code: 'KeyU', key: 'ㅕ' },
    { ctrlKey: true, code: 'KeyS' }]) assert.ok(hit(ev), JSON.stringify(ev));
  for (const ev of [{ code: 'Tab', key: 'Tab' }, { code: 'KeyU', key: 'u' }, { ctrlKey: true, code: 'KeyC' }, { ctrlKey: true, code: 'KeyV' }, { ctrlKey: true, code: 'KeyA' }, { ctrlKey: true, code: 'KeyZ' },
    { ctrlKey: true, shiftKey: true, code: 'KeyZ' }, { shiftKey: true, code: 'KeyI' }, { code: 'F5' }, { ctrlKey: true, code: 'KeyR' }, { ctrlKey: true, altKey: true, code: 'KeyS' }]) assert.ok(!hit(ev), JSON.stringify(ev));
  assert.match(a.logs.join(), /붙여 넣으면/);
});

test('오른쪽 단추 : 학생 · 학부모 화면의 마우스만 막는다 (손가락 · 펜슬로 길게 누르기와 선생님 화면은 그대로)', () => {
  for (const app of ['s', 'p']) {
    const a = open(app, store());
    assert.ok(a.fire('contextmenu', { pointerType: 'mouse' }).prevented);
    assert.ok(!a.fire('contextmenu', { pointerType: 'touch' }).prevented);
    assert.ok(!a.fire('contextmenu', { pointerType: 'pen' }).prevented);
  }
  assert.ok(!open('t', store()).fire('contextmenu', { pointerType: 'mouse' }).prevented);
});

test('알림 기록에는 알림 글을 적지 않는다', () => {
  const sw = fs.readFileSync(new URL('../common/sw-core.js', import.meta.url), 'utf8');
  assert.doesNotMatch(sw, /logEvent\([^\n]*m\.(body|title)/);
});
