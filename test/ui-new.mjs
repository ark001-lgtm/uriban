// 화면 시험 : 교과 앱 틀(구글 로그인 정보 없이) · 끌어서 꾸미기 · 출결과 상담 달력 · 엑셀 명단  (2026-12-22)
//   node test/ui-new.mjs <사진 폴더> [엑셀|꾸미기|출결상담|명단|교과]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readyClass, studentLogin, withSchool } from './fake-gas.mjs';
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
const SUBJ = ['물리학', '통합과학', '역학과 에너지'];
const school = withSchool(srv, { subjects: SUBJ });
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
S(srv.call('t.settingsSave', { values: { '나이스 인증키': 'k' } }, T));
const add = (o) => S(srv.call('t.save', { tab: 'events', row: o }, T)).row.id;
const att = (o) => S(srv.call('t.save', { tab: 'attendance', row: o }, T));
att({ date: '2027-03-02', sid: '20303', type: '결석', reason: '질병' }); att({ date: '2027-03-02', sid: '20301', type: '지각', reason: '미인정' });
S(srv.call('t.counselOpen', { date: '2027-03-05', time: '16:30', len: 20, count: 3, place: '교실' }, T));
const kim = S(studentLogin(srv, '20301')).token;
S(srv.call('counselBook', { id: S(srv.call('counsel', {}, kim)).list[0].id, topic: '진로' }, kim));
S(srv.call('attReqSend', { date: '2027-03-03', type: '조퇴', why: '아파서', text: '병원' }, kim));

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
  await ctx.route(/jsdelivr|github\.io/, (r) => r.abort());
  await ctx.route('https://script.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><h1>가짜 교과 앱</h1><p id=u></p><script>u.textContent = location.href + " 빼고=" + window.credentialless + " 쿠키=" + document.cookie</script>' }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  if (token) await page.addInitScript(([k, t, tt]) => (tt ? sessionStorage : localStorage).setItem(k, t), ['uriban:' + kind + ':token', token, kind === 't']);
  return page;
}
const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const cell = (d) => `.cell[data-day="${d}"]`;
const mid = async (page, sel) => { let b = null; for (let i = 0; i < 20 && !b; i++) { b = await page.locator(sel).first().boundingBox(); if (!b) await page.waitForTimeout(50); } /* 다시 그려지는 순간이면 한 번 더 */ return [b.x + b.width / 2, b.y + b.height / 2]; };
const has = (page, d, t) => page.locator(cell(d) + ' .it', { hasText: t }).count();
async function mouseDrag(page, from, to, stop) {
  const [x, y] = await mid(page, from), [a, b] = await mid(page, to);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 10, y + 4); await page.mouse.move((x + a) / 2, (y + b) / 2, { steps: 4 }); await page.mouse.move(a, b, { steps: 4 });
  if (stop) await stop();
  await page.mouse.up();
}
const color = (page, sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
const FILES = new URL('files/', import.meta.url);
const file = (n) => decodeURIComponent(new URL(n, FILES).pathname).replace(/^\/([A-Z]:)/, '$1');
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
const accOf = (sid) => S(srv.call('t.accounts', {}, T)).list.find((x) => x.sid === sid);
async function noOverflow(page, what) { const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(o <= 1, what + ' : 옆으로 넘치지 않음 (' + o + ')'); }

const parts = {
  async 엑셀() {
    const page = await open('t', PC, T);
    await page.goto('https://app.test/uriban/t/#students'); await page.waitForSelector('.xdrop');
    const read = (n) => page.evaluate(async ([b64, name]) => {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      try { return await UBX.read(new File([u], name)); } catch (e) { return e.message; }
    }, [(typeof n === 'string' ? fs.readFileSync(file(n)) : n[1]).toString('base64'), typeof n === 'string' ? n : n[0]]);
    const st = (sheets, o) => page.evaluate(([a, b]) => UBX.students(a, b), [sheets, o || {}]);
    for (const n of ['neis-roster.xlsx', 'neis-roster.xls']) {
      const r = await st(await read(n), { grade: 2, cls: 3 });
      check(r.list.map((x) => x.no + x.name + x.sid).join() === '1김하나20301,2이두리20302,3박세나20303,4최네모20304,5정다섯20305' && r.gone.join() === '6번 한여섯' && !r.bad.length, n + ' : 두 단 명렬표 · 전출 빼기 ' + JSON.stringify(r));
    }
    const g = await st(await read('grade.xlsx'));
    check(g.list.map((x) => x.sid + x.name).join() === '20201다른반,20202옆반이,20301김하나,20302이두리,20307새로온', '학년 전체 · 합친 칸 ' + JSON.stringify(g.list.map((x) => x.sid)));
    const l = await read('long.xls');
    const long = l.find((x) => x.name === '긴글');
    check(long && long.rows.length === 401 && long.rows.slice(1).every((x, i) => x[1] === '학생' + String.fromCharCode(0xac00 + i) && +x[2] === 10000 + i && x[3] === ('가나다 abc '.repeat(1 + i % 9)) + i), '옛 xls : 긴 글자표가 나뉘어도 400줄 그대로');
    check(/암호/.test(await read('locked.xlsx')), '암호 걸린 파일은 까닭을 알려 줌');
    const euc = Buffer.concat([Buffer.from('c7d0b9f8', 'hex'), Buffer.from(','), Buffer.from('c0ccb8a7', 'hex'), Buffer.from('\r\n20309,'), Buffer.from('b1e8c7cfb3aa', 'hex')]);
    check((await st(await read(['a.csv', euc]))).list.map((x) => x.sid + x.name).join() === '20309김하나', '예전 한글(EUC-KR) CSV');
    check((await st(await read(['b.csv', Buffer.from('\ufeff번호,성명\n1,"김 하 나"\n')]), { grade: 1, cls: 11 })).list[0].sid === '11101', 'CSV · 띄어 쓴 이름 · 두 자리 반');
    const html = '<html><meta charset=utf-8><table><tr><td colspan=3>2학년 3반</td></tr><tr><th>번호</th><th>성명</th><th>비고</th></tr><tr><td>1</td><td>김하나</td><td></td></tr></table></html>';
    check((await st(await read(['c.xls', Buffer.from(html)]))).list[0].sid === '20301', '웹 표로 된 xls');
    check(/엑셀/.test(await read(['x.hwp', Buffer.from('HWP')])) && /못했습니다|깨졌/.test(await read(['x.xlsx', Buffer.from('PK' + 'x'.repeat(200))])), '다른 파일 · 깨진 파일은 알려 줌');
    const s4 = await st(await read(['d.csv', Buffer.from('학번,이름,물리학,통합과학,수강과목\n20301,김하나,O,,역학과에너지\n20302,이두리,,x,없는과목\n')]), { subjects: SUBJ });
    check(s4.list[0].subjects.join() === '물리학,역학과 에너지' && s4.list[1].subjects.length === 0 && s4.bad.length === 1, '과목 칸 O 표시 · 쉼표 과목 · 없는 과목 ' + JSON.stringify(s4));
    // 앱이 만든 양식을 다시 읽기
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.xls button:has-text("엑셀 양식 받기")')]);
    check(dl.suggestedFilename() === '우리반_명단_양식.xlsx', '양식 파일 이름'); await dl.saveAs(path.join(OUT, '우리반_명단_양식.xlsx'));
    const back = await st(await read(['f.xlsx', fs.readFileSync(path.join(OUT, '우리반_명단_양식.xlsx'))]));
    check(back.list.map((x) => x.no + x.name + x.sid).join() === '1김하나20301,2이두리20302,3박세나20303,4최네모20304', '양식에 지금 명단이 들어 있고 다시 읽힘');
    check(page.errors.length === 0, '엑셀 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
  },
  async 명단() {
    const page = await open('t', PC, T);
    await page.goto('https://app.test/uriban/t/#students'); await page.waitForSelector('.xdrop');
    await page.setInputFiles('.xls input[type=file]', file('neis-roster.xlsx'));
    await page.waitForSelector('.xprev');
    check(/읽은 학생 5명 : 새로 1 · 고침 0 · 그대로 4/.test(await page.innerText('.xout')) && /한여섯/.test(await page.innerText('.xout')), '나이스 명렬표를 그대로 : 무엇이 바뀌는지 먼저 보임');
    await page.locator('.xls').first().scrollIntoViewIfNeeded(); await shot(page, 'n5-명단-엑셀-PC');
    let sent = null; page.on('request', (r) => { const b = r.postData() || ''; if (/studentsPaste/.test(b)) sent = b; });
    await page.click('.xout button:has-text("1명 넣기")');
    check(await until(() => S(srv.call('t.students', {}, T)).list.some((x) => x.sid === '20305' && x.name === '정다섯' && x.no == 5)), '넣기 → 서버 명단에');
    check(sent && !/2010|여/.test(sent), '생년월일 · 성별은 보내지 않음');
    await page.waitForSelector('main table:has-text("정다섯")');
    await page.setInputFiles('.xls input[type=file]', file('grade.xlsx')); await page.waitForSelector('.xprev');
    const t = await page.innerText('.xout');
    check(/새로 1 · 고침 0 · 그대로 2/.test(t) && /다른 반 학생 2명/.test(t) && /파일에 없는 학생 3명/.test(t), '학년 전체 파일 : 우리 반만');
    await page.click('.xout button:has-text("그만두기")');
    check((await page.innerText('.xout')).trim() === '' && !S(srv.call('t.students', {}, T)).list.some((x) => x.sid === '20307'), '그만두면 아무것도 안 바뀜');
    // 교과 계정
    await page.click('.seg label:has-text("교과 계정")');
    const box = page.locator('.xls:visible');
    const [dl] = await Promise.all([page.waitForEvent('download'), box.locator('button:has-text("엑셀 양식 받기")').click()]);
    await dl.saveAs(path.join(OUT, '교과계정_양식.xlsx'));
    const csv = Buffer.from('학번,이름,물리학,통합과학,역학과 에너지\n20301,김하나,,O,O\n10101,최수업,,O,\n20304,최네모,O,,\n');
    await box.locator('input[type=file]').setInputFiles({ name: '교과.csv', mimeType: 'text/csv', buffer: csv });
    await box.locator('.xprev').waitFor();
    const at = await box.locator('.xout').innerText();
    check(/새 계정 1 · 고침 1 · 그대로 1/.test(at) && /더함 : 통합과학, 역학과 에너지/.test(at) && /뺌 : 물리학/.test(at), '교과 계정 : 더할 과목 · 빠질 과목을 먼저 보임');
    await box.locator('.xls input').count(); await box.scrollIntoViewIfNeeded(); await shot(page, 'n6-명단-교과계정-PC');
    await box.locator('.xout button:has-text("2명 넣기")').click();
    check(await until(() => accOf('20304') && accOf('20301').subjects.join() === '통합과학,역학과 에너지' && accOf('20304').subjects.join() === '물리학'), '과목이 파일대로 바뀌고 새 계정이 생김');
    await page.waitForFunction(() => /새 계정 1명/.test(document.getElementById('toast').textContent));
    await page.locator('.xls:visible input[type=file]').setInputFiles(file('neis-roster.xls'));
    await page.locator('.xls:visible .xprev').waitFor();
    await page.locator('.xls:visible .check:has-text("통합과학")').click();
    await page.locator('.xls:visible .xout button:has-text("명 넣기")').click();
    check(await until(() => accOf('20304').subjects.join() === '물리학,통합과학' && accOf('20302') && accOf('20302').subjects.join() === '통합과학'), '나이스 명단(과목 없음) : 고른 과목만 더함');
    check(page.errors.length === 0, '명단 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
    const ph = await open('t', PHONE, T, true);
    await ph.goto('https://app.test/uriban/t/#students'); await ph.waitForSelector('.xdrop');
    await ph.setInputFiles('.xls input[type=file]', file('grade.xlsx')); await ph.waitForSelector('.xprev');
    await ph.locator('.xdrop').first().scrollIntoViewIfNeeded(); await ph.evaluate(() => document.querySelector('.xls').scrollIntoView()); await shot(ph, 'n7-명단-폰'); await noOverflow(ph, '폰 명단');
    await ph.context().close();
  },
  async 꾸미기() {
    const page = await open('t', PC, T);
    await page.goto('https://app.test/uriban/t/#settings/home'); await page.waitForSelector('#home .olist');
    const names = (p) => p.$$eval('#home .lookcols > div:first-child .olist li', (l) => l.map((x) => x.textContent.trim()));
    const was = await names(page);
    check(!/[▲▼]/.test(await page.innerText('#home')), '화살표가 없음');
    const row = (p, t) => p.locator('#home .lookcols > div:first-child .olist li', { hasText: t }).first();
    await row(page, '메모').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    const a = await row(page, '메모').boundingBox(), b = await row(page, '빠른 실행').boundingBox();
    await page.mouse.move(a.x + 160, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 162, a.y + 40, { steps: 3 }); await page.mouse.move(b.x + 160, b.y + b.height / 2 + 6, { steps: 8 });
    await shot(page, 'n1-꾸미기-끄는중-PC');
    await page.mouse.up();
    const now = await names(page);
    check(now.indexOf('메모') === was.indexOf('빠른 실행') && now.indexOf('달력') === 0, '줄을 끌면 차례가 바뀜 : ' + now.join(' · '));
    check(await row(page, '메모').locator('input').isChecked(), '끌고 놓아도 네모는 그대로');
    await page.click('#home button:has-text("홈 저장")');
    check(await until(() => (S(srv.call('t.settings', {}, T)).list.find((x) => x.key === '홈 칸') || {}).value === now.join(', ')), '저장 → 서버에 새 차례');
    await page.waitForSelector('#home .olist');
    await row(page, '메모').locator('.grip').focus(); await page.keyboard.press('ArrowUp');
    check((await names(page)).indexOf('메모') === now.indexOf('메모') - 1 && await page.evaluate(() => document.activeElement.classList.contains('grip')), '키보드 ↑ 로도 바뀜');
    await row(page, '급식').locator('label').click();
    check(!(await row(page, '급식').locator('input').isChecked()), '그냥 누르면 네모만 꺼짐');
    // 옆 메뉴
    await page.click('.setnav a:has-text("옆 메뉴 꾸미기")'); await page.waitForSelector('#menu .olist');
    const mn = () => page.$$eval('#menu .olist', (l) => [...l[0].children].map((x) => x.textContent.trim()));
    const m0 = await mn();
    await page.locator('#menu .olist li').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    const c = await page.locator('#menu .olist li').nth(0).boundingBox(), d = await page.locator('#menu .olist li').nth(2).boundingBox();
    await page.mouse.move(c.x + 20, c.y + 20); await page.mouse.down(); await page.mouse.move(c.x + 20, d.y + d.height / 2 + 8, { steps: 8 }); await page.mouse.up();
    const m1 = await mn(); check(m1[2] === m0[0] && m1[0] === m0[1], '옆 메뉴도 끌어서 : ' + m1.join(' · '));
    await page.click('#menu button:has-text("메뉴 저장")');
    check(await until(async () => (await page.$$eval('#side a', (l) => l.map((x) => x.textContent.trim()))).filter((x) => m1.includes(x)).slice(0, 3).join() === m1.slice(0, 3).join()), '옆 메뉴에 바로 보임');
    check(page.errors.length === 0, '꾸미기 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
    // 손가락 : 손잡이는 바로, 줄은 꾹 눌러서. 그냥 밀면 화면이 움직인다
    const ph = await open('t', PHONE, T, true);
    await ph.goto('https://app.test/uriban/t/#settings/home'); await ph.waitForSelector('#home .olist');
    await ph.waitForSelector('.pv .card'); await ph.waitForTimeout(500); await ph.evaluate(() => document.querySelector('#home .lookcols .olist li').scrollIntoView({ block: 'center' })); await ph.waitForTimeout(300);
    const cdp = await ph.context().newCDPSession(ph);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const p0 = await names(ph), g = await ph.locator('#home .grip').nth(0).boundingBox(), li = await ph.locator('#home .olist li').nth(2).boundingBox();
    await touch('touchStart', g.x + 20, g.y + 20); for (let i = 1; i <= 8; i++) await touch('touchMove', g.x + 20, g.y + 20 + (li.y + li.height / 2 + 10 - g.y - 20) * i / 8);
    await shot(ph, 'n2-꾸미기-끄는중-폰'); await touch('touchEnd');
    check(await until(async () => (await names(ph)).indexOf(p0[0]) === 2, 2000), '폰 : 손잡이를 잡고 끌면 바뀜');
    const p1 = await names(ph), r0 = await ph.locator('#home .olist li').nth(0).boundingBox(), r1 = await ph.locator('#home .olist li').nth(1).boundingBox();
    await touch('touchStart', r0.x + 150, r0.y + 20); await ph.waitForSelector('.olist li.up', { timeout: 2000 }).catch(() => {}); for (let i = 1; i <= 6; i++) await touch('touchMove', r0.x + 150, r0.y + 20 + r1.height * 0.9 * i / 6); await touch('touchEnd');
    check(await until(async () => (await names(ph)).indexOf(p1[0]) === 1, 2000), '폰 : 줄을 꾹 눌러 끌어도 바뀜');
    const p2 = await names(ph), y0 = await ph.evaluate(() => scrollY);
    await touch('touchStart', r0.x + 150, 600); for (let i = 1; i <= 8; i++) await touch('touchMove', r0.x + 150, 600 - i * 30); await touch('touchEnd'); await ph.waitForTimeout(300);
    check((await names(ph)).join() === p2.join() && await ph.evaluate(() => scrollY) > y0, '폰 : 그냥 밀면 화면만 움직임');
    await noOverflow(ph, '폰 설정'); check(ph.errors.length === 0, '폰 오류 없음 ' + ph.errors.join(' | '));
    await ph.context().close();
  },
  async 출결상담() {
    const page = await open('t', PC, T);
    await page.goto('https://app.test/uriban/t/#att'); await page.waitForSelector(cell('2027-03-02') + ' .it');
    check(await has(page, '2027-03-02', '박세나 결석') === 1 && await has(page, '2027-03-02', '김하나 지각') === 1 && await has(page, '2027-03-03', '김하나 조퇴') === 1 && await page.locator(cell('2027-03-03') + ' .it.aq').count() === 1, '출결 달력 : 기록과 확인 전인 것 (한 번만 보임)');
    check(await page.locator(cell('2027-03-01') + '.sun').count() === 1, '출결 달력도 쉬는 날은 빨간 날짜');
    await shot(page, 'n3-출결-달력-PC');
    await page.locator(cell('2027-03-04')).click({ position: { x: 60, y: 80 } }); await page.waitForSelector('.modal .attform');
    check(await page.inputValue('.modal input[type=date]') === '2027-03-04', '날을 누르면 그날로 적기 창');
    await page.selectOption('.modal .attform select >> nth=0', '20302'); await page.click('.modal .seg label:has-text("조퇴")'); await page.click('.modal button:has-text("적기")');
    check(await until(() => has(page, '2027-03-04', '이두리 조퇴')) && !(await page.$('.modal')), '적으면 달력에 바로 보임');
    await page.locator(cell('2027-03-04') + ' .it').click(); await page.waitForSelector('.modal:has-text("출결 고치기")');
    await page.click('.modal .seg label:has-text("결과")'); await page.click('.modal button:has-text("고친 것 저장")');
    check(await until(() => has(page, '2027-03-04', '이두리 결과')), '이름을 누르면 고치기');
    await page.locator(cell('2027-03-03') + ' .it.aq').click(); await page.waitForSelector('.modal .req'); await page.click('.modal button:has-text("그냥 확인")');
    check(await until(async () => await has(page, '2027-03-03', '김하나 조퇴') === 1 && await page.locator('.it.aq').count() === 1), '달력에서 확인 → 확인 전 표시가 없어짐 (설명 줄의 [확인 전]만 남음)');
    await page.click('.calhead [data-mv="1"]'); await page.waitForSelector('.calhead h2:has-text("4월")'); await page.waitForSelector(cell('2027-04-02'));
    check(await page.locator(cell('2027-04-10') + ' .it').count() === 0, '다음 달로 넘기기'); await page.click('.calhead button:has-text("오늘")');
    check(await until(() => has(page, '2027-03-02', '박세나 결석')), '[오늘]'); check(page.errors.length === 0, '출결 오류 없음 ' + page.errors.join(' | '));
    await page.goto('https://app.test/uriban/t/#counsel'); await page.waitForSelector(cell('2027-03-05') + ' .it');
    check(await has(page, '2027-03-05', '16:30 김하나') === 1 && await page.locator(cell('2027-03-05') + ' .it.free').count() === 2, '상담 달력 : 예약한 학생 · 빈 시간');
    await shot(page, 'n4-상담-달력-PC');
    await page.locator(cell('2027-03-05') + ' .it.cns').click(); await page.waitForSelector('.modal .slot.booked');
    await page.click('.modal .cmemo summary'); await page.fill('.modal .cmemo textarea', '간호학과 상담'); await page.click('.modal button:has-text("기록 저장")');
    check(await until(() => S(srv.call('t.counsel', {}, T)).list.some((c) => c.memo === '간호학과 상담')), '이름을 눌러 상담 기록 적기'); await page.keyboard.press('Escape');
    await page.locator(cell('2027-03-12')).click({ position: { x: 60, y: 80 } }); await page.waitForSelector('.modal form'); await page.click('.modal button:has-text("상담 시간 열기")');
    check(await until(() => page.locator(cell('2027-03-12') + ' .it.free').count().then((n) => n === 3)) && !(await page.$('.modal')), '날을 누르고 그날 상담 시간 열기');
    await page.locator(cell('2027-03-01')).click({ position: { x: 60, y: 80 } }); await page.waitForSelector('.modal'); check(!(await page.$('.modal form')), '지난 날에는 시간 열기가 없음'); await page.keyboard.press('Escape');
    check(page.errors.length === 0, '상담 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
    for (const [size, nm] of [[IPAD, '아이패드'], [PHONE, '폰']]) for (const [hash, w] of [['#att', '출결'], ['#counsel', '상담']]) {
      const p = await open('t', size, T, true); await p.goto('https://app.test/uriban/t/' + hash); await p.waitForSelector('.cal7 .it'); await p.waitForTimeout(300); await shot(p, 'n8-' + w + '-' + nm); await noOverflow(p, nm + ' ' + w);
      check(p.errors.length === 0, nm + ' ' + w + ' 오류 없음'); await p.context().close();
    }
  },
  async 교과() {
    const page = await open('t', PC, T);
    await page.goto('https://app.test/uriban/t/#subj/academic');
    const fr = page.frameLocator('#sframes iframe:not([hidden])');
    check(/hub=academic.*빼고=true/.test(await fr.locator('#u').innerText()), '교과 앱을 구글 로그인 정보 없이 띄움');
    check(await until(() => page.$$eval('#sframes iframe', (l) => l.length === 3 && l.every((f) => f.hasAttribute('credentialless')))), '미리 띄우는 앱도 모두');
    for (const [label, want] of [['새 창', /hub=academic\.teacher.*빼고=true/], ['테스트 학생', /hub=academic\.test.*빼고=true/]]) {
      const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('.subjhead button:has-text("' + label + '")')]);
      check(want.test(await pop.frameLocator('iframe').locator('#u').innerText()) && /win\.html$/.test(pop.url()), '[' + label + ']도 같은 방법으로 (주소 줄에 링크가 남지 않음)');
      check(await pop.evaluate(() => { ubShow('https://evil.test/', 'x'); return document.querySelectorAll('iframe').length === 1 && window.opener === null; }), label + ' : 한 번만, 구글 앱 주소만');
      await pop.close();
    }
    const alone = await page.context().newPage(); await alone.goto('https://app.test/uriban/t/win.html');
    check(/우리 반 앱/.test(await alone.innerText('body')) && await alone.evaluate(() => { ubShow('https://evil.test/macros/s/x/exec?a', 'x'); return !document.querySelector('iframe'); }), '빈 창을 바로 열면 안내만, 다른 주소는 안 띄움');
    check(page.errors.length === 0, '교과 오류 없음 ' + page.errors.join(' | '));
    await page.context().close();
  },
};
const only = process.argv[3];
await Promise.all(Object.entries(parts).filter(([n]) => !only || n === only).map(([n, f]) => f().catch((e) => { fail.push(n); console.log('✗ ' + n + ' 멈춤 : ' + String(e.stack || e).slice(0, 900)); })));
await browser.close();
if ((srv.errors || []).length) console.log('[서버 오류]', srv.errors.slice(0, 5));
console.log(fail.length ? '실패 ' + fail.length + ' : ' + fail.join(' / ') : '모두 통과');
process.exit(fail.length ? 1 : 0);
