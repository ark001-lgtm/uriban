// 화면 시험 : 기기에 개인정보가 남지 않는지 · F12 막기 (진짜 브라우저의 저장소로)
//   node test/ui-280.mjs <사진 폴더> [선생님|학생|학부모]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, parentCode, studentLogin, totp } from './fake-gas.mjs';
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-280.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run', PW = 'teacher-pass-123';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch();
const DAY = (srv) => new Date(srv.now + 9 * 3600000).toISOString().slice(0, 10);
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
const text = (p, sel = 'main') => p.innerText(sel);
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const nav = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
/** 기기 하나 (같은 기기에서 창을 여러 번 열 수 있다). sent : 서버로 보낸 글 전부 */
async function device(srv, size = PC) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size !== PC, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  const d = { ctx, sent: [], got: [] };
  await ctx.route(EXEC + '**', (r) => { const raw = r.request().postData() || '{}', { action, token, ...body } = JSON.parse(raw); const out = srv.call(action, body, token); d.sent.push([action, raw]); d.got.push([action, JSON.stringify(out)]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.fulfill({ contentType: TY['.html'], body: '<!doctype html><h1>가짜</h1>' }));
  d.open = async (kind, hash) => {
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
    await p.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
    await p.goto('https://app.test/uriban/' + kind + '/' + (hash || '')); return p;
  };
  /** 선생님 앱을 새 창으로 열고 비밀번호와 OTP 로 로그인 */
  d.login = async (hash, pw = PW) => {
    srv.advance(61000); const p = await d.open('t', hash); await p.waitForSelector('input[type=password]');
    await p.fill('input[type=password]', pw); await p.locator('form input:not([type=password])').first().fill(totp(srv.otpSecret, srv.now));
    if (!await until(async () => !!(await p.$('#side a[data-k="#home"]')) && !(await p.$('.login')))) throw new Error('로그인 못 함 : ' + await text(p));
    return p;
  };
  return d;
}

const local = (p) => p.evaluate(() => JSON.stringify({ ...localStorage })), sess = (p) => p.evaluate(() => JSON.stringify({ ...sessionStorage }));
const cacheText = (p) => p.evaluate(async () => { let s = ''; for (const k of await caches.keys()) if (/-log$/.test(k)) { const c = await caches.open(k); for (const r of await c.keys()) s += r.url + (await (await c.match(r)).text()); } return s; });
/** 글쇠를 눌렀을 때 화면이 막았는지 */
const spy = (p) => p.evaluate(() => { self.__hit = []; self.addEventListener('keydown', (e) => setTimeout(() => self.__hit.push([e.code, e.defaultPrevented]))); const o = Event.prototype.preventDefault; Event.prototype.preventDefault = function () { if (this.type === 'keydown' || this.type === 'contextmenu') (self.__stop = self.__stop || []).push(this.type === 'keydown' ? this.code : 'menu'); return o.call(this); }; });
const NAMES = /이두리|박세나|최네모/;

if (!ONLY || ONLY === '선생님') {
  const { srv, T } = readyClass({ hideAlerts: true }), d = await device(srv);
  { const p = await d.open('t'); await p.waitForSelector('.login'); const hash = await p.evaluate((pw) => self.UB.clientHash('teacher', pw), PW); await p.close(); srv.run(`var __t = teacher_(); __t.h = mac_(__t.s + '|${hash}'); saveTeacher_(__t);`); }
  // 예전 판이 기기에 남긴 것
  { const q = await d.ctx.newPage(); await q.route('**/blank*', (r) => r.fulfill({ contentType: 'text/html', body: '빈' })); await q.goto('https://app.test/blank'); await q.evaluate(() => localStorage.setItem('uriban:t:s:t.students', JSON.stringify({ o: 'x', at: 1, data: { list: [{ name: '이두리' }] } }))); await q.close(); }
  const p = await d.login('#home');
  for (const h of ['#students', '#att', '#counsel', '#chat', '#notices', '#home']) { await nav(p, h); await p.waitForTimeout(700); }
  await nav(p, '#students'); check(await until(async () => NAMES.test(await text(p))), '명단 화면은 그대로 보임'); await shot(p, 'a1-명단-PC');
  check(NAMES.test(await sess(p)), '받아 둔 명단은 이 창에 있음 (바로 보이게)'); check(!NAMES.test(await local(p)), '기기 저장소에는 학생 이름이 없음 (예전 것도 지움)'); check(!NAMES.test(await cacheText(p)), '알림 기록에도 없음');
  check(!/uriban:t:s:/.test(await local(p)), '기기에 받아 둔 내용이 하나도 없음');
  await p.reload(); check(await until(async () => NAMES.test(await text(p))), '새로 고침하면 로그인도 내용도 이어짐');
  await spy(p); for (const k of ['F12', 'Control+Shift+KeyI', 'Control+Shift+KeyJ', 'Control+Shift+KeyC', 'Control+KeyU']) await p.keyboard.press(k); const st = await p.evaluate(() => self.__stop);
  check(['F12', 'KeyI', 'KeyJ', 'KeyC', 'KeyU'].every((k) => (st || []).includes(k)), 'F12 · 개발자 도구 · 소스 보기 글쇠를 막음 ' + st);
  check(await p.evaluate(() => document.querySelector('main').dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'mouse' }))), '선생님 화면의 오른쪽 단추는 그대로');
  check(!p.errors.length, '오류 없음 ' + p.errors.join(' / ')); await p.close();
  const q = await d.open('t', '#students'); check(await until(async () => !!(await q.$('input[type=password]'))) && !NAMES.test(await text(q, 'body')) && !NAMES.test(await sess(q) + await local(q)), '창을 닫고 다시 열면 로그인 화면이고, 어디에도 이름이 없음'); await shot(q, 'a2-다시 열기-PC');
  await d.ctx.close();
}

