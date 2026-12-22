// 화면 시험 : 1.8.0 (홈 안내 닫기 · 다가오는 일정 · 학생 관리 · 공지와 알림 한 메뉴 · 수업 학생 대화 · 학업 관리 기능 스위치 · 학생 · 학부모 홈의 바로 하기)
//   node test/ui-180.mjs <사진 폴더> [홈|관리|공지|대화|기능|학생|학부모|수업]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha, clientHash } from './fake-gas.mjs';
const { chromium } = createRequire('C:/Users/user/work/test/package.json')('playwright-core');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-180.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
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

if (!ONLY || ONLY === '홈') {
  const o = make(); const sid = o.srv.tab('학생');
  S(o.srv.call('t.save', { tab: 'events', row: { date: '2027-03-05', title: '학급 회의', target: '모두', time: '15:00' } }, o.T));
  S(o.srv.call('t.save', { tab: 'events', row: { date: '2027-03-20', end: '2027-03-22', title: '수련회', target: '모두' } }, o.T));
  S(o.srv.call('t.save', { tab: 'todos', row: { title: '시험 문제 내기', due: '2027-03-03' } }, o.T));
  S(o.srv.call('t.save', { tab: 'todos', row: { title: '늦은 일', due: '2027-03-01' } }, o.T));
  sid.data.splice(1);   // 명단이 빈 새 반
  o.srv.cache.clear();
  const p = await open(o.srv, 't', PC, '#home', o.T);
  await p.waitForSelector('#tipRoster'); await p.waitForSelector('#tipPush');
  const soon = await p.$$eval('.soon li', (l) => l.map((x) => x.querySelector('.dd').textContent + ' ' + x.querySelector('b').textContent));
  check(soon.join() === '지남 늦은 일,내일 시험 문제 내기,D-3 학급 회의,D-18 수련회', '다가오는 일정 : 가까운 것부터 (' + soon.join() + ')');
  check(!/오늘 일정/.test(await text(p)), '"오늘 일정" 대신 "다가오는 일정"');
  await shot(p, 'a1-선생님-홈-안내-PC');
  // 홈에서 바로 넣고 끝내면 : 새로 고치지 않아도 줄이 바뀐다
  const rows = () => p.$$eval('.soon li b', (l) => l.map((x) => x.textContent).join());
  await p.click('.soon li:has-text("시험 문제 내기") button'); await p.click('.modal button:has-text("완료")');
  check(await until(async () => (await rows()) === '늦은 일,학급 회의,수련회', 2500), '홈에서 할 일을 완료하면 바로 빠짐 (' + (await rows()) + ')');
  await p.click('.soon li:has-text("학급 회의") button'); await p.click('.modal button:has-text("완료")');
  check(await until(async () => (await rows()) === '늦은 일,수련회', 2500), '홈에서 일정을 완료하면 바로 빠짐 (' + (await rows()) + ')');
  await p.click('#toast .tact');
  check(await until(async () => (await rows()) === '늦은 일,학급 회의,수련회', 2500), '되돌리기를 누르면 바로 돌아옴 (' + (await rows()) + ')');
  await p.click('.soon li:has-text("수련회") button'); await p.click('.modal button:has-text("고치기")');
  await p.fill('.modal input[type=date]', '2027-03-15'); await p.click('.modal button[type=submit]');
  check(await until(async () => /D-13/.test(await p.innerText('.soon li:has-text("수련회")')), 2500), '일주일 뒤의 일정도 날짜를 고치면 바로 바뀜');
  await p.waitForTimeout(600);
  await p.click('#tipRoster button:has-text("다시 안 보기")'); await p.click('#tipPush button:has-text("받지 않기")');
  check(await until(() => val(o, '닫은 홈 안내') === '명단,알림'), '닫은 안내는 서버에 적힘 (' + val(o, '닫은 홈 안내') + ')');
  await p.reload(); await p.waitForSelector('.soon li'); await p.waitForTimeout(700);
  check(!(await p.$('#tipRoster')) && !(await p.$('#tipPush')), '새로 고쳐도 안내가 안 뜸');
  const p2 = await open(o.srv, 't', IPAD, '#home', o.T);
  await p2.waitForSelector('.soon li'); await p2.waitForTimeout(700);
  check(!(await p2.$('#tipRoster')) && !(await p2.$('#tipPush')), '다른 기기(아이패드)에서도 안 뜸');
  await shot(p2, 'a2-선생님-홈-아이패드'); await end(p2, '아이패드 홈');
  await p.goto('https://app.test/uriban/t/#settings/home'); await p.waitForSelector('.tipsw .switch');
  check((await p.$$eval('.tipsw .switch', (l) => l.map((x) => x.getAttribute('aria-checked')))).join() === 'false,false,true', '설정 → 홈 꾸미기 : 홈 안내 스위치');
  await p.locator('.tipsw').scrollIntoViewIfNeeded(); await shot(p, 'a3-설정-홈안내-PC');
  await p.click('.tipsw .switch[aria-label^="학생 명단"]'); await p.click('.tipsw .switch[aria-label^="이 기기"]');
  check(await until(() => val(o, '닫은 홈 안내') === ''), '설정에서 다시 켬');
  await p.goto('https://app.test/uriban/t/#home');
  check(await until(() => p.$('#tipRoster')) && !!(await p.$('#tipPush')), '다시 켜면 홈에 나옴');
  await p.click('#tipRoster a.btn'); await p.waitForSelector('#xls');
  check(await until(() => val(o, '닫은 홈 안내') === '명단'), '[학생 명단 넣기]를 눌러도 한 번이면 끝');
  await end(p, '선생님 홈');
  const f = await open(o.srv, 't', PHONE, '#home', o.T); await f.waitForSelector('.soon li'); await f.locator('.soon').scrollIntoViewIfNeeded(); await shot(f, 'a4-선생님-홈-폰'); await end(f, '폰 홈');
}

