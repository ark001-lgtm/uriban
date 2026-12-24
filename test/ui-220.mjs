// 화면 시험 : 1.12.0 (홈 링크 칸 · 하루 안의 차례 끌기 · 공지와 걷을 것 합치기 · 학생 학부모 홈 차례)
//   node test/ui-220.mjs <사진 폴더> [링크|차례|펜슬|걷기|학생홈]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-220.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, TALL = { width: 820, height: 1180 }, PHONE = { width: 390, height: 844 };
const HH = 'https://app.test/uriban/';
const LIST = { subjects: [['phys', '물리학'], ['energy', '역학과 에너지'], ['em', '전자기와 양자']].map(([id, name]) => ({ id, name, units: [{ name: '1단원', lessons: [1, 2, 3].map((i) => ({ id: 'l' + i, no: '0' + i, title: name + ' 소단원 ' + i, href: id + i + '.html', sims: [] })) }] })) };
const plan = [{ AA_YMD: '20270301', EVENT_NM: '삼일절', SBTR_DD_SC_NM: '공휴일' }, { AA_YMD: '20270303', EVENT_NM: '진단평가' }, { AA_YMD: '20270315', EVENT_NM: '개교기념일', SBTR_DD_SC_NM: '휴업일' }, { AA_YMD: '20270322', EVENT_NM: '재량휴업일', SBTR_DD_SC_NM: '휴업일' }];
const head = (n) => ({ head: [{ list_total_count: n }, { RESULT: { CODE: 'INFO-000' } }] });
const neis = (url) => {
  const q = new URL(url).searchParams;
  if (/schoolInfo/.test(url)) return { schoolInfo: [head(1), { row: [{ SCHUL_NM: '가짜고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
  if (/SchoolSchedule/.test(url)) { const l = plan.filter((r) => r.AA_YMD >= q.get('AA_FROM_YMD') && r.AA_YMD <= q.get('AA_TO_YMD')); return l.length ? { SchoolSchedule: [head(l.length), { row: l }] } : { RESULT: { CODE: 'INFO-200' } }; }
  return { RESULT: { CODE: 'INFO-200' } };
};
/** 우리 반 네 명 + 수업 학생. roster : false 면 우리 반 명단이 비었다 (교과 전담처럼) */
function make(opt = {}) {
  const { srv, T } = readyClass({ hideAlerts: true, neis, ...opt });
  S(srv.call('t.settingsSave', { values: { '나이스 인증키': 'k' } }, T));
  const many = []; for (let c = 1; c <= 3; c++) for (let n = 1; n <= 12; n++) many.push(['m' + c + n, '1' + String(c).padStart(2, '0') + String(n).padStart(2, '0'), '학생' + '가나다'[c - 1] + n, sha('1234'), c === 3 ? '통합과학,물리학' : '통합과학']);
  withSchool(srv, { key: 'abc123teacherhash', subjects: ['물리학', '통합과학', '역학과 에너지'], users: [['u1', '20301', '김하나', sha('a1'), '물리학'], ['u2', '20302', '이두리', sha('a2'), '물리학,통합과학'], ...many] });
  return { srv, T };
}
async function open(srv, kind, size, hash, token) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size !== PC, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (r) => {
    const full = new URL(r.request().url()).pathname;
    if (full === '/class/list.json') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(LIST) });
    if (/^\/class\//.test(full)) return r.fulfill({ contentType: TY['.html'], body: '<!doctype html><button data-suup-list>목록</button><h1>수업 화면</h1>' });
    let p = full.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(srv.call(action, body, tk)) }); });
  // 가짜 교과 앱 : 진짜처럼 안쪽 틀에서 돌고, 단추를 누르면 '링크가 지났다'고 알린다
  await ctx.route(/script\.google/, (r) => { const u = r.request().url(); r.fulfill({ contentType: TY['.html'], body: /inner/.test(u) ? `<!doctype html><button id="old" onclick="window.top.postMessage({ hub: 'again' }, '*')">지난 링크</button><p id="u"></p><script>document.getElementById('u').textContent = location.href</script>` : '<!doctype html><iframe src="https://script.googleusercontent.com/inner?' + encodeURIComponent(u) + '" style="width:100%;height:300px"></iframe>' }); });
  await ctx.route(/script\.googleusercontent/, (r) => r.fulfill({ contentType: TY['.html'], body: `<!doctype html><button id="old" onclick="window.top.postMessage({ hub: 'again' }, '*')">지난 링크</button><h1>가짜 교과 앱</h1>` }));
  await ctx.route(/jsdelivr|github\.io/, (r) => r.fulfill({ contentType: TY['.html'], body: '<!doctype html><h1>가짜</h1>' }));
  await ctx.route(/example\.(com|org)/, (r) => r.fulfill({ contentType: TY['.html'], body: '<!doctype html><title>바깥 사이트</title><h1>바깥 사이트</h1>' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript(([k, t]) => { try { (k === 't' ? sessionStorage : localStorage).setItem('uriban:' + k + ':token', t); } catch { /* 안쪽 틀 */ } }, [kind, token]);
  await p.goto(HH + kind + '/' + hash);
  return p;
}
const shot = async (p, n, full) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full }); };
const text = (p, sel = 'main') => p.innerText(sel);
const end = async (p, w) => { check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close(); };
const live = (o, a, x) => S(o.srv.call(a, x || {}, o.T));
const val = (o, k) => (live(o, 't.settings').list.find((x) => x.key === k) || {}).value;
const home = (p) => p.$$eval('main .bento:not(.pv) > .card', (l) => l.map((c) => c.dataset.hc));
const overlap = (p, sel) => p.evaluate((s) => { const r = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()); let n = 0; r.forEach((a, i) => r.forEach((c, j) => { if (i < j && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) n++; })); return n; }, sel);
const ev = (o, date, title, x) => S(o.srv.call('t.save', { tab: 'events', row: { date, title, target: '선생님', ...x } }, o.T)).row;

