// 화면 시험 : 1.17.0 나이스 수업 시간표 (내 시간표 · 반 시간표 · 고르기 · 홈 · 학생 · 학부모)
//   node test/ui-260.mjs <사진 폴더> [선생님|아이패드|폰|학생|없음]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, parentCode, studentLogin, withSchool, sha } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-260.mjs <사진 폴더> [부분]'); process.exit(1); }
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
import { fakeTimes } from './fake-time.mjs';
const MINE = '역학과 에너지A @ 2-3, 2-4 ; 역학과 에너지B @ 2-1, 2-5, 2-6 ; 통합과학1 @ 1-2, 1-5';
function ready(o = {}) {
  const F = fakeTimes(o), { srv, T } = readyClass({ hideAlerts: true, neis: o.neis || F.neis });
  if (o.key !== false) S(srv.call('t.settingsSave', { values: { '나이스 인증키': 'testkey', '학년': '2', '반': '3', ...(o.mine === false ? {} : { '내 시간표': MINE }), ...(o.set || {}) } }, T));
  return { srv, T, F };
}
const nav = async (f, h) => { await f.evaluate((x) => { location.hash = x; }, h); };
/** 표의 한 줄 : [월, 화, 수, 목, 금] */
const row = (p, n) => p.$$eval('.tt tbody tr', (l, n) => [...l[n - 1].querySelectorAll('td')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), n);

