// 화면 시험 : 1.7.0 (홈 미리보기 · 칸 크기 · 빠른 실행 고르기 · 설정 안의 옆 메뉴 · QR코드 · 공유 스위치 · 옆 메뉴 접기 · 화면 보기의 수업)
//   node test/ui-170.mjs [홈|설정|일정]   (안 적으면 모두)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, withSchool } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const ONLY = process.argv[2] || '';
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const { srv, T } = readyClass({ hideAlerts: true });
withSchool(srv, { subjects: ['물리학', '통합과학', '역학과 에너지'] });
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
S(studentLogin(srv, '20301'));
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const val = (k) => (S(srv.call('t.settings', {}, T)).list.find((x) => x.key === k) || {}).value;
const events = () => S(srv.call('calendar', { month: '2027-03' }, T));
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
async function open(size, hash, touch) {
  const ctx = await b.newContext({ viewport: size, hasTouch: !!touch, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  await ctx.route(EXEC + '**', (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(srv.call(action, body, tk)) }); });
  await ctx.route(/jsdelivr|github\.io/, (r) => (/qrcode|jsqr/i.test(r.request().url()) ? r.continue() : r.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>가짜 학생 앱</h1>' })));
  await ctx.route('https://script.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>가짜 교과 앱</h1>' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript(([t]) => { try { sessionStorage.setItem('uriban:t:token', t); } catch { /* 안쪽 틀 */ } }, [T]);
  await p.goto('https://app.test/uriban/t/' + hash);
  return p;
}
const box = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
async function drag(p, from, to, steps = 12) { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(to.x, to.y, { steps }); await p.mouse.up(); await p.waitForTimeout(250); }
const order = (p) => p.$$eval('.pv > .card', (l) => l.map((c) => c.dataset.hc));
const overlap = (p, sel) => p.evaluate((s) => { const r = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()); let n = 0; r.forEach((a, i) => r.forEach((c, j) => { if (i < j && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) n++; })); return n; }, sel);

if (!ONLY || ONLY === '홈') {
  const p = await open({ width: 1920, height: 1080 }, '#settings/home');
  await p.waitForSelector('.pv .calcard .cell'); await p.waitForTimeout(400);
  check((await order(p)).join() === 'cal,memo,meal,today,quick,cls,notices' || (await order(p)).join() === 'cal,memo,today,quick,cls,notices', '미리보기 : 홈 칸이 차례대로 (' + (await order(p)).join() + ')');
  check(await p.locator('button:has-text("홈 저장")').isDisabled(), '바꾸기 전에는 [홈 저장]이 꺼져 있음');
  check(await p.evaluate(() => { const w = document.querySelector('.pvwrap').getBoundingClientRect(); return [...document.querySelectorAll('.pv > .card')].every((c) => { const r = c.getBoundingClientRect(); return r.right <= w.right + 1 && r.bottom <= w.bottom + 1; }); }), '미리보기 : 잘리는 칸 없음');
  // 오른쪽 손잡이로 너비
  const g = await box(p, '.pv [data-hc=cal] .pvh.r'), sheet = await box(p, '.pv'), unit = sheet.w / 12;
  await drag(p, { x: g.x + g.w / 2, y: g.y + g.h / 2 }, { x: g.x + g.w / 2 - unit * 2, y: g.y + g.h / 2 });
  check(await p.evaluate(() => document.querySelector('.pv [data-hc=cal]').style.gridColumnEnd) === 'span 6', '오른쪽 손잡이를 끌면 너비가 바뀜 (8 → 6칸)');
  check(!(await p.locator('button:has-text("홈 저장")').isDisabled()), '바꾸면 [홈 저장]이 켜짐');
  // 아래 손잡이로 높이
  const before = await p.evaluate(() => document.querySelector('.pv [data-hc=memo]').offsetHeight);
  const b1 = await box(p, '.pv [data-hc=memo] .pvh.b');
  await drag(p, { x: b1.x + b1.w / 2, y: b1.y + b1.h / 2 }, { x: b1.x + b1.w / 2, y: b1.y + b1.h / 2 + 90 });
  const after = await p.evaluate(() => document.querySelector('.pv [data-hc=memo]').offsetHeight);
  check(after > before + 60, '아래 손잡이를 끌면 높이가 바뀜 (' + before + ' → ' + after + ')');
  // 단추로도
  await p.click('.pvbar button[aria-label="메모 너비 늘리기"]');
  check(await p.evaluate(() => document.querySelector('.pv [data-hc=memo]').style.gridColumnEnd) === 'span 5', '칸을 고르면 단추로도 너비 바꾸기');
  check(await overlap(p, '.pv > .card') === 0, '크기를 바꿔도 칸이 겹치지 않음');
  // 끌어서 자리 바꾸기
  const q = await box(p, '.pv [data-hc=quick]'), n = await box(p, '.pv [data-hc=notices]');
  await p.evaluate(() => document.querySelector('.pv [data-hc=quick]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
  const q1 = await box(p, '.pv [data-hc=quick]'), c1 = await box(p, '.pv [data-hc=cls]'), o0 = (await order(p)).join();
  await drag(p, { x: q1.x + q1.w / 2, y: q1.y + 30 }, { x: c1.x + c1.w / 2, y: c1.y + c1.h / 2 });
  const o1 = (await order(p)).join();
  check(o0 !== o1 && o1.indexOf('cls') < o1.indexOf('quick'), '칸을 끌면 자리가 바뀜 (' + o1 + ')');
  check((await p.$$eval('#home .lookcols > div:first-child .olist li', (l) => l.map((x) => x.textContent.trim()))).findIndex((t) => /담임반 현황/.test(t)) < (await p.$$eval('#home .lookcols > div:first-child .olist li', (l) => l.map((x) => x.textContent.trim()))).findIndex((t) => /빠른 실행/.test(t)), '아래 목록의 차례도 같이 바뀜');
  check(q.w > 0 && n.w > 0, '칸 자리 잼');
  // 빠른 실행 고르기
  const qr = (t) => p.locator('#home .lookcols > div:last-child .olist li', { hasText: t }).first().locator('input');
  await qr('화면 보기').uncheck(); await qr('교무수첩').check(); await qr('실험 수행평가').check(); await p.waitForTimeout(300);
  const pv = await p.$$eval('.pv .qrun .qact', (l) => l.map((x) => x.textContent.trim()));
  check(!pv.includes('화면 보기') && pv.includes('교무수첩') && pv.includes('실험 수행평가'), '빠른 실행 고르기가 미리보기에 바로 보임 (' + pv.join(', ') + ')');
  check(val('홈 크기') === '' && val('빠른 실행') === '', '저장하기 전에는 실제 홈이 그대로');
  await p.click('button:has-text("홈 저장")');
  check(await until(() => /달력:6/.test(val('홈 크기')) && /메모:5x\d+/.test(val('홈 크기'))), '저장 : 홈 크기 (' + val('홈 크기') + ')');
  check(/교무수첩/.test(val('빠른 실행')) && !/화면 보기/.test(val('빠른 실행')), '저장 : 빠른 실행 (' + val('빠른 실행') + ')');
  await p.click('#side a[href="#home"]'); await p.waitForSelector('main .bento:not(.pv) .calcard .cell');
  check(await until(() => p.evaluate(() => document.querySelector('.bento [data-hc=cal]').style.gridColumnEnd === 'span 6' && document.querySelector('.bento [data-hc=memo]').style.gridColumnEnd === 'span 5')), '진짜 홈도 그 크기로');
  check((await p.$$eval('.bento .qrun .qact', (l) => l.map((x) => x.textContent.trim()))).includes('교무수첩'), '진짜 홈의 빠른 실행도 고른 대로');
  check(await until(async () => await overlap(p, '.bento > .card') === 0), '진짜 홈 : 겹치는 칸 없음');
  await p.reload(); await p.waitForSelector('.bento .calcard .cell');
  check(await until(() => p.evaluate(() => document.querySelector('.bento [data-hc=cal]').style.gridColumnEnd === 'span 6')), '다시 열어도 그대로');
  // 아이패드 크기는 따로
  await p.goto('https://app.test/uriban/t/#settings/home'); await p.waitForSelector('.pv .calcard .cell');
  await p.click('.pvtop button:has-text("아이패드")'); await p.waitForTimeout(300);
  await p.locator('.pv [data-hc=meal] .pvov, .pv [data-hc=today] .pvov').first().click({ position: { x: 20, y: 20 } });
  await p.click('.pvbar button[aria-label$="너비 늘리기"]'); await p.click('button:has-text("홈 저장")');
  check(await until(() => /\|/.test(val('홈 크기')) && /^.*달력:6/.test(val('홈 크기').split('|')[0])), '아이패드 크기는 따로 저장 (' + val('홈 크기') + ')');
  await p.waitForTimeout(500); await p.click('#home button:has-text("처음대로")');
  check(await until(() => val('홈 크기') === '' && val('빠른 실행') === '' && val('홈 칸') === ''), '[처음대로] : 모두 처음 모양으로');
  check(!p.errors.length, '홈 오류 없음 ' + p.errors.join(' | '));
  const i = await open({ width: 390, height: 844 }, '#settings/home', true); await i.waitForSelector('.pv .card'); await i.waitForTimeout(400);
  check(!(await i.$('.pvh')) && await i.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, '휴대폰 : 미리보기만, 옆으로 넘치지 않음');
  check(!i.errors.length, '휴대폰 홈 오류 없음 ' + i.errors.join(' | '));
}
if (!ONLY || ONLY === '설정') {
  const p = await open({ width: 1920, height: 1080 }, '#settings'); await p.waitForSelector('.setnav a');
  const items = await p.$$eval('.setnav a span', (l) => l.map((x) => x.textContent));
  check(['기능 켜고 끄기', '클로드로 일정 넣기', '홈 꾸미기', '옆 메뉴 꾸미기'].every((x) => items.includes(x)), '설정을 열면 안쪽 메뉴 (' + items.length + '개)');
  check(await p.locator('#feat').isVisible() && !(await p.$('.setpane #claude')) && !(await p.$('.setpane #home')), '고른 것 하나만 옆에 보임');
  for (const h of ['alert', 'class', 'neis', 'look', 'device', 'me', 'menu', 'claude', 'feat', 'link', 'home']) {
    await p.click(`.setnav a[href="#settings/${h}"]`);
    check(await until(() => p.evaluate((k) => document.querySelector('.setnav a.on') && document.querySelector('.setnav a.on').getAttribute('href') === '#settings/' + k && !!document.querySelector('.setpane').firstElementChild, h)) && !(await p.$('.setpane select')), '설정 ' + h + ' : 열리고, 고르기 상자 없음');
  }
  await p.click('.setnav a[href="#settings/alert"]'); await p.waitForSelector('#alert .switch');
  const s = p.locator('.switch[aria-label="알림에 이름 · 내용 보이기"]');
  check(await s.getAttribute('aria-checked') === 'false', '선생님 알림 내용은 처음에 숨김');
  await s.click(); check(await until(() => val('선생님 알림 내용') === '보임'), '누르면 보임으로 저장');
  await until(() => s.getAttribute('aria-checked').then((x) => x === 'true')); await s.click(); check(await until(() => val('선생님 알림 내용') === '숨김'), '다시 누르면 숨김');
  // 학생 앱 주소 · QR
  await p.click('.setnav a[href="#settings/link"]'); await p.waitForSelector('.qrbig canvas');
  const href = await p.getAttribute('.applink', 'href');
  check(href === 'https://app.test/uriban/' && await p.getAttribute('.applink', 'target') === '_blank', '학생 앱 주소를 누르면 새 창 (' + href + ')');
  await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js' });
  const read = (sel) => p.evaluate((q) => { const c = document.querySelector(q), d = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = window.jsQR(d.data, c.width, c.height); return r && r.data; }, sel);
  check(await read('.qrbig canvas') === href, 'QR코드를 읽으면 그 주소');
  await p.click('button:has-text("크게 보기")'); await p.waitForSelector('.qrfull canvas'); check(await read('.qrfull canvas') === href, '크게 보기의 QR코드도 그 주소'); await p.keyboard.press('Escape');
  const dl = p.waitForEvent('download'); await p.click('button:has-text("그림으로 저장")'); check(/\.png$/.test((await dl).suggestedFilename()), 'QR코드를 그림으로 저장');
  await p.click('button:has-text("주소 복사")'); check(await until(() => p.evaluate(() => navigator.clipboard.readText()).then((t) => t === href)), '주소 복사');
  check(!p.errors.length, '설정 오류 없음 ' + p.errors.join(' | '));
  const i = await open({ width: 390, height: 844 }, '#settings'); await i.waitForSelector('.setnav a');
  check(!(await i.$('.setpane')) && !(await i.$('#feat')), '휴대폰 : 설정은 목록만');
  await i.click('.setnav a:has-text("나이스")'); await i.waitForSelector('text=인증키를 왜 넣나요?'); check(!(await i.$('.setnav')), '휴대폰 : 고른 것만 보임');
  await i.click('.setback'); check(await until(() => i.locator('.setnav').isVisible()), '휴대폰 : [설정]으로 돌아가기');
  check(!i.errors.length, '휴대폰 설정 오류 없음 ' + i.errors.join(' | '));
}
if (!ONLY || ONLY === '일정') {
  const p = await open({ width: 1920, height: 1080 }, '#home'); await p.waitForSelector('.calcard .cell');
  const day = async (d) => { await p.locator('.calcard .cell', { has: p.locator(`text="${d}"`) }).first().click({ position: { x: 60, y: 8 } }); await p.waitForSelector('.share .switch'); };
  const add = async (d, title, on) => {
    await day(d);
    const sw = p.locator('.share .switch');
    check(await sw.getAttribute('aria-checked') === 'false', title + ' : 처음에는 공유 꺼짐');
    if (on) { await sw.click(); check(await sw.getAttribute('aria-checked') === 'true', title + ' : 누르면 켜짐'); }
    await p.locator('.mbox input[aria-label="제목"]').fill(title); await p.locator('.mbox button[type=submit]').click();
    await until(() => JSON.stringify(events()).includes(title)); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  };
  await add(10, '나만 보는 회의', false); await add(11, '함께 보는 행사', true); await add(12, '그다음 일정', false);
  const kid = S(studentLogin(srv, '20301')).token, seen = JSON.stringify(S(srv.call('calendar', { month: '2027-03' }, kid)));
  check(!seen.includes('나만 보는 회의') && !seen.includes('그다음 일정'), '공유를 켜지 않은 일정은 학생에게 안 보임');
  check(seen.includes('함께 보는 행사'), '공유를 켠 일정은 학생 달력에 보임');
  // 교무수첩 빠른 입력
  await p.click('#side a[href="#todos"]'); await p.waitForSelector('.qpill.lock');
  check(/공유 꺼짐/.test(await p.innerText('.qpill.lock')), '빠른 입력 : 처음에는 공유 꺼짐');
  await p.click('.qpill.lock'); await p.fill('.qinput', '3/15 빠른 공유 일정'); await p.click('form.quick button[type=submit]');
  check(await until(() => JSON.stringify(S(srv.call('calendar', { month: '2027-03' }, kid))).includes('빠른 공유 일정')), '빠른 입력 : 켜고 넣으면 공유됨');
  check(await until(() => p.innerText('.qpill.lock').then((t) => /공유 꺼짐/.test(t))), '넣고 나면 다시 꺼짐');
  // 옆 메뉴 묶음 접기
  await p.click('#side button.grp:has-text("교과 업무")');
  check(!(await p.locator('#side a[href="#subj/essay"]').isVisible()) && await p.getAttribute('#side button.grp:has-text("교과 업무")', 'aria-expanded') === 'false', '묶음 제목을 누르면 접힘');
  await p.reload(); await p.waitForSelector('#side button.grp'); check(!(await p.locator('#side a[href="#subj/essay"]').isVisible()), '다시 열어도 접힌 채');
  await p.click('#side button.grp:has-text("교과 업무")'); check(await p.locator('#side a[href="#subj/essay"]').isVisible(), '다시 누르면 펼쳐짐');
  await p.click('#menuBtn'); check(await until(() => p.evaluate(() => document.getElementById('side').offsetWidth < 100)), '[메뉴 접기] : 옆 메뉴 전체가 좁아짐'); await p.click('#menuBtn');
  // 겹치는 것 없음
  check(await p.locator('a[href="#subj/academic"]').count() === 1, '학업 관리는 옆 메뉴에 하나만');
  // 명단 넣기가 맨 위
  await p.click('#side a[href="#students"]'); await p.waitForSelector('#xls');
  check(await p.evaluate(() => { const x = document.getElementById('xls').getBoundingClientRect().top; return [...document.querySelectorAll('main .card')].every((c) => c.getBoundingClientRect().top >= x); }), '명단 넣기 · 고치기가 맨 위');
  // 화면 보기에서 수업 → 테스트 학생으로 새 창
  await p.goto('https://app.test/uriban/t/#view/20301/s'); const fr = p.frameLocator('iframe.vframe');
  await fr.locator('#viewbar').waitFor();
  const btn = fr.locator('button.subj').first(); await btn.waitFor();
  const pop = p.context().waitForEvent('page', { timeout: 6000 }).catch(() => null); await btn.click(); const w = await pop;
  check(!!w, '화면 보기 : 수업을 누르면 새 창이 열림');
  if (w) check(await until(() => w.frames().some((f) => /github\.io|script\.google/.test(f.url()))), '새 창에 수업 앱이 열림 (테스트 학생)');
  check(!p.errors.length, '일정 오류 없음 ' + p.errors.join(' | '));
}
await b.close(); console.log(fail.length ? '실패 ' + fail.length + ' : ' + fail.join(' / ') : '모두 통과'); process.exit(fail.length ? 1 : 0);
