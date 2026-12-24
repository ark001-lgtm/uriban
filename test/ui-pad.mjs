// 화면 시험 : 아이패드에서 손가락으로 홈 꾸미기 (11형 가로 · 13형 가로 · 세로) + 새 버전 확인
//   node test/ui-pad.mjs <사진 폴더> [11형|13형|세로|버전]
import http from 'node:http'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-pad.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run', TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/json', '.png': 'image/png' };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); }, S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';   // 아이패드 사파리는 맥이라고 한다
let swNo = 0;   // 올라간 서비스 워커 번호 (0 : 지금 파일 그대로)
/** 서비스 워커까지 진짜로 돌려 보려고 이 컴퓨터 안에서만 여는 작은 서버 */
const serve = (o) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const send = (type, body, code = 200) => { r.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }); r.end(body); };
    if (q.url === '/run') { let t = ''; q.on('data', (d) => { t += d; }); q.on('end', () => { const { action, token, ...body } = JSON.parse(t || '{}'); send('application/json', JSON.stringify(o.srv.call(action, body, token))); }); return; }
    const p0 = new URL(q.url, 'http://x').pathname.replace(/^\/uriban\//, ''), p = !p0 || p0.endsWith('/') ? p0 + 'index.html' : p0;
    if (p === 'common/config.js') return send(TY['.js'], "self.UB_EXEC = '/run';");
    const f = new URL(p, ROOT); if (/\.\./.test(p) || !fs.existsSync(f) || !path.extname(p)) return send('text/plain', '', 404);
    let body = fs.readFileSync(f); if (p === 't/sw.js' && swNo) body = String(body).replace(/uriban-t-v\d+/, 'uriban-t-v' + swNo);
    send(TY[path.extname(p)] || 'application/octet-stream', body);
  }); s.listen(0, '127.0.0.1', () => ok(s));
});
async function open(o, size, hash, sw) {
  const ctx = await b.newContext({ viewport: size, hasTouch: true, userAgent: UA, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: sw ? 'allow' : 'block' });
  if (!sw) await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, o.srv.now);
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));   // 진짜 아이패드는 5
  if (!sw) await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(f); if (p === 't/sw.js' && swNo) body = String(body).replace(/uriban-t-v\d+/, 'uriban-t-v' + swNo);
    return r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body });
  });
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.srv.call(action, body, tk)) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.fulfill({ contentType: TY['.html'], body: '' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript((t) => { try { sessionStorage.setItem('uriban:t:token', t); } catch { /* 안쪽 틀 */ } }, o.T);
  await p.goto((sw || 'https://app.test') + '/uriban/t/' + hash);
  p.cdp = await ctx.newCDPSession(p); p.touch = (type, x, y) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  return p;
}
const mid = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
/** 손가락으로 끌기 : hold 만큼 누르고 있다가 여러 걸음으로 */
async function drag(p, a, z, hold) {
  await p.touch('touchStart', a.x, a.y); await p.waitForTimeout(hold);
  for (let i = 1; i <= 10; i++) { await p.touch('touchMove', a.x + (z.x - a.x) * i / 10, a.y + (z.y - a.y) * i / 10); await p.waitForTimeout(25); }
  await p.waitForTimeout(120); await p.touch('touchEnd');
}
const pv = (p) => p.$$eval('.pv > .card', (l) => l.map((c) => c.dataset.hc)), home = (p) => p.$$eval('main .bento:not(.pv) > .card', (l) => l.map((c) => c.dataset.hc));
const val = (o, k) => (S(o.srv.call('t.settings', {}, o.T)).list.find((x) => x.key === k) || {}).value;
const shot = async (p, n, full) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full }); };

