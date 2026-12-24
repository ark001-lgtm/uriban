// 화면 시험 : 1.13.0 (로딩 화면 · 지난 학기 열어 보기 · 새 학기 시작 · 대화창 출결 알림 · 학부모 전화)
//   node test/ui-230.mjs <사진 폴더> [로딩|학기|지난학생|대화출결|전화]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-230.mjs <사진 폴더> [부분]'); process.exit(1); }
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
const seed = (o) => {
  const s1 = S(studentLogin(o.srv, '20301')).token, s2 = S(studentLogin(o.srv, '20302')).token, p1 = S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token;
  S(o.srv.call('chatSend', { text: '선생님 지난 학기 질문입니다' }, s1)); o.srv.advance(1000); S(o.srv.call('chatSend', { text: '하나 어머니입니다' }, p1)); S(o.srv.call('chatSend', { text: '두리가 보낸 말' }, s2)); o.srv.advance(1000);
  S(o.srv.call('t.chatSend', { sid: '20301', who: 's', text: '그래 내일 이야기하자' }, o.T));
  live(o, 't.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '결석', reason: '질병', memo: '병원 다녀옴', doc: '제출' } }); live(o, 't.save', { tab: 'attendance', row: { date: '2027-03-01', sid: '20302', type: '지각', reason: '기타' } });
  live(o, 't.crecSave', { row: { sid: '20301', date: '2027-03-02', topic: '진로', text: '간호학과에 관심이 있음' } });
  live(o, 't.noticeSave', { notice: { title: '1학기 학부모 총회', body: '총회 안내입니다.', kind: '가정통신문', ack: '동의' } }); live(o, 't.noticeSave', { notice: { title: '체육대회 안내', body: '5월 7일' } });
  live(o, 't.save', { tab: 'notes', row: { title: '학기 메모', body: '남겨 둔 글' } }); live(o, 't.collectSave', { row: { title: '우유 신청서', share: true } });
  ev(o, '2027-03-02', '개학식', { target: '모두' }); live(o, 't.telSave', { list: [{ sid: '20301', tels: [{ who: '어머니', tel: '010-1234-5678' }, { who: '아버지', tel: '010-2222-3333' }] }] });
  return { s1, s2, p1 };
};
const LABEL = '2027학년도 1학기 2학년 3반';
const go = async (p, h) => { await p.goto(p.url().split('#')[0] + h); };

if (!ONLY || ONLY === '로딩') {
  const o = make(); seed(o);
  // 서버가 느릴 때 : 첫 화면 → 빈 틀 → 창
  for (const [kind, size, n] of [['t', PC, 'PC'], ['s', PHONE, '폰']]) {
    const p = await open(o.srv, kind, size, '#home', kind === 't' ? o.T : S(studentLogin(o.srv, '20301')).token);
    await p.waitForSelector('main .card'); let slow = 2500;
    await p.context().route(EXEC + '**', async (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); const out = o.srv.call(action, body, tk); await new Promise((x) => setTimeout(x, slow)); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) }).catch(() => {}); });
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (!/token|role/.test(k)) localStorage.removeItem(k); });
    await p.reload({ waitUntil: 'commit' }); check(!!(await p.waitForSelector('.splash, .loadcard, main [aria-busy]', { timeout: 3000 }).catch(() => null)), n + ' : 처음 여는 동안 로딩 화면이 보임');
    await p.waitForTimeout(500); await shot(p, 'a1-로딩-첫화면-' + n);
    await p.waitForSelector(kind === 't' ? '.bento' : '#docard', { timeout: 15000 }); check(!(await p.$('.splash')), n + ' : 다 열리면 로딩 화면이 사라짐');
    slow = 1800; await go(p, kind === 't' ? '#settings/year' : '#contacts'); await p.waitForTimeout(700); await shot(p, 'a2-로딩-메뉴-' + n);
    await p.waitForTimeout(2200); await end(p, '로딩 ' + n);
  }
}

