// 화면 시험 : 1.11.0 (공지 받을 학생 명단 · 홈 칸 나누기 · 다가오는 일정 설정 · 메모 링크 · 휴일은 날짜 옆 · 클로드 일정 · 교과 업무 칸 · 교과 앱 저절로 다시 열기)
//   node test/ui-210.mjs <사진 폴더> [공지|홈|아이패드|링크|달력|클로드|교과]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, withSchool, sha } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-210.mjs <사진 폴더> [부분]'); process.exit(1); }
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

if (!ONLY || ONLY === '공지') {
  // ① 우리 반 명단이 비어 있어도 (교과 계정만 있어도) 명단이 보인다
  const e = make(); for (const s of live(e, 't.students').list) live(e, 't.studentDel', { sid: s.sid, cls: true });
  check(live(e, 't.students').list.length === 0, '(준비) 우리 반 명단이 빈 앱');
  let p = await open(e.srv, 't', PC, '#n', e.T); await p.click('label:has-text("학생 골라서")'); await p.waitForSelector('.peoplep .qpill');
  check((await p.$$('.peoplep .qpill')).length > 10, '우리 반 명단이 비어도 수업 학생 명단이 보임 (' + (await p.$$('.peoplep .qpill')).length + '명)'); await shot(p, 'a1-공지-명단빈반-PC');
  await p.click('.whobox label:has-text("학부모에게")'); check(/우리 반만|비어 있어/.test(await text(p, '.whobox')), '학부모에게 : 까닭을 알려 줌'); await end(p, '공지 (빈 반)');
  // ② 우리 반 + 과목별
  const o = make(); p = await open(o.srv, 't', PC, '#n', o.T); await p.click('label:has-text("학생 골라서")'); await p.waitForSelector('.peoplep .qpill');
  const tabs = await p.$$eval('.pgroups button', (l) => l.map((x) => x.textContent)); check(tabs[0] === '우리 반 4' && tabs.some((x) => /^통합과학 \d+/.test(x)), '무리 : 우리 반 · 과목마다 (' + tabs.join(', ') + ')');
  check((await p.$$('.peoplep .qpill')).length === 4, '처음에는 우리 반 명단'); await p.click('.peoplep .qpill:has-text("김하나")');
  await p.click('.pgroups button:has-text("통합과학")'); check(/1학년 1반/.test(await text(p, '.peoplep')) && /1학년 3반/.test(await text(p, '.peoplep')), '과목 명단은 반마다 나눠서'); await p.click('.peoplep .qpill:has-text("10102")');
  await p.fill('.pfind', '10305'); check((await p.$$('.peoplep .qpill')).length === 1, '이름 · 학번으로 찾기'); await p.click('.peoplep .qpill'); await p.fill('.pfind', '');
  check(/3명 고름/.test(await text(p, '.whobox')) && /김하나/.test(await text(p, '.picked')), '고른 사람이 무리를 바꿔도 남음'); await shot(p, 'a2-공지-명단-PC');
  await p.click('.whobox label:has-text("학부모에게")'); check(/1명 고름/.test(await text(p, '.whobox')), '학부모에게만이면 다른 반 학생은 빠짐'); await p.click('.whobox label:has-text("학생에게")');
  await p.click('.pgroups button:has-text("통합과학")'); await p.click('.peoplep .qpill:has-text("10102")');
  await p.fill('form input[maxlength="80"]', '보충 수업 안내'); await p.fill('form textarea', '7교시 물리실'); await p.click('form button[type=submit]'); await p.waitForSelector('.notice-body');
  check(live(o, 't.notices').list[0].pick.sids.join() === '20301,10102', '올리면 고른 학생에게만 (' + live(o, 't.notices').list[0].pick.sids.join() + ')'); check(/학생가2/.test(await text(p)), '누가 읽었나에 수업 학생도');
  await p.goto(HH + 't/#push'); await p.click('label:has-text("골라서")'); await p.waitForSelector('.peoplep .qpill:visible'); check(/학생 0 · 학부모 0/.test(await text(p, '.peoplep')), '알림만 보내기도 같은 명단 (기기 수)'); await shot(p, 'a3-알림-명단-PC'); await end(p, '공지');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { p = await open(o.srv, 't', s, '#n', o.T); await p.click('label:has-text("학생 골라서")'); await p.click('.pgroups button:has-text("통합과학")'); await p.locator('.whobox').scrollIntoViewIfNeeded(); await shot(p, 'a4-공지-명단-' + w); await end(p, '공지 ' + w); }
}