/** 마우스로 끌기 */
const drag = async (p, from, to) => { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x + 2, from.y + 9, { steps: 3 }); await p.mouse.move(to.x, to.y, { steps: 10 }); await p.waitForTimeout(80); };
const box = async (l) => { const r = await l.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.y, bot: r.y + r.height, left: r.x }; };
const inCell = (p, d) => p.$$eval('.cell[data-day="' + d + '"] .it', (l) => l.map((x) => x.textContent));
const D = '2027-03-10';

if (!ONLY || ONLY === '링크') {
  const o = make(); live(o, 't.save', { tab: 'notes', row: { title: '홈 메모', body: '적어 둔 글', pinned: true } });
  let p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.linkcard');
  const h = await home(p); check(h.indexOf('link') === h.indexOf('memo') + 1, '홈 : 메모 바로 뒤에 [링크] 칸 (' + h.join(' ') + ')');
  check(!(await p.$('.memocard .btn')) && (await p.inputValue('.memopad')) === '적어 둔 글', '메모 칸에는 메모만');
  check(/주소를 모아 두는 칸/.test(await text(p, '.linkcard')), '링크가 없을 때 안내');
  const add = async (u, t) => { await p.click('.linkcard button:has-text("링크 더하기")'); await p.waitForSelector('.modal input, .mbox input'); const i = p.locator('.mbox input'); await i.nth(0).fill(u); await i.nth(1).fill(t); await p.click('.mbox button:has-text("저장")'); await p.waitForSelector('.lktile:has-text("' + t + '")'); o.srv.advance(3000); };
  const T3 = ['나이스', '드라이브', '채점표']; for (const [i, t] of T3.entries()) await add('example.com/' + i, t);
  const tiles = (q = p) => q.$$eval('.lktile .t', (l) => l.map((x) => x.textContent));
  check((await tiles()).join() === T3.join(), '저장한 차례대로 보임 : ' + (await tiles()).join());
  for (let i = 4; i <= 24; i++) { live(o, 't.save', { tab: 'notes', row: { title: '사이트 ' + i, url: 'https://example.com/s' + i } }); o.srv.advance(2000); }
  await p.close(); p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForFunction(() => document.querySelectorAll('.lktile').length === 24); check(true, '링크 24개도 모두 보임'); check((await overlap(p, 'main .bento > .card')) === 0, '칸이 겹치지 않음'); await shot(p, 'b1-링크-PC', true);
  const [pop] = await Promise.all([p.context().waitForEvent('page'), p.click('.lktile >> nth=0')]); check(await until(() => /example\.com\/0/.test(pop.url())), '누르면 새 창으로 열림'); await pop.close();
  await p.click('.linkcard .linkbtn:has-text("고치기")'); await p.waitForSelector('.linkcard .srt .grip');
  const a = await box(p.locator('.linkcard .srt').nth(2).locator('.grip')), z = await box(p.locator('.linkcard .srt').nth(0)); await drag(p, a, { x: a.x, y: z.top + 4 }); await p.mouse.up();
  check(await until(() => (live(o, 't.list', { tab: 'notes' }).ord || []).length === 24), '끌어서 바꾼 차례가 저장됨');
  await p.click('.linkcard .linkbtn:has-text("다 됐어요")'); check((await tiles())[0] === '채점표', '끌어 올린 것이 맨 앞 : ' + (await tiles()).slice(0, 3).join());
  await p.click('.linkcard .linkbtn:has-text("고치기")'); await p.click('.linkcard .srt .irow >> nth=1'); await p.waitForSelector('.mbox'); await p.locator('.mbox input').nth(1).fill('나이스 업무'); await p.click('.mbox button:has-text("저장")');
  check(await until(async () => /나이스 업무/.test(await text(p, '.linkcard'))), '눌러서 제목 고치기'); await p.click('.linkcard .linkbtn:has-text("다 됐어요")'); check((await tiles())[1] === '나이스 업무', '고쳐도 자리는 그대로');
  await p.goto(HH + 't/#todos/notes'); await p.waitForSelector('.linkgrid .lnkgo'); check((await p.$$eval('.linkgrid b', (l) => l.map((x) => x.textContent)))[0] === '채점표', '교무수첩 [메모]에도 같은 차례'); await end(p, '링크');
  // 아이패드 : 달력 옆에 메모와 링크가 위아래로
  p = await open(o.srv, 't', IPAD, '#home', o.T); await p.waitForSelector('.lktile'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => Object.fromEntries(['cal', 'memo', 'link'].map((k) => { const x = document.querySelector('[data-hc=' + k + ']').getBoundingClientRect(); return [k, { l: x.left, r: x.right, t: x.top, b: x.bottom }]; })));
  check(r.memo.l > r.cal.r - 1 && Math.abs(r.link.l - r.memo.l) < 2 && r.link.t >= r.memo.b, '아이패드 : 메모 아래에 링크'); await shot(p, 'b2-링크-아이패드', true); await end(p, '링크 아이패드');
  // 꾸미기에서 끌 수 있고, 예전에 홈을 꾸며 둔 사람에게도 새 칸이 나온다
  live(o, 't.settingsSave', { values: { '홈 칸': '달력, 메모, 급식, 오늘의 업무, 교과 업무, -최근 공지' } }); p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.linkcard'); check((await home(p)).join().startsWith('cal,memo,link'), '홈을 꾸며 두었어도 메모 뒤에 나옴'); await end(p, '링크 꾸민 홈');
  live(o, 't.settingsSave', { values: { '홈 칸': '달력, 메모, 급식, -링크' } }); p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.memocard'); check(!(await p.$('.linkcard')), '빼 둔 사람에게는 안 나옴'); await end(p, '링크 뺀 홈');
}

