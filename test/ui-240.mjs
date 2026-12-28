// 화면 시험 : 1.15.0 (로그인 칸을 Tab · Enter 로 옮기기 · 아이패드 블루투스 키보드 · 제출함 이름) · 화면 23 (Tab 이 오는 여러 길 · 로그인 화면의 새 판)
//   node test/ui-240.mjs <사진 폴더> [탭|탭길|새판|아이패드|학생탭|제출함]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, totp, parentCode } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-240.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
async function open(srv, kind, size, hash, token) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size !== PC, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: size === IPAD ? IPAD_UA : undefined });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  const calls = [];
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); const out = srv.call(action, body, tk); calls.push([action, out.ok]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.fulfill({ contentType: TY['.html'], body: '<!doctype html><h1>가짜</h1>' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.calls = calls; p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  if (token) await p.addInitScript(([k, t]) => { try { (k === 't' ? sessionStorage : localStorage).setItem('uriban:' + k + ':token', t); } catch { /* 안쪽 틀 */ } }, [kind, token]);
  await p.goto('https://app.test/uriban/' + kind + '/' + (hash || ''));
  return p;
}
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const text = (p, sel = 'main') => p.innerText(sel);
const end = async (p, w) => { check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close(); };
/** 지금 고른 칸 : 비밀번호 / OTP / 단추 … */
const at = (p) => p.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? '없음' : a.tagName === 'BUTTON' ? '단추 ' + a.textContent : a.type === 'password' ? '비밀번호' : a.maxLength === 6 ? 'OTP' : a.tagName; });
const pwOf = '1234567890가나';   // 가짜 선생님 비밀번호 (readyClass 는 뭉갠 값만 넣으므로 여기서 새로 정한다)

/** 선생님 비밀번호를 아는 시험 학급 */
async function ready() {
  const { srv, T } = readyClass({ hideAlerts: true });
  const p = await open(srv, 't', PC, '#settings', T); await p.waitForSelector('#side a');
  const hash = await p.evaluate((pw) => self.UB.clientHash('teacher', pw), pwOf); await p.context().close();
  srv.run(`var __t = teacher_(); __t.h = mac_(__t.s + '|${hash}'); saveTeacher_(__t);`);
  srv.now += 61000;
  return { srv, T };
}

if (!ONLY || ONLY === '탭') {
  const o = await ready(); let p = await open(o.srv, 't', PC); await p.waitForSelector('input[type=password]');
  check(await until(async () => (await at(p)) === '비밀번호'), '열리면 바로 비밀번호 칸에'); await shot(p, 'a1-로그인-PC');
  await p.keyboard.type('abcdef'); await p.keyboard.press('Tab'); check((await at(p)) === 'OTP', 'Tab : 비밀번호 → OTP');
  await p.keyboard.press('Tab'); check((await at(p)).startsWith('단추 로그인'), 'Tab : OTP → 로그인 단추');
  await p.keyboard.press('Shift+Tab'); check((await at(p)) === 'OTP', 'Shift+Tab : 로그인 단추 → OTP');
  await p.keyboard.press('Shift+Tab'); check((await at(p)) === '비밀번호', 'Shift+Tab : OTP → 비밀번호');
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Tab'); check((await at(p)) === 'OTP', '아무 칸도 안 골랐을 때 Tab : 아직 빈 칸(OTP)으로');
  await p.click('label:has-text("비밀번호")'); check((await at(p)) === '비밀번호', '이름(선생님 비밀번호)을 눌러도 그 칸으로'); await p.click('label:has-text("OTP")'); check((await at(p)) === 'OTP', '이름(구글 OTP)을 눌러도 그 칸으로');
  // 틀린 비밀번호 + OTP 여섯 자리 → 저절로 로그인해 보고, 비밀번호 칸으로 되돌아온다
  const code = totp(o.srv.otpSecret, o.srv.now); await p.keyboard.type(code);
  check(await until(async () => /비밀번호가 맞지/.test(await text(p, '.err'))), 'OTP 여섯 자리가 차면 저절로 로그인 (틀린 비밀번호는 알려 줌)'); check((await at(p)) === '비밀번호', '틀린 칸으로 돌아감'); check(p.calls.filter((c) => c[0] === 'tlogin').length === 1, '한 번만 보냄');
  await p.keyboard.type(pwOf); await p.keyboard.press('Enter'); check(await until(async () => !!(await p.$('#side a[data-k="#home"]')) && !(await p.$('.login'))), '비밀번호를 다시 넣고 Enter : 로그인됨'); await end(p, '로그인 PC');
  o.srv.now += 61000; p = await open(o.srv, 't', PC); await p.waitForSelector('input[type=password]'); await until(async () => (await at(p)) === '비밀번호');
  await p.keyboard.type(pwOf); await p.keyboard.press('Enter'); check((await at(p)) === 'OTP' && !p.calls.some((c) => c[0] === 'tlogin'), '비밀번호에서 Enter : 보내지 않고 OTP 로');
  await p.keyboard.type(totp(o.srv.otpSecret, o.srv.now)); check(await until(async () => !!(await p.$('#side a[data-k="#home"]')) && !(await p.$('.login'))), '마우스 없이 비밀번호 → Enter → 6자리 만으로 로그인'); check(p.calls.filter((c) => c[0] === 'tlogin').length === 1, '한 번만 보냄'); await p.context().close();
}