if (!ONLY || ONLY === '홈') {
  const o = make(); for (let i = 1; i <= 9; i++) ev(o, '2027-03-' + String(i + 3).padStart(2, '0'), '일정 ' + i); ev(o, '2027-06-10', '먼 일정');
  const p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.soon li'); await p.waitForTimeout(600);
  check((await home(p)).join() === 'cal,memo,link,meal,time,today,soon,quick,cls,notices,subj', 'PC 홈 칸 : 오늘의 업무 · 다가오는 일정이 따로 (' + (await home(p)).join() + ')');
  check(!(await p.$('[data-hc=today] .soon')) && !/다가오는/.test(await text(p, '[data-hc=today]')), '오늘의 업무 칸에는 일정이 없음');
  const rows = () => p.$$eval('.soon li b', (l) => l.map((x) => x.textContent));
  check((await rows()).length === 7 && !(await rows()).some((x) => /개교기념일|재량휴업일/.test(x)) && (await rows())[0] === '진단평가', '처음 : 7개, 휴일은 빠짐 (' + (await rows()).join() + ')');
  check(/이 뒤로 4개 더/.test(await text(p, '[data-hc=soon]')), '나머지 개수 (먼 일정까지)'); check(await overlap(p, '.bento > .card') === 0, '겹치는 칸 없음'); await shot(p, 'b1-홈-PC', true);
  await p.goto(HH + 't/#settings/home'); await p.waitForSelector('.pv .calcard .cell'); await p.waitForTimeout(400);
  await p.click('#soonset button:has-text("15개")'); await p.click('#soonset .switch'); await p.waitForTimeout(200);
  check((await p.$$('.pv .soon li')).length === 13 && /개교기념일/.test(await text(p, '.pv [data-hc=soon]')), '미리보기에 바로 : 15개 · 휴일 넣기'); await p.locator('#soonset').scrollIntoViewIfNeeded(); await shot(p, 'b2-홈꾸미기-PC');
  check(val(o, '다가오는 일정') === '', '저장하기 전에는 그대로'); await p.click('button:has-text("홈 저장")'); check(await until(() => val(o, '다가오는 일정') === '15개, 휴일 넣기'), '저장 (' + val(o, '다가오는 일정') + ')');
  await p.click('#side a[href="#home"]'); await p.waitForSelector('main .bento:not(.pv) .soon li'); check((await rows()).length === 13 && (await rows()).includes('먼 일정') && (await rows()).includes('재량휴업일'), '진짜 홈도 15개까지 · 휴일도');
  // 예전에 정한 홈 : 새 칸은 저절로, 크기는 너비만
  live(o, 't.settingsSave', { values: { '홈 칸': '메모, 오늘의 업무, 달력', '홈 크기': '오늘의 업무:6x500, 메모:6', '다가오는 일정': '' } }); await p.evaluate(() => UB.stale('t.home')); await p.reload(); await p.waitForSelector('.soon li'); await p.waitForTimeout(500);
  check(await until(async () => (await home(p)).join() === 'memo,link,today,soon,cal,subj,time'), '예전에 고른 칸 : 다가오는 일정은 오늘의 업무 뒤에, 링크는 메모 뒤에 (' + (await home(p)).join() + ')');
  check(await p.evaluate(() => ['today', 'soon'].every((k) => { const c = document.querySelector('.bento [data-hc=' + k + ']'); return c.style.gridColumnEnd === 'span 6' && !c.style.height; })), '예전 크기 : 두 칸 모두 너비는 그대로, 높이는 내용만큼');
  // 뺀 칸은 되살아나지 않는다
  await p.goto(HH + 't/#settings/home'); await p.waitForSelector('.pv .calcard .cell'); await p.locator('#home .olist li', { hasText: '교과 업무' }).first().locator('input').uncheck(); await p.locator('#home .olist li', { hasText: '다가오는 일정' }).first().locator('input').uncheck(); check(await p.locator('#soonset').isHidden(), '다가오는 일정을 빼면 그 설정도 숨김');
  await p.click('button:has-text("홈 저장")'); check(await until(() => /-교과 업무/.test(val(o, '홈 칸')) && /-다가오는 일정/.test(val(o, '홈 칸'))), '뺀 칸을 적어 둠 (' + val(o, '홈 칸') + ')');
  await p.reload(); await p.goto(HH + 't/#home'); await p.waitForSelector('main .bento:not(.pv) .calcard .cell'); check((await home(p)).join() === 'memo,link,today,cal,time', '다시 열어도 뺀 칸은 없음 (' + (await home(p)).join() + ')');
  // 오늘의 업무 높이를 새로 정해도 그대로
  await p.goto(HH + 't/#settings/home'); await p.waitForSelector('.pv .calcard .cell'); await p.waitForTimeout(400); await p.click('#home button:has-text("처음대로")'); await until(() => val(o, '홈 칸') === ''); await p.waitForTimeout(700);
  await p.locator('.pv [data-hc=today] .pvov').click({ position: { x: 20, y: 20 } }); for (let i = 0; i < 3; i++) await p.click('.pvbar button[aria-label="오늘의 업무 높이 늘리기"]'); await p.click('button:has-text("홈 저장")');
  check(await until(() => /오늘의 업무:4x\d+, 다가오는 일정:4/.test(val(o, '홈 크기'))), '새로 정한 높이 (' + val(o, '홈 크기') + ')'); await p.click('#side a[href="#home"]'); await p.waitForSelector('main .bento:not(.pv) .calcard .cell'); check(await until(() => p.evaluate(() => /px/.test(document.querySelector('.bento [data-hc=today]').style.height))), '홈에도 그 높이로'); await end(p, '홈');
}

