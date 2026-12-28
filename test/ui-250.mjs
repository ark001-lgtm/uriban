// 화면 시험 : 1.16.0 화면 보기에서 해 보는 연습 (대화 · 출결 · 상담 · 공지 · 달력 · 비밀번호 · 알림 · 로그아웃) — 진짜 자료는 그대로
//   node test/ui-250.mjs <사진 폴더> [대화|출결|상담|공지|나머지|수업학생|크기]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, parentCode, studentLogin, withSchool, sha } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-250.mjs <사진 폴더> [부분]'); process.exit(1); }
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

/** 진짜 자료 : 시트의 모든 칸 · 속성 · 보낸 알림 수 */
const real = (srv) => JSON.stringify([[...srv.books.values()].map((k) => k.sheets.map((s) => [s.name, s.data])), [...srv.props].sort(), srv.fetched.filter((f) => !/neis/.test(f.url)).length]);
/** 화면 보기를 연다 → { p : 선생님 화면, f : 안쪽 화면, srv } */
async function view(where = 'demo/s', size = PC, prep) {
  const { srv, T } = readyClass({ hideAlerts: true }); if (prep) await prep(srv, T);
  const p = await open(srv, 't', size, '#view/' + where, T); const f = await (await p.waitForSelector('iframe.vframe')).contentFrame();
  await f.waitForSelector('#viewbar:not([hidden])'); await f.waitForSelector('.shome, .card'); await p.waitForSelector('.trycard .cin');
  await p.waitForTimeout(900); srv.a0 = real(srv); return { srv, T, p, f };
}
const nav = async (f, h) => { await f.evaluate((x) => { location.hash = x; }, h); };
const kept = (srv, w) => check(real(srv) === srv.a0, w + ' : 진짜 시트 · 속성 · 알림은 그대로');
const panel = (p) => p.innerText('.trycard');
const seen = (el, re, ms) => until(async () => re.test(await el.innerText('body')), ms);