// Tab 이 오는 길이 다른 기기들 (진짜 아이패드 대신 사건을 흉내 낸다)
if (!ONLY || ONLY === '탭길') {
  const o = await ready(), OTP = 'input[maxlength="6"]', PW = 'input[type=password]'; const p = await open(o.srv, 't', IPAD); await p.waitForSelector(PW); await p.waitForTimeout(250);
  const send = (type, init, sel) => p.evaluate(([t, i, s]) => { const e = new KeyboardEvent(t, Object.assign({ bubbles: true, cancelable: true }, i)); if (i.keyCode) Object.defineProperty(e, 'keyCode', { get: () => i.keyCode }); (s ? document.querySelector(s) : document.activeElement).dispatchEvent(e); return e.defaultPrevented; }, [type, init, sel || '']);
  const on = async (sel) => { await p.evaluate(() => document.activeElement.blur()); await p.focus(sel); await p.waitForTimeout(450); };
  check((await p.$$eval('main form input', (l) => l.map((x) => x.enterKeyHint).join())) === 'next,go', '화상 키보드의 줄바꿈 키 : 비밀번호는 [다음], OTP 는 [이동]');
  await on(PW); await send('keydown', { key: 'Unidentified', keyCode: 9 }); check((await at(p)) === 'OTP', '번호(9)만 오는 Tab');
  await p.waitForTimeout(1600); await on(PW); await send('keydown', { key: 'Process', code: 'Tab' }); check((await at(p)) === 'OTP', '한글을 치던 중의 Tab');
  await p.waitForTimeout(1600); await on(PW); await send('keyup', { key: 'Tab', code: 'Tab' }); check((await at(p)) === 'OTP', '뗄 때만 알려 주는 Tab');
  await p.waitForTimeout(1600); await on(PW); await p.keyboard.type('ab'); await p.keyboard.insertText('\t'); check((await at(p)) === 'OTP' && (await p.inputValue(PW)) === 'ab', '탭 글자를 넣는 자판 : 글자는 지우고 다음 칸으로');
  await p.waitForTimeout(400); await on(PW); await p.evaluate((s) => { const i = document.querySelector(s); i.value += '\t'; i.dispatchEvent(new Event('input', { bubbles: true })); }, PW); check((await at(p)) === 'OTP' && (await p.inputValue(PW)) === 'ab', '이미 들어온 탭 글자도 지우고 다음 칸으로');
  // 기기가 스스로 한 칸 더 옮기는 때 · 기기가 먼저 옮기고 나서 알려 주는 때 : 어느 쪽이든 OTP 한 칸만
  await p.waitForTimeout(400); await on(PW); await p.evaluate(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true })); setTimeout(() => document.querySelector('main form button[type=submit]').focus(), 5); }); await p.waitForTimeout(250); check((await at(p)) === 'OTP', '기기가 한 칸 더 옮겨도 OTP 에');
  await p.waitForTimeout(400); await on(PW); await p.evaluate((s) => { const i = document.querySelector(s); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true })); }, OTP); check((await at(p)) === 'OTP', '기기가 먼저 옮기고 알려 줘도 OTP 에');
  await p.waitForTimeout(400); await on(PW); for (const k of ['Tab', 'Tab']) await p.keyboard.press(k); await p.waitForTimeout(120); check((await at(p)).startsWith('단추 로그인'), '빠르게 두 번 : 로그인 단추까지');
  await p.waitForTimeout(400); await p.evaluate((s) => { document.activeElement.blur(); const i = document.querySelector(s); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true })); }, PW); check((await at(p)) === 'OTP', '칸을 누르자마자 Tab 을 눌러도 OTP 로'); await end(p, 'Tab 의 길');
}