for (const [name, size] of [['11형', { width: 1180, height: 820 }], ['13형', { width: 1366, height: 1024 }], ['세로', { width: 820, height: 1180 }]]) {
  if (ONLY && ONLY !== name) continue;
  const { srv, T } = readyClass({ hideAlerts: true }), o = { srv, T };
  const p = await open(o, size, '#home'); await p.waitForSelector('.bento .calcard .cell');
  check((await home(p))[0] === 'subj', name + ' : 홈은 교과 업무가 맨 앞 (아이패드로 알아봄)');
  await p.locator('.homeedit a').tap(); await p.waitForSelector('.pv .calcard .cell'); await p.waitForTimeout(200);
  check(await p.locator('.pvtop button.on').innerText() === '아이패드', name + ' : [홈 꾸미기]를 누르면 아이패드 것이 열림'); await shot(p, name + '-1-꾸미기');
  // 화면 밀기 : 칸 위에서 바로 움직이면 자리 바꾸기가 아니다
  const was = (await pv(p)).join();
  // ① 꾹 눌러 끌어서 자리 바꾸기 : 교과 업무 → 달력 자리
  const cal = await mid(p, '.pv [data-hc=cal] .pvov'), sub = await mid(p, '.pv [data-hc=subj] .pvov');
  await drag(p, sub, { x: sub.x, y: sub.y - 40 }, 30); check((await pv(p)).join() === was, name + ' : 바로 밀면 화면 밀기 (자리는 그대로)');
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500); const a = await mid(p, '.pv [data-hc=subj] .pvov'), c = await mid(p, '.pv [data-hc=cal] .pvov');
  await drag(p, a, { x: c.x, y: Math.min(c.y, size.height - 90) }, 420); check((await pv(p))[0] === 'cal' && (await pv(p))[1] === 'subj', name + ' : 꾹 눌러 끌면 자리가 바뀜 (' + (await pv(p)).slice(0, 3).join() + ')');
  // ② 손잡이로 너비
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); const wOf = () => p.evaluate(() => parseInt(document.querySelector('.pv [data-hc=cal]').style.gridColumn.replace(/\D+/, ''), 10) || document.querySelector('.pv [data-hc=cal]').offsetWidth);
  const w0 = (await mid(p, '.pv [data-hc=cal]')).w; let g = await mid(p, '.pv [data-hc=cal] .pvh.r'); check(g.w >= 38, name + ' : 손잡이가 손가락에 넉넉함 (' + Math.round(g.w) + 'px)');
  g.y = Math.min(g.y, size.height - 100); const dir = w0 > size.width * .5 ? -1 : 1; await drag(p, g, { x: g.x + dir * 120, y: g.y }, 20); const w1 = (await mid(p, '.pv [data-hc=cal]')).w;
  check(dir * (w1 - w0) > 40, name + ' : 손잡이를 끌면 너비가 바뀜 (' + Math.round(w0) + ' → ' + Math.round(w1) + ')'); void wOf;
  // ③ 톡 누르면 고르기 → 단추로 크기
  await p.locator('.pv [data-hc=memo] .pvov').tap({ position: { x: 30, y: 40 } }); check(/메모/.test(await p.innerText('.pvbar')), name + ' : 톡 누르면 그 칸의 단추가 나옴'); await p.locator('.pvbar button[aria-label="메모 높이 늘리기"]').tap(); check(/\d{3}/.test(await p.innerText('.pvbar')), name + ' : 단추로 높이 바꾸기');
  await shot(p, name + '-2-바꾼뒤');
  // ④ 아래 목록 : 손잡이로 차례, 네모로 빼기
  await p.locator('#home .olist li', { hasText: '최근 공지' }).first().locator('input').tap(); check(!(await pv(p)).includes('notice') && !(await pv(p)).includes('notices'), name + ' : 네모를 끄면 미리보기에서도 빠짐');
  const n0 = (await pv(p)).join(); const li = p.locator('#home .olist li', { hasText: '메모' }).first(); await p.evaluate(() => scrollBy(0, document.querySelector('#home .olist li').getBoundingClientRect().top - 260)); await p.waitForTimeout(200); const gr = await li.locator('.grip').boundingBox(), top = await p.locator('#home .olist li').first().boundingBox();
  await drag(p, { x: gr.x + gr.width / 2, y: gr.y + gr.height / 2 }, { x: gr.x + gr.width / 2, y: top.y + 6 }, 60); check((await pv(p)).join() !== n0 && (await pv(p))[0] === 'memo', name + ' : 목록의 손잡이를 끌어 차례 바꾸기 (' + (await pv(p)).slice(0, 3).join() + ')');
  const now = (await pv(p)).join(); await p.locator('button:has-text("홈 저장")').tap(); check(await until(() => /-최근 공지/.test(val(o, '홈 칸 아이패드'))), name + ' : 저장됨'); check(/^달력, 메모/.test(val(o, '홈 칸')) && !/-/.test(val(o, '홈 칸')), name + ' : PC 홈은 안 바뀜');
  await p.evaluate(() => { location.hash = '#home'; }); await p.waitForSelector('.bento:not(.pv) .calcard .cell'); check((await home(p)).join() === now, name + ' : 홈에 그대로 나옴'); await shot(p, name + '-3-홈', true);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' : 옆으로 넘치지 않음'); check(!p.errors.length, name + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close();
}