if (!ONLY || ONLY === '아이패드') {
  const o = make(); ev(o, '2027-03-05', '교과 협의회');
  let p = await open(o.srv, 't', IPAD, '#home', o.T); await p.waitForSelector('.subjcard .qpill'); await p.waitForTimeout(600);
  check((await home(p))[0] === 'subj', '아이패드 : 교과 업무가 맨 앞 (' + (await home(p)).join() + ')'); check(await p.evaluate(() => document.querySelector('.bento [data-hc=subj]').style.gridColumnEnd === 'span 12'), '교과 업무 칸은 한 줄 가득');
  check((await p.$$eval('.stile', (l) => l.map((x) => x.getAttribute('href')))).join() === '#lessons,#subj/academic,#subj/essay,#subj/experiment', '바로가기 넷'); check((await p.$$eval('.subjcard .qpill', (l) => l.map((x) => x.textContent))).join() === '물리학,역학과 에너지,전자기와 양자', '과목 바로 열기');
  await shot(p, 'c1-홈-아이패드', true);
  await p.click('.subjcard .qpill:has-text("역학과 에너지")'); await p.waitForSelector('.lessons[data-sub=energy] .lgo'); await p.click('.lgo:has-text("소단원 2")'); await p.waitForSelector('#lessonbox iframe'); await p.goBack(); await p.waitForTimeout(200); await p.evaluate(() => { location.hash = '#home'; });
  await p.waitForSelector('.srecent .row'); check(/02 역학과 에너지 소단원 2/.test(await text(p, '.srecent')), '최근에 연 수업 (' + (await text(p, '.srecent')).replace(/\s+/g, ' ') + ')'); await shot(p, 'c2-홈-최근수업-아이패드'); await p.click('.srecent .row'); check(await until(async () => !!(await p.$('#lessonbox iframe'))), '누르면 바로 그 수업');
  await p.goto(HH + 't/#home'); await p.reload(); await p.waitForSelector('.stile'); await p.click('.stile[href="#subj/experiment"]'); await p.waitForSelector('#sframes iframe:not([hidden])'); check(true, '실험 수행평가 바로 열기');
  // 돌려도 (세로) 같은 차례, PC 는 다른 차례
  await p.evaluate(() => { location.hash = '#home'; }); await p.waitForSelector('.stile'); await p.setViewportSize(TALL); await p.waitForTimeout(400); check((await home(p))[0] === 'subj' && await overlap(p, '.bento > .card') === 0, '세로로 돌려도'); await shot(p, 'c3-홈-아이패드세로');
  await p.setViewportSize(PC); check(await until(async () => (await home(p))[0] === 'cal'), '넓은 화면이 되면 PC 차례로'); await p.setViewportSize(IPAD); check(await until(async () => (await home(p))[0] === 'subj'), '다시 좁아지면 아이패드 차례로');
  // 아이패드 차례만 바꾸기
  await p.goto(HH + 't/#settings/home'); await p.waitForSelector('.pv .calcard .cell'); check(await p.locator('.pvtop button.on').innerText() === '아이패드', '아이패드에서는 아이패드 미리보기부터');
  await p.locator('#home .olist li', { hasText: '최근 공지' }).first().locator('input').uncheck(); await p.click('button:has-text("홈 저장")'); check(await until(() => /-최근 공지/.test(val(o, '홈 칸 아이패드')) && !/-최근 공지/.test(val(o, '홈 칸'))), '아이패드 칸만 바뀜 (' + val(o, '홈 칸 아이패드') + ')'); await end(p, '아이패드 홈');
  p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.stile'); check((await home(p)).includes('notices') && (await home(p))[0] === 'cal', 'PC 홈은 그대로');
  // 기능을 끄면 바로가기도 없다
  live(o, 't.settingsSave', { values: { '숨긴 기능': '교과 업무, 수업 자료' } }); await p.evaluate(() => UB.stale('t.home')); await p.reload(); await p.waitForSelector('.calcard .cell'); check(await until(async () => !(await home(p)).includes('subj')), '교과 업무와 수업 자료를 모두 숨기면 칸도 없음'); await end(p, 'PC 홈');
  p = await open(o.srv, 't', PHONE, '#home', o.T); await p.waitForSelector('.calcard .cell'); await end(p, '폰 홈');
}