// 로그인 화면에서 새 판이 올라왔을 때 : 빈 칸이면 바로, 적는 중이면 로그인을 마친 뒤에
if (!ONLY || ONLY === '새판') {
  const o = await ready();
  const fresh = async () => { const p = await open(o.srv, 't', PC); await p.context().addInitScript(() => { const sw = new EventTarget(); sw.controller = {}; sw.register = () => Promise.resolve({ update: () => Promise.resolve() }); sw.ready = new Promise(() => {}); Object.defineProperty(navigator, 'serviceWorker', { get: () => sw, configurable: true }); }); await p.reload(); await until(async () => (await at(p)) === '비밀번호'); await p.evaluate(() => { self.old = 1; }); return p; };
  const gone = (p) => until(() => p.evaluate(() => !self.old), 3000), up = (p) => p.evaluate(() => { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
  let p = await fresh(); await up(p); check(await gone(p), '비밀번호 칸에 커서만 있을 때 : 새 판으로 바로 바뀜'); await p.waitForSelector('input[type=password]'); await end(p, '새 판 1');
  p = await fresh(); await p.keyboard.type(pwOf); await up(p); await p.waitForTimeout(500); check(await p.evaluate(() => self.old === 1 && !document.getElementById('newer').hidden), '적는 중 : 지우지 않고 띠만'); check((await p.inputValue('input[type=password]')) === pwOf, '적은 것도 그대로');
  await p.keyboard.press('Tab'); await p.keyboard.type(totp(o.srv.otpSecret, o.srv.now)); check(await gone(p), '로그인을 마치면 새 판으로 다시 열림'); check(await until(async () => !!(await p.$('#side a[data-k="#home"]')) && !(await p.$('.login'))), '로그인은 그대로 (다시 묻지 않음)'); check(p.calls.filter((c) => c[0] === 'tlogin').length === 1, '로그인은 한 번만'); await end(p, '새 판 2');
}

if (!ONLY || ONLY === '아이패드') {
  const o = await ready(); const p = await open(o.srv, 't', IPAD); await p.waitForSelector('input[type=password]'); await p.waitForTimeout(200);
  check((await p.evaluate(() => { const i = document.querySelector('input[maxlength="6"]'); return [i.inputMode, i.autocomplete].join('|'); })) === '|off', '아이패드 : OTP 칸은 숫자 자판 · 문자 채우기를 쓰지 않음 (블루투스 키보드가 막히지 않게)');
  await p.tap('input[type=password]'); await p.keyboard.type(pwOf); await p.keyboard.press('Tab'); check((await at(p)) === 'OTP', '아이패드 : Tab 으로 OTP 로'); await shot(p, 'a2-로그인-아이패드');
  // 키가 칸에 안 들어오는 기기 : 숫자 키만 오고 글자가 안 들어와도 넣는다
  const code = totp(o.srv.otpSecret, o.srv.now);
  await p.evaluate((c) => { const i = document.querySelector('input[maxlength="6"]'); for (const k of c.slice(0, 3)) i.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Digit' + k, bubbles: true })); }, code);
  check(await until(async () => (await p.inputValue('input[maxlength="6"]')) === code.slice(0, 3)), '숫자 키만 오고 글자가 안 들어온 기기에서도 들어감');
  await p.evaluate(() => document.activeElement.blur()); for (const k of code.slice(3)) { await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press(k); }
  check(await until(async () => !(await p.$('.login'))), '칸이 풀려 키가 화면으로 가도 OTP 칸이 받아 로그인됨'); await end(p, '로그인 아이패드');
}

if (!ONLY || ONLY === '학생탭') {
  const { srv } = readyClass(); let p = await open(srv, 's', PC); await p.waitForSelector('input[type=password]'); await until(async () => (await at(p)) === 'INPUT');
  check((await at(p)) === 'INPUT', '학생 : 열리면 학번 칸에'); await p.keyboard.type('20301'); await p.keyboard.press('Tab'); check((await at(p)) === '비밀번호', '학생 : Tab 으로 비밀번호로'); await p.keyboard.type('1234'); await p.keyboard.press('Enter');
  check(await until(async () => !(await p.$('.login'))), '학생 : Enter 로 로그인'); await end(p, '학생 로그인');
  p = await open(srv, 'p', PC); await p.waitForSelector('.login input'); await until(async () => (await at(p)) === 'INPUT'); await p.keyboard.type(parentCode(srv, '20301')); await p.keyboard.press('Enter'); check(await until(async () => !(await p.$('.login'))), '학부모 : 코드 넣고 Enter'); await end(p, '학부모 로그인');
  p = await open(srv, 's', PHONE); await p.waitForSelector('input[type=password]'); await p.waitForTimeout(400); check((await at(p)) === '없음', '휴대폰 : 저절로 화상 키보드를 띄우지 않음'); await p.context().close();
}

if (!ONLY || ONLY === '제출함') {
  const { srv, T } = readyClass({ hideAlerts: true }); S(srv.call('t.settingsSave', { values: { '빠른 실행': '걷을 것, 새 공지' } }, T));
  let p = await open(srv, 't', PC, '#home', T); await p.waitForSelector('.qact'); check((await p.$$eval('.qact', (x) => x.map((y) => y.textContent.trim()))).join() === '제출함,새 공지', '예전 이름으로 저장한 빠른 실행도 [제출함]으로');
  await p.click('.qact:has-text("제출함")'); await p.waitForSelector('.colnew'); check((await text(p, '.subnav a.on')).trim() === '제출함' && !/걷/.test(await text(p)), '[공지 · 알림] 안에서도 제출함 (걷을 것이라는 말이 없음)'); await shot(p, 'b1-제출함-PC'); await end(p, '제출함');
  S(srv.call('t.settingsSave', { values: { '숨긴 기능': '걷을 것' } }, T)); p = await open(srv, 't', PC, '#settings/feat', T); await p.waitForSelector('.switch[aria-label="제출함"]'); check((await p.getAttribute('.switch[aria-label="제출함"]', 'aria-checked')) === 'false', '예전 이름으로 숨겨 둔 것도 그대로 숨김');
  await p.click('.switch[aria-label="제출함"]'); check(await until(() => srv.call('t.settings', {}, T).list.find((x) => x.key === '숨긴 기능').value === ''), '다시 켜면 켜짐'); await p.context().close();
}

await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
