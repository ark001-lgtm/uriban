// 화면 시험 : 달력에서 끌어 옮기기 · 나이스 일정 (빨간 날짜 · 고치기 · 빼기) · Claude 일정함  (2026-12-22)
//   node test/ui-cal.mjs <사진 폴더>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readyClass, studentLogin } from './fake-gas.mjs';
const require = createRequire('C:/Users/user/work/test/package.json');
const { chromium } = require('playwright-core');
const OUT = process.argv[2] || 'shots'; fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url);
const EXEC = 'https://exec.test/run';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const head = (n) => ({ head: [{ list_total_count: n }, { RESULT: { CODE: 'INFO-000' } }] });
const vac = []; for (let d = Date.UTC(2027, 2, 24); d <= Date.UTC(2027, 3, 9); d += 864e5) vac.push({ AA_YMD: new Date(d).toISOString().slice(0, 10).replace(/-/g, ''), EVENT_NM: '봄방학', SBTR_DD_SC_NM: '휴업일' });
const plan = [{ AA_YMD: '20270301', EVENT_NM: '삼일절', SBTR_DD_SC_NM: '공휴일' }, { AA_YMD: '20270301', EVENT_NM: '3·1절', SBTR_DD_SC_NM: '공휴일' }, { AA_YMD: '20270302', EVENT_NM: '개학식' },
  { AA_YMD: '20270313', EVENT_NM: '개교기념일', SBTR_DD_SC_NM: '휴업일' }, ...vac];
