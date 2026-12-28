// 화면 시험 : 1.10.0 수업 자료 (목록 · 전체 화면으로 열기 · 닫기 · 찾기 · 기능 끄기)
//   node test/ui-lesson.mjs <사진 폴더> [선생님|학생|학부모|끄기]   (먼저 수업 자료 앱에서 node tools/build.mjs)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha, clientHash } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-lesson.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
function make(opt = {}) {
  const { srv, T } = readyClass({ hideAlerts: true, ...opt });
  const school = withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학', '통합과학', '역학과 에너지'] });
  return { srv, T, ...school };
}
async function open(srv, kind, size, hash, token, perms) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size === PHONE, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: perms || [] });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
  // 시험 크롬은 알림이 처음부터 막혀 있다 : '아직 묻지 않음'으로 (알림 안내가 뜨는 보통 기기처럼)
  if (!perms) await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch { /* 없는 화면 */ } });
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(srv.call(action, body, tk)) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>가짜 앱</h1>' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript(([k, t]) => { try { (k === 't' ? sessionStorage : localStorage).setItem('uriban:' + k + ':token', t); } catch { /* 안쪽 틀 */ } }, [kind, token]);
  await p.goto('https://app.test/uriban/' + kind + '/' + hash);
  return p;
}
/** 수업 화면 아래 띠 : 도구 · 쪽 번호 · 제목이 서로 겹치지 않는다 */
const footOk = async (p) => { const f = p.frames().find((x) => /\/class\/lessons\//.test(x.url())); return f ? f.evaluate(() => { const r = ['.ink-tools', '#count', '#foot-title'].map((s) => document.querySelector(s).getBoundingClientRect()); return r[0].right <= r[1].left && r[1].right <= r[2].left; }) : false; };
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const text = (p, sel = 'main') => p.innerText(sel);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const end = async (p, w) => { check(await wide(p), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close(); };
const val = (o, k) => (S(o.srv.call('t.settings', {}, o.T)).list.find((x) => x.key === k) || {}).value;
const kTok = (o, sid, pw) => S(o.srv.call('login', { sid, h: clientHash(sid, pw), sh: sha(pw) })).token;

const HH = 'https://app.test/uriban/';
const live = (o, a, b) => S(o.srv.call(a, b || {}, o.T));

const CLASS = new URL('file:///H:/내 드라이브/나의 수업 웹앱/dist/');
/** /class/ 는 수업 자료 앱을 만든 것(dist)에서 */
async function withClass(p, broken) {
  await p.context().route('https://app.test/class/**', (r) => {
    if (broken && broken.on) return r.fulfill({ status: 500, body: '' });
    let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/class\//, '')); if (!f || f.endsWith('/')) f += 'index.html';
    const u = new URL(f, CLASS); return fs.existsSync(u) ? r.fulfill({ contentType: { ...TY, '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(u) }) : r.fulfill({ status: 404, body: '' });
  });
}
const go = async (p, hash) => { await p.evaluate((x) => { location.hash = x; }, hash); };
const gone = (p) => until(async () => !(await p.$('#lessonbox')));
const inLesson = async (p) => { await p.waitForSelector('#lessonbox iframe'); const f = await (await p.$('#lessonbox iframe')).contentFrame(); await f.waitForSelector('[data-suup-list]', { state: 'attached' }); return f; };

if (!ONLY || ONLY === '선생님') {
  const o = make(); const p = await open(o.srv, 't', PC, '#home', o.T); await withClass(p); await p.waitForSelector('#side a[data-k="#lessons"]');
  const side = await p.$$eval('#side a', (l) => l.map((x) => x.textContent.trim())); check(side.indexOf('수업 자료') === side.indexOf('학업 관리') - 1, '메뉴 : 교과 업무 맨 앞에 [수업 자료]');
  await p.click('#side a[data-k="#lessons"]'); await p.waitForSelector('.lsn'); check(await p.$eval('#side a[data-k="#lessons"]', (x) => x.classList.contains('on')), '메뉴에 지금 자리 표시');
  const subs = await p.$$eval('.lessons .subnav a', (l) => l.map((x) => x.textContent)); check(subs.length >= 3, '과목 ' + subs.join(' · '));
  await p.click('.lessons .subnav a:has-text("역학과 에너지")'); check(await until(async () => (await p.evaluate(() => location.hash)) === '#lessons/mechanics-energy'), '과목을 고르면 주소도 그 과목'); await shot(p, 'l1-선생님-목록-PC');
  await p.evaluate(() => scrollTo(0, 300)); const y0 = await p.evaluate(() => scrollY);
  await p.click('.lsn[data-id="2-3"] a.lgo'); let f = await inLesson(p); await p.waitForTimeout(700);
  check(await until(() => p.$eval('.lclose', (x) => x.hidden)), '수업 화면이 열리면 바깥 닫기 단추는 없음 (안에 [목록])'); check(await footOk(p), '아래 띠 : 도구 · 쪽 번호 · 제목이 겹치지 않음'); await shot(p, 'l2-선생님-수업화면-PC');
  await f.click('[data-suup-list]'); check(await gone(p), '[목록] → 닫힘'); check((await p.evaluate(() => location.hash)) === '#lessons/mechanics-energy' && Math.abs((await p.evaluate(() => scrollY)) - y0) < 4, '보던 자리 그대로');
  check(!/시뮬/.test(await text(p)), '시뮬레이션 단추는 없음'); await go(p, '#lessons/mechanics-energy/2-3/s0'); f = await inLesson(p); check(/lesson/.test(f.url()) && !/sim/.test(f.url()), '예전 시뮬레이션 주소는 그 소단원의 수업 화면으로');
  await p.goBack(); check(await gone(p), '뒤로 가기로도 닫힘');
  await p.click('.lsn[data-id="1-1"] a.lgo'); f = await inLesson(p); await p.waitForTimeout(700);
  // PC : 마우스로 끌어서 쪽 넘기기 (앱 안에서 열었을 때도)
  const nth = () => f.evaluate(() => (document.body.innerText.match(/(\d+)\s*\/\s*(\d+)/) || [])[1]);
  const pull = async (y1, y2) => { await p.mouse.move(1400, y1); await p.mouse.down(); await p.mouse.move(1400, (y1 + y2) / 2, { steps: 5 }); await p.mouse.move(1400, y2, { steps: 5 }); await p.mouse.up(); };
  const n0 = await nth(); await pull(800, 300); check(n0 === '1' && await until(async () => (await nth()) === '2'), '마우스로 위로 끌면 다음 쪽 (' + n0 + ' → ' + (await nth()) + ')');
  await p.waitForTimeout(700); await pull(300, 800); check(await until(async () => (await nth()) === '1'), '아래로 끌면 앞 쪽'); await p.waitForTimeout(500);
  await p.keyboard.press('Escape'); check(await gone(p), 'Esc 로도 닫힘');
  await p.fill('.lfind', '열효율'); check(await until(async () => (await p.$$('.lsn')).length >= 2), '찾기는 모든 과목에서'); await shot(p, 'l4-선생님-찾기-PC');
  await p.click('.lsn a.lgo'); f = await inLesson(p); await f.click('[data-suup-list]'); await gone(p); check((await p.inputValue('.lfind')) === '열효율', '닫으면 찾던 말 그대로');
  await p.keyboard.press('Control+k'); await p.waitForSelector('#finder input'); await p.fill('#finder input', '단진동'); await p.waitForSelector('#finder a.row:has-text("단진동")'); await p.click('#finder a.row:has-text("단진동")'); await inLesson(p); check(true, '찾기(Ctrl+K)에서도 바로 열기');
  await p.keyboard.press('Escape'); check(await gone(p), '바로 연 것도 닫힘'); await p.waitForSelector('.lsn'); check((await p.evaluate(() => location.hash)).startsWith('#lessons/mechanics-energy'), '그 과목 목록으로');
  await go(p, '#lessons/none/9-9'); check(await until(async () => /없는 수업/.test(await text(p, '#toast'))), '없는 주소는 알려 줌'); await p.waitForSelector('.lsn'); check(!(await p.$('#lessonbox')), '빈 화면이 남지 않음');
  await end(p, '선생님 PC');
  const q = await open(o.srv, 't', IPAD, '#home', o.T); await withClass(q); await go(q, '#lessons'); await q.waitForSelector('.lsn'); await shot(q, 'l5-선생님-아이패드'); await q.click('.lessons .subnav a:has-text("역학과 에너지")'); await q.click('.lsn[data-id="3-1"] a.lgo'); await inLesson(q); await q.waitForTimeout(700); check(await footOk(q), '아이패드 아래 띠도 겹치지 않음'); await shot(q, 'l6-선생님-수업화면-아이패드'); await end(q, '선생님 아이패드');
}
if (!ONLY || ONLY === '학생') {
  const o = make(); const p = await open(o.srv, 's', PHONE, '#home', S(studentLogin(o.srv, '20301')).token); await withClass(p); await p.waitForSelector('a.row[href="#lessons"]'); await shot(p, 'm1-학생-홈-폰');
  await p.click('a.row[href="#lessons"]'); await p.waitForSelector('.lsn'); console.log('  과목 차례 : ' + (await p.$$eval('.lessons .subnav a', (l) => l.map((x) => x.textContent).join(' · ')))); await shot(p, 'm2-학생-목록-폰');
  await p.click('.lessons .subnav a:has-text("역학과 에너지")'); await p.click('.lsn[data-id="1-2"] a.lgo'); await inLesson(p); await p.waitForTimeout(700); await shot(p, 'm3-학생-수업화면-폰'); check(await p.isVisible('.lclose'), '세로 휴대폰 : 큰 닫기 단추'); await p.click('.lclose'); check(await gone(p), '닫기 단추로 닫힘'); await p.click('.lsn[data-id="1-2"] a.lgo'); await inLesson(p); await p.goBack(); check(await gone(p), '뒤로 가기로 닫힘');
  await go(p, '#more'); await p.waitForSelector('a.row[href="#lessons"]'); check(true, '[전체]에도 있음'); await end(p, '학생 폰');
  const k = await open(o.srv, 's', PHONE, '#home', kTok(o, '10101', 'k-pass-123')); await withClass(k); await k.waitForSelector('a.row[href="#lessons"]'); await shot(k, 'm4-수업학생-홈-폰'); await k.click('a.row[href="#lessons"]'); await k.waitForSelector('.lsn'); check(true, '수업만 듣는 학생도 봄'); await end(k, '수업 학생');
}
if (!ONLY || ONLY === '학부모') {
  const o = make(); const p = await open(o.srv, 'p', PHONE, '#home', S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token); await withClass(p); await p.waitForSelector('main .card'); check(!(await p.$('a[href="#lessons"]')), '학부모 홈에는 없음');
  await go(p, '#more'); await p.waitForSelector('main a.row'); check(!(await p.$('a[href="#lessons"]')), '학부모 [전체]에도 없음'); await go(p, '#lessons/mechanics-energy/1-1'); await p.waitForTimeout(400); check(!(await p.$('#lessonbox')), '주소로도 열리지 않음 (홈으로)'); await end(p, '학부모');
}
if (!ONLY || ONLY === '끄기') {
  const o = make(); const p = await open(o.srv, 't', PC, '#settings/feat', o.T); await withClass(p); await p.waitForSelector('.switch[aria-label="수업 자료"]'); await p.click('.switch[aria-label="수업 자료"]');
  check(await until(() => /수업 자료|lesson/.test(String(val(o, '숨긴 기능')))), '스위치로 끄기 (' + val(o, '숨긴 기능') + ')'); check(await until(async () => !(await p.$('#side a[data-k="#lessons"]'))), '메뉴에서 사라짐');
  const s = await open(o.srv, 's', PHONE, '#home', S(studentLogin(o.srv, '20301')).token); await withClass(s); await s.waitForSelector('main .card'); check(!(await s.$('a[href="#lessons"]')), '학생 화면에서도 사라짐'); await go(s, '#lessons'); await s.waitForTimeout(300); check(!(await s.$('.lsn')), '주소로도 못 봄'); await end(s, '끈 학생');
  await p.click('.switch[aria-label="수업 자료"]'); await p.waitForSelector('#side a[data-k="#lessons"]'); await end(p, '끄기');
  const bad = { on: true }, q = await open(o.srv, 't', PC, '#home', o.T); await withClass(q, bad); await q.waitForSelector('#side a[data-k="#lessons"]'); await q.click('#side a[data-k="#lessons"]'); check(await until(async () => /목록을 받지 못했습니다/.test(await text(q))), '목록을 못 받으면 알려 줌'); bad.on = false; await q.click('button:has-text("다시 해 보기")'); await q.waitForSelector('.lsn'); check(true, '다시 해 보기로 뜸'); await end(q, '끊긴 인터넷');
}
await b.close(); console.log(fail.length ? '실패 ' + fail.length : '모두 통과'); process.exit(fail.length ? 1 : 0);