if (!ONLY || ONLY === '차례') {
  const o = make(); const e = ['첫째', '둘째', '셋째'].map((t) => ev(o, D, t, { target: t === '둘째' ? '모두' : '선생님' })); ev(o, D, '함께 봄', { target: '모두' });
  live(o, 't.save', { tab: 'todos', row: { title: '예전 할 일', due: D } });
  let p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.cell[data-day="' + D + '"] .it');
  const was = await inCell(p, D); check(was.join() === '첫째,둘째,셋째,함께 봄,예전 할 일', '처음 차례 : ' + was.join());
  // ① 달력 칸 안에서
  const it = (t) => p.locator('.cell[data-day="' + D + '"] .it', { hasText: t }); const f = await box(it('셋째')), g = await box(it('첫째'));
  await drag(p, f, { x: g.x, y: g.top + 2 }); check(!!(await p.$('.it.ins-b')), '끄는 동안 들어갈 자리에 줄이 보임'); await shot(p, 'c1-칸 안에서 끌기'); await p.mouse.up();
  check((await inCell(p, D)).join() === '셋째,첫째,둘째,함께 봄,예전 할 일', '칸 안에서 위로 : ' + (await inCell(p, D)).join()); check(!(await p.$('.mbox')), '끌고 놓아도 창이 열리지 않음');
  check(await until(() => ((live(o, 'calendar', { from: '2027-03-01', to: '2027-03-31' }).ord || {})[D] || []).length === 5), '서버에 저장됨');
  const l1 = await box(it('셋째')), l2 = await box(it('예전 할 일')); await drag(p, l1, { x: l2.x, y: l2.bot - 1 }); check(!!(await p.$('.it.ins-a')), '맨 아래 자리에도 줄'); await p.mouse.up(); check((await inCell(p, D)).at(-1) === '셋째', '맨 아래로');
  const s1 = await box(it('첫째')); await drag(p, s1, { x: s1.x, y: s1.y }); await p.mouse.up(); check((await inCell(p, D))[0] === '첫째', '제자리에 놓으면 그대로');
  // ② 날을 눌러 나온 창에서
  await p.click('.cell[data-day="' + D + '"] .n'); await p.waitForSelector('.mlist .srt'); const rows = () => p.$$eval('.mlist .srt b', (x) => x.map((y) => y.textContent));
  const m = await box(p.locator('.mlist .srt').nth(3).locator('.grip')), m0 = await box(p.locator('.mlist .srt').nth(0)); await drag(p, m, { x: m.x, y: m0.top + 3 }); await shot(p, 'c2-창에서 끌기'); await p.mouse.up();
  const top = (await rows())[0]; check((await inCell(p, D))[0] === top, '창에서 바꾸면 뒤의 달력도 바로 : ' + top); check(!!(await p.$('.mbox')), '창은 그대로 열려 있음');
  await p.focus('.mlist .srt .grip >> nth=0'); await p.keyboard.press('ArrowDown'); check((await rows())[1] === top, '키보드 ↓ 로도 옮김');
  await p.click('.mlist .srt .irow >> nth=0'); check(await until(async () => (await p.$$('.mbox')).length >= 1 && /고치기/.test(await p.innerText('body'))), '줄을 누르면 자세히'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  const now = await inCell(p, D);
  // ③ 다시 열어도 · 교무수첩 · 다가오는 일정 · 학생 달력도 같은 차례
  await until(() => { const x = live(o, 'calendar', { from: '2027-03-01', to: '2027-03-31' }).ord[D]; return x && x.length === 5; }); await p.waitForTimeout(400); await p.close();
  p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.cell[data-day="' + D + '"] .it'); check((await inCell(p, D)).join() === now.join(), '다시 열어도 그대로 : ' + now.join());
  const soon = (await p.$$eval('[data-hc=soon] b', (x) => x.map((y) => y.textContent))).filter((t) => now.includes(t)); check(soon.join() === now.slice(0, soon.length).join(), '다가오는 일정도 같은 차례');
  await p.goto(HH + 't/#todos'); await p.waitForSelector('.agenda b'); const ag = (await p.$$eval('.agenda b', (x) => x.map((y) => y.textContent))).filter((t) => now.includes(t)); check(ag.join() === now.join(), '교무수첩 [일정]도 같은 차례 : ' + ag.join());
  const share = now.filter((t) => ['둘째', '함께 봄'].includes(t)); const st = S(studentLogin(o.srv, '20301')).token; const q = await open(o.srv, 's', PHONE, '#cal', st); await q.waitForSelector('.cell[data-day="' + D + '"] .it'); check((await inCell(q, D)).join() === share.join(), '학생 달력도 같은 차례 : ' + share.join()); await end(q, '차례 학생');
  // ④ 다른 날로 옮기기는 예전처럼 · 새로 넣은 것은 뒤에 · 시각 차례로 되돌리기
  await p.goto(HH + 't/#home'); await p.waitForSelector('.cell[data-day="' + D + '"] .it'); await drag(p, await box(it('첫째')), await box(p.locator('.cell[data-day="2027-03-17"]'))); await p.mouse.up();
  check(await until(async () => (await inCell(p, '2027-03-17')).join() === '첫째'), '다른 날로 옮기기도 됨'); check(await until(() => live(o, 'calendar', { from: '2027-03-17', to: '2027-03-17' }).events.some((x) => x.title === '첫째')), '옮긴 날짜 저장');
  await p.click('.cell[data-day="' + D + '"] .n'); await p.waitForSelector('.sorthint'); await p.click('.sorthint .linkbtn'); check(await until(() => !live(o, 'calendar', { from: '2027-03-01', to: '2027-03-31' }).ord[D]), '[시각 차례로]로 되돌리기'); check((await inCell(p, D)).join() === '둘째,셋째,함께 봄,예전 할 일', '되돌린 차례');
  // ⑤ 저장이 안 되면 되돌린다
  await p.context().route(EXEC + '**', async (r) => { const j = JSON.parse(r.request().postData() || '{}'); if (j.action === 't.order') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: '시험 : 저장 안 됨' }) }); return r.fallback(); });
  await drag(p, await box(it('셋째')), { x: (await box(it('둘째'))).x, y: (await box(it('둘째'))).top + 2 }); await p.mouse.up(); check(await until(async () => (await inCell(p, D)).join() === '둘째,셋째,함께 봄,예전 할 일' && /저장 안 됨/.test(await p.innerText('body'))), '저장이 안 되면 원래대로 + 알림');
  await end(p, '차례');
}