if (!ONLY || ONLY === '학기') {
  const o = make(); const k = seed(o);
  const p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('.bento'); check(!(await p.$('#side a[href="#past"], nav a[href="#past"]')) && !(await p.$('a.term')), '지난 학기가 없을 때는 메뉴에도 없음');
  await go(p, '#settings/year'); await p.waitForSelector('#year .dotile'); check(/새 학기/.test(await text(p, '#year')), '설정 : 새 학기 · 새 학년');
  await p.click('#year .dotile:has-text("새 학기")'); await p.waitForSelector('#year h2:has-text("새 학기 시작")'); check(/모두 지움/.test(await text(p, '#year')) && /1234/.test(await text(p, '#year')) && !!(await p.$('.yrcheck:has-text("교과 계정") input:checked')) && !(await p.$('#year h2:has-text("새 학년 시작")')), '새 학기를 고르면 그 칸만 나옴');
  await shot(p, 'b1-새학기-PC', true); await p.fill('#year input[aria-label="끝나는 학기 이름"]', LABEL);
  check(await p.$eval('#year .btns .btn[disabled]', (x) => /새 학기 시작하기/.test(x.textContent)), '확인 칸을 켜기 전에는 못 누름');
  await p.click('.yrcheck:has-text("위 내용을 읽었습니다") input'); await p.click('#year button:has-text("새 학기 시작하기")'); check(live(o, 't.notices').list.length === 2, '한 번 눌러서는 안 바뀜');
  let rel; const hold = new Promise((r) => { rel = r; }); await p.context().route(EXEC + '**', async (r) => { const { action, token: tk, ...body } = JSON.parse(r.request().postData() || '{}'); if (action === 't.termStart') await hold; r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.srv.call(action, body, tk)) }); });
  await p.click('#year button:has-text("한 번 더")'); await p.waitForSelector('#loading'); check(/사본을 만들고/.test(await text(p, '#loading')) && /창을 닫지/.test(await text(p, '#loading')), '하는 동안 큰 로딩 창'); await shot(p, 'b2-새학기-하는중-PC'); rel();
  await p.waitForSelector('h2:has-text("새 학기를 시작했습니다")'); check(!(await p.$('#loading:not([hidden])')), '끝나면 로딩 창이 닫힘'); await shot(p, 'b3-새학기-시작함-PC');
  check(live(o, 't.students').list.length === 4 && live(o, 't.notices').list.length === 0, '학생은 그대로, 지난 공지는 새 학기에 안 나옴');
  await p.waitForSelector('a[href="#past"]'); check(!!(await p.$('a.term')), '메뉴와 오른쪽 위 학기 이름에 지난 학기가 생김');
  await go(p, '#past'); await p.waitForSelector('.pastlist a'); check(new RegExp(LABEL).test(await text(p)) && /저장한 날 2027\. 3\. 2\./.test(await text(p)), '고르기 : 이름과 저장한 날'); await shot(p, 'b4-지난학기-고르기-PC');
  await p.click('.pastlist a'); await p.waitForSelector('.subnav a.on'); await p.waitForSelector('main .list a.row'); check(/2027\. 3\. 2\..*저장 · 보기만/.test((await text(p, '.pastbar')).replace(/\n/g, ' ')), '위에 어느 학기인지 · 보기만 된다고 나옴'); await shot(p, 'b5-지난학기-공지-PC');
  await p.click('main .list a.row:has-text("총회")'); await p.waitForSelector('.notice-body'); check(/총회 안내입니다/.test(await text(p)) && /누가 답했나/.test(await text(p)), '공지를 열면 글과 답'); await shot(p, 'b6-지난학기-공지하나-PC');
  const seen = { 달력: ['.monthcells, .calcard', /개학식/], 출결: ['main .totals', /병원 다녀옴/], '상담 기록': ['main .recs', /간호학과/], 대화: ['main .rooms', /하나 어머니입니다/], '걷은 것': ['main details', /우유 신청서/], '학생 모아 보기': ['main .qpill', /김하나/], '메모 · 링크': ['main .list', /남겨 둔 글/] };
  let i = 0; for (const [name, [sel, re]] of Object.entries(seen)) { await p.click('.subnav a:has-text("' + name + '")'); await p.waitForSelector(sel); check(await until(async () => re.test(await text(p))), '지난 학기 · ' + name); await shot(p, 'b7' + (++i) + '-지난학기-' + name.replace(/ /g, '') + '-PC'); }
  await p.click('.subnav a:has-text("대화")'); await p.click('.rooms a:has-text("김하나"):not(:has-text("학부모"))'); await p.waitForSelector('.chatcard .msg'); check(/그래 내일/.test(await text(p)) && !(await p.$('.chatcard .csend:not([disabled])')), '지난 대화는 보기만 (보내는 칸 없음)'); await shot(p, 'b8-지난대화-PC');
  await p.click('.subnav a:has-text("학생 모아 보기")'); await p.click('.qpill:has-text("김하나")'); await p.waitForSelector('.onecols'); check(/간호학과/.test(await text(p)) && /결석/.test(await text(p)), '지난 학기의 한 명 모아 보기'); await shot(p, 'b9-지난학생-PC');
  check(!(await p.evaluate(() => Object.keys(localStorage).some((x) => /병원 다녀옴|간호학과/.test(localStorage.getItem(x)) && !/uriban/.test(x)))), '지난 내용을 기기에 따로 저장하지 않음');
  const keep = await p.evaluate(() => Object.keys(localStorage).filter((x) => /past/.test(localStorage.getItem(x) || '') && /간호학과/.test(localStorage.getItem(x)))); check(!keep.length, '지난 학기 자료가 기기에 남지 않음');
  await p.click('.pastbar a:has-text("지금 학기로")'); await p.waitForSelector('.bento'); check(true, '지금 학기로 돌아오기');
  await go(p, '#settings/year'); await p.waitForSelector('.yrrow'); check(!!(await p.$('.yrrow a:has-text("열어 보기")')) && !!(await p.$('.yrrow a:has-text("사본 시트")')), '설정에도 열어 보기 · 사본 시트 · 되돌리기'); await shot(p, 'b10-설정-지난학기-PC', true); await end(p, '새 학기 PC');
  for (const [size, n] of [[IPAD, '아이패드'], [PHONE, '폰']]) { const q = await open(o.srv, 't', size, '#past', o.T); await q.waitForSelector('.pastlist a'); await q.click('.pastlist a'); await q.waitForSelector('main .list a.row'); await shot(q, 'b11-지난학기-' + n); await q.click('.subnav a:has-text("출결")'); await q.waitForSelector('main .totals'); await shot(q, 'b12-지난출결-' + n); await end(q, '지난 학기 ' + n); if (size === PHONE) { const y = await open(o.srv, 't', size, '#settings/year', o.T); await y.waitForSelector('#year .dotile'); await y.click('#year .dotile:has-text("새 학기")'); await y.waitForSelector('#year h2:has-text("새 학기 시작")'); await shot(y, 'b13-새학기-폰', true); await end(y, '새 학기 폰'); } }
}

