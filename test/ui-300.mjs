// 화면 시험 : 1.23.0 칭찬합니다 (학급 특색 활동 업무) · 선생님 휴대폰 화면
//   node test/ui-300.mjs <사진 폴더> [학생|선생님|연습|휴대폰]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha, clientHash } from './fake-gas.mjs';
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-300.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch();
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
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const text = (p, sel = 'main') => p.innerText(sel);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const end = async (p, w) => { check(await wide(p), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' | ')); await p.context().close(); };
const val = (o, k) => (S(o.srv.call('t.settings', {}, o.T)).list.find((x) => x.key === k) || {}).value;
const kTok = (o, sid, pw) => S(o.srv.call('login', { sid, h: clientHash(sid, pw), sh: sha(pw) })).token;

const HH = 'https://app.test/uriban/';
const live = (o, a, b) => S(o.srv.call(a, b || {}, o.T));
const pick = (p, name) => p.click('.peoplep .qpill:has-text("' + name + '")');

const stu = (o, sid) => S(studentLogin(o.srv, sid)).token;
const mk = (o, tok, name, body, anon) => { const f = S(o.srv.call('praise', {}, tok)).friends.find((x) => x.name === name); return S(o.srv.call('praiseSend', { to: f.k, text: body, anon }, tok)); };
if (!ONLY || ONLY === '학생') {
  const o = make(), a = stu(o, '20301'), c = stu(o, '20302'); let p = await open(o.srv, 's', PHONE, '#home', a); await p.waitForSelector('#nav a[href="#more"]'); await p.click('#nav a[href="#more"]');
  await p.click('a.row[href="#praise"]'); await p.waitForSelector('button:has-text("친구 칭찬하기")'); check(/아직 올라온 칭찬이 없어요/.test(await text(p)), '[전체 → 칭찬합니다] : 빈 보드'); await shot(p, 'a1-빈보드-폰');
  await p.click('button:has-text("친구 칭찬하기")'); const names = await p.$$eval('form select option', (l) => l.map((x) => x.textContent)); check(names.length === 4 && !names.some((x) => /김하나|2030/.test(x)), '친구 고르기 : 나는 없고 학번도 없음 (' + names.join() + ')');
  await p.click('form button[type=submit]'); check(await until(async () => /친구를 골라/.test(await text(p, '#toast'))), '안 고르면 알려 줌'); await p.selectOption('form select', { label: '2번 이두리' }); await p.fill('form textarea', '청소 시간에 분리수거를\n끝까지 해 줬어요.');
  await p.click('form button[type=submit]'); check(await until(async () => /이름을 밝힐지/.test(await text(p, '#toast'))), '이름을 밝힐지 꼭 고름'); await p.click('label:has-text("익명으로")'); check(/선생님은 누가 썼는지 봅니다/.test(await text(p)), '익명이어도 선생님은 안다고 적어 둠'); await shot(p, 'a2-쓰기-폰');
  await p.click('form button[type=submit]'); check(await until(async () => /선생님 확인 전/.test(await text(p))), '보내면 [선생님 확인 전]'); check(live(o, 't.praises').wait.length === 1, '선생님께 감'); await shot(p, 'a3-보낸뒤-폰');
  live(o, 't.praiseDo', { ids: [live(o, 't.praises').wait[0].id], act: 'show' }); mk(o, c, '김하나', '발표 준비를 도와줘서 고마웠어요.', false); mk(o, c, '박세나', '늘 먼저 인사해 줘요.', true); live(o, 't.praiseDo', { ids: live(o, 't.praises').wait.map((x) => x.id), act: 'show' });
  await p.reload(); await p.waitForSelector('.prcard'); check((await p.$$('.prcard')).length === 3 && /나에게/.test(await text(p, '.prcard.me')), '보드에 셋, 나에게 온 것은 표시'); check(/이두리/.test(await text(p, '.prcard.me')) && !/김하나/.test(await text(p)), '밝힌 이름은 보이고 익명은 [익명]'); await shot(p, 'a4-보드-폰');
  await p.click('button:has-text("친구 칭찬하기")'); await p.selectOption('form select', { index: 1 }); await p.fill('form textarea', '지울 칭찬이에요'); await p.click('label:has-text("이름 밝히기")'); await p.click('form button[type=submit]'); await p.waitForSelector('button.ghost:has-text("지우기")'); await p.click('button.ghost:has-text("지우기")'); await p.click('button:has-text("한 번 더 누르면 지움")');
  check(await until(() => live(o, 't.praises').wait.length === 0), '확인 전에는 스스로 지울 수 있음'); await end(p, '학생 폰');
  p = await open(o.srv, 's', IPAD, '#praise', c); await p.waitForSelector('.prcard'); await shot(p, 'a5-보드-아이패드'); await end(p, '학생 아이패드');
  const q = await open(o.srv, 'p', PHONE, '#praise', S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token); await q.waitForSelector('#nav a'); await q.waitForTimeout(500); check(!(await q.$('.prcard')) && !/칭찬/.test(await text(q)), '학부모 앱에는 없음'); await end(q, '학부모');
}
if (!ONLY || ONLY === '선생님') {
  const o = make(), a = stu(o, '20301'), c = stu(o, '20302'); mk(o, a, '이두리', '분리수거를 끝까지 해 줬어요.', true); mk(o, c, '김하나', '발표 준비를 도와줘서 고마웠어요.', false); mk(o, c, '박세나', '이건 조금 놀리는 글이에요.', true);
  let p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('#side a[data-k="#praise"]'); check(/학급 특색 활동 업무/.test(await text(p, '#side')), '옆 메뉴에 [학급 특색 활동 업무]'); check(await until(async () => (await p.textContent('#dotP')) === '3'), '메뉴에 기다리는 수'); check(/올리기를 기다리는 칭찬/.test(await text(p)), '홈 [오늘의 업무]에도'); await shot(p, 'b0-홈-PC');
  await p.click('#side a[data-k="#praise"]'); await p.waitForSelector('.prwait li'); check((await p.$$('.prwait li')).length === 3 && /김하나/.test(await text(p, '.prwait')) && /익명으로 보임/.test(await text(p, '.prwait')), '누가 썼는지와 익명 표시'); await shot(p, 'b1-기다림-PC');
  await p.click('.prwait li:has-text("분리수거") button:has-text("보드에 올리기")'); check(await until(async () => (await p.$$('.prcard')).length === 1), '올리면 보드로'); check(await until(async () => (await p.textContent('#dotP')) === '2'), '메뉴의 수도 줄어듦');
  await p.click('.prwait li:has-text("놀리는") button:has-text("올리지 않기")'); await p.fill('.modal input', '친구가 속상할 수 있어요'); await shot(p, 'b2-돌려주기-PC'); await p.click('.modal button[type=submit]'); check(await until(async () => /올리지 않은 것 1개/.test(await text(p))), '올리지 않은 것은 아래로'); check(S(o.srv.call('praise', {}, c)).mine.some((x) => x.why === '친구가 속상할 수 있어요'), '쓴 학생에게 까닭이 보임');
  await p.click('.prwait li button:has-text("보드에 올리기")'); await until(async () => (await p.$$('.prcard')).length === 2); check(/박세나/.test(await text(p, '.peoplep')) && !/김하나/.test(await text(p, '.peoplep')), '아직 받지 못한 학생'); await shot(p, 'b3-보드-PC');
  await p.click('.prcard >> nth=0 >> button'); await p.click('.prcard >> nth=0 >> button'); check(await until(async () => (await p.$$('.prcard')).length === 1), '내리기는 두 번 눌러야'); await p.goto(HH + 't/#one/20302'); check(await until(async () => /받은 칭찬/.test(await text(p))), '모아 보기에 받은 칭찬'); await end(p, '선생님 PC');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { mk(o, stu(o, '20303'), '이두리', '늘 웃으며 인사해요 ' + w, false); const q = await open(o.srv, 't', s, '#praise', o.T); await q.waitForSelector('.prwait li'); await shot(q, 'b4-' + w); await end(q, '선생님 ' + w); }
  const f = await open(o.srv, 't', PC, '#settings/feat', o.T); await f.waitForSelector('.switch[aria-label="칭찬합니다"]'); await f.click('.switch[aria-label="칭찬합니다"]'); check(await until(async () => !(await f.$('#side a[data-k="#praise"]'))), '끄면 메뉴에서 사라짐'); check(!o.srv.call('praise', {}, a).ok, '서버도 막음'); await end(f, '기능 끄기');
}
if (!ONLY || ONLY === '연습') {
  const o = make(), p = await open(o.srv, 't', PC, '#view/demo/s', o.T); await p.waitForSelector('.trycard button:has-text("칭찬받아 보기")'); const fr = p.frames().find((x) => /\/s\//.test(x.url())); await fr.waitForSelector('#nav a[href="#more"]'); await fr.evaluate(() => { location.hash = '#praise'; });
  await fr.click('button:has-text("친구 칭찬하기")'); await fr.selectOption('form select', { index: 1 }); await fr.fill('form textarea', '연습으로 칭찬해요'); await fr.click('label:has-text("익명으로")'); await fr.click('form button[type=submit]');
  check(await until(async () => /연습으로 칭찬해요/.test(await text(p, '.trycard'))), '쓴 칭찬이 선생님 쪽에'); await p.click('.trycard button:has-text("보드에 올리기")'); check(await until(async () => (await fr.$$('.prcard')).length === 1), '올리면 학생 화면 보드에'); await p.click('.trycard button:has-text("칭찬받아 보기")'); check(await until(async () => !!(await fr.$('.prcard.me'))), '칭찬받은 모습도 해 봄'); await shot(p, 'c1-연습-PC');
  check(live(o, 't.praises').list.length === 0 && live(o, 't.praises').wait.length === 0, '진짜에는 남지 않음'); await end(p, '연습');
}
if (!ONLY || ONLY === '휴대폰') {
  const o = make(), s1 = stu(o, '20301'); live(o, 't.noticeSave', { notice: { title: '체육대회 안내', body: '5월 7일' } }); live(o, 't.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '결석', reason: '질병', memo: '병원 다녀옴' } });
  live(o, 't.save', { tab: 'events', row: { date: '2027-03-02', time: '16:30', title: '중간고사 원안 제출', target: '선생님' } }); live(o, 't.counselOpen', { date: '2027-03-03', time: '16:00', len: 20, count: 2, place: '교무실' }); S(o.srv.call('chatSend', { text: '선생님 질문 있어요' }, s1));
  const p = await open(o.srv, 't', PHONE, '#home', o.T); await p.waitForSelector('main [data-hc="today"]'); const go = async (h, sel) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForSelector(sel); }, bar = () => p.textContent('#appname');
  const ord = await p.$$eval('main .bento > .card', (l) => l.map((c) => c.dataset.hc)); check(ord.slice(0, 4).join() === 'cal,today,soon,quick', '홈 : 달력 · 오늘의 업무 · 다가오는 일정 · 빠른 실행이 먼저 (' + ord.join() + ')'); check(!(await p.isVisible('#menuBtn')) && await p.isVisible('#tnav button'), '메뉴 단추는 아래 하나만');
  await p.click('.cal7 .cell[data-day="2027-03-02"] button.it'); await p.waitForSelector('.modal'); check(/중간고사 원안 제출/.test(await text(p, '.modal')) && /16:30/.test(await text(p, '.modal')), '일정을 누르면 그날 것이 모두 보임'); await shot(p, 'd1-그날-폰'); await p.keyboard.press('Escape');
  await go('#n', '.foldb'); check((await bar()) === '공지 · 알림' && !(await p.isVisible('form textarea')) && /체육대회/.test(await text(p)), '공지 : 목록이 먼저, 위 줄에 화면 이름'); await p.click('.foldb'); check(await p.isVisible('form textarea') && !(await p.isVisible('.foldb')), '[새 공지 쓰기]를 누르면 쓰는 칸');
  await go('#att', '.foldb'); check(!(await p.$('table.t')) && /병원 다녀옴/.test(await text(p)), '출결 : 표 대신 한 사람씩'); await shot(p, 'd2-출결-폰'); await p.click('main ul.list button.row:has-text("김하나")'); check(!!(await p.waitForSelector('.modal form')), '누르면 고치기'); await p.keyboard.press('Escape');
  await go('#counsel', '.foldb'); check(!(await p.isVisible('main form')), '상담 시간 열기는 접혀 있음'); const row = await p.evaluate(() => { const s = document.querySelector('.slot:not(.booked)'), a = s.querySelector('.stime').getBoundingClientRect(), b = s.querySelector('.sact').getBoundingClientRect(); return b.top < a.bottom; }); check(row, '빈 시간 : 지우기가 같은 줄에'); await shot(p, 'd3-상담-폰');
  await go('#home', '.qact'); await p.click('.qact:has-text("새 공지")'); await p.waitForSelector('form textarea'); check(await p.isVisible('form textarea'), '빠른 실행 [새 공지]로 오면 바로 쓰는 칸');
  await go('#students', '.foldb'); check(!(await p.isVisible('#xls')) && /김하나/.test(await text(p)), '명단 : 학생이 먼저'); await go('#students/xls', '#xls'); check(await until(() => p.isVisible('#xls')), '[명단 넣기]로 오면 펴짐');
  await go('#chat/20301/s', '.cin'); await p.waitForTimeout(300); const low = await p.evaluate(() => [document.querySelector('.cin').getBoundingClientRect().bottom, document.getElementById('tnav').getBoundingClientRect().top, document.documentElement.scrollHeight - innerHeight]); check(low[0] < low[1] && low[1] - low[0] < 60 && low[2] < 2, '대화 : 쓰는 칸이 아래 메뉴 바로 위, 화면이 밀리지 않음 (' + low.map(Math.round) + ')'); await shot(p, 'd4-대화-폰');
  await go('#subj/assess', '#sframes iframe'); const fr = await p.evaluate(() => { const r = document.querySelector('#sframes iframe:not([hidden])').getBoundingClientRect(); return [r.left, r.width, document.getElementById('tnav').getBoundingClientRect().top - r.bottom]; }); check(fr[0] === 0 && fr[1] === 390 && Math.abs(fr[2]) < 8, '교과 업무 : 화면 끝까지 (' + fr.map(Math.round) + ')'); await shot(p, 'd5-교과-폰');
  await go('#settings/home', '#home .olist li'); await p.locator('#home .olist li', { hasText: '빠른 실행' }).first().locator('input').uncheck(); await p.click('button:has-text("홈 저장")'); check(await until(() => /-빠른 실행/.test(val(o, '홈 칸 휴대폰'))), '휴대폰에서 꾸미면 휴대폰 홈만'); check(!/-빠른 실행/.test(val(o, '홈 칸') || ''), 'PC 홈은 그대로'); await go('#home', 'main [data-hc="today"]'); check(!(await p.$('main [data-hc="quick"]')), '뺀 칸은 휴대폰 홈에서 사라짐'); await end(p, '선생님 휴대폰');
  const q = await open(o.srv, 't', PC, '#home', o.T); await q.waitForSelector('main [data-hc="quick"]'); check(!!(await q.$('main [data-hc="quick"]')), 'PC 홈에는 그대로 있음'); await q.evaluate(() => { location.hash = '#n'; }); await q.waitForSelector('form textarea'); check(!(await q.$('.foldb')) && /선생님/.test(await q.textContent('#appname')), 'PC 는 예전 그대로'); await end(q, 'PC');
}
await b.close(); console.log(fail.length ? '✗ 안 된 것 ' + fail.length : '모두 통과'); process.exit(fail.length ? 1 : 0);