for (const kind of ['s', 'p']) if (!ONLY || (kind === 's' ? ONLY === '학생' : ONLY === '학부모')) {
  const { srv, T } = readyClass({ hideAlerts: true }), d = await device(srv, PHONE), who = kind === 's' ? '학생' : '학부모';
  S(srv.call('t.save', { tab: 'attendance', row: { sid: '20301', date: DAY(srv), type: '조퇴', memo: '병원가는길' } }, T));
  const tk = kind === 's' ? studentLogin(srv, '20301').token : S(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  S(srv.call('chatSend', { text: '비밀대화글', rid: 'r1' }, tk));
  { const q = await d.ctx.newPage(); await q.route('**/blank*', (r) => r.fulfill({ contentType: 'text/html', body: '빈' })); await q.goto('https://app.test/blank'); await q.evaluate(([k, t]) => { localStorage.setItem('uriban:' + k + ':token', t); localStorage.setItem('uriban:' + k + ':s:chat', '{"o":"","at":1,"data":{"list":[{"text":"예전대화"}]}}'); }, [kind, tk]); await q.close(); }
  const p = await d.open(kind); await until(async () => /학급 달력|새 소식/.test(await text(p, 'body'))); await shot(p, kind + '1-홈-휴대폰');
  await nav(p, '#chat'); check(await until(async () => /비밀대화글/.test(await text(p, 'body'))), who + ' : 대화 화면은 그대로 보임'); await shot(p, kind + '2-대화-휴대폰'); await nav(p, '#att'); check(await until(async () => /조퇴/.test(await text(p, 'body'))), who + ' : 출결 화면은 그대로 보임');
  const l = await local(p); check(!/비밀대화글|예전대화/.test(l), who + ' : 대화는 기기에 남지 않음'); check(!/조퇴|병원가는길/.test(l), who + ' : 출결은 기기에 남지 않음'); check(!NAMES.test(l), who + ' : 친구 이름은 기기에 남지 않음'); check(/:token/.test(l), who + ' : 로그인은 이어짐');
  await p.close(); const q = await d.open(kind); check(await until(async () => /학급 달력|새 소식/.test(await text(q, 'body'))), who + ' : 다시 열면 로그인 없이 홈'); check(await until(async () => /조퇴/.test((await nav(q, '#att'), await text(q, 'body')))), who + ' : 다시 열어도 출결은 새로 받아 보임');
  check(!(await q.evaluate(() => document.body.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'mouse' })))), who + ' : 마우스 오른쪽 단추 막음'); check(await q.evaluate(() => document.body.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch' }))), who + ' : 손가락으로 길게 누르기는 그대로');
  check(!p.errors.length && !q.errors.length, who + ' : 오류 없음 ' + p.errors.concat(q.errors).join(' / ')); await d.ctx.close();
}
await b.close(); console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exit(fail.length ? 1 : 0);