if (!ONLY || ONLY === '지난학생') {
  // 학기가 바뀌면 학생 · 학부모 기기는 풀리고, 학생은 1234 로 · 학부모는 새 링크로만. 지난 학기는 볼 수 없다
  const o = make(); const k = seed(o), old = parentCode(o.srv, '20301');
  const p = await open(o.srv, 's', PHONE, '#home', k.s1), q = await open(o.srv, 'p', PHONE, '#home', k.p1); await p.waitForSelector('.shome'); await q.waitForSelector('.shome'); await p.waitForTimeout(900);
  live(o, 't.termStart', { label: LABEL, accounts: true });
  for (const [x, w] of [[p, '학생'], [q, '학부모']]) { await x.evaluate(() => { location.hash = '#more'; UB.api('me').catch(() => {}); }); await x.waitForSelector('.login form'); check(!(await x.$('#nav:not([hidden])')), w + ' : 쓰던 화면이 로그인 화면으로'); const left = await x.evaluate(() => Object.keys(localStorage).filter((y) => /지난 학기 질문|총회/.test(localStorage.getItem(y)))); check(!left.length, w + ' : 저장해 둔 지난 내용도 지워짐'); }
  await p.fill('.login input[inputmode=numeric]', '20301'); await p.fill('.login input[type=password]', '1234'); await shot(p, 'c0-학생-새학기-로그인-폰'); await p.click('.login button[type=submit]'); await p.waitForFunction(() => /비밀번호 바꾸기/.test(document.body.innerText)); check(/#pw/.test(p.url()), '학생 : 1234 로 들어가면 바로 새 비밀번호 정하기'); await shot(p, 'c1-학생-새비밀번호-폰');
  const f = await p.$$('form input[type=password]'); for (const x of f) await x.fill('spring-2027!'); await p.click('form button[type=submit]'); await p.waitForSelector('.shome'); check(!/총회/.test(await text(p)), '학생 : 새 학기 홈 (지난 공지 없음)');
  await go(p, '#more'); await p.waitForSelector('button:has-text("로그아웃")'); check(!/지난 학기/.test(await text(p)), '학생 : 지난 학기 메뉴 없음'); await go(p, '#past'); await p.waitForSelector('.shome'); check(true, '학생 : 주소를 쳐도 홈으로'); await end(p, '학생 새 학기');
  await shot(q, 'c2-학부모-새학기-로그인-폰'); await q.fill('.login input', old); await q.click('.login button[type=submit]'); await q.waitForFunction(() => document.querySelector('.err').textContent); check(!(await q.$('#nav:not([hidden])')), '학부모 : 예전 코드는 안 됨'); await q.fill('.login input', parentCode(o.srv, '20301')); await q.click('.login button[type=submit]'); await q.waitForSelector('#nav:not([hidden])'); check(true, '학부모 : 새 코드로 들어감'); await go(q, '#more'); await q.waitForSelector('button:has-text("로그아웃")'); check(!/지난 학기/.test(await text(q)), '학부모 : 지난 학기 메뉴 없음'); await end(q, '학부모 새 학기');
}

if (!ONLY || ONLY === '옆칸') {
  // 화면 안의 옆 메뉴 : 공지 · 알림, 교무수첩, 상담 (PC · 아이패드는 왼쪽, 폰은 위에 한 줄)
  const o = make(); seed(o);
  for (const [size, n] of [[PC, 'PC'], [IPAD, '아이패드'], [PHONE, '폰']]) {
    const p = await open(o.srv, 't', size, '#n', o.T); await p.waitForSelector('.subnav');
    for (const [hash, w, names, sel] of [['#n', '공지', '공지 · 가정통신문,걷을 것,알림만 보내기', 'main form'], ['#collect', '걷을것', '공지 · 가정통신문,걷을 것,알림만 보내기', '.colnew'], ['#push', '알림', '공지 · 가정통신문,걷을 것,알림만 보내기', 'main form'], ['#todos', '수첩', '일정,달력,메모,완료한 일', '.nbquick'], ['#todos/cal', '수첩달력', '일정,달력,메모,완료한 일', '.cal7'], ['#counsel', '상담', '상담 예약,상담 기록', 'main .card'], ['#counsel/rec', '상담기록', '상담 예약,상담 기록', 'main .recs, main .recform']]) {
      await go(p, hash); await p.waitForFunction((x) => location.hash === x && document.querySelector('.subnav a.on') && document.querySelector('.subnav a.on').getAttribute('href') === x, hash); await p.waitForSelector(sel); await p.waitForTimeout(250);
      const r = await p.evaluate(() => { const a = document.querySelector('.subnav').getBoundingClientRect(), c = document.querySelector('.subpane').getBoundingClientRect(), t = document.querySelector('.subnav a').getBoundingClientRect(); return { names: [...document.querySelectorAll('.subnav a')].map((x) => x.textContent.trim()).join(), left: a.right <= c.left + 1 && Math.abs(a.top - c.top) < 60, top: a.bottom <= c.top + 1, h: t.height, over: document.documentElement.scrollWidth > innerWidth + 1, n: document.querySelectorAll('.subnav').length, cards: [...document.querySelectorAll('.subpane .card')].every((x) => x.scrollWidth <= x.clientWidth + 1) }; });
      check(r.names === names && r.n === 1, n + ' ' + w + ' : 칸 이름 ' + r.names); check(size === PHONE ? r.top : r.left, n + ' ' + w + ' : ' + (size === PHONE ? '위에 한 줄' : '왼쪽에')); check(r.h >= 44 && !r.over, n + ' ' + w + ' : 누르는 높이 ' + r.h + ' · 옆으로 안 넘침'); check(r.cards, n + ' ' + w + ' : 카드 안도 안 넘침'); await shot(p, 'n-' + n + '-' + w);
    }
    // 교무수첩 : 칸을 바꿔도 빠른 추가에 치던 글이 그대로
    await go(p, '#todos'); await p.waitForSelector('.nbquick .qinput'); await p.fill('.nbquick .qinput', '치던 글'); await p.click('.subnav a:has-text("달력")'); await p.waitForSelector('.cal7'); check((await p.inputValue('.nbquick .qinput')) === '치던 글' && (await p.$$('.setcard .subnav')).length === 1, n + ' : 칸을 바꿔도 치던 글이 그대로'); await end(p, '옆 메뉴 ' + n);
  }
}

if (!ONLY || ONLY === '새학기비번') {
  // 교과 계정 비밀번호를 못 되돌리면 [다시 하기]
  const o = make(); seed(o); o.srv.run("var __keep = schoolResetAll_; schoolResetAll_ = function () { throw new Error('시트가 잠깐 막힘'); }");
  const p = await open(o.srv, 't', PC, '#settings/year', o.T); await p.waitForSelector('#year .dotile'); await p.click('#year .dotile:has-text("새 학기")'); await p.waitForSelector('#year h2:has-text("새 학기 시작")'); check(/교과 계정 \d+명의 비밀번호도 1234 로/.test(await text(p, '#year')), '교과 계정 수가 나옴');
  await p.click('.yrcheck:has-text("위 내용을 읽었습니다") input'); await p.click('#year button:has-text("새 학기 시작하기")'); await p.click('#year button:has-text("한 번 더")'); await p.waitForSelector('h2:has-text("새 학기를 시작했습니다")'); check(/교과 계정 비밀번호는 아직 그대로/.test(await text(p)), '못 되돌렸으면 알려 줌'); check(/1234 로 들어와/.test(await text(p)) && /학부모 링크 보내기/.test(await text(p)), '학생은 1234 · 학부모 링크는 새로 보내라고 안내'); await shot(p, 's1-새학기뒤-PC');
  o.srv.run('schoolResetAll_ = __keep'); await p.click('button:has-text("다시 하기")'); check(await until(async () => /교과 계정 \d+명도 1234 로/.test(await text(p))), '[다시 하기] → 되돌림'); await end(p, '새 학기 비밀번호');
  const q = await open(o.srv, 't', PC, '#settings/link', o.T); await q.waitForSelector('main .applink'); check(/학부모는 주소가 따로/.test(await text(q)) && /uriban\/p\//.test(await text(q)), '주소 화면 : 학생 주소와 학부모 주소가 따로'); await shot(q, 's2-주소-PC'); await go(q, '#settings/alert'); await q.waitForSelector('.switch'); check(!/이름 로그인/.test(await text(q)), '설정에 이름 로그인 없음'); await end(q, '주소 화면');
  const y = await open(o.srv, 't', PHONE, '#settings/year', o.T); await y.waitForSelector('#year .dotile'); await y.click('#year .dotile:has-text("새 학년")'); await y.waitForSelector('#year h2:has-text("새 학년 시작")'); check(/모두 지움/.test(await text(y, '#year')), '새 학년에도 지우는 것 안내'); await shot(y, 's3-새학년-폰', true); await end(y, '새 학년 폰');
  const v = await open(o.srv, 't', PC, '#view/20301/p', o.T); const fr = await (await v.waitForSelector('iframe.vframe')).contentFrame(); await fr.waitForSelector('.shome'); check(/uriban\/p\//.test(fr.url()) && /학부모/.test(await fr.innerText('#who')), '화면 보기 : 학부모는 학부모 앱으로'); await shot(v, 's4-학부모화면보기-PC'); await v.click('label:has-text("학생 화면")'); const f2 = await (await v.waitForSelector('iframe.vframe[src*="../s/"]')).contentFrame(); await f2.waitForSelector('.shome'); check(true, '화면 보기 : 학생은 학생 앱으로'); await end(v, '화면 보기');
}

if (!ONLY || ONLY === '대화출결') {
  const o = make(); const k = seed(o); const DAY = '2027-03-02';
  live(o, 't.del', { tab: 'attendance', id: live(o, 't.list', { tab: 'attendance' }).list.find((a) => a.sid === '20301').id });
  const att = () => live(o, 't.list', { tab: 'attendance' }).list.filter((a) => a.sid === '20301');
  const p = await open(o.srv, 's', PHONE, '#chat', k.s1); await p.waitForSelector('.ctools button:has-text("출결 알리기")'); await shot(p, 'd1-학생-대화-폰');
  // ① 그냥 말로 : 물어보고 [네] 를 눌러야 적힌다
  await p.fill('.chat .cin', '선생님 저 오늘 열이 나서 학교 못 갈 것 같아요'); await p.click('.chat .csend'); await p.waitForSelector('.attask'); check(/오늘.*결석/.test((await text(p, '.attask')).replace(/\n/g, ' ')), '결석 이야기를 보내면 물어봄 : ' + (await text(p, '.attask')).replace(/\n/g, ' ')); check(att().length === 0, '묻기만 하고 저절로 적지 않음'); await shot(p, 'd2-학생-물어보기-폰');
  await p.click('.attask button:has-text("네")'); await p.waitForSelector('.attcard'); check(att().length === 1 && att()[0].type === '결석' && att()[0].check === '확인 전', '[네] → 출결 표에 바로 적힘'); await until(async () => !(await p.$('.attask'))); await shot(p, 'd3-학생-적힘-폰');
  // ② 다른 말에는 안 물어본다
  o.srv.advance(3000); await p.fill('.chat .cin', '내일 준비물이 뭐예요?'); await p.click('.chat .csend'); await p.waitForSelector('.msg:has-text("준비물")'); await p.waitForTimeout(500); check(!(await p.$('.attask')), '다른 말에는 묻지 않음');
  // ③ 단추로
  await p.click('.ctools button:has-text("출결 알리기")'); await p.waitForSelector('.attpanel .bigseg'); await p.click('.attpanel label:has-text("내일")'); await p.click('.attpanel label:has-text("지각")'); await p.click('.attpanel label:has-text("집안 사정")'); await shot(p, 'd4-학생-알리기칸-폰'); await p.click('.attpanel button[type=submit]');
  check(await until(async () => (await p.$$('.attcard')).length === 2) && att().length === 2, '[출결 알리기] 단추로도 적힘');
  await p.click('.attcard >> nth=1 >> button:has-text("알림 취소")'); await p.click('.attcard >> nth=1 >> button:has-text("한 번 더")'); check(await until(() => att().length === 1), '학생이 취소하면 표에서도 빠짐'); await p.waitForTimeout(400); await shot(p, 'd5-학생-취소-폰');
  await go(p, '#att'); await p.waitForSelector('main .totals'); check(/선생님 확인 전/.test(await text(p)), '학생 출결 화면 : 선생님 확인 전'); await shot(p, 'd6-학생-출결-폰', true); await end(p, '학생 대화 출결');
  // 선생님 휴대폰 : 카드에서 전화 → 확인
  const t = await open(o.srv, 't', PHONE, '#chat/20301/s', o.T); await t.waitForSelector('.attcard a.call'); const href = await t.$$eval('.attcard a.call', (l) => l.map((x) => x.getAttribute('href') + ' ' + x.textContent)); check(href[0].startsWith('tel:01012345678 어머니께 전화') && href.length >= 2, '누르면 전화 앱으로 : ' + href[0]);
  await t.locator('.attcard').first().scrollIntoViewIfNeeded(); await shot(t, 'd7-선생님-카드-폰'); await t.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a.call')) e.preventDefault(); }, true)); await t.click('.attcard a.call >> nth=0'); await t.waitForTimeout(500); check(!!(await t.$('.attcard button:has-text("전화로 확인함"):not(.ghost)')), '전화한 뒤에는 [전화로 확인함]이 진해짐'); await shot(t, 'd8-선생님-전화뒤-폰');
  await t.click('.attcard button:has-text("전화로 확인함")'); check(await until(() => att()[0].check === '전화 확인'), '[전화로 확인함] → 표에 전화 확인'); check(await until(async () => !(await t.$('.attcard button:has-text("돌려보내기")'))), '확인하면 단추가 없어짐'); await shot(t, 'd9-선생님-확인뒤-폰');
  // 말로만 온 것 → [출결에 적기]
  o.srv.advance(3000); S(o.srv.call('chatSend', { text: '내일 병원 때문에 조퇴할게요' }, k.s2)); await go(t, '#chat/20302/s'); await t.waitForSelector('.linkatt'); await shot(t, 'd10-선생님-말로만-폰'); await t.click('.linkatt'); await t.waitForSelector('.mbox .attform, .modal .attform'); check((await t.inputValue('.attform input[type=date]')) === '2027-03-03', '날짜 · 구분이 채워진 채로 열림'); await end(t, '선생님 폰 대화');
  // 출결 화면
  S(o.srv.call('attReqSend', { date: DAY, type: '지각', why: '기타', text: '버스를 놓쳤어요' }, k.s2)); S(o.srv.call('attReqSend', { date: '2027-03-03', type: '결석', why: '집안 사정', text: '할머니 댁' }, k.p1));
  const c = await open(o.srv, 't', PC, '#att', o.T); await c.waitForSelector('.req'); check(/학부모가 알린 출결/.test(await text(c)) && !!(await c.$('.req .aacts')), '출결 화면에도 확인할 것이 모임'); await shot(c, 'd11-선생님-출결-PC', true);
  const cell = await c.$$eval('.cell[data-day="' + DAY + '"] .it', (l) => l.map((x) => x.textContent)); check(cell.filter((x) => /이두리/.test(x)).length === 1, '달력에 한 사람이 한 번만 : ' + cell.join(' / '));
  await c.click('.req:has-text("이두리") button:has-text("고치기")'); await c.waitForSelector('.mbox form, .modal form'); await c.click('.modal label:has-text("결과")'); await c.click('.modal button:has-text("고쳐서 확인")'); check(await until(() => live(o, 't.list', { tab: 'attendance' }).list.some((a) => a.sid === '20302' && a.type === '결과' && a.check === '확인')), '고쳐서 확인');
  await c.waitForSelector('.req:has-text("학부모")'); await c.click('.req:has-text("학부모") button:has-text("돌려보내기")'); await c.click('.req:has-text("학부모") button:has-text("표에서")'); check(await until(() => !live(o, 't.list', { tab: 'attendance' }).list.some((a) => a.sid === '20301' && a.date === '2027-03-03')), '돌려보내면 표에서도 빠짐'); await end(c, '선생님 출결 PC');
  const i = await open(o.srv, 't', IPAD, '#att', o.T); await i.waitForSelector('main .totals, main .calcard'); await shot(i, 'd12-선생님-출결-아이패드'); await end(i, '선생님 출결 아이패드');
}

if (!ONLY || ONLY === '전화') {
  const o = make(); const p = await open(o.srv, 't', PC, '#students', o.T); await p.waitForSelector('button:has-text("학부모 전화 넣기")'); await p.click('button:has-text("학부모 전화 넣기")'); await p.waitForSelector('.telt input[type=tel]');
  await p.locator('.telt tbody tr >> nth=0 >> input[type=tel] >> nth=0').evaluate((e) => { const d = new DataTransfer(); d.setData('text', '010-1111-1111\n01022222222\n\n010 4444 4444\n'); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await p.locator('.telt tbody tr >> nth=0 >> input >> nth=0').fill('어머니'); await shot(p, 'e1-전화-한꺼번에-PC'); await p.click('.modal button:has-text("저장")');
  check(await until(() => Object.keys(live(o, 't.tels').tels).length === 3), '엑셀에서 복사해 붙이면 아래로 채워짐'); const T0 = live(o, 't.tels').tels; check(T0['20301'][0].who === '어머니' && T0['20302'][0].tel === '010-2222-2222', '번호 모양을 맞춤');
  await go(p, '#one/20301'); await p.waitForSelector('a.call'); check(/어머니께 전화/.test(await text(p, 'main')), '한 명 모아 보기에도 전화 단추'); await shot(p, 'e2-모아보기-PC');
  check(!(await p.evaluate(() => JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)))).includes('1111-1111'), '번호가 기기에 저장되지 않음'); await end(p, '전화 PC');
  const q = await open(o.srv, 't', PHONE, '#students', o.T); await q.waitForSelector('button:has-text("학부모 전화 넣기")'); await q.click('button:has-text("학부모 전화 넣기")'); await q.waitForSelector('.telt input[type=tel]'); await shot(q, 'e3-전화-폰'); await end(q, '전화 폰');
}
await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
