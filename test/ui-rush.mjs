// 화면 시험 : 상담 예약에 한꺼번에 몰릴 때 (학생 · 학부모 · 선생님 화면)
//   node test/ui-rush.mjs <사진 폴더> [학생|몰림|바꾸기|기다리기|선생님]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-rush.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run', TMR = '2027-03-03';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
function make(open) {
  const o = readyClass({ hideAlerts: true });
  o.tok = ['20301', '20302', '20303', '20304'].map((s) => S(studentLogin(o.srv, s)).token);
  if (open) S(o.srv.call('t.counselOpen', { date: TMR, time: '15:00', len: 20, count: 4, place: '상담실', ...open }, o.T));
  o.slots = () => S(o.srv.call('t.counsel', {}, o.T)).list;
  o.book = (i, n) => S(o.srv.call('counselBook', { id: o.slots()[n].id }, o.tok[i]));
  return o;
}
async function screen(o, kind, size, hash, token) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size === PHONE, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, o.srv.now);
  await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch { /* 없는 화면 */ } });
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  p.net = null; p.calls = [];   // p.net(요청, 할일) : 'drop' 답을 못 받음(서버는 함) · 'dead' 서버에 못 닿음 · 'busy' 차례가 안 옴
  await ctx.route(EXEC + '**', (r) => {
    const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); p.calls.push(action);
    const how = p.net ? p.net(action, body) : '';
    if (how === 'dead') return r.abort();
    if (how === 'busy') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, busy: true, error: '지금 한꺼번에 몰려서 차례가 오지 않았습니다.' }) });
    const out = JSON.stringify(o.srv.call(action, body, tk));
    return how === 'drop' ? r.abort() : r.fulfill({ contentType: 'application/json', body: out });
  });
  await p.addInitScript(([k, t]) => { try { (k === 't' ? sessionStorage : localStorage).setItem('uriban:' + k + ':token', t); } catch { /* 안쪽 틀 */ } }, [kind, token]);
  await p.goto('https://app.test/uriban/' + kind + '/' + hash);
  return p;
}
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const text = (p, sel = 'main') => p.innerText(sel);
const end = async (p, w) => { check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close(); };
const slot = (t) => '.cv .slots button:has-text("' + t + '")';

