// 화면 시험 : 개인정보 처리방침 · 개인정보 요청 · 보관 기간과 지우기 (2026-12-29 학운위 점검표)
//   node test/ui-290.mjs <사진 폴더> [처리방침|학생|학부모|수업학생|선생님]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, parentCode, studentLogin, totp } from './fake-gas.mjs';
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-290.mjs <사진 폴더> [부분]'); process.exit(1); }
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


const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const FILL = { '개인정보 보호책임자': '교감 · 031-000-0000', '개인정보 담당자': '과학과 교무실 · 031-000-0001', '처리방침 시행일': '2027-03-02', '지난 학기 보관': '학년 끝' };

if (!ONLY || ONLY === '처리방침') {
  const { srv, T } = readyClass(); let d = await device(srv, PC);
  let p = await d.open('privacy'); await until(async () => /초안입니다/.test(await text(p)));
  check(/초안입니다/.test(await text(p)) && /아직 적지 않음/.test(await text(p, '#a10 + .scroll')), '채우기 전에는 [초안]이고 빈칸은 비었다고 보임'); await shot(p, 'v1-초안-PC');
  S(srv.call('t.settingsSave', { values: FILL }, T)); await p.reload(); await until(async () => /교감/.test(await text(p)));
  check(!/초안입니다/.test(await text(p)) && /과학과 교무실/.test(await text(p)) && /그 학년도가 끝날 때까지/.test(await p.innerText('[data-f=keep]')), '채우면 [초안]이 없어지고 책임자 · 보관 기간이 나옴');
  await p.screenshot({ path: path.join(OUT, 'v2-채움-PC.png'), fullPage: true }); check(!p.errors.length, '오류 없음'); await d.ctx.close();
  for (const [n, size] of [['아이패드', IPAD], ['휴대폰', PHONE]]) {
    d = await device(srv, size); p = await d.open('privacy'); await until(async () => /교감/.test(await text(p))); await p.screenshot({ path: path.join(OUT, 'v3-' + n + '.png'), fullPage: true });
    check(await wide(p) <= 0, n + ' : 옆으로 밀리지 않음'); await d.ctx.close();
  }
  d = await device(srv, PHONE); await d.ctx.route(EXEC + '**', (r) => r.abort()); p = await d.open('privacy');
  check(await until(async () => /지금 불러오지 못했습니다/.test(await text(p))) && /처리하는 항목과 보유 기간/.test(await text(p)), '서버가 안 되어도 본문은 다 보임'); await d.ctx.close();
}
for (const [who, kind, name] of [['학생', 's', '전체'], ['학부모', 'p', '설정']]) if (!ONLY || (who === '학생' ? ONLY === '학생' : ONLY === '학부모')) {
  const { srv, T } = readyClass(), d = await device(srv, PHONE);
  let p = await d.open(kind); await p.waitForSelector('.login'); check((await p.getAttribute('.privline a', 'href')) === '../privacy/', who + ' : 로그인 화면에 처리방침 줄'); await p.locator('.privline').scrollIntoViewIfNeeded(); await shot(p, kind + '1-로그인'); await p.close();
  const tk = kind === 's' ? studentLogin(srv, '20301').token : S(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  { const q = await d.ctx.newPage(); await q.route('**/blank*', (r) => r.fulfill({ contentType: 'text/html', body: '빈' })); await q.goto('https://app.test/blank'); await q.evaluate(([k, t]) => localStorage.setItem('uriban:' + k + ':token', t), [kind, tk]); await q.close(); }
  p = await d.open(kind); await until(async () => /학급 달력|새 소식/.test(await text(p, 'body')));
  await nav(p, '#more'); check(await until(async () => /개인정보/.test(await text(p))), who + ' : [' + name + ']에 개인정보'); await shot(p, kind + '2-' + name);
  await p.click('a[href="#priv"]'); await until(async () => /요청하기/.test(await text(p))); await shot(p, kind + '3-개인정보'); check(await wide(p) <= 0, who + ' : 옆으로 밀리지 않음');
  await p.click('form button[type=submit]'); check(/골라 주세요/.test(await p.innerText('#toast')), who + ' : 고르지 않으면 알려 줌');
  await p.click('text=고쳐 주세요'); await p.click('form button[type=submit]'); await until(async () => /적어 주세요/.test(await p.innerText('#toast'))); check(/적어 주세요/.test(await p.innerText('#toast')), who + ' : 무엇인지 적게 함');
  await p.fill('form textarea', '3월 5일 출결이 달라요'); await p.click('form button[type=submit]');
  check(await until(async () => /개인정보 요청 · 정정/.test(await text(p, 'body'))), who + ' : 요청이 대화에 보임'); await shot(p, kind + '4-요청한 뒤');
  check(/개인정보 요청 · 정정\] 3월 5일/.test(JSON.stringify(S(srv.call('t.chat', { sid: '20301', who: kind }, T)))), who + ' : 선생님 대화에 옴');
  S(srv.call('t.settingsSave', { values: { '연락 받기': '끔' } }, T)); await p.reload(); await until(async () => /학급 달력|새 소식/.test(await text(p, 'body'))); await nav(p, '#home'); await nav(p, '#priv'); await until(async () => /개인정보 처리방침 보기/.test(await text(p)));
  if (await p.$('form button[type=submit]')) { await p.click('text=보여 주세요'); await p.click('form button[type=submit]'); }   // 아직 모르는 기기 : 눌러 보면 바뀐다
  check(await until(async () => /담당자에게 전화/.test(await text(p))), who + ' : 대화를 꺼도 요청하는 방법이 보임'); check(!p.errors.length, who + ' : 오류 없음 ' + p.errors.join(' / ')); await d.ctx.close();
}
if (!ONLY || ONLY === '선생님') {
  const { srv, T } = readyClass({ hideAlerts: true }), d = await device(srv, PC);
  S(srv.call('t.termStart', { label: '2025학년도 2학기 2학년 3반' }, T)); srv.props.set('years', JSON.stringify(JSON.parse(srv.props.get('years')).map((y) => ({ ...y, at: '2025-02-20', saved: '2025-02-20 16:00' })))); srv.run('MEMO_ = {}');
  { const p = await d.open('t'); await p.waitForSelector('.login'); const hash = await p.evaluate((pw) => self.UB.clientHash('teacher', pw), PW); await p.close(); srv.run(`var __t = teacher_(); __t.h = mac_(__t.s + '|${hash}'); saveTeacher_(__t);`); }
  const p = await d.login('#settings/priv'); check(await until(async () => /빈칸 3개/.test(await text(p))), '설정에 빈칸 3개라고 보임'); await shot(p, 't1-처리방침-PC');
  await p.fill('input[aria-label="개인정보 보호책임자"]', '교감 · 031-000-0000'); await p.fill('input[aria-label="담당자 (요청을 받을 사람)"]', '과학과 교무실 · 031-000-0001'); await p.fill('input[aria-label="시행일"]', '2027-03-02');
  await p.click('.setpane form:has(.setform) button[type=submit]'); check(await until(async () => /다 채움/.test(await text(p))), '저장하면 다 채움'); check(srv.call('privacy', {}).from === '2027-03-02', '처리방침에 바로 나감');
  await p.click('.calmode button:has-text("졸업할 때까지")'); check(await until(() => srv.call('privacy', {}).keep === '졸업까지'), '보관 기간은 누르면 바로 저장'); await until(async () => (await p.getAttribute('.calmode button:has-text("졸업할 때까지")', 'aria-pressed')) === 'true');
  await p.fill('input[aria-label="지운 것"]', '학업 관리 · 2026학년도 3학년 과제'); await p.click('form.inline button'); check(await until(async () => /학업 관리 · 2026학년도 3학년 과제/.test(await text(p, '.setpane'))), '파기 기록을 적을 수 있음'); await shot(p, 't2-채운 뒤-PC');
  await nav(p, '#settings/year'); check(await until(async () => /보관 기간 지남/.test(await text(p))), '기간이 지난 학기에 표시'); await p.locator('.yrrow').first().scrollIntoViewIfNeeded(); await shot(p, 't3-지난 학기-PC');
  await p.click('.yrrow button:has-text("지우기")'); check(srv.call('t.year', {}, T).years?.length !== 0, '한 번 누르면 아직 안 지움'); await p.click('.yrrow button:has-text("한 번 더")');
  check(await until(async () => /아직 지난 학기가 없습니다/.test(await text(p))), '두 번 누르면 지워지고 목록에서 사라짐'); check(JSON.parse(srv.props.get('years')).length === 0, '서버에서도 지워짐');
  await nav(p, '#settings/priv'); check(await until(async () => /우리 반 앱 · 2025학년도/.test(await text(p, '.setpane')) && /보관 기간이 끝남/.test(await text(p, '.setpane'))), '파기 기록에 저절로 남음'); await shot(p, 't4-파기 기록-PC');
  await p.setViewportSize(IPAD); await p.waitForTimeout(300); check(await wide(p) <= 0, '아이패드 : 옆으로 밀리지 않음'); await shot(p, 't5-아이패드'); check(!p.errors.length, '오류 없음 ' + p.errors.join(' / ')); await d.ctx.close();
}
await b.close(); console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exit(fail.length ? 1 : 0);