if (!ONLY || ONLY === '펜슬') {   // 아이패드 : 꾹 눌러 끌기 (손가락 · 펜슬)
  const o = make(); ['가', '나', '다'].forEach((t) => ev(o, D, t)); const p = await open(o.srv, 't', IPAD, '#home', o.T); await p.waitForSelector('.cell[data-day="' + D + '"] .it');
  const it = (t) => p.locator('.cell[data-day="' + D + '"] .it', { hasText: t }); await it('가').scrollIntoViewIfNeeded(); const a = await box(it('다')), z = await box(it('가'));
  const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', a.x, a.y); await p.waitForTimeout(450); for (let i = 1; i <= 8; i++) { await touch('touchMove', a.x, a.y + (z.top + 2 - a.y) * i / 8); await p.waitForTimeout(20); }
  check(!!(await p.$('.it.ins-b')), '아이패드 : 꾹 눌러 끌면 들어갈 자리가 보임'); await touch('touchEnd'); check(await until(async () => (await inCell(p, D)).join() === '다,가,나'), '아이패드 : 칸 안에서 차례 바꾸기 ' + (await inCell(p, D)).join());
  await p.waitForTimeout(350); await p.locator('.cell[data-day="' + D + '"] .n').tap(); await p.waitForSelector('.mlist .srt'); const g = await box(p.locator('.mlist .srt').nth(2).locator('.grip')), t0 = await box(p.locator('.mlist .srt').nth(0));
  await touch('touchStart', g.x, g.y); for (let i = 1; i <= 10; i++) { await touch('touchMove', g.x, g.y + (t0.top + 3 - g.y) * i / 10); await p.waitForTimeout(20); } await touch('touchEnd');
  check(await until(async () => (await p.$$eval('.mlist .srt b', (x) => x.map((y) => y.textContent))).join() === '나,다,가'), '아이패드 : 창의 손잡이로 바로 끌기'); await shot(p, 'c3-아이패드 창'); await end(p, '펜슬');
}