if (!ONLY || ONLY === '링크') {
  const o = make(); const p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.memocard');
  await p.fill('.memopad', '메모 글'); await p.click('.linkcard button:has-text("링크 더하기")'); await p.waitForSelector('.modal');
  await p.fill('.modal input[inputmode=url]', 'javascript:alert(1)'); await p.click('.modal button[type=submit]'); check(await until(async () => /주소를 확인/.test(await text(p, '#toast'))) && live(o, 't.list', { tab: 'notes' }).list.every((n) => !n.url), '이상한 주소는 막힘');
  await p.fill('.modal input[inputmode=url]', 'example.com/score?x=1'); await p.fill('.modal input[maxlength="100"]', '채점표'); await shot(p, 'd1-링크저장-PC'); await p.click('.modal button[type=submit]'); await p.waitForSelector('.lktile');
  const a = await p.$eval('.lktile', (x) => [x.href, x.target, x.rel, x.querySelector('.t').textContent].join('|')); check(a === 'https://example.com/score?x=1|_blank|noopener|채점표', '제목이 곧 링크 (' + a + ')');
  const [pop] = await Promise.all([p.context().waitForEvent('page'), p.click('.lktile .t')]); await pop.waitForLoadState(); check(/example\.com\/score/.test(pop.url()), '제목을 누르면 바로 새 창으로 열림'); await pop.close();
  check(await until(() => live(o, 't.list', { tab: 'notes' }).list.some((n) => n.title === '홈 메모' && n.body === '메모 글' && !n.url)), '홈 메모 글은 그대로 저장'); check(await p.inputValue('.memopad') === '메모 글', '적던 글도 그대로'); await shot(p, 'd2-홈-링크-PC');
  await p.click('#side a[href="#todos"]'); await p.waitForSelector('.subnav'); await p.click('.subnav a:has-text("메모")'); await p.waitForSelector('.linkgrid'); await p.click('.nbtools button:has-text("링크 저장")'); await p.fill('.modal input[inputmode=url]', 'https://www.example.org/very/long/path'); await p.click('.modal button[type=submit]');
  check(await until(async () => (await p.$$('.linkgrid .lnk')).length === 2) && /example\.org/.test(await text(p, '.linkgrid')), '제목을 비우면 사이트 이름'); check(!(await text(p, '.notes')).includes('채점표'), '글 메모 목록과는 따로'); await shot(p, 'd3-교무수첩-링크-PC');
  await p.click('.lnk:has-text("채점표") button'); await p.fill('.modal input[maxlength="100"]', '물리학 채점표'); await p.click('.modal button[type=submit]'); check(await until(async () => /물리학 채점표/.test(await text(p, '.linkgrid'))), '고치기');
  await p.click('.lnk:has-text("example.org") button'); await p.click('.modal button:has-text("지우기")'); await p.click('.modal button:has-text("정말")'); check(await until(() => live(o, 't.list', { tab: 'notes' }).list.filter((n) => n.url).length === 1), '지우기');
  await p.keyboard.press('Control+k'); await p.waitForSelector('#finder input'); await p.fill('#finder input', '채점'); check(await until(async () => /링크 · example\.com/.test(await text(p, '#finder'))), '찾기(Ctrl+K)에도'); await p.keyboard.press('Escape'); await end(p, '링크');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { const q = await open(o.srv, 't', s, '#home', o.T); await q.waitForSelector('.lktile'); await q.locator('.linkcard').scrollIntoViewIfNeeded(); await shot(q, 'd4-홈-링크-' + w); check(await until(async () => await overlap(q, '.bento > .card') === 0), w + ' : 겹치는 칸 없음'); await end(q, '링크 ' + w); }
}