if (!ONLY || ONLY === '대화') {
  const { srv, T, p, f } = await view(); check(/연습 · 예시 학생 화면/.test(await text(f, '#viewbar')), '위에 "연습" 띠'); check(/진짜처럼 보내고 눌러 보세요/.test(await text(p)), '설명'); await shot(p, 'a1-화면보기-PC');
  await nav(f, '#chat'); await f.waitForSelector('.cin:not([disabled])'); await f.fill('.cin', '선생님, 수행평가 날짜가 언제예요?'); await f.press('.cin', 'Enter');
  check(await until(async () => /수행평가 날짜가/.test(await panel(p)), 4000), '학생이 보낸 말이 선생님 쪽에 바로 옴'); check(await until(async () => /선생님께/.test(await panel(p)) && /새 대화가 왔습니다/.test(await panel(p))), '선생님께 가는 알림이 어떻게 보이는지'); 
  await p.fill('.trycard .cin', '다음 주 화요일이에요'); await p.press('.trycard .cin', 'Enter'); check(await until(async () => /다음 주 화요일/.test(await text(f)), 5000), '답장이 옆 화면에 바로 보임');
  check(await until(async () => !(await p.$('.trycard .msg.me .one')), 9000), '학생이 열어 보면 1 이 사라짐'); check(await until(async () => !(await f.$('.msg.me .one')), 10000), '학생 쪽 1 도 사라짐'); await shot(p, 'a2-대화-PC');
  await f.fill('.cin', '치는 중'); await p.fill('.trycard .cin', '하나 더'); await p.press('.trycard .cin', 'Enter'); check(await until(async () => /하나 더/.test(await text(f)), 5000) && (await f.inputValue('.cin')) === '치는 중', '학생이 치던 말은 그대로');
  await f.fill('.cin', ''); await nav(f, '#home'); await f.waitForSelector('.shome'); srv.now += 3000; await p.fill('.trycard .cin', '홈에 있을 때'); await p.press('.trycard .cin', 'Enter'); check(await until(async () => (await f.innerText('#chatNew')) === '1', 6000), '홈에서는 [대화]에 빨간 점');
  kept(srv, '대화'); check(S(srv.call('t.rooms', {}, T)).rooms.length === 0, '진짜 대화 목록에는 없음');
  await p.click('button:has-text("연습 지우기")'); check(await until(async () => /아직 온 말이 없습니다/.test(await panel(p)), 5000), '연습 지우기'); await f.waitForSelector('#viewbar:not([hidden])'); await until(async () => /#home|^$/.test(await f.evaluate(() => location.hash))); await nav(f, '#chat'); check(await seen(f, /궁금한 것 · 건의할 것/, 6000), '옆 화면도 처음으로'); await end(p, '대화');
}

if (!ONLY || ONLY === '출결') {
  const { srv, T, p, f } = await view(); await nav(f, '#chat'); await f.waitForSelector('.cin:not([disabled])');
  await f.fill('.cin', '오늘 아파서 결석할 것 같아요'); await f.press('.cin', 'Enter'); await f.waitForSelector('.attask', { timeout: 6000 }); await f.click('.attask button:has-text("네, 적어 주세요")');
  check(await until(async () => !!(await p.$('.trycard .attcard')), 5000), '출결 카드가 선생님 쪽에'); await shot(p, 'b1-출결-PC'); await p.click('.trycard button:has-text("전화로 확인함")');
  check(await until(async () => /확인함/.test(await text(p, '.trycard .attcard')) , 5000), '선생님이 확인'); check(await until(async () => /확인함/.test(await text(f, '.attcard')), 6000), '학생 화면의 카드도 확인으로');
  await nav(f, '#att'); check(await seen(f, /질병/, 6000), '내 출결에 적힘'); await f.click('label:has-text("내일")'); await f.click('label:has-text("지각")'); await f.click('label:has-text("집안 사정")'); await f.click('button:has-text("선생님께 알리기")'); 
  check(await until(async () => (await f.$$('button:has-text("취소")')).length > 0, 6000), '알린 것에 [취소]'); await f.click('li button:has-text("취소")'); await f.click('li button:has-text("한 번 더")'); check(await seen(f, /취소했습니다/, 5000), '취소됨'); kept(srv, '출결'); check(S(srv.call('t.attReqs', {}, T)).list.length === 0, '진짜 출결 알림에는 없음'); await end(p, '출결');
}

if (!ONLY || ONLY === '상담') {
  const { srv, p, f } = await view(); await nav(f, '#counsel'); check(await seen(f, /아직 없어요/), '처음에는 연 시간이 없음'); await f.click('button:has-text("시간이 열리면 알림 받기")'); check(await until(async () => /상담 기다림/.test(await panel(p)), 5000), '기다림이 선생님 쪽에');
  await p.click('button:has-text("연습 상담 시간 열기")'); check(await until(async () => (await f.$$('.slots button')).length === 3, 6000), '연습 상담 시간 3개가 옆 화면에 바로'); check(/새 상담 시간이 열렸습니다/.test(await panel(p)), '기다리던 학생에게 가는 알림');
  await f.click('.slots button >> nth=1'); await f.fill('form input[type=text]', '진로 상담'); await f.click('button:has-text("이 시간으로 예약")'); check(await until(async () => /진로 상담/.test(await panel(p)), 5000), '예약이 선생님 쪽에'); await shot(p, 'c1-상담-PC');
  await f.click('button:has-text("다른 시간으로 바꾸기")'); await f.click('.slots button:not([disabled]) >> nth=0'); await f.click('button:has-text("이 시간으로 바꾸기")'); check(await until(async () => / 16:00/.test(await text(f, '.card.primary')), 6000), '시간 바꾸기');
  await nav(f, '#cal'); await f.waitForSelector('.cal7'); await nav(f, '#counsel'); await f.click('button:has-text("예약 취소")'); await f.click('button:has-text("한 번 더 누르면 취소")'); check(await until(async () => !(await f.$('.card.primary')) , 6000), '예약 취소'); kept(srv, '상담'); await end(p, '상담');
}

if (!ONLY || ONLY === '공지') {
  const { srv, p, f } = await view(); await p.click('button:has-text("연습 공지 보내기")'); check(await until(async () => /동의 여부를 알려 주세요/.test(await text(f)), 6000), '홈에 [동의 여부를 알려 주세요]');
  await f.click('a.btn:has-text("열어서 답하기")'); await f.click('button:has-text("동의합니다")'); check(await until(async () => /동의 · \[연습\]/.test(await panel(p)), 5000), '답이 선생님 쪽에'); check(/동의합니다/.test(await text(f)) && /보낸 답/.test(await text(f)), '학생 화면에도 보낸 답'); await shot(p, 'd1-공지-PC');
  await nav(f, '#cal'); await f.click('button:has-text("학급 일정 넣기")'); await f.fill('form input[type=text]', '체육복 챙기기'); await f.click('form button[type=submit]'); check(await until(async () => /학급 달력/.test(await panel(p)) && /체육복 챙기기/.test(await panel(p)), 5000), '학급 달력에 넣기'); check(await until(async () => !!(await f.$('.evmine')), 5000), '넣은 일정이 달력에');
  await f.click('.evmine >> nth=0'); await f.click('button:has-text("지우기")'); await f.click('button:has-text("한 번 더 누르면 지웁니다")'); check(await until(async () => !/체육복/.test(await panel(p)), 5000), '지우면 빠짐'); kept(srv, '공지 · 달력'); await end(p, '공지');
}

if (!ONLY || ONLY === '나머지') {
  const { srv, p, f } = await view(); await nav(f, '#more'); check(await seen(f, /비밀번호 바꾸기/) && /알림/.test(await text(f)) && /로그아웃/.test(await text(f)), '[전체]에 알림 · 비밀번호 · 로그아웃'); 
  await f.click('a:has-text("비밀번호 바꾸기")'); await f.waitForSelector('input[type=password]'); check((await f.$$('input[type=password]')).length === 2, '처음(1234)인 학생의 모습 : 새 비밀번호 두 칸'); await f.fill('input[type=password] >> nth=0', 'dkssud1234'); await f.fill('input[type=password] >> nth=1', 'dkssud1234'); await f.click('button:has-text("바꾸기")'); check(await seen(f, /비밀번호를 바꿨습니다/, 9000), '비밀번호 바꾸기');
  await nav(f, '#pw'); check(await until(async () => (await f.$$('input[type=password]')).length === 3), '그다음에는 지금 비밀번호도 물어봄'); await f.fill('input[type=password] >> nth=0', 'xxxxxxxx'); await f.fill('input[type=password] >> nth=1', 'qkRnftn99'); await f.fill('input[type=password] >> nth=2', 'qkRnftn99'); await f.click('button:has-text("바꾸기")'); check(await seen(f, /지금 비밀번호가 맞지 않습니다/, 9000), '틀리면 알려 줌');
  await nav(f, '#alerts'); await f.click('button:has-text("알림 받기")'); check(await seen(f, /켜져 있습니다/), '알림 켜기 (흉내)'); await f.click('button:has-text("시험 알림")'); await f.waitForSelector('#vnote'); check(/이 기기에 알림이 잘 옵니다/.test(await text(f, '#vnote')), '시험 알림 모양'); await f.click('#vnote');
  await p.fill('.trycard .cin', '알림 확인'); await p.press('.trycard .cin', 'Enter'); await f.waitForSelector('#vnote', { timeout: 5000 }); check(/선생님 : 알림 확인/.test(await text(f, '#vnote')), '답장하면 학생에게 뜨는 알림 모양'); await shot(p, 'e1-알림-PC'); await f.click('#vnote'); check(await until(async () => (await f.evaluate(() => location.hash)) === '#chat'), '누르면 대화로');
  await nav(f, '#more'); await f.click('button:has-text("로그아웃")'); await f.click('button:has-text("한 번 더 누르면 로그아웃")'); await f.waitForSelector('.login'); check(/연습 : 로그인 화면은 이렇게/.test(await text(f)), '로그아웃하면 로그인 화면'); await shot(p, 'e2-로그인-PC'); await f.click('button:has-text("로그인")'); await f.waitForSelector('.shome'); check(true, '다시 들어감');
  check(!p.calls.some((c) => ['login', 'subscribe', 'pushTest', 'unsubscribe', 'parent'].includes(c[0])), '진짜 로그인 · 알림 등록은 부르지 않음'); kept(srv, '나머지'); check(!(await p.evaluate(() => Object.keys(localStorage).some((k) => /uriban:[sp]:/.test(k)))), '이 기기에 학생 것을 남기지 않음'); await end(p, '나머지');
  // 학부모
  { const x = await view('demo/p'); check(/예시 학부모/.test(await text(x.f, '#viewbar')), '학부모 화면'); await nav(x.f, '#chat'); await x.f.waitForSelector('.cin:not([disabled])'); await x.f.fill('.cin', '상담하고 싶습니다'); await x.f.press('.cin', 'Enter'); check(await until(async () => /상담하고 싶습니다/.test(await panel(x.p)), 5000), '학부모 말도 선생님 쪽에');
    await x.p.click('label:has-text("학생 화면")'); await x.p.waitForFunction(() => location.hash === '#view/demo/s'); await x.p.waitForSelector('.trycard .cin'); check(await until(async () => !/상담하고 싶습니다/.test(await text(x.p, '.trycard .msgs'))), '학생 방과 학부모 방은 따로'); kept(x.srv, '학부모'); await end(x.p, '학부모'); }
}

if (!ONLY || ONLY === '수업학생') {
  const { srv, T, p, f } = await view('demo/s', PC, async (srv) => { withSchool(srv, { key: 'abc123teacherhash', pepper: '' }); }); await p.click('label:has-text("수업 학생")'); await p.waitForFunction(() => location.hash === '#view/demo/k'); const g = await until(async () => { const el = await p.$('iframe.vframe'), x = el && await el.contentFrame(); return x && /예시 수업 학생/.test(await x.innerText('#viewbar')) ? x : null; }); check(!!g, '수업 학생 화면');
  await until(async () => /수행평가|학업/.test(await text(g))); srv.a0 = real(srv); await nav(g, '#chat'); await g.waitForSelector('.cin:not([disabled])'); await g.fill('.cin', '수업 질문이요'); await g.press('.cin', 'Enter'); check(await until(async () => /수업 질문이요/.test(await panel(p)), 5000), '수업 학생의 말도 선생님 쪽에');
  check(!(await p.isVisible('button:has-text("연습 상담 시간 열기")')), '수업 학생에게는 상담이 없음'); await p.click('button:has-text("연습 공지 보내기")'); await nav(g, '#n'); check(await seen(g, /준비물/, 6000), '과목 공지'); await shot(p, 'f1-수업학생-PC'); kept(srv, '수업 학생'); await end(p, '수업 학생');
}

if (!ONLY || ONLY === '크기' || ONLY === '작은크기') for (const [w, size] of [['아이패드', IPAD], ['아이패드세로', { width: 820, height: 1180 }], ['노트북', { width: 1366, height: 768 }], ['폰', PHONE]].filter((x, i) => !ONLY || (ONLY === '크기') === (i < 2))) {
  const { srv, p, f } = await view('demo/s', size); await nav(f, '#chat'); await f.waitForSelector('.cin:not([disabled])'); await f.fill('.cin', '안녕하세요 선생님'); await f.click('button:has-text("보내기")'); check(await until(async () => /안녕하세요 선생님/.test(await panel(p)), 5000), w + ' : 보내면 옴');
  await p.fill('.trycard .cin', '네 안녕하세요'); await p.click('.trycard button:has-text("보내기")'); check(await until(async () => /네 안녕하세요/.test(await text(f)), 5000), w + ' : 답장'); await p.evaluate(() => scrollTo(0, 0)); await shot(p, 'g-' + w); await p.evaluate(() => document.querySelector('.trycard').scrollIntoView()); await shot(p, 'g-' + w + '-아래'); check(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), w + ' : 안쪽도 옆으로 넘치지 않음'); kept(srv, w); await end(p, w);
}
await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exit(fail.length ? 1 : 0);