if (!ONLY || ONLY === '관리') {
  const o = make();
  const p = await open(o.srv, 't', PC, '#students', o.T);
  await p.waitForSelector('#cls tbody tr'); await p.waitForTimeout(500);
  check(!/과목 · 이름/.test(await text(p)), '"과목 · 이름" 단추가 없어짐');
  await p.locator('#cls').scrollIntoViewIfNeeded(); await shot(p, 'b1-명단-PC');
  await p.click('#cls tr:has-text("김하나") button:has-text("관리")'); await p.waitForSelector('.stm');
  const m = await text(p, '.modal');
  check(['수정', '전출', '자퇴', '삭제', '번호', '수강 과목'].every((w) => m.includes(w)), '[관리] 창 : 수정 · 전출 · 자퇴 · 삭제');
  await shot(p, 'b2-학생관리-PC');
  await p.fill('.stm input[aria-label="번호"]', '9'); await p.fill('.stm input[required]', '김한나'); await p.click('.stm .check:has-text("통합과학")'); await p.click('.stm button[type=submit]');
  await p.waitForFunction(() => !document.querySelector('.modal'));
  const st = S(o.srv.call('t.students', {}, o.T)).list.find((x) => x.sid === '20301'), ac = S(o.srv.call('t.accounts', {}, o.T)).list.find((x) => x.sid === '20301');
  check(st.no === 9 && st.name === '김한나' && ac.name === '김한나' && ac.subjects.join() === '물리학,통합과학', '번호 · 이름 · 과목을 한 번에 저장');
  check(await until(async () => /김한나/.test(await text(p, '#cls'))), '바로 바뀐 명단이 보임');
  await p.click('#cls tr:has-text("김한나") button:has-text("관리")'); await p.waitForSelector('.stm');
  const out = await p.$('.stm button:has-text("전출")'); await out.click();
  check(/전출로 바꿀까요/.test(await out.innerText()), '전출 : 한 번 더 물어봄'); await out.click();
  await p.waitForSelector('#left li:has-text("김한나")');
  check(!/김한나/.test(await text(p, '#cls')) && !/김한나/.test(await text(p, '#acc')), '전출하면 우리 반 명단 · 교과 계정에서 빠지고 아래에 따로');
  await p.locator('#left').scrollIntoViewIfNeeded(); await shot(p, 'b3-전출학생-PC');
  await p.click('#left button:has-text("되돌리기")'); await p.waitForFunction(() => !document.querySelector('#left'));
  check(await until(async () => /김한나/.test(await text(p, '#cls'))), '되돌리면 명단에 다시');
  // 수업만 듣는 학생 : 자퇴
  await p.click('#acc tr:has-text("최수업") button:has-text("관리")'); await p.waitForSelector('.stm');
  check(!(await p.$('.stm input[aria-label="번호"]')), '수업만 듣는 학생은 번호 칸이 없음');
  const j = await p.$('.stm button:has-text("자퇴")'); await j.click(); await j.click();
  await p.waitForSelector('#left li:has-text("최수업")');
  check(S(o.srv.call('t.accounts', {}, o.T)).list.find((x) => x.sid === '10101').left === '자퇴', '수업 학생 자퇴 : 계정 시트에');
  // 지우기
  await p.click('#cls tr:has-text("최네모") button:has-text("관리")'); await p.waitForSelector('.stm');
  const d = await p.$('.stm button:has-text("지우기")'); await d.click(); await d.click();
  await p.waitForFunction(() => !document.querySelector('.modal'));
  check(!S(o.srv.call('t.students', {}, o.T)).list.some((x) => x.sid === '20304'), '삭제 : 두 번 눌러 지움');
  await end(p, '학생 명단 PC');
  for (const [n, z] of [['아이패드', IPAD], ['폰', PHONE]]) {
    const q = await open(o.srv, 't', z, '#students', o.T); await q.waitForSelector('#cls tbody tr'); await q.waitForTimeout(400);
    if (z === PHONE) await q.click('#cls tr:has-text("이두리") button[aria-label$="자세히"]');
    await q.locator('#cls').evaluate((e) => e.scrollIntoView()); await shot(q, 'b4-명단-' + n);
    await q.click('#cls tr:has-text("이두리") button:has-text("관리")'); await q.waitForSelector('.stm'); await shot(q, 'b5-학생관리-' + n);
    await end(q, '학생 관리 ' + n);
  }
}