if (!ONLY || ONLY === '달력') {
  const o = make(); ev(o, '2027-03-15', '생기부 마감'); ev(o, '2027-03-05', '교과 협의회', { time: '15:00' }); S(o.srv.call('t.save', { tab: 'events', row: { date: '2027-03-09', title: '학급 회의', target: '모두' } }, o.T)); const cell = (d) => '.cal7 .cell[data-day="' + d + '"]';
  for (const [s, w] of [[PC, 'PC'], [IPAD, '아이패드'], [PHONE, '폰']]) {
    const p = await open(o.srv, 't', s, '#home', o.T); await p.waitForSelector(cell('2027-03-01') + ' .hol'); await p.waitForTimeout(500);
    const g = await p.evaluate((c) => { const x = document.querySelector(c), n = x.querySelector('.n').getBoundingClientRect(), k = x.querySelector('.hol'), r = k.getBoundingClientRect(), st = getComputedStyle(k); return { text: k.textContent, side: r.top < n.bottom && r.left >= n.right - 1, bold: +st.fontWeight, red: st.color === getComputedStyle(x.querySelector('.n')).color, it: x.querySelectorAll('.it').length }; }, cell('2027-03-01'));
    check(g.text === '삼일절' && g.red && g.it === 0 && (g.side || w === '폰'), w + ' : 휴일 이름이 날짜 옆에 빨간 글씨 (' + JSON.stringify(g) + ')');
    check(await p.$eval(cell('2027-03-05') + ' .it', (x) => +getComputedStyle(x).fontWeight) === 700, w + ' : 달력 글씨가 굵게'); check(await p.$$eval(cell('2027-03-15') + ' .it', (l) => l.map((x) => x.textContent).join()) === '생기부 마감', w + ' : 내 일정은 아래에');
    await p.locator('.calcard').scrollIntoViewIfNeeded(); await shot(p, 'e1-홈달력-' + w);
    if (w === 'PC') {
      await p.click(cell('2027-03-01') + ' .hol'); await p.waitForSelector('.modal'); check(/삼일절/.test(await text(p, '.modal')), '휴일 이름을 누르면 자세히 · 고치기'); await p.keyboard.press('Escape'); await p.click('.calcard .calmode button:has-text("교무수첩")'); check(await until(async () => /삼일절/.test(await text(p, cell('2027-03-01')))), '교무수첩 보기에서도 휴일 이름');
      for (const [h, n] of [['#todos/cal', '교무수첩'], ['#cal', '학급 달력'], ['#att', '출결'], ['#counsel', '상담']]) { await p.evaluate((x) => { location.hash = x; }, h); check(await until(async () => /삼일절/.test(await text(p, 'main ' + cell('2027-03-01') + ' .nline'))), n + ' 달력도 날짜 옆에'); }
    }
    await end(p, '달력 ' + w);
  }
  const kim = S(studentLogin(o.srv, '20301')).token, q = await open(o.srv, 's', PHONE, '#cal', kim); await q.waitForSelector(cell('2027-03-01') + ' .hol'); check(await q.$eval(cell('2027-03-09') + ' .it', (x) => +getComputedStyle(x).fontWeight) === 700, '학생 캘린더도 굵게 · 날짜 옆'); await shot(q, 'e2-학생캘린더-폰'); await end(q, '학생 캘린더');
}