if (!ONLY || ONLY === '학생') {
  // 받기 시작 시각까지 기다렸다가 : 미리 고르고 적어 두고, 시작하면 단추가 저절로 열린다
  const o = make({ openAt: '2027-03-02 09:02' }); o.srv.advance(110000);   // 시작 10초 전
  const p = await screen(o, 's', PHONE, '#home', o.tok[0]);
  await p.waitForSelector('.dotile'); check(/3\/2 \(화\) 09:02부터 예약/.test(await text(p, '#docard')), '홈 단추 : 언제부터인지');
  await p.click('.dotile:has-text("상담 예약")'); await p.waitForSelector('.cvopen .left');
  check(/초 남음/.test(await text(p, '.cvopen')), '남은 시간이 보임 (' + (await text(p, '.cvopen .left')) + ')');
  await p.click(slot('15:20')); await p.fill('.cv form input', '진로 이야기');
  check(await p.isDisabled('.cv form button[type=submit]') && /뒤에 누를 수 있어요/.test(await text(p, '.cv form button[type=submit]')), '시작 전에는 못 누름');
  await shot(p, 'r1-시작전-폰');
  o.srv.advance(10000);
  check(await until(async () => !(await p.isDisabled('.cv form button[type=submit]')), 14000), '시작하면 저절로 열림');
  check((await p.inputValue('.cv form input')) === '진로 이야기' && !(await p.$('.cvopen')), '적어 둔 글은 그대로');
  await p.click('.cv form button[type=submit]'); await p.waitForSelector('.cv .card.primary');
  check(/내 상담 3\/3 \(수\) 15:20/.test(await text(p, '#docard .dotile')) || /내 상담 3\/3/.test(await text(p, '#docard')), '홈 단추도 바로 바뀜'); check(o.slots()[1].topic === '진로 이야기', '서버에 적힘');
  await shot(p, 'r2-예약됨-폰'); await end(p, '학생 폰');
  for (const [s, w] of [[PC, 'PC'], [IPAD, '아이패드']]) { const q = await screen(o, 's', s, '#counsel', o.tok[1]); await q.waitForSelector(slot('15:20')); await q.click(slot('15:00')); await shot(q, 'r3-고르기-' + w); await end(q, '학생 ' + w); }
}
if (!ONLY || ONLY === '몰림') {
  const o = make({}); const p = await screen(o, 's', PHONE, '#counsel', o.tok[0]); await p.waitForSelector(slot('15:00'));
  // ① 내가 적는 사이 다른 사람이 예약
  await p.click(slot('15:00')); await p.fill('.cv form input', '친구 문제'); o.book(1, 0);
  await p.click('.cv form button[type=submit]');
  check(await until(async () => /방금 다른 사람이 예약했습니다/.test(await text(p, '.cvnote'))), '찬 시간 : 까닭을 화면에');
  check(await p.isDisabled(slot('15:00')) && !(await p.$('.cv form')), '그 시간은 바로 [예약됨]'); await shot(p, 'r4-찼어요-폰');
  await p.click(slot('15:20')); check((await p.inputValue('.cv form input')) === '친구 문제', '적은 글은 다음 시간에도 그대로');
  // ② 차례가 두 번 안 옴 → 저절로 다시
  let n = 0; p.net = (a) => (a === 'counselBook' && ++n <= 2 ? 'busy' : '');
  await p.click('.cv form button[type=submit]');
  check(await until(async () => /차례를 기다리는 중/.test(await text(p, '.cvnote'))), '기다리는 중이라고 알려 줌'); await shot(p, 'r5-기다리는중-폰');
  check(!!(await until(async () => await p.$('.cv .card.primary'), 12000)) && n === 3 && o.slots()[1].sid === '20301', '저절로 다시 눌러 예약됨 (' + n + '번 만에)');
  // ③ 취소 : 두 번 눌러야
  p.net = null; await p.click('.cv button:has-text("예약 취소")'); check(o.slots()[1].sid === '20301', '한 번으로는 취소되지 않음');
  await p.click('.cv button:has-text("한 번 더")'); await p.waitForSelector(slot('15:20')); check(o.slots()[1].sid === '', '취소됨');
  // ④ 서버는 했는데 답을 못 받음 → 저절로 다시 물어 사실대로
  p.net = (a) => (a === 'counselBook' ? 'drop' : ''); await p.click(slot('15:40')); await p.click('.cv form button[type=submit]');
  check(!!(await until(async () => await p.$('.cv .card.primary'), 45000)) && o.slots()[2].sid === '20301', '답을 못 받아도 : 예약된 것을 확인해 보여 줌');
  check(o.slots().filter((c) => c.sid === '20301').length === 1, '한 번만 예약');
  await end(p, '몰림');
}
if (!ONLY || ONLY === '모름') {
  // 끝내 안 되면 : 된 것처럼 보이지 않게
  const o = make({}); const p = await screen(o, 's', PHONE, '#counsel', o.tok[0]); await p.waitForSelector(slot('15:00'));
  p.net = (a) => (a === 'counselBook' ? 'busy' : ''); await p.click(slot('15:00')); await p.click('.cv form button[type=submit]');
  check(await until(async () => /이번에는 되지 않았어요/.test(await text(p, '.cvnote')), 45000), '여섯 번 해도 안 되면 : 안 됐다고 알림'); check(!(await p.$('.cv .card.primary')) && !(await p.isDisabled('.cv form button[type=submit]')), '다시 누를 수 있음');
  p.net = () => 'dead'; await p.click('.cv form button[type=submit]');
  check(await until(async () => /확인하지 못했어요/.test(await text(p, '.cvnote')), 60000), '서버에 닿지 못하면 : 확인하지 못했다고 알림'); await shot(p, 'r6-확인못함-폰');
  p.net = null; await p.click('.cv button:has-text("새로 보기")'); check(await until(async () => !(await p.isVisible('.cvnote'))), '[새로 보기]로 다시'); await end(p, '모름');
}
if (!ONLY || ONLY === '바꾸기') {
  const o = make({}); o.book(0, 0); o.book(1, 1);
  const p = await screen(o, 's', PHONE, '#counsel', o.tok[0]); await p.waitForSelector('.cv .card.primary'); check(!(await p.$(slot('15:20'))), '예약이 있으면 목록은 접어 둠');
  await shot(p, 'r7-내상담-폰'); await p.click('.cv button:has-text("다른 시간으로 바꾸기")'); await p.waitForSelector(slot('15:40')); await p.click(slot('15:40')); await shot(p, 'r8-바꾸기-폰');
  o.book(2, 2); await p.click('.cv form button[type=submit]'); check(await until(async () => /방금 다른 사람이/.test(await text(p, '.cvnote'))), '바꾸려던 시간이 참');
  check(/내 상담 : 3\/3 \(수\) 15:00/.test(await text(p)) && o.slots()[0].sid === '20301', '예전 예약은 그대로');
  await p.click(slot('16:00')); await p.click('.cv form button[type=submit]'); check(await until(async () => /내 상담 : 3\/3 \(수\) 16:00/.test(await text(p))), '새 시간으로');
  check(o.slots()[0].sid === '' && o.slots()[3].sid === '20301', '예전 시간은 저절로 풀림'); await end(p, '바꾸기');
}
if (!ONLY || ONLY === '기다리기') {
  const o = make({ count: 2 }); o.book(1, 0); o.book(2, 1);
  const code = parentCode(o.srv, '20301'), mom = S(o.srv.call('parent', { code })).token;
  const p = await screen(o, 's', PHONE, '#home', mom); await p.waitForSelector('.dotile'); check(/지금은 모두 찼어요/.test(await text(p, '#docard')), '홈 단추 : 모두 참');
  await p.click('.dotile:has-text("상담 예약")'); await p.waitForSelector('.cv button:has-text("알림 받기")'); check(/알림이 꺼져/.test(await text(p, '.cv')), '알림이 꺼진 기기면 알려 줌'); await shot(p, 'r9-다참-학부모폰');
  await p.click('.cv button:has-text("알림 받기")'); await p.waitForSelector('.cv button:has-text("그만 기다리기")'); check(S(o.srv.call('t.counsel', {}, o.T)).waits.length === 1, '기다리는 목록에 들어감');
  await shot(p, 'r10-기다림-학부모폰'); S(o.srv.call('counselCancel', { id: o.slots()[0].id }, o.tok[1]));
  await p.click('.cv button:has-text("새로 보기")'); await p.waitForFunction(() => !document.querySelector('.cv .slots button').disabled); await p.click(slot('15:00')); await p.click('.cv form button[type=submit]'); await p.waitForSelector('.cv .card.primary');
  check(S(o.srv.call('t.counsel', {}, o.T)).waits.length === 0, '예약하면 기다리는 목록에서 빠짐'); await p.click('a:has-text("캘린더")'); await end(p, '기다리기');
}
if (!ONLY || ONLY === '선생님') {
  const o = make({}); o.book(0, 0); S(o.srv.call('counselWait', { on: true }, o.tok[1]));
  const p = await screen(o, 't', PC, '#counsel', o.T); await p.waitForSelector('.cstarts'); check(/지금 예약 받는 중/.test(await text(p, '.cstarts')) && /빈 시간 3칸/.test(await text(p, '.cstarts')), '예약 받는 중 3칸');
  check(/기다리는 사람[\s\S]*이두리/.test(await text(p)), '기다리는 사람이 보임');
  await p.click('.calcols form label:has-text("시작 시각 정하기")'); await p.waitForSelector('.calcols form input[type=datetime-local]:visible');
  await p.fill('.calcols form input[type=time]', '15:50'); await p.click('.calcols form button[type=submit]');
  check(await until(async () => /3\/2 \(화\) 19:00부터 예약 받기/.test(await text(p))), '19시부터 받는 칸이 따로 보임'); check(o.slots().length === 5 && o.slots().filter((c) => c.openAt === '2027-03-02 19:00').length === 1, '15:50 · 16:10 은 겹쳐서 건너뛰고 16:30 한 칸만 (' + o.slots().map((c) => c.time).join() + ')'); await shot(p, 'r11-선생님-PC');
  await p.click('.cstarts button:has-text("시각 바꾸기")'); await p.fill('.modal input[type=datetime-local]', '2027-03-02T20:30'); await shot(p, 'r12-시각바꾸기-PC'); await p.click('.modal button:has-text("저장")'); check(await until(() => o.slots().some((c) => c.openAt === '2027-03-02 20:30')), '시각을 바꿈');
  await p.waitForSelector('.cstarts button:has-text("지금부터 받기")'); await p.click('.cstarts button:has-text("지금부터 받기")'); await p.click('.cstarts button:has-text("한 번 더")'); check(await until(() => o.slots().every((c) => !c.openAt)), '지금부터 받기');
  // 지우려는 순간 학생이 예약
  await until(async () => (await p.$$('.cstarts li')).length === 1); o.book(2, 1);
  const row = p.locator('.sday li', { has: p.locator('.stime b', { hasText: '15:20' }) }); await row.locator('button:has-text("지우기")').click(); await row.locator('button:has-text("지울까요")').click();
  check(await until(async () => /방금 박세나 학생이 예약한/.test(await text(p, '#toast'))) && o.slots()[1].sid === '20303', '지우는 순간 예약되면 멈추고 알려 줌'); check(await until(async () => /박세나/.test(await text(p, '.sdays'))), '새 목록으로');
  await p.goto('https://app.test/uriban/t/#home'); await p.waitForSelector('a[href="#counsel"]'); check(await until(async () => /기다림 1명/.test(await text(p))), '홈에도 기다리는 수'); await end(p, '선생님 PC');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { const q = await screen(o, 't', s, '#counsel', o.T); await q.waitForSelector('.cstarts'); await q.click('.calcols form label:has-text("시작 시각 정하기")'); await q.screenshot({ path: path.join(OUT, 'r13-선생님-' + w + '.png'), fullPage: true }); await end(q, '선생님 ' + w); }
}
await b.close();
console.log(fail.length ? '✗ 실패 ' + fail.length : '모두 통과'); process.exit(fail.length ? 1 : 0);