if (!ONLY || ONLY === '버전') {
  const { srv, T } = readyClass({ hideAlerts: true }), o = { srv, T }; srv.now = Date.now(); swNo = 91; const web = await serve(o), at = 'http://localhost:' + web.address().port;
  const p = await open(o, { width: 1180, height: 820 }, '#home', at); await p.waitForSelector('.bento .calcard .cell');
  const ok = await until(() => p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active && (await caches.keys()).join()), 9000);
  check(ok, '서비스 워커가 켜짐 (' + ok + ')');
  if (ok) {
    await p.reload(); await p.waitForSelector('.homefoot .ver'); check(await until(async () => /화면 91/.test(await p.innerText('.homefoot .ver'))), '홈 아래에 화면 번호 (' + (await p.innerText('.homefoot .ver')) + ')');
    await p.locator('.homefoot .linkbtn').tap(); check(await until(async () => /가장 새 버전/.test(await p.innerText('body'))), '새 버전이 없으면 : 가장 새 버전입니다');
    swNo = 92; const t = Date.now(); await p.locator('.homefoot .linkbtn').tap(); check(await until(async () => /화면 92/.test(await p.innerText('.homefoot .ver')), 12000), '새 버전이 있으면 : 받아서 저절로 바뀜 (' + (Date.now() - t) + 'ms)');
    check(!p.errors.length, '버전 : 오류 없음 ' + p.errors.join(' | ')); await shot(p, '버전-홈아래', true);
    check(Date.now() - t < 5000, '새 버전은 5초 안에 바뀜');
    // 앱으로 돌아오기만 해도 (단추를 안 눌러도) 새 버전으로
    swNo = 93; await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 60000; dispatchEvent(new Event('focus')); }); check(await until(async () => /화면 93/.test(await p.innerText('.homefoot .ver')), 12000), '앱으로 돌아오면 저절로 확인해서 바뀜');
    // 열기만 해도
    swNo = 94; const t2 = Date.now(); await p.reload(); check(await until(async () => /화면 94/.test(await p.innerText('.homefoot .ver')), 12000), '앱을 열면 저절로 바뀜 (' + (Date.now() - t2) + 'ms)'); check(Date.now() - t2 < 5000, '앱을 열 때도 5초 안에 바뀜');
    // 올리는 순간에 예전 파일이 섞였어도 1분 뒤 스스로 고친다
    await p.evaluate(async () => { const c = await caches.open('uriban-t-v94'); await c.put(new URL('../common/xls.js', location.href).href, new Response('/* 예전 것 */')); });
    swNo = 94; await p.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms === 60000 ? 300 : ms, ...a); }); await p.reload();
    check(await until(() => p.evaluate(async () => { const c = await caches.open('uriban-t-v94'); const r = await c.match(new URL('../common/xls.js', location.href).href); return (await r.text()).length > 5000; })), '섞인 예전 파일을 스스로 고침');
  }
  await p.context().close(); web.close();
}
await b.close(); console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exitCode = fail.length ? 1 : 0;