if (!ONLY || ONLY === '클로드') {
  const o = make(); live(o, 't.inboxSet', { on: true }); const sh = o.srv.ctx.SpreadsheetApp.openById(o.srv.props.get('inbox')).getSheetByName('넣기');
  sh.data.push(['2027-03-04', '15:00', '학부모 상담', '', '', ''], ['2027-07-20', '', '방학식 준비', '', '', ''], ['언젠가', '', '물품 신청', '', '', '']);
  const p = await open(o.srv, 't', PC, '#todos', o.T); check(await until(async () => /3개가 교무수첩에/.test(await text(p, '#toast'))), '교무수첩에 들어왔다고 알림 (' + (await text(p, '#toast').catch(() => '')) + ')');
  check(await until(async () => { const t = await text(p, '.agenda'); return /학부모 상담/.test(t) && /방학식 준비/.test(t) && /날짜 없음[\s\S]*물품 신청/.test(t); }), '교무수첩 목록에 셋 다 (먼 날짜 · 날짜 없음까지)'); await shot(p, 'f1-교무수첩-클로드-PC');
  await p.goto(HH + 't/#settings/claude'); await p.waitForSelector('#claude textarea'); const w = await p.inputValue('#claude textarea'); check(/무조건 이 시트에/.test(w) && /다른 곳에는 넣지 마/.test(w), 'Claude 에게 줄 설명 : 무조건 교무수첩'); await p.locator('#claude').scrollIntoViewIfNeeded(); await shot(p, 'f2-클로드설정-PC'); await end(p, '클로드');
}

if (!ONLY || ONLY === '교과') {
  const o = make(); const p = await open(o.srv, 't', IPAD, '#subj/experiment', o.T); const src = () => p.$eval('#sframes iframe:not([hidden])', (f) => f.src).catch(() => '');
  await until(async () => /hub=experiment/.test(await src())); const seen = [await src()]; const again = async () => { const inner = await until(() => p.frames().find((f) => /googleusercontent/.test(f.url()) && f.parentFrame() && f.parentFrame().url() === seen[seen.length - 1])); await inner.click('#old'); };
  await p.waitForTimeout(500); for (let i = 1; i <= 3; i++) { await again(); const ok = await until(async () => (await src()) !== seen[seen.length - 1] && /hub=experiment\.teacher/.test(await src())); if (ok) seen.push(await src()); await p.waitForTimeout(500); }
  check(seen.length === 4 && new Set(seen).size === 4, "'이미 쓴 링크'라고 하면 새 링크를 받아 저절로 다시 열림 (" + (seen.length - 1) + '번)');
  await again(); await p.waitForTimeout(900); check(await src() === seen[3], '2분 안에 세 번까지만 (끝없이 되풀이하지 않음)');
  await p.evaluate(() => window.postMessage({ hub: 'again' }, '*')); await p.waitForTimeout(400); check(await src() === seen[3], '우리 틀에서 온 말이 아니면 아무 일도 없음');
  await p.click('button:has-text("새로 고침")'); check(await until(async () => (await src()) !== seen[3]), '[새로 고침]은 언제나'); await end(p, '교과');
  // 기기가 잠든 사이 받은 링크 : 화면이 꺼진 동안에는 미리 열지 않는다
  const q = await open(o.srv, 't', IPAD, '#home', o.T); await q.waitForSelector('.stile'); await q.waitForTimeout(1500); await q.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await q.waitForTimeout(300); await q.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }); await q.waitForTimeout(500); await q.click('.stile[href="#subj/essay"]'); check(await until(async () => /hub=essay/.test(await q.$eval('#sframes iframe:not([hidden])', (f) => f.src))), '껐다 켠 뒤에도 바로 열림'); await end(q, '교과 (다시 켬)');
}
await b.close();
console.log(fail.length ? '실패 ' + fail.length + '개' : '모두 통과'); process.exitCode = fail.length ? 1 : 0;