if (!ONLY || ONLY === '걷기') {
  const o = make(); const st = S(studentLogin(o.srv, '20301')).token, mom = S(o.srv.call('parent', { code: parentCode(o.srv, '20302') })).token;
  let p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('#side a'); check(!(await p.$('#side a[data-k="#collect"]')), '옆 메뉴에서 [걷을 것]이 빠짐');
  await p.click('#side a[data-k="#n"]'); await p.waitForSelector('.ntabs a'); check((await p.$$eval('.ntabs a', (x) => x.map((y) => y.textContent.trim()))).join() === '공지 · 가정통신문,걷을 것,알림만 보내기', '공지 · 알림 안에 세 칸');
  await p.click('.ntabs a[href="#collect"]'); await p.waitForSelector('.colnew'); check((await p.getAttribute('#side a[data-k="#n"]', 'aria-current')) === 'page' || !!(await p.$('#side a[data-k="#n"].on')), '걷을 것을 볼 때 메뉴는 [공지 · 알림]');
  await p.click('button:has-text("공지로 알리고 걷기")'); await p.waitForSelector('form label:has-text("종이로 걷기")'); check(/저절로 들어갑니다/.test(await text(p)), '[종이로 걷기]가 골라진 채 새 공지'); 
  await p.locator('main form input[type=text]').first().fill('개인정보 활용 동의서'); await p.locator('main form textarea').first().fill('서명해서 내 주세요.'); await p.fill('main form input[type=date]', '2027-03-08'); await p.click('label:has-text("알림 안 보내기")'); await shot(p, 'd1-새 공지', true); await p.click('main form button[type=submit]');
  await p.waitForSelector('.hands .qpill'); check((await p.$$('.hands .qpill')).length === 4 && /누가 냈나/.test(await text(p)), '올리면 그 공지에서 바로 낸 사람 표시'); await shot(p, 'd2-공지와 걷기', true);
  await p.click('.hands .qpill:has-text("김하나")'); const col = () => live(o, 't.collects').list[0]; check(await until(() => !!col().done['20301']), '누르면 저장'); check(await until(async () => /저장됨/.test(await text(p))), '저장됨 표시');
  await p.click('a:has-text("공지 목록")'); await p.waitForSelector('main form'); check(await until(async () => /종이 1 \/ 4명 냄/.test(await text(p))), '공지 목록에 몇 명 냈는지'); 
  let q = await open(o.srv, 's', PHONE, '#home', mom); await q.waitForSelector('#hand'); check(/개인정보 활용 동의서/.test(await text(q, '#hand')) && /종이로 내기/.test(await text(q)), '안 낸 집 : [낼 것]과 새 소식 딱지'); await q.click('#hand a.row'); await q.waitForSelector('.notice-body'); check(/종이로 내 주세요/.test(await text(q)) && /3월 8일/.test(await text(q)), '누르면 그 공지로, 언제까지인지'); await shot(q, 'd3-학부모 공지'); await end(q, '걷기 학부모');
  q = await open(o.srv, 's', PHONE, '#home', st); await q.waitForSelector('.shome'); await q.waitForFunction(() => /개인정보/.test(document.querySelector('main').innerText)); check(!(await q.$('#hand')) && /냈음/.test(await text(q)), '낸 학생 : [낼 것]이 없고 냈음'); await end(q, '걷기 학생');
  // 앱에서 답 받는 공지도 함께 모인다
  const n2 = live(o, 't.noticeSave', { notice: { title: '체험학습 참가 여부', target: '전체', ack: '동의', due: '2027-03-09', important: false } }).notice; S(o.srv.call('answer', { id: n2.id, answer: '동의' }, mom));
  await p.context().close(); p = await open(o.srv, 't', PC, '#collect', o.T); await p.waitForSelector('.colh'); const tx = await text(p); check(/앱에서 답 받는 중/.test(tx) && /1 \/ 4명 답함/.test(tx) && /종이로 걷는 중/.test(tx), '걷을 것 : 앱 답 · 종이를 한곳에서'); await shot(p, 'd4-걷을 것'); 
  await p.click('a.row:has-text("체험학습 참가 여부")'); await p.waitForSelector('table.t'); check(/누가 답했나/.test(await text(p)), '누르면 누가 답했나');
  // 알림 없이 표만 (예전 방식) · 끝내기 · 공지 보기
  await p.goto(HH + 't/#collect'); await p.click('button:has-text("알림 없이 표만")'); await p.waitForSelector('.mbox input'); await p.locator('.mbox input').first().fill('우유 신청서'); await p.click('.mbox button:has-text("만들기")'); check(await until(() => live(o, 't.collects').list.some((x) => x.title === '우유 신청서' && !x.nid)), '표만 만들기도 그대로'); await p.waitForFunction(() => /^#collect\/./.test(location.hash));   // 만든 것으로 넘어간 다음에
  await p.goto(HH + 't/#collect/' + live(o, 't.collects').list.find((x) => x.nid).id); await p.waitForSelector('a:has-text("공지 보기")'); check(true, '걷을 것에서 [공지 보기 · 고치기]'); await p.click('button:has-text("끝내기")'); check(await until(() => live(o, 't.collects').list.find((x) => x.nid).closed), '끝내기'); await end(p, '걷기');
  // 예전에 옆 메뉴를 꾸며 둔 사람 · 기능을 끈 사람
  live(o, 't.settingsSave', { values: { '메뉴 칸': '대화, 걷을 것, 학급 달력' } }); p = await open(o.srv, 't', PC, '#collect', o.T); await p.waitForSelector('.colnew'); check(!!(await p.$('#side a[data-k="#n"]')), '예전 메뉴 설정의 [걷을 것]은 [공지 · 알림]으로'); await end(p, '걷기 메뉴');
  live(o, 't.settingsSave', { values: { '메뉴 칸': '', '숨긴 기능': '걷을 것' } }); p = await open(o.srv, 't', PC, '#n', o.T); await p.waitForSelector('main form'); check(!(await p.$('.ntabs a[href="#collect"]')) && !/종이로 걷기/.test(await text(p)), '걷을 것을 숨기면 칸과 [종이로 걷기]도 없음'); await end(p, '걷기 숨김');
  // 폰
  live(o, 't.settingsSave', { values: { '숨긴 기능': '' } }); p = await open(o.srv, 't', PHONE, '#collect', o.T); await p.waitForSelector('.colnew'); await shot(p, 'd5-폰'); await end(p, '걷기 폰');
}

if (!ONLY || ONLY === '학생홈') {
  const o = make(); const pl = '2027-03-16'; ev(o, pl, '학급 회의', { target: '모두' }); live(o, 't.noticeSave', { notice: { kind: '가정통신문', title: '총회 안내', target: '전체', important: false } }); live(o, 't.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 2, place: '교실' });
  const st = S(studentLogin(o.srv, '20301')).token, mom = S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token;
  const titles = (p) => p.$$eval('.shome h2', (l) => l.map((x) => x.textContent));
  for (const [who, tk, size] of [['학생', st, PHONE], ['학부모', mom, PHONE], ['학생PC', st, PC], ['학생아이패드', st, IPAD]]) {
    const p = await open(o.srv, 's', size, '#home', tk); await p.waitForSelector('.homecal .cell'); await p.waitForFunction(() => document.querySelector('.homecal .it.cls')); const t = await titles(p), want = ['바로 하기', '학급 달력', '새 소식 (공지 · 가정통신문)', ...(t.some((x) => /급식/.test(x)) ? [t.find((x) => /급식/.test(x))] : []), ...(who === '학부모' ? [] : ['수업'])];
    check(t.filter((x) => want.includes(x)).join() === want.join(), who + ' 홈 차례 : ' + t.join(' → ')); if (who === '학부모') check(!t.some((x) => /^수업/.test(x)), '학부모에게는 수업이 없음');
    await p.click('.homecal .cell[data-day="' + pl + '"]'); check(/학급 회의/.test(await text(p, '.hcday')) && /3월 16일/.test(await text(p, '.hcday')), who + ' : 날을 누르면 그날 일정이 바로 아래'); await p.click('.hcday .linkbtn'); check(/다가오는 일정/.test(await text(p, '.hcday')), who + ' : 닫으면 다가오는 일정');
    await p.click('.homecal [data-mv="1"]'); await p.waitForFunction(() => /2027년 4월/.test(document.querySelector('.homecal').innerText)); check(true, who + ' : 다음 달'); await p.click('.homecal button:has-text("오늘")'); check(await until(async () => /2027년 3월/.test(await text(p, '.homecal'))), who + ' : [오늘]로 돌아오기');
    await shot(p, 'e-' + who, true); await p.click('.homecal a:has-text("크게 보기")'); await p.waitForSelector('.scal .cell'); check(true, who + ' : 크게 보기 → 캘린더'); await end(p, who + ' 홈');
  }
  // 이름으로 들어온 학부모 : 바로 하기 · 낼 것 없이 달력과 소식만
  const nm = S(o.srv.call('pname', { sid: '20301', name: '김하나' })).token; let p = await open(o.srv, 's', PHONE, '#home', nm); await p.waitForSelector('.homecal .cell'); const t = await titles(p); check(!t.includes('바로 하기') && !t.includes('낼 것') && t.includes('학급 달력'), '이름 학부모 : ' + t.join(' → ')); await end(p, '이름 학부모');
  // 학급 달력을 숨기면 : 학교 일정만 있는 [달력]
  live(o, 't.settingsSave', { values: { '숨긴 기능': '학급 달력' } }); p = await open(o.srv, 's', PHONE, '#home', st); await p.waitForSelector('.homecal .cell'); await p.waitForTimeout(400); check((await titles(p)).includes('달력') && !/학급 회의/.test(await text(p)), '학급 달력을 숨기면 학교 일정만'); await end(p, '달력 숨김');
}

await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