const neis = (url) => {
  const q = new URL(url).searchParams;
  if (/schoolInfo/.test(url)) return { schoolInfo: [head(1), { row: [{ SCHUL_NM: '평택여자고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
  if (/SchoolSchedule/.test(url)) { const l = plan.filter((r) => r.AA_YMD >= q.get('AA_FROM_YMD') && r.AA_YMD <= q.get('AA_TO_YMD')); return l.length ? { SchoolSchedule: [head(l.length), { row: l }] } : { RESULT: { CODE: 'INFO-200' } }; }
  return { RESULT: { CODE: 'INFO-200' } };
};
const { srv, T } = readyClass({ neis });
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
S(srv.call('t.settingsSave', { values: { '나이스 인증키': 'k' } }, T));
const add = (o) => S(srv.call('t.save', { tab: 'events', row: o }, T)).row.id;
const E1 = add({ date: '2027-03-04', title: '생기부 마감', target: '선생님' });
const E2 = add({ date: '2027-03-09', end: '2027-03-11', title: '독서 주간', target: '모두' });
add({ date: '2027-03-23', end: '2027-03-25', title: '과학 주간', target: '모두' });   // 학생 화면 시험용 : 다른 묶음이 끌어 옮기지 않는 일정
S(srv.call('t.save', { tab: 'todos', row: { title: '조사서 걷기', due: '2027-03-16' } }, T));
const kim = S(studentLogin(srv, '20301')).token;
const ev = (id) => S(srv.call('t.list', { tab: 'events' }, T)).list.find((e) => e.id === id);

const fail = [];
const check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
async function open(kind, size, token, touch) {
  const ctx = await browser.newContext({ viewport: size, hasTouch: !!touch, isMobile: !!touch, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date); const off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (route) => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/uriban\//, ''));
    if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return route.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT);
    return fs.existsSync(f) ? route.fulfill({ contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
  });
  await ctx.route(EXEC + '**', async (route) => {
    const { action, token: tk, ...body } = JSON.parse(route.request().postData() || '{}');
    if (srv.late === action) { srv.late = ''; await until(() => srv.pwDone, 15000); await new Promise((r) => setTimeout(r, 400)); }   // 비밀번호가 바뀐 뒤에야 닿은 예전 요청
    if (srv.slow) await new Promise((r) => setTimeout(r, srv.slow));
    if (srv.refuse && srv.refuse === action) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: '시험 : 저장 안 됨' }) });
    const out = srv.call(action, body, tk);
    if (action === 'password') srv.pwDone = out.ok;
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  });
  await ctx.route(/jsdelivr|script\.google\.com|github\.io/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  if (token) await page.addInitScript(([k, t, tt]) => (tt ? sessionStorage : localStorage).setItem(k, t), ['uriban:' + kind + ':token', token, kind === 't']);
  return page;
}
const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const cell = (d) => `.cell[data-day="${d}"]`;
const mid = async (page, sel) => { let b = null; for (let i = 0; i < 20 && !b; i++) { b = await page.locator(sel).first().boundingBox(); if (!b) await page.waitForTimeout(50); } /* 다시 그려지는 순간이면 한 번 더 */ return [b.x + b.width / 2, b.y + b.height / 2]; };
const has = (page, d, t) => page.locator(cell(d) + ' :is(.it, .hol)', { hasText: t }).count();
async function mouseDrag(page, from, to, stop) {
  const [x, y] = await mid(page, from), [a, b] = await mid(page, to);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 10, y + 4); await page.mouse.move((x + a) / 2, (y + b) / 2, { steps: 4 }); await page.mouse.move(a, b, { steps: 4 });
  if (stop) await stop();
  await page.mouse.up();
}
const color = (page, sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
const RED = 'rgb(179, 38, 30)', BLUE = 'rgb(47, 93, 184)';

const jobs = {
  async PC() {
    const page = await open('t', { width: 1920, height: 1080 }, T);
    await page.goto('https://app.test/uriban/t/#home');
    await page.waitForSelector(cell('2027-03-04') + ' .it:has-text("생기부 마감")');
    // 나이스 : 색 · 겹침 · 방학
    check(await color(page, cell('2027-03-01') + ' .n') === RED, '쉬는 날(삼일절) 날짜가 빨간색');
    check(await color(page, cell('2027-03-07') + ' .n') === RED && await color(page, cell('2027-03-06') + ' .n') === BLUE, '일요일 빨간색 · 토요일 파란색');
    check(await color(page, cell('2027-03-13') + ' .n') === RED, '토요일과 겹친 쉬는 날(개교기념일)도 빨간색');
    check(await page.locator(cell('2027-03-01') + ' .hol').count() === 1 && await page.locator(cell('2027-03-01') + ' .it:has-text("삼일절")').count() === 0, '삼일절은 하나만, 날짜 옆에');
    check(await has(page, '2027-03-24', '봄방학 시작') === 1 && await page.locator('.cell .it:has-text("봄방학")').count() === 1, '방학은 시작 날에만 (3월)');
    check(await color(page, cell('2027-03-25') + ' .n') !== RED, '방학 평일은 빨갛지 않음');
    await shot(page, 'c1-홈-달력-PC');
    // 끌기 : 마우스
    await mouseDrag(page, cell('2027-03-04') + ' .it.mv', cell('2027-03-18'), async () => {
      check(await page.locator('.dragtag').count() === 1 && await page.locator(cell('2027-03-18') + '.drop').count() === 1, '끄는 동안 따라오는 표시와 놓을 날 표시');
      await shot(page, 'c2-끄는중-PC');
    });
    check(await has(page, '2027-03-18', '생기부 마감') === 1 && await has(page, '2027-03-04', '생기부 마감') === 0, '끌어 놓으면 바로 그날로');
    check(await page.locator('.modal').count() === 0, '놓을 때 창이 열리지 않음');
    check(await until(() => ev(E1).date === '2027-03-18'), '서버에도 옮긴 날짜');
    check(ev(E1).target === '선생님' && ev(E1).title === '생기부 마감', '나만 보기 · 제목 그대로');
    await page.click('#toast .tact');
    check(await until(() => ev(E1).date === '2027-03-04') && await has(page, '2027-03-04', '생기부 마감') === 1, '[되돌리기] → 원래 날');
    // 여러 날 일정 : 길이 그대로
    await mouseDrag(page, cell('2027-03-10') + ' .it:has-text("독서 주간")', cell('2027-03-17'));
    check(await until(() => ev(E2).date === '2027-03-16' && ev(E2).end === '2027-03-18'), '여러 날 일정은 길이 그대로 (가운데를 잡아도)');
    // 예전 할 일
    await mouseDrag(page, cell('2027-03-16') + ' .it:has-text("조사서")', cell('2027-03-19'));
    check(await until(() => S(srv.call('t.list', { tab: 'todos' }, T)).list[0].due === '2027-03-19'), '예전 할 일도 옮김');
    // 연달아 옮기기 (느린 서버)
    srv.slow = 500;
    await mouseDrag(page, cell('2027-03-04') + ' .it.mv', cell('2027-03-05'));
    await mouseDrag(page, cell('2027-03-05') + ' .it.mv', cell('2027-03-08'));
    check(await until(async () => ev(E1).date === '2027-03-08' && await has(page, '2027-03-08', '생기부 마감') === 1), '연달아 옮겨도 마지막 자리');
    await page.waitForTimeout(900);
    check(ev(E1).date === '2027-03-08' && await page.locator('.cell .it:has-text("생기부 마감")').count() === 1, '겹쳐 보이지 않음');
    srv.slow = 0;
    // 저장이 안 되면 제자리로
    srv.refuse = 't.save';
    await mouseDrag(page, cell('2027-03-08') + ' .it.mv', cell('2027-03-12'));
    check(await until(async () => await has(page, '2027-03-08', '생기부 마감') === 1 && await has(page, '2027-03-12', '생기부 마감') === 0), '저장이 안 되면 제자리로 돌아옴');
    srv.refuse = '';
    // 학교 일정은 안 끌림 · 같은 칸에 놓기 · Esc · 그냥 누르기
    await mouseDrag(page, cell('2027-03-02') + ' .it:has-text("개학식")', cell('2027-03-03'));
    check(await has(page, '2027-03-02', '개학식') === 1, '나이스 일정은 끌리지 않음');
    await page.waitForTimeout(150); if (await page.locator('.modal').count()) await page.keyboard.press('Escape');
    { const [x, y] = await mid(page, cell('2027-03-08') + ' .it.mv'), [a, b] = await mid(page, cell('2027-03-25'));
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(a, b, { steps: 5 }); await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(150);
      check(ev(E1).date === '2027-03-08' && await page.locator('.dragtag, .modal, .drop').count() === 0, 'Esc 를 누르면 그만'); }
    await page.click(cell('2027-03-08') + ' .it.mv');
    check(await page.locator('.modal:has-text("생기부 마감")').count() === 1, '그냥 누르면 예전처럼 일정 창');
    await page.keyboard.press('Escape');
    // 다음 달로 : ▶ 위에 잠깐
    { const [x, y] = await mid(page, cell('2027-03-08') + ' .it.mv'), [a, b] = await mid(page, '.calhead button[data-mv="1"]');
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(a, b, { steps: 6 });
      await page.waitForSelector(cell('2027-04-06'), { timeout: 4000 });
      const [c, d] = await mid(page, cell('2027-04-06')); await page.mouse.move(c, d, { steps: 5 }); await page.mouse.up();
      check(await until(async () => ev(E1).date === '2027-04-06' && await has(page, '2027-04-06', '생기부 마감') === 1), '▶ 위에 잠깐 두면 다음 달로 넘겨 옮김'); }
    check(await has(page, '2027-04-09', '봄방학 끝') === 1 && await page.locator('.cell .it:has-text("봄방학")').count() === 1, '방학 끝은 4월 마지막 날에만');
    await shot(page, 'c3-다음달-PC');
    await page.click('.calhead button[data-mv="-1"]'); await page.waitForSelector(cell('2027-03-02'));
    check(await page.locator('.cell .it:has-text("생기부 마감")').count() === 0, '3월에는 남지 않음');
    // 나이스 고치기
    await page.click(cell('2027-03-02') + ' .it:has-text("개학식")');
    await page.waitForSelector('.modal button:has-text("달력에서 빼기")');
    await shot(page, 'c4-나이스-창-PC');
    await page.click('.modal button:has-text("고치기")');
    await page.fill('.modal input[type=date]', '2027-03-03'); await page.fill('.modal input[type=text]', '개학식 (하루 늦춤)'); await page.check('.modal input[type=checkbox]');
    await shot(page, 'c5-나이스-고치기-PC');
    await page.click('.modal button[type=submit]');
    check(await until(async () => await has(page, '2027-03-03', '하루 늦춤') === 1 && await has(page, '2027-03-02', '개학식') === 0), '나이스 일정 고치기 : 다른 날 · 이름');
    check(await until(async () => await color(page, cell('2027-03-03') + ' .n') === RED), '쉬는 날로 바꾸면 날짜가 빨간색');
    check(await until(() => S(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, kim)).events.some((e) => e.title === '개학식 (하루 늦춤)' && e.off)), '학생 달력에도 고친 대로');
    await page.click(cell('2027-03-03') + ' .hol:has-text("하루 늦춤")'); await page.click('.modal button:has-text("원래대로")');
    check(await until(async () => await has(page, '2027-03-02', '개학식') === 1 && await has(page, '2027-03-03', '하루 늦춤') === 0), '[원래대로]');
    await page.click(cell('2027-03-13') + ' .hol:has-text("개교기념일")'); await page.click('.modal button:has-text("달력에서 빼기")');
    check(await until(async () => await has(page, '2027-03-13', '개교기념일') === 0 && !S(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, kim)).events.some((e) => e.title === '개교기념일')), '[달력에서 빼기] : 학생에게도 빠짐');
    await page.goto('https://app.test/uriban/t/#todos/done'); await page.waitForSelector('text=개교기념일');
    await shot(page, 'c6-완료한일-PC');
    await page.locator('li:has-text("개교기념일") button:has-text("되돌리기")').click();
    check(await until(() => S(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, kim)).events.some((e) => e.title === '개교기념일')), '[완료한 일]에서 되돌리기');
    check(page.errors.length === 0, 'PC 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
  },
  async 아이패드() {
    const E = add({ date: '2027-03-15', title: '손으로 옮길 일정', target: '선생님' });
    const page = await open('t', { width: 1180, height: 820 }, T, true);
    await page.goto('https://app.test/uriban/t/#home');
    await page.waitForSelector(cell('2027-03-15') + ' .it:has-text("손으로")');
    await page.locator(cell('2027-03-15')).scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const [x, y] = await mid(page, cell('2027-03-15') + ' .it:has-text("손으로")'), [a, b] = await mid(page, cell('2027-03-17'));
    // 바로 밀기 : 화면 밀기이지 옮기기가 아님
    await touch('touchStart', x, y); for (let i = 1; i <= 5; i++) await touch('touchMove', x + i * 2, y - i * 16); await touch('touchEnd');
    await page.waitForTimeout(500);
    check(ev(E).date === '2027-03-15' && await page.locator('.dragtag').count() === 0, '손가락으로 바로 밀면 화면 밀기 (옮겨지지 않음)');
    await page.locator(cell('2027-03-15')).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const [x2, y2] = await mid(page, cell('2027-03-15') + ' .it:has-text("손으로")'), [a2, b2] = await mid(page, cell('2027-03-17'));
    const top = await page.evaluate(() => scrollY);
    await touch('touchStart', x2, y2); await page.waitForSelector('.dragtag', { timeout: 3000 }).catch(() => {});
    check(await page.locator('.dragtag').count() === 1, '꾹 누르면 잡힘');
    for (let i = 1; i <= 6; i++) await touch('touchMove', x2 + (a2 - x2) * i / 6, y2 + (b2 - y2) * i / 6);
    await shot(page, 'c7-끄는중-아이패드');
    await touch('touchEnd');
    check(await until(() => ev(E).date === '2027-03-17') && await has(page, '2027-03-17', '손으로') === 1, '꾹 눌러 끌면 옮겨짐');
    check(await page.evaluate(() => scrollY) === top, '끄는 동안 화면이 밀리지 않음');
    await page.waitForTimeout(300);
    check(await page.locator('.modal').count() === 0, '놓은 뒤 창이 열리지 않음');
    await page.locator(cell('2027-03-17') + ' .it:has-text("손으로")').tap();
    check(await until(() => page.locator('.modal:has-text("손으로")').count()), '톡 누르면 일정 창');
    check(page.errors.length === 0, '아이패드 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
  },
  async 폰과학생() {
    const page = await open('t', { width: 390, height: 844 }, T, true);
    await page.goto('https://app.test/uriban/t/#home'); await page.waitForSelector(cell('2027-03-01') + ' .hol');
    await shot(page, 'c8-홈-폰');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '폰 : 옆으로 넘치지 않음');
    await page.context().close();
    const st = await open('s', { width: 390, height: 844 }, kim, true);
    await st.goto('https://app.test/uriban/s/#cal'); await st.waitForSelector(cell('2027-03-01') + ' .hol:has-text("삼일절")');
    check(/캘린더/.test(await st.innerText('#nav')) && !/일정/.test(await st.innerText('#nav')), '학생 메뉴 : [일정] 대신 [캘린더]');
    check(await st.locator('.cal7 .cell[data-day]').count() === 31, '학생 캘린더 : 한 달 칸 (3월 31칸)');
    check(await st.locator('.cal7 .hol:has-text("삼일절")').count() === 1, '학생 : 삼일절 하나만 (날짜 옆)');
    check(await st.locator(cell('2027-03-01') + ' .n').evaluate((e) => getComputedStyle(e).color) === RED, '학생 : 쉬는 날 날짜가 빨간색');
    check(await st.locator('.cal7 .it:has-text("생기부 마감")').count() === 0, '학생 : 선생님만 보는 일정은 없음');
    check(/3월 남은 일정/.test(await st.innerText('.dayside')) && !/삼일절/.test(await st.innerText('.dayside')), '이달은 지난 일정을 뺀 남은 일정');
    await shot(st, 'c9-학생-캘린더-폰');
    await st.click(cell('2027-03-24') + ' .n');   // 여러 날짜리 일정의 가운데 날
    check(/3월 24일/.test(await st.innerText('.dayside')) && /과학 주간/.test(await st.innerText('.dayside')), '날을 누르면 그날 일정 (여러 날짜리도)');
    check(await st.locator('.dayside .card').first().evaluate((e) => { const b = e.getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return b.top >= 0 && b.bottom <= n.top + 1; }), '폰 : 고른 날의 일정이 아래 메뉴에 가리지 않음');
    await shot(st, 'c10-학생-캘린더-고른날-폰');
    await st.click(cell('2027-03-01') + ' .hol');
    check(/삼일절/.test(await st.innerText('.dayside')) && /쉬는 날/.test(await st.innerText('.dayside')), '일정을 눌러도 그날 일정이 보임');
    await st.click('text=이달 전체'); check(/남은 일정/.test(await st.innerText('.dayside')), '[이달 전체]로 돌아감');
    await st.click('.calhead [data-mv="1"]'); await st.waitForSelector(cell('2027-04-09') + ' .it');
    check(/4월 일정/.test(await st.innerText('.dayside')) && await st.locator('.cal7 .cell[data-day]').count() === 30, '다음 달로');
    await st.click('.calhead button:has-text("오늘")'); await st.waitForSelector(cell('2027-03-01') + ' .hol');
    check(await st.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '학생 폰 : 옆으로 넘치지 않음');
    check(st.errors.length === 0 && page.errors.length === 0, '폰 · 학생 오류 없음 ' + st.errors.concat(page.errors).join(' | '));
    await st.context().close();
    // 학부모 · 넓은 화면 : 달력 옆에 일정
    const pa = await open('p', { width: 1180, height: 820 }, S(srv.call('parent', { code: S(srv.call('t.students', {}, T)).list.find((x) => x.sid === '20301').parentLink.split('#p=')[1] })).token);
    await pa.goto('https://app.test/uriban/p/#cal'); await pa.waitForSelector(cell('2027-03-01') + ' .hol');
    check(/캘린더/.test(await pa.innerText('#nav')), '학부모 메뉴에도 [캘린더]');
    check(await pa.evaluate(() => { const a = document.querySelector('.scal > .card').getBoundingClientRect(), b = document.querySelector('.dayside').getBoundingClientRect(); return b.left >= a.right && Math.abs(a.top - b.top) < 40; }), '아이패드 · PC : 달력 옆에 일정');
    await pa.click(cell('2027-03-13')); check(/개교기념일/.test(await pa.innerText('.dayside')), '학부모 : 날을 누르면 그날 일정');
    await shot(pa, 'c11-학부모-캘린더-아이패드');
    check(pa.errors.length === 0, '학부모 오류 없음 ' + pa.errors.join(' | '));
    await pa.context().close();
  },
  async 비밀번호() {
    const page = await open('s', { width: 390, height: 844 }, '', true);
    await page.goto('https://app.test/uriban/s/');
    await page.fill('form input[inputmode=numeric]', '20304');
    await page.fill('form input[type=password]', '1234');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => /비밀번호 바꾸기/.test(document.body.innerText));
    await page.waitForTimeout(1500);   // 미리 받기가 끝난 뒤
    srv.late = 'attendance';
    await page.evaluate(() => { UB.api('attendance').then(() => { window.lateOk = 1; }, () => { window.lateOk = 2; }); });
    const pw = await page.$$('form input[type=password]');
    await pw[0].fill('haneul-2027!'); await pw[1].fill('haneul-2027!');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => window.lateOk).catch(async (e) => { console.log('--- 화면 : ' + (await page.innerText('body')).slice(0, 400) + ' --- 보낸 것 : ' + srv.pwDone + ' ' + page.errors.join(' | ')); throw e; });
    check(await page.evaluate(() => window.lateOk) === 1, '비밀번호를 바꾸는 동안 늦게 온 예전 요청은 새 로그인으로 다시 물음');
    await page.waitForTimeout(300);
    await page.reload();
    check(await until(async () => /새 소식/.test(await page.innerText('body')) && !(await page.$('form input[inputmode=numeric]')), 5000), '비밀번호를 바꾼 뒤에도 로그인 그대로');
    await page.context().close();
  },
};
const only = process.argv[3];
await Promise.all(Object.keys(jobs).filter((k) => !only || k === only).map((k) => jobs[k]().catch((e) => { fail.push(k); console.log('✗ ' + k + ' 멈춤 : ' + String(e.stack || e).slice(0, 600)); })));