if (!ONLY || ONLY === '공지') {
  const o = make(); S(o.srv.call('t.settingsSave', { values: { '메뉴 칸': '알림 보내기, 공지 · 가정통신문, 대화, 학생 명단 · 계정' } }, o.T));
  const p = await open(o.srv, 't', PC, '#n', o.T); await p.waitForSelector('.ntabs a');
  const side = (await p.$$eval('#side a .lb', (l) => l.map((x) => x.textContent))).join();
  check(side.split('공지 · 알림').length === 2 && !/알림 보내기/.test(side) && side.indexOf('공지 · 알림') < side.indexOf('대화'), '옆 메뉴 : 공지 · 알림 하나로 (예전에 저장한 차례도 그대로) ' + side);
  check((await text(p, '.ntabs')).replace(/\s+/g, ' ').includes('공지 · 가정통신문') && /알림만 보내기/.test(await text(p, '.ntabs')), '안에서 두 칸으로 나뉨');
  check(/올리기 · 알림 보내기/.test(await text(p, '.ringbox + .btns')), '처음에는 [알림 보내기]');
  await p.fill('form input[type=text]', '조용한 공지'); await p.click('.ringbox label:has-text("알림 안 보내기")');
  check(/알림 없이/.test(await text(p, '.ringbox + .btns')) && /조용히/.test(await text(p, '.ringbox')), '[보내지 않기]를 고르면 단추 글도 바뀜');
  await shot(p, 'c1-공지쓰기-PC');
  await p.click('form button[type=submit]'); await p.waitForFunction(() => /#n\/./.test(location.hash)); await p.waitForSelector('text=누가 읽었나');
  const n = S(o.srv.call('t.notices', {}, o.T)).list[0];
  check(!n.important && !n.pushed, '알림을 보내지 않고 올라감'); check(/알림 안 보냄/.test(await text(p)) && /사람에게 알림 보내기/.test(await text(p)), '공지를 열면 "알림 안 보냄"과 나중에 보내는 단추');
  await p.goto('https://app.test/uriban/t/#push'); await p.waitForSelector('text=받는 사람');
  check(await p.$eval('#side a[data-k="#n"]', (a) => a.classList.contains('on')) && /알림만 보내기/.test(await text(p, '.ntabs a.on')), '알림만 보내기 칸 : 옆 메뉴는 공지 · 알림이 켜짐');
  await shot(p, 'c2-알림만보내기-PC');
  await end(p, '공지 PC');
  const f = await open(o.srv, 't', PHONE, '#n', o.T); await f.waitForSelector('.ringbox'); await shot(f, 'c3-공지쓰기-폰1'); await f.locator('.ringbox').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot(f, 'c4-공지쓰기-폰2'); await end(f, '공지 폰');
}

if (!ONLY || ONLY === '대화') {
  const o = make(); const k = kTok(o, '10101', 'k-pass-123');
  S(o.srv.call('chatSend', { text: '선생님 3단원 질문이 있어요' }, k));
  S(o.srv.call('chatSend', { text: '내일 병원 다녀올게요' }, S(studentLogin(o.srv, '20302')).token));
  const p = await open(o.srv, 't', PC, '#chat', o.T); await p.waitForSelector('.rooms .room');
  check(/최수업/.test(await text(p, '.rooms')) && /수업/.test(await text(p, '.rooms li:has-text("최수업") .tag')), '대화 목록에 수업 학생 (표시와 함께)');
  await p.click('.roomcard .calmode button:has-text("수업 학생")');
  check((await p.$$('.rooms .room')).length === 1, '수업 학생만 보기');
  await p.click('.rooms .room:has-text("최수업")'); await p.waitForSelector('.chatcard .msg');
  await p.fill('.chatcard .cin', '점심시간에 교무실로 오세요'); await p.press('.chatcard .cin', 'Enter'); await p.waitForSelector('.msg.me');
  check(await until(() => S(o.srv.call('chat', {}, k)).list.length === 2), '선생님 답이 수업 학생에게'); await shot(p, 'd1-대화-수업학생-PC');
  await p.click('.newchat'); await p.waitForSelector('.pickwho li'); await p.click('.modal label:has-text("수업 학생")');
  check(await until(async () => /정처음/.test(await text(p, '.pickwho'))) && !/김하나/.test(await text(p, '.pickwho')), '새 대화 : 수업만 듣는 학생 고르기'); await shot(p, 'd2-새대화-PC');
  await p.fill('.modal input[type=search]', '최수'); check((await p.$$('.pickwho li')).length === 1, '새 대화 : 이름으로 찾기');
  await p.click('.pickwho li a'); await p.waitForFunction(() => !document.querySelector('.modal')); check(/10101\/s/.test(p.url()), '고르면 그 대화가 열림');
  await end(p, '대화 PC');
  const f = await open(o.srv, 't', PHONE, '#chat', o.T); await f.waitForSelector('.rooms .room'); await shot(f, 'd3-대화-폰'); await end(f, '대화 폰');
}

if (!ONLY || ONLY === '기능') {
  const o = make(); const p = await open(o.srv, 't', PC, '#settings/feat', o.T); await p.waitForSelector('#acadfeat .switch');
  await p.locator('#acadfeat').scrollIntoViewIfNeeded(); await p.click('#acadfeat .switch[aria-label="수업 자료실"]');
  check(await until(() => S(o.srv.call('t.acadFeats', {}, o.T)).off.join() === 'materials'), '학업 관리의 수업 자료실 끄기');
  check(await until(() => p.$eval('#acadfeat .switch[aria-label="수업 자료실"]', (x) => x.getAttribute('aria-checked') === 'false' && !!x.querySelector('.knob'))), '스위치가 꺼진 모양으로');
  await shot(p, 'e1-기능끄기-PC');
  await p.click('#acadfeat .switch[aria-label="수업 자료실"]'); check(await until(() => S(o.srv.call('t.acadFeats', {}, o.T)).off.length === 0), '다시 켜기');
  await end(p, '기능 PC');
}

if (!ONLY || ONLY === '학생') {
  const o = make(); const tok = S(studentLogin(o.srv, '20302')).token;
  S(o.srv.call('password', { h: clientHash('20302', 'new-pass-77') }, tok)); const t2 = S(studentLogin(o.srv, '20302', 'new-pass-77')).token;
  S(o.srv.call('t.save', { tab: 'events', row: { date: '2027-03-05', title: '학급 회의', target: '모두', time: '15:00' } }, o.T));
  S(o.srv.call('t.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 3, place: '교무실' }, o.T));
  const p = await open(o.srv, 's', PHONE, '#home', t2); await p.waitForSelector('.dotile');
  check(/D-3/.test(await text(p, '.soon')) && /학급 회의/.test(await text(p, '.soon')), '학생 홈 : 다가오는 일정');
  check(/비어 있는 시간 3개/.test(await text(p, '#docard')), '바로 하기 : 상담 빈 시간 수');
  check(!!(await p.$('.primary:has-text("알림을 켜 주세요")')), '알림 안내'); await shot(p, 'f1-학생-홈-폰');
  await p.click('.nomore'); await until(async () => !(await p.$('.primary:has-text("알림을 켜 주세요")'))); await p.reload(); await p.waitForSelector('.dotile'); await p.waitForTimeout(500);
  check(!(await p.$('.primary:has-text("알림을 켜 주세요")')), '[다음부터 안 보기] : 다시 열어도 안 뜸');
  await p.click('.dotile:has-text("출결 신청")'); await p.waitForSelector('.dopanel .bigseg');
  await p.click('.dopanel label:has-text("지각")'); await p.click('.dopanel label:has-text("아파서")'); await p.fill('.dopanel input[maxlength="300"]', '병원에 들렀다 가요');
  await p.locator('#docard').evaluate((e) => e.scrollIntoView()); await shot(p, 'f2-학생-출결신청-폰');
  await p.click('.dopanel button[type=submit]');
  check(await until(async () => /신청한 것/.test(await text(p, '.dopanel')) && /확인 기다리는 신청 1건/.test(await text(p, '.dotile'))), '홈에서 바로 신청 → 아래에 신청한 것, 단추에 1건');
  check(S(o.srv.call('t.attReqs', {}, o.T)).list[0].text === '병원에 들렀다 가요', '서버에도');
  await p.click('.dotile:has-text("상담 예약")'); await p.waitForSelector('.dopanel .slots .btn');
  await p.click('.dopanel .slots .btn >> nth=0'); await p.waitForSelector('.dopanel form'); await shot(p, 'f3-학생-상담예약-폰');
  await p.click('.dopanel form button[type=submit]');
  check(await until(async () => /내 상담 .*16:30/.test(await text(p, '.dotile:has-text("상담 예약")'))), '상담 예약 → 단추에 내 상담 시간'); await shot(p, 'f4-학생-예약뒤-폰');
  await end(p, '학생 폰');
  const q = await open(o.srv, 's', IPAD, '#home', t2); await q.waitForSelector('.dotile'); await shot(q, 'f5-학생-홈-아이패드'); await end(q, '학생 아이패드');
}

if (!ONLY || ONLY === '학부모') {
  const o = make(); const par = S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token;
  S(o.srv.call('t.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 2 }, o.T));
  const p = await open(o.srv, 's', PHONE, '#home', par); await p.waitForSelector('.dotile'); await shot(p, 'g1-학부모-홈-폰');
  await p.click('.dotile:has-text("출결 신청")'); await p.waitForSelector('.dopanel .bigseg'); await p.click('.dopanel label:has-text("결석")'); await p.click('.dopanel label:has-text("집안 사정")'); await p.click('.dopanel button[type=submit]');
  check(await until(() => S(o.srv.call('t.attReqs', {}, o.T)).list.some((a) => a.by === '학부모' && a.type === '결석')), '학부모도 홈에서 출결 신청');
  await p.click('.dotile:has-text("상담 예약")'); await p.click('.dopanel .slots .btn >> nth=1'); await p.click('.dopanel form button[type=submit]');
  check(await until(() => S(o.srv.call('t.counsel', {}, o.T)).list.some((c) => c.by === '학부모')), '학부모도 상담 예약');
  await p.goto('https://app.test/uriban/s/#more'); check(await until(async () => /출결 신청 · 우리 아이 출결/.test(await text(p)) && /상담 예약/.test(await text(p))), '설정에도 출결 신청 · 상담 예약');
  await end(p, '학부모 폰');
  const t = await open(o.srv, 't', PC, '#att', o.T); await t.waitForSelector('.req'); check(/김하나 학부모/.test(await text(t, '.req')), '선생님 출결 : 학부모가 신청한 것으로 보임');
  await t.goto('https://app.test/uriban/t/#counsel'); await t.waitForSelector('.slot.booked'); check(/김하나 학부모/.test(await text(t, '.slot.booked')), '선생님 상담 : 학부모 예약'); await end(t, '선생님 상담');
  const q = await open(o.srv, 's', PHONE, '#home', S(o.srv.call('pname', { sid: '20302', name: '이두리' })).token); await q.waitForSelector('text=새 소식'); await q.waitForTimeout(400);
  check(!(await q.$('.dotile')), '이름으로 들어온 학부모에게는 신청 단추가 없음'); await end(q, '이름 학부모');
}

if (!ONLY || ONLY === '수업') {
  const o = make(); const p = await open(o.srv, 's', PHONE, '#home', kTok(o, '10101', 'k-pass-123')); await p.waitForSelector('#nav a');
  check(/대화/.test(await text(p, '#nav')), '수업 학생 아래 메뉴에 대화'); await shot(p, 'h1-수업학생-홈-폰');
  await p.click('#nav a[data-k="#chat"]'); await p.waitForSelector('.chat .cin'); await p.fill('.chat .cin', '질문 있어요'); await p.click('.chat .csend');
  check(await until(() => S(o.srv.call('t.rooms', {}, o.T)).rooms.some((r) => r.k)), '수업 학생이 보낸 말이 선생님께'); await shot(p, 'h2-수업학생-대화-폰');
  await p.goto('https://app.test/uriban/s/#alerts'); check(await until(async () => /이 기기의 알림/.test(await text(p))), '수업 학생 알림 화면'); await end(p, '수업 학생');
  const q = await open(o.srv, 's', PHONE, '#chat', kTok(o, '10102', '1234')); await q.waitForSelector('.primary');
  check(/비밀번호를 먼저 바꿔/.test(await text(q)) && !(await q.$('.cin')), '처음 비밀번호(1234)면 대화 전에 비밀번호부터'); await end(q, '처음 비밀번호 학생');
}
await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
