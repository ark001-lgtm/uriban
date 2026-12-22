// 화면 시험 : 1.6.1 다듬기 (홈 쌓기 · 설정 갈래와 스위치 · 휴대폰 명단)  node test/ui-polish.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run', TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const { srv, T } = readyClass({}); const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
S(studentLogin(srv, '20301')); S(srv.call('t.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 2, place: '교실' }, T));
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const val = (k) => (S(srv.call('t.settings', {}, T)).list.find((x) => x.key === k) || {}).value;
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
async function open(size, kind = 't', token = T) {
  const ctx = await b.newContext({ viewport: size, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (r) => { let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html'; if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` }); const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(srv.call(action, body, tk)) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript(([k, t, tt]) => { try { (tt ? sessionStorage : localStorage).setItem(k, t); } catch { /* 안쪽 틀 */ } }, ['uriban:' + kind + ':token', token, kind === 't']); return p;
}
const overlap = () => { const r = [...document.querySelectorAll('.bento > .card')].map((e) => e.getBoundingClientRect()); let n = 0; r.forEach((a, i) => r.forEach((c, j) => { if (i < j && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) n++; })); return n; };
const gap = () => { const m = document.querySelector('.memocard').getBoundingClientRect(); const u = [...document.querySelectorAll('.bento > .card')].map((e) => e.getBoundingClientRect()).filter((c) => c.top >= m.bottom - 1 && c.left < m.right && m.left < c.right).sort((x, y) => x.top - y.top)[0]; return u ? Math.round(u.top - m.bottom) : -1; };
{
  const p = await open({ width: 1920, height: 1080 }); await p.goto('https://app.test/uriban/t/#home'); await p.waitForSelector('.bento.pack .calcard .cell');
  check(await until(() => p.evaluate(gap).then((g) => g >= 14 && g <= 24)), '홈 : 메모 바로 아래에 다음 칸이 붙음 (빈 구멍 없음) ' + await p.evaluate(gap));
  check(await p.evaluate(overlap) === 0, '홈 : 칸이 겹치지 않음');
  await p.evaluate(() => { document.querySelector('.memopad').style.height = '520px'; });
  check(await until(async () => await p.evaluate(overlap) === 0 && await p.evaluate(gap) <= 24), '메모를 늘려도 아래 칸이 밀려 내려감');
  await p.setViewportSize({ width: 390, height: 844 });
  check(await until(async () => !(await p.$('.bento.pack')) && await p.evaluate(overlap) === 0), '창을 휴대폰 크기로 줄이면 한 줄로'); await p.setViewportSize({ width: 1920, height: 1080 });
  await p.goto('https://app.test/uriban/t/#settings/alert'); await p.waitForSelector('#alert');
  const was = val('상담 예약'); await p.click('.switch[aria-label="상담 예약"]');
  check(await until(() => val('상담 예약') === '끔') && was !== '끔', '스위치 : 누르면 바로 저장 (상담 예약 끔)');
  check(await until(() => p.locator('.switch[aria-label="상담 예약"][aria-checked="false"]').count()), '스위치 모양도 꺼짐');
  await p.click('.switch[aria-label="상담 예약"]'); check(await until(() => val('상담 예약') === '켬'), '다시 켜면 켬');
  await p.click('.setnav a:has-text("학급 정보")'); await p.waitForSelector('.setform'); const keep = val('상담 예약');
  await p.locator('.setform > div', { hasText: '담임 이름' }).locator('input').fill('김○○ 선생님'); await p.click('#class form button[type=submit]');
  check(await until(() => val('담임 이름') === '김○○ 선생님') && val('상담 예약') === keep, '학급 정보 저장 : 스위치 값은 그대로');
  for (const [h, sel] of [['#settings/claude', '#claude'], ['#settings/menu', '#menu'], ['#settings/home', '#home'], ['#settings/me', 'text=OTP · 로그아웃'], ['#settings/neis', 'text=인증키를 왜 넣나요?'], ['#settings/link', '#link'], ['#settings/feat', '#feat']]) { await p.goto('https://app.test/uriban/t/' + h); check(await until(() => p.locator(sel).first().isVisible()), h + ' 주소로 바로 열림'); }
  check(!p.errors.length, 'PC 오류 없음 ' + p.errors.join(' | '));
}
{
  const p = await open({ width: 390, height: 844 }); await p.goto('https://app.test/uriban/t/#students'); await p.waitForSelector('.clst tbody tr');
  const row = p.locator('.clst tbody tr', { hasText: '이두리' });
  check(!(await row.locator('button:has-text("링크 복사")').isVisible()), '휴대폰 명단 : 처음에는 접혀 있음'); check((await row.boundingBox()).height < 80, '한 사람 한 줄 (' + Math.round((await row.boundingBox()).height) + ')');
  await row.locator('b').first().click(); check(await row.locator('button:has-text("링크 복사")').isVisible(), '이름을 누르면 단추가 펼쳐짐');
  await row.locator('b').first().click(); check(!(await row.locator('button:has-text("링크 복사")').isVisible()), '다시 누르면 접힘');
  S(srv.call('t.students', {}, T)); check(await p.locator('.clst button:has-text("비밀번호 초기화")').count() === S(srv.call('t.students', {}, T)).list.filter((x) => !/^처음/.test(x.pw)).length, '[비밀번호 초기화]는 비밀번호를 바꾼 학생에게만');
  check(await p.evaluate(() => { const x = document.getElementById('xls').getBoundingClientRect().top; return [...document.querySelectorAll('main .card')].every((c) => c.getBoundingClientRect().top >= x); }), '명단 넣기 · 고치기가 맨 위');
  check(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, '휴대폰 : 옆으로 넘치지 않음'); check(!p.errors.length, '휴대폰 오류 없음 ' + p.errors.join(' | '));
}
await b.close(); console.log(fail.length ? '실패 ' + fail.length + ' : ' + fail.join(' / ') : '모두 통과'); process.exit(fail.length ? 1 : 0);