// Claude 일정함 (설정) — 다른 화면이 끝난 뒤
if (!only || only === '일정함') await (async () => {
  const page = await open('t', { width: 1920, height: 1080 }, T);
  await page.goto('https://app.test/uriban/t/#settings/claude'); await page.waitForSelector('#claude .switch');
  check(!srv.props.has('inbox'), '켜기 전에는 시트를 만들지 않음');
  await page.click('#claude .switch'); await page.waitForSelector('#claude textarea');
  const word = await page.inputValue('#claude textarea');
  check(/우리 반 일정함/.test(word) && word.includes('/spreadsheets/d/' + srv.props.get('inbox')), '켜면 시트가 생기고 Claude에게 줄 설명이 보임');
  await page.click('#claude button:has-text("설명 복사")');
  check(await until(async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === word), '설명 복사');
  await page.locator('#claude').scrollIntoViewIfNeeded(); await shot(page, 'c10-설정-Claude-PC');
  srv.ctx.SpreadsheetApp.openById(srv.props.get('inbox')).getSheetByName('넣기').data.push(['2027-03-23', '15:00', '클로드가 넣은 상담', '', '', '']);
  await page.click('#claude button:has-text("지금 가져오기")');
  check(await until(() => page.locator('#toast:has-text("1개가 교무수첩에 들어왔습니다")').count()), '[지금 가져오기]');
  await page.goto('https://app.test/uriban/t/#home');
  check(await until(() => has(page, '2027-03-23', '클로드가 넣은 상담')), '달력에 보임');
  srv.ctx.SpreadsheetApp.openById(srv.props.get('inbox')).getSheetByName('넣기').data.push(['2027-03-26', '', '열 때 들어온 일정', '', '', '']);
  await page.reload();
  check(await until(() => has(page, '2027-03-26', '열 때 들어온 일정'), 9000), '앱을 열면 저절로 들어옴');
  check(page.errors.length === 0, '일정함 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
})().catch((e) => { fail.push('일정함'); console.log('✗ 일정함 멈춤 : ' + String(e).slice(0, 600)); });
await browser.close();
if ((srv.errors || []).length) console.log('[서버 오류]', srv.errors.slice(0, 5));
console.log(fail.length ? '실패 ' + fail.length + ' : ' + fail.join(' / ') : '모두 통과');
process.exit(fail.length ? 1 : 0);