if (!ONLY || ONLY === '선생님') {
  const { srv, T } = ready({ mine: false }); const p = await open(srv, 't', PC, '#home', T); await p.waitForSelector('#side a');
  check(await until(async () => /오늘 시간표/.test(await text(p)) && /가르치는 과목과 반을 고르면/.test(await text(p))), '홈에 [오늘 시간표] : 아직 안 골랐으면 고르기 단추'); check(/시간표/.test(await text(p, '#side')), '옆 메뉴 [시간표]');
  await p.click('#side a[href="#time"]'); await p.click('a.btn:has-text("내 수업 고르기")'); await p.waitForSelector('.ttsubs li');
  check(/역학과 에너지A|통합과학1/.test((await p.$$eval('.ttsubs li > b', (l) => l.slice(0, 3).map((x) => x.innerText))).join()), '과학 과목이 먼저'); await p.fill('input[type=search]', '역학과에너지'); check((await p.$$('.ttsubs li')).length === 2, '찾기');
  await p.click('.ttsubs li:has-text("역학과 에너지A") label:has-text("2-3")'); await p.click('.ttsubs li:has-text("역학과 에너지A") label:has-text("2-4")'); check(/2-3 · 2-4/.test((await row(p, 4)).join('|')), '고르면 바로 옆 시간표에 (두 반을 한 칸에)');
  await p.fill('input[type=search]', '통합과학'); await p.click('.ttsubs li:has-text("통합과학1") label:has-text("1-5")'); await p.fill('input[type=search]', ''); check(/고른 수업 3개/.test(await text(p)), '찾는 말을 지워도 고른 것은 그대로'); await shot(p, 'a1-고르기-PC');
  await p.click('.ttsave button'); await p.waitForFunction(() => location.hash === '#time'); await p.waitForSelector('.tt .sj.my'); check(/역학과 에너지A 2-3 · 2-4/.test((await row(p, 4)).join('|')) && /이 주의 수업/.test(await text(p)), '내 시간표'); await shot(p, 'a2-내시간표-PC');
  check((await p.$$eval('.tt thead th.now', (l) => l.map((x) => x.innerText.replace(/\s/g, '')))).join() === '화3/2', '오늘 칸 표시'); check(/삼일절/.test(await text(p, '.tt')), '쉬는 날은 한 칸으로');
  await p.click('.ttbar button[aria-label="다음 주"]'); check(await until(async () => /3\/8/.test(await text(p, '.tt')) && !/삼일절/.test(await text(p, '.tt'))), '다음 주'); await shot(p, 'a2-다음주-PC');
  await p.click('.subnav a:has-text("반 시간표")'); await p.waitForSelector('.ttgrades'); check((await p.$eval('input[name=ttc]:checked', (x) => x.value)) === '2-3' && (await p.$$('.tt .sj.my')).length > 0, '반 시간표 : 우리 반부터, 내 수업은 보라색');
  await p.click('.ttgrades label:has-text("1학년")'); await p.click('.ttgrades label:has-text("12반")'); check(await until(async () => (await p.$eval('input[name=ttc]:checked', (x) => x.value)) === '1-12'), '다른 반도'); await p.click('.ttgrades label:has-text("2학년")'); await p.click('.ttgrades label:text-is("6반")'); check(await until(async () => /보강/.test(await text(p, '.tt'))), '보강 표시'); await shot(p, 'a3-반시간표-PC');
  await nav(p, '#home'); check(await until(async () => (await p.$$('.ttday li')).length > 0), '홈 : 내 수업'); await shot(p, 'a4-홈-PC'); await nav(p, '#settings/feat'); check(await until(async () => /내 시간표 · 반 시간표/.test(await text(p))), '기능 끄기에 시간표'); await end(p, '선생님');
}
if (!ONLY || ONLY === '다시') {
  const w = ready({ set: { '내 시간표': '물리학Ⅱ @ 3-1' } }); const x = await open(w.srv, 't', PC, '#time', w.T); check(await until(async () => /고른 수업이 이 주에 없습니다/.test(await text(x))), '맞는 수업이 없으면 다시 고르라고'); await nav(x, '#time/pick'); check(await until(async () => /이번 시간표에 없음/.test(await text(x))), '고르기에 예전 과목도 보여 뺄 수 있음'); await end(x, '다시 고르기');
  // 시험 주간과 방학 : 주를 옮겨 가며
  const v = ready(); const q = await open(v.srv, 't', PC, '#time', v.T); await q.waitForSelector('.tt'); for (let i = 0; i < 19; i++) { await q.click('.ttbar button[aria-label="다음 주"]'); await q.waitForTimeout(120); } check(await until(async () => /7\/12/.test(await text(q, '.tt')) && /기말고사/.test(await text(q, '.tt'))), '시험 주간 : 과목 위에 기말고사'); await shot(q, 'a5-시험-PC');
  await q.click('.ttbar button[aria-label="다음 주"]'); check(await until(async () => (await q.$$('.tt td.off')).length === 5), '방학 주는 날마다 한 칸'); await shot(q, 'a6-방학-PC'); await end(q, '시험 · 방학');
}
for (const [w, size] of [['아이패드', IPAD], ['폰', PHONE]]) if (!ONLY || ONLY === w) {
  const { srv, T } = ready(); const p = await open(srv, 't', size, '#home', T); check(await until(async () => (await p.$$('.ttday li')).length > 0), w + ' : 홈 오늘 시간표'); if (w === '아이패드') { const box = (s) => p.$eval(s, (x) => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top }; }), c = await box('.calcard'), d = await box('.card:has(> .head a[href="#time"])'); check(d.t < c.t && d.r - d.l > 800, '아이패드 : 교과 업무 아래에 오늘 시간표를 가로로 넓게'); } await shot(p, 'b1-홈-' + w);
  await nav(p, '#time'); await p.waitForSelector('.tt .sj.my'); await shot(p, 'b2-내시간표-' + w); await nav(p, '#time/class'); await p.waitForSelector('.ttgrades'); await shot(p, 'b3-반시간표-' + w); check(await p.$eval('.ttbox', (x) => x.scrollWidth <= x.clientWidth + 1), w + ' : 표가 잘리지 않음'); await nav(p, '#time/pick'); await p.waitForSelector('.ttsubs li'); await shot(p, 'b4-고르기-' + w); await end(p, w);
}
if (!ONLY || ONLY === '학생') {
  const { srv } = ready(); const s = await open(srv, 's', PHONE, '#more', S(studentLogin(srv, '20301')).token); await s.waitForSelector('a.row:has-text("시간표")'); check(/2학년 3반/.test(await text(s)), '[전체]에 시간표'); await s.click('a.row:has-text("시간표")'); await s.waitForSelector('.tt .sj'); check(/2학년 3반 시간표/.test(await text(s)), '학생 : 우리 반 한 주'); await shot(s, 'c1-학생-폰');
  await s.click('label:has-text("다음 주")'); check(await until(async () => /3\/8/.test(await text(s, '.tt'))), '다음 주'); check((await s.$$('#nav a')).length === 5, '아래 메뉴는 그대로 5개'); await end(s, '학생');
  const p = await open(srv, 'p', IPAD, '#more', S(srv.call('parent', { code: parentCode(srv, '20301') })).token); await p.click('a.row:has-text("시간표")'); await p.waitForSelector('.tt .sj'); await shot(p, 'c2-학부모-아이패드'); await end(p, '학부모');
}
if (!ONLY || ONLY === '없음') {
  const { srv, T } = ready({ key: false }); const p = await open(srv, 't', PC, '#time', T); check(await until(async () => /인증키가 있어야/.test(await text(p))), '인증키가 없으면 넣는 곳으로'); await shot(p, 'd1-인증키없음-PC'); await nav(p, '#home'); await p.waitForSelector('.bento'); await p.waitForTimeout(500); check(!/오늘 시간표/.test(await text(p)), '홈 칸은 안 보임'); await end(p, '인증키 없음');
  const s = await open(srv, 's', PHONE, '#more', S(studentLogin(srv, '20301')).token); await s.waitForSelector('a.row'); check(!/시간표/.test(await text(s)), '학생에게도 안 보임'); await end(s, '학생 없음');
  const o = ready({ neis: (u) => (/Timetable/.test(u) ? 'throw' : { schoolInfo: [{ head: [{ list_total_count: 1 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [{ SCHUL_NM: '가짜', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] }) }); const q = await open(o.srv, 't', PC, '#time', o.T); check(await until(async () => /시간표를 불러오지 못했습니다/.test(await text(q))), '나이스가 안 되면 까닭'); await end(q, '나이스 안 됨');
}
await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exit(fail.length ? 1 : 0);
