// 화면 시험 : 진짜 크롬으로 학생 · 학부모 · 선생님 화면을 눌러 보고 크기별로 찍는다.
//  서버는 가짜 Apps Script(fake-gas.mjs) 위의 진짜 서버 코드. 화면 파일은 https://app.test/uriban/ 로 가로채 이 폴더에서 준다.
//  쓰는 법 : node test/ui.mjs [찍은 그림 폴더]   (playwright-core 는 C:\Users\user\work\test 에 있음)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { readyClass, makeServer, totp, parentCode, withSchool } from './fake-gas.mjs';

const require = createRequire('C:/Users/user/work/test/package.json');
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const ROOT = new URL('..', import.meta.url);
const OUT = process.argv[2] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const EXEC = 'https://exec.test/exec';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const neis = (url) => {
  if (/schoolInfo/.test(url)) return { schoolInfo: [{ head: [{ list_total_count: 1 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [{ SCHUL_NM: '평택여자고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
  if (/SchoolSchedule/.test(url)) return { SchoolSchedule: [{ head: [{ list_total_count: 3 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [
    { AA_YMD: '20270302', EVENT_NM: '개학식' }, { AA_YMD: '20270303', EVENT_NM: '진단평가' }, { AA_YMD: '20270301', EVENT_NM: '삼일절', SBTR_DD_SC_NM: '공휴일' }] }] };
  if (/mealServiceDietInfo/.test(url)) return { mealServiceDietInfo: [{ head: [{ list_total_count: 2 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [
    { MLSV_YMD: '20270302', MMEAL_SC_NM: '중식', DDISH_NM: '현미밥<br/>쇠고기미역국 (5.6.16.)<br/>닭갈비 (5.6.13.15.)<br/>배추김치 (9.)<br/>요구르트' },
    { MLSV_YMD: '20270303', MMEAL_SC_NM: '중식', DDISH_NM: '카레라이스<br/>유부장국<br/>깍두기' }] }] };
  return { RESULT: { CODE: 'INFO-200' } };
};

const roster = Array.from({ length: 24 }, (_, i) => `${i + 1}\t${['김하나', '이두리', '박세나', '최네모', '정다섯', '강여섯', '조일곱', '윤여덟', '장아홉', '임열', '한별', '오솔', '서윤', '신비', '권하늘', '황보람', '안나래', '송이', '전소리', '홍가을', '유겨울', '고은', '문채', '양지'][i]}\t${20301 + i}`).join('\n');
const { srv, T } = readyClass({ neis, roster });

// 미리 넣어 둔 자료
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
S(srv.call('t.settingsSave', { values: { '앱 이름': '2학년 3반' } }, T));
const n1 = S(srv.call('t.noticeSave', { notice: { kind: '가정통신문', title: '현장체험학습 참가 동의서', target: '전체', ack: '동의', body: '3월 20일(금) 에버랜드로 현장체험학습을 갑니다.\n참가 여부를 3월 10일까지 알려 주세요.\n자세한 안내 : https://www.pyeongtaek.hs.kr' } }, T)).notice;
S(srv.call('t.noticeSave', { notice: { title: '내일 진단평가 · 체육복 챙기기', target: '학생', ack: '확인', body: '1교시 국어부터 시작합니다.' } }, T));
S(srv.call('t.noticeSave', { notice: { title: '학부모 상담 주간 안내', target: '학부모', body: '3월 16일 ~ 20일' } }, T));
S(srv.call('t.save', { tab: 'events', row: { date: '2027-03-05', title: '학급 회의 (반장 선거)', body: '반장 · 부반장 후보는 3일까지 알려 주세요.\n선거 안내 : https://www.pyeongtaek.hs.kr/vote' } }, T));
S(srv.call('t.save', { tab: 'events', row: { date: '2027-03-04', title: '상담 준비', target: '선생님' } }, T));
S(srv.call('t.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '지각', reason: '질병', period: '1', doc: '제출', memo: '병원 진료 확인서' } }, T));
S(srv.call('t.save', { tab: 'todos', row: { title: '학생 기초 조사서 걷기', due: '2027-03-02', important: true, tag: '담임' } }, T));
S(srv.call('t.save', { tab: 'todos', row: { title: '생기부 진로 희망 입력', due: '2027-03-12', tag: '생기부' } }, T));
const kim = S(srv.call('login', { sid: '20301', first: '1234' })).token;
S(srv.call('chatSend', { text: '선생님, 두리가 열이 나서 오늘 병원에 들렀다 가겠습니다. 진료 확인서 내겠습니다.' }, S(srv.call('parent', { code: parentCode(srv, '20302') })).token));
S(srv.call('t.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 4, place: '2-3 교실' }, T));
const park = S(srv.call('login', { sid: '20303', first: '1234' })).token;
S(srv.call('counselBook', { id: S(srv.call('counsel', {}, park)).list[0].id, topic: '진로 (간호학과) 상담' }, park));
S(srv.call('attReqSend', { date: '2027-03-02', type: '결석', why: '아파서', text: '감기 몸살로 병원에 갑니다' }, park));

const fail = [];
const check = (cond, what) => { console.log((cond ? '✓ ' : '✗ ') + what); if (!cond) fail.push(what); };

async function dump(page, e) { console.log('--- 화면 ---\n' + (await page.innerText('body').catch(() => '?')).slice(0, 1500) + '\n--- 오류 --- ' + page.errors.join(' | ')); throw e; }
const browser = await chromium.launch();
async function open(kind, size, opt = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: !!opt.mobile, hasTouch: !!opt.mobile, userAgent: opt.ua, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date); const off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (route) => {
    const u = new URL(route.request().url());
    let p = decodeURIComponent(u.pathname.replace(/^\/uriban\//, ''));
    if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return route.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'none' });
    route.fulfill({ contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route(EXEC + '**', (route) => {
    if (srv.down) return route.abort();   // 인터넷이 끊긴 것처럼
    srv.hits = (srv.hits || 0) + 1;
    const req = JSON.parse(route.request().postData() || '{}');
    const { action, token, ...body } = req;
    (srv.acts = srv.acts || []).push(action === 'many' ? 'many:' + (body.calls || []).map((c) => c[0]).join('+') : action);
    const out = srv.call(action, body, token);
    if (action === 't.otpBegin' && out.ok) srv.lastOtp = out.secret;
    if (!out.ok && process.env.UI_DEBUG) console.log('[서버]', action, out.error, (srv.errors || []).slice(-1).join(''));
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(out), headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await ctx.route('https://cdn.jsdelivr.net/**', (r) => r.abort());
  // 교과 앱(가짜) : 교사 화면(script.google.com) · 학생 화면(GitHub Pages). 받은 주소를 그대로 보여 준다
  await ctx.route('https://script.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>교과 앱</title><h1>가짜 교과 앱</h1><p id=u></p><input id=keep><script>u.textContent=location.href</script>' }));
  await ctx.route('https://ark001-lgtm.github.io/student/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>학생 화면</title><h1>가짜 학생 화면</h1><p id=u></p><script>u.textContent=location.href</script>' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ServiceWorker|service worker|net::ERR|error occurred when fetching the script/i.test(m.text())) errors.push(m.text()); });
  page.errors = errors;
  if (opt.token) await page.addInitScript(([k, t, tt]) => (tt ? sessionStorage : localStorage).setItem(k, t), ['uriban:' + kind + ':token', opt.token, kind === 't']);
  return page;
}
process.on('unhandledRejection', () => {});
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: false });
const settle = (page) => page.waitForFunction(() => !document.querySelector('main .empty') || !/불러오는 중/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});

const PHONE = { width: 390, height: 844 }, IPAD = { width: 1180, height: 820 }, PC = { width: 1920, height: 1080 }, LAPTOP = { width: 1440, height: 900 };
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// ① 학생 : 로그인 (학번 + 1234) → 비밀번호 바꾸기 → 홈
{
  const page = await open('s', PHONE, { mobile: true, ua: IPHONE_UA });
  await page.goto('https://app.test/uriban/');
  await page.waitForSelector('form input[inputmode=numeric]');
  await shot(page, '1-학생-로그인-폰');
  await page.fill('form input[inputmode=numeric]', '20305');
  await page.fill('form input[type=password]', '1234');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => /비밀번호 바꾸기/.test(document.body.innerText), null, { timeout: 15000 });
  check(page.url().endsWith('#pw'), '학생 처음 로그인 → 비밀번호 바꾸기 화면');
  const pws = await page.$$('form input[type=password]');
  await pws[0].fill('haneul-2027!');
  await pws[1].fill('haneul-2027!');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(page, e));
  check(true, '비밀번호를 바꾸고 홈으로');
  check(S(srv.call('t.students', {}, T)).list.find((s) => s.sid === '20305').pw === '바꿈', '서버에도 "바꿈"');
  await settle(page);
  await shot(page, '2-학생-홈-폰');
  await page.reload(); await settle(page);
  await page.waitForSelector('text=새 소식');
  check(await page.$('form input[inputmode=numeric]') === null, '로그인 유지 : 새로 고침해도 그대로');
  await page.evaluate(() => localStorage.removeItem('uriban:s:token'));
  await page.reload();
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText) || document.querySelector('form input[inputmode=numeric]'), null, { timeout: 15000 });
  check(await page.$('form input[inputmode=numeric]') === null, '로그인 유지 : 저장 한 곳이 지워져도 되살림');
  await page.click('text=현장체험학습 참가 동의서');
  await page.waitForSelector('text=동의합니다');
  await page.click('text=동의합니다');
  await page.waitForFunction(() => /보낸 답 : 동의/.test(document.body.innerText), null, { timeout: 8000 });
  check(true, '가정통신문에 동의 답');
  await shot(page, '3-학생-가정통신문-폰');
  await page.goto('https://app.test/uriban/s/#cal/meal'); await settle(page);
  await page.waitForSelector('text=이번 주 급식');
  await shot(page, '4-학생-일정급식-폰');
  check(!/자리|게시판/.test(await page.innerText('#nav')), '학생 메뉴에 자리 · 게시판 없음');
  await page.goto('https://app.test/uriban/s/#att'); await settle(page);
  await page.waitForSelector('text=선생님께 알리기');
  await page.click('.bigseg label:has-text("지각")');
  await page.click('.bigseg label:has-text("아파서")');
  await page.fill('input[inputmode=numeric]', '1');
  await shot(page, '5-학생-출결신청-폰');
  await page.click('button:has-text("선생님께 알리기")');
  await page.waitForFunction(() => /선생님 확인 전/.test(document.body.innerText) && !/보내는 중/.test(document.body.innerText), null, { timeout: 8000 });
  await page.waitForTimeout(500);
  check(S(srv.call('t.attReqs', {}, T)).list.some((a) => a.sid === '20305' && a.type === '지각' && a.state === '신청'), '출결 신청 : 큰 단추로 고르고 보내면 선생님께');
  await page.goto('https://app.test/uriban/s/#chat'); await settle(page);
  await page.waitForSelector('.chat .cin');
  await page.fill('.chat .cin', '선생님 내일 체육복 입고 와도 되나요?');
  await page.click('.chat .csend');
  await page.waitForSelector('.msg.me:has-text("체육복")');
  await page.waitForFunction(() => !/보내는 중/.test(document.querySelector('.msgs').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.rooms', {}, T)).rooms.some((r) => r.sid === '20305' && r.who === 's' && /체육복/.test(r.last.text)), '대화 : 학생이 보낸 말이 선생님께 (1:1)');
  await shot(page, '6-학생-대화-폰');
  // 기다림 없이 : 한 번 본 화면 · 미리 받아 둔 화면은 서버가 안 되어도 바로 보인다
  await page.goto('https://app.test/uriban/s/#home'); await settle(page);
  await page.waitForTimeout(1500);   // 뒤에서 미리 받기
  const keys = await page.evaluate(() => [...new Set([...Object.keys(localStorage), ...Object.keys(sessionStorage)])].filter((k) => k.indexOf('uriban:s:s:') === 0).map((k) => k.slice(11)));
  check(['me', 'home', 'notices', 'attendance', 'chat'].every((k) => keys.includes(k)), '미리 받기 : 다른 화면 내용도 이 창에 (' + keys.length + '개)');
  srv.down = true;
  await page.reload();
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 5000 }).catch((e) => dump(page, e));
  check(true, '서버가 안 되어도 앱을 열면 지난 내용이 바로 보임');
  await page.click('#nav a[data-k="#cal"]');
  await page.waitForSelector('text=학급 회의', { timeout: 3000 }).catch((e) => dump(page, e));
  check(true, '서버가 안 되어도 미리 받아 둔 캘린더 화면이 바로 보임');
  await page.goto('https://app.test/uriban/s/#n');
  await page.waitForSelector('text=현장체험학습 참가 동의서', { timeout: 3000 });
  await page.click('text=현장체험학습 참가 동의서');
  await page.waitForSelector('text=에버랜드', { timeout: 3000 }).catch((e) => dump(page, e));
  check(true, '공지 내용도 목록에 받아 둔 것으로 바로 보임');
  srv.down = false;
  page.errors.splice(0);   // 일부러 끊었던 동안의 오류는 빼고 센다
  check(page.errors.length === 0, '학생 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}

// ② 학부모 : 링크 (#p=코드) → 홈 · 연락 보내기
{
  const page = await open('p', PHONE, { mobile: true });
  await page.goto(S(srv.call('t.students', {}, T)).list.find((x) => x.sid === '20301').parentLink.replace('https://ark001-lgtm.github.io', 'https://app.test'));
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 });
  check(/1번 김하나|김하나 학부모/.test(await page.innerText('#who')), '학부모 링크로 바로 들어옴');
  check(!/게시판/.test(await page.innerText('#nav')), '학부모에게는 게시판 메뉴 없음');
  await settle(page);
  await shot(page, '7-학부모-홈-폰');
  check(/대화/.test(await page.innerText('#nav')) && !/자리/.test(await page.innerText('#nav')), '학부모 메뉴 : 홈 · 가정통신문 · 캘린더 · 대화 · 설정');
  await page.goto('https://app.test/uriban/p/#contacts'); await settle(page);
  await page.waitForSelector('.chat .cin');
  await page.fill('.chat .cin', '내일 가족 행사로 조퇴하겠습니다.');
  await page.click('.chat .csend');
  await page.waitForSelector('.msg.me:has-text("가족 행사")');
  await page.waitForFunction(() => !/보내는 중/.test(document.querySelector('.msgs').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.rooms', {}, T)).rooms.some((r) => r.sid === '20301' && r.who === 'p' && /가족 행사/.test(r.last.text)), '학부모 대화가 선생님께 (예전 [연락] 주소도 대화로)');
  await shot(page, '8-학부모-대화-폰');
  await page.goto('https://app.test/uriban/p/');
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(page, e));
  check(true, '학부모 : 링크 없이 다시 열어도 들어가 있음');
  await page.evaluate(async () => { localStorage.removeItem('uriban:p:token'); const c = await caches.open('uriban-p-log'); await c.delete('token'); });
  await page.reload();
  await page.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(page, e));
  check(true, '학부모 : 로그인이 모두 지워져도 저장된 코드로 다시 들어옴');
  await page.goto('https://app.test/uriban/p/#more'); await settle(page);
  await page.click('button:has-text("로그아웃")');
  await page.click('button:has-text("한 번 더 누르면 로그아웃")');
  await page.waitForSelector('text=학부모 링크');
  await page.reload();
  await page.waitForSelector('text=학부모 링크');
  check(await page.$('#nav:not([hidden])') === null, '학부모 : 로그아웃하면 저절로 다시 들어오지 않음');
  check(page.errors.length === 0, '학부모 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}

// ②-2 학부모와 학생은 주소가 다르다 : 학생 주소로는 학부모가 될 수 없고, 학부모 주소는 링크나 코드로만
{
  const code = parentCode(srv, '20304');
  const page = await open('s', PHONE, { mobile: true });
  for (const u of ['', 's/', 's/#p=' + code]) {
    await page.goto('about:blank'); await page.goto('https://app.test/uriban/' + u);
    await page.waitForSelector('.login form input[type=password]'); await page.waitForTimeout(300);
    check(!/학부모/.test(await page.innerText('body')) && (await page.$$('.login form')).length === 1, '학생 주소(/' + u.replace(code, '코드') + ') : 학번 · 비밀번호만, 학부모 이야기 없음');
  }
  check(page.errors.length === 0, '학생 로그인 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
  const q = await open('p', PHONE, { mobile: true });
  await q.goto('https://app.test/uriban/p/'); await q.waitForSelector('.login form');
  check(/학부모/.test(await q.innerText('.login')) && !(await q.$('input[type=password], input[inputmode=numeric]')), '학부모 주소만으로는 : 링크나 코드를 달라고 함 (학번 · 이름 · 비밀번호 칸 없음)');
  await shot(q, '7b-학부모-로그인-폰');
  await q.fill('.login input', '20304'); await q.click('.login button[type=submit]'); await q.waitForFunction(() => document.querySelector('.err').textContent);
  check(!(await q.$('#nav:not([hidden])')), '학번을 넣어도 못 들어감 : ' + (await q.innerText('.err')));
  await q.fill('.login input', code.toLowerCase()); await q.click('.login button[type=submit]'); await q.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(q, e));
  check(/최네모 학부모/.test(await q.innerText('#who')), '코드를 넣으면 그 학생의 학부모로');
  // 선생님이 새 링크를 만들면 예전 것은 끊기고, 열어 둔 채 새 링크를 넣어도 들어간다
  S(srv.call('t.newParent', { sid: '20304' }, T)); await q.reload(); await q.waitForSelector('.login form', { timeout: 15000 }); check(true, '새 링크를 만들면 예전 기기는 풀림');
  await q.goto('https://app.test/uriban/p/#p=' + parentCode(srv, '20304')); await q.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(q, e)); check(!/p=/.test(q.url()), '열어 둔 채 새 링크 → 들어가고 주소에 코드가 남지 않음');
  // 예전 링크 : 멈추지 않고 알려 준다. 들어와 있던 기기는 그대로
  await q.goto('about:blank'); await q.goto('https://app.test/uriban/p/#p=' + code); await q.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(q, e)); check(/맞지 않습니다/.test(await q.innerText('#toast')), '들어와 있는 기기에서 예전 링크를 누르면 : 알려 주고 쓰던 대로');
  const z = await open('p', PHONE, { mobile: true }); await z.goto('https://app.test/uriban/p/#p=' + code); await z.waitForSelector('.login form', { timeout: 15000 }).catch((e) => dump(z, e)); check(/맞지 않습니다. 선생님께 새 링크/.test(await z.innerText('.err')) && !/p=/.test(z.url()), '새 기기에서 예전 링크 : 로그인 화면과 까닭');
  await z.evaluate((c) => localStorage.setItem('uriban:p:pcode', c), code); await z.reload(); await z.waitForSelector('.login form', { timeout: 15000 }).catch((e) => dump(z, e)); check(/맞지 않습니다/.test(await z.innerText('.err')) && !(await z.evaluate(() => localStorage.getItem('uriban:p:pcode'))), '저장해 둔 예전 코드도 : 알려 주고 버림');
  srv.down = true; await z.goto('about:blank'); await z.goto('https://app.test/uriban/p/#p=' + parentCode(srv, '20304')); await z.waitForSelector('button:has-text("다시 해 보기")', { timeout: 15000 }).catch((e) => dump(z, e)); srv.down = false; await z.click('button:has-text("다시 해 보기")'); await z.waitForFunction(() => /새 소식/.test(document.body.innerText), null, { timeout: 15000 }).catch((e) => dump(z, e)); check(true, '서버에 닿지 못했으면 [다시 해 보기]로 같은 링크를 다시');
  z.errors.splice(0); await z.context().close();
  check(q.errors.length === 0, '학부모 로그인 화면 오류 없음 ' + q.errors.join(' | '));
  await q.context().close();
}

// ③ 학생 : 아이패드 가로
{
  const page = await open('s', IPAD, { token: kim });
  await page.goto('https://app.test/uriban/s/'); await settle(page);
  await page.waitForSelector('text=새 소식');
  await shot(page, '9-학생-홈-아이패드');
  await page.context().close();
}

// ④ 선생님 : PC (1920 · 1440)
{
  const page = await open('t', PC, { token: T });
  await page.goto('https://app.test/uriban/t/'); await settle(page);
  await page.waitForSelector('text=오늘의 업무');
  await shot(page, '10-선생님-홈-PC');
  await page.goto('https://app.test/uriban/t/#n'); await settle(page);
  await page.waitForSelector('text=새 공지');
  await shot(page, '11-선생님-공지쓰기-PC');
  await page.goto('https://app.test/uriban/t/#n/' + n1.id); await settle(page);
  await page.waitForSelector('text=누가 답했나');
  check(/동의/.test(await page.innerText('table')), '공지 답 현황에 학생 동의가 보임');
  await shot(page, '12-선생님-공지현황-PC');
  await page.goto('https://app.test/uriban/t/#push'); await settle(page);
  await page.click('text=골라서');
  await page.click('.peoplep .qpill:has-text("3번 박세나")');
  await page.click('label:has-text("학생 + 학부모")');
  await page.fill('textarea', '박세나 학생 · 학부모님 내일 상담 시간 확인해 주세요');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => /보냄 0대/.test(document.body.innerText), null, { timeout: 8000 });
  check(/3번 박세나 학부모/.test(await page.innerText('main')), '골라서 보내기 : 기기 없는 사람 알려 줌');
  await shot(page, '13-선생님-알림보내기-PC');
  check(!/자리|게시판/.test(await page.innerText('#side')), '옆 메뉴에 자리 · 게시판 없음');
  await page.goto('https://app.test/uriban/t/#chat'); await settle(page);
  await page.waitForSelector('.rooms .room');
  check(/이두리 학부모/.test(await page.innerText('.rooms')), '대화 목록 : 학부모 방');
  await page.click('.rooms .room:has-text("이두리 학부모")');
  await page.waitForSelector('.chatcard .msg:has-text("진료 확인서")');
  await page.fill('.chatcard .cin', '네 알겠습니다. 몸조리 잘 하라고 전해 주세요. 확인서는 https://www.pyeongtaek.hs.kr 에서 양식을 받으시면 됩니다.');
  await page.press('.chatcard .cin', 'Enter');
  await page.waitForSelector('.msg.me .bub a[href^="https://"]');
  await page.waitForFunction(() => !/보내는 중/.test(document.querySelector('.msgs').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.chat', { sid: '20302', who: 'p' }, T)).list.some((m) => m.t && /몸조리/.test(m.text)), '대화 : 선생님 답이 그 학부모 방에만 (주소는 누를 수 있게)');
  await shot(page, '14-선생님-대화-PC');
  await page.goto('https://app.test/uriban/t/#counsel'); await settle(page);
  await page.waitForSelector('.slot.booked');
  check(/3번 박세나/.test(await page.innerText('.slot.booked')), '상담 : 학생이 고른 시간에 이름 · 주제');
  await page.click('button:has-text("상담 시간 열기")');
  await page.waitForFunction(() => /칸을 열었습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.counsel', {}, T)).list.length === 7, '상담 시간 열기 : 3칸 더 (모두 7칸)');
  await page.waitForTimeout(400);
  await shot(page, '26-선생님-상담-PC');
  // 교무수첩 [일정] : 한 줄로 넣기 (일정 · 메모 둘만, 할 일 구분 없음) → 바로 보이고 서버에도
  await page.goto('https://app.test/uriban/t/#todos'); await settle(page);
  await page.waitForSelector('text=학생 기초 조사서 걷기');
  check(!(await page.$('.qpill:has-text("할 일")')) && /일정/.test(await page.innerText('.subnav a.on')), '일정 · 할 일 구분 없음 (빠른 추가는 일정 · 메모만, 첫 탭은 일정)');
  await page.fill('.nbquick .qinput', '내일 3시 학부모 상담');
  check(/오후 3시/.test(await page.innerText('.nbquick')) && /일정/.test(await page.innerText('.qpill.on')), '빠른 추가 : 시각을 알아보고 일정으로');
  await shot(page, '20-선생님-교무수첩-빠른추가-PC');
  const before = srv.hits;
  await page.press('.nbquick .qinput', 'Enter');
  await page.waitForSelector('main .todo:has-text("학부모 상담")', { timeout: 300 }).catch((e) => dump(page, e));
  check(true, '빠른 추가 : 일정이 기다림 없이 바로 보임');
  await page.waitForFunction(() => !/저장 중/.test(document.querySelector('main').innerText), null, { timeout: 8000 });
  const ev = S(srv.call('t.list', { tab: 'events' }, T)).list.find((e) => e.title === '학부모 상담');
  check(ev && ev.time === '15:00' && ev.target === '선생님', '빠른 추가 : 서버에 "나만 보기" 일정 15:00 으로 저장 ' + JSON.stringify(ev));
  check(srv.hits - before === 1, '빠른 추가 : 서버는 한 번만 부름 (' + (srv.hits - before) + ')');
  await page.fill('.nbquick .qinput', '생기부 마감 확인');
  await page.press('.nbquick .qinput', 'Enter');
  await page.waitForSelector('main .todo:has-text("생기부 마감 확인")', { timeout: 300 }).catch((e) => dump(page, e));
  await page.waitForFunction(() => !/저장 중/.test(document.querySelector('main').innerText), null, { timeout: 8000 });
  const pageToday = await page.evaluate(() => UB.today());
  const ev2 = S(srv.call('t.list', { tab: 'events' }, T)).list.find((e) => e.title === '생기부 마감 확인');
  check(ev2 && ev2.date === pageToday, '빠른 추가 : 날짜를 안 적으면 오늘 일정으로 ' + JSON.stringify(ev2 && ev2.date));
  // 완료 : 네모를 누르면 달력에서만 빠지고 [완료한 일]에 남음 (되돌리기 6초)
  await page.click('main .todo:has-text("학생 기초 조사서 걷기") input[type=checkbox]');
  await page.waitForSelector('main .todo:has-text("학생 기초 조사서 걷기")', { state: 'detached', timeout: 500 });
  await page.waitForSelector('#toast.act .tact');
  await page.waitForTimeout(600);
  const doneNow = () => S(srv.call('t.doneList', {}, T)).list.map((x) => x.title);
  const until = async (fn, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return fn(); };
  check(await until(() => doneNow().includes('학생 기초 조사서 걷기')), '완료 : 자료는 남고 [완료한 일]에 들어감 (목록에서는 빠짐)');
  await shot(page, '21-선생님-교무수첩-일정-PC');
  await page.click('#toast .tact');
  await page.waitForSelector('main .todo:has-text("학생 기초 조사서 걷기")');
  await page.waitForTimeout(800);
  check(!doneNow().includes('학생 기초 조사서 걷기'), '[되돌리기]를 누르면 다시 일정으로');
  await page.click('main .todo:has-text("생기부 진로 희망 입력") input[type=checkbox]');
  await page.waitForTimeout(800);
  await page.click('.subnav a:has-text("완료한 일")');
  await page.waitForSelector('main li:has-text("생기부 진로 희망 입력") button:has-text("되돌리기")');
  check(true, '교무수첩 [완료한 일] : 완료한 것이 보임 (되돌리기 · 지우기)');
  await shot(page, '21d-선생님-완료한일-PC');
  // 달력 : 날을 누르면 넣는 창 (일정 · 할 일 고르는 칸 없음)
  await page.click('.subnav a:has-text("달력")');
  await page.waitForSelector('.cal7 .cell');
  check(/교무수첩/.test(await page.innerText('.calmode button.on')), '교무수첩 달력은 처음에 "교무수첩" 보기');
  await page.click('.cal7 .cell.today', { position: { x: 10, y: 10 } });
  await page.waitForSelector('.modal h3:has-text("이날 넣기")');
  check(!(await page.$('.modal label:has-text("할 일")')), '넣는 창에 일정 · 할 일 고르는 칸 없음');
  await page.fill('.modal input[aria-label="제목"]', '진로 상담 자료 준비');
  await shot(page, '22-선생님-교무수첩-달력-넣기-PC');
  await page.click('.modal button[type=submit]');
  await page.waitForSelector('.modal', { state: 'detached' });
  await page.waitForSelector('.cal7 .cell.today button.it:has-text("진로 상담 자료 준비")');
  await page.waitForFunction(() => !/저장 중/.test(document.querySelector('main').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.list', { tab: 'events' }, T)).list.some((t) => t.title === '진로 상담 자료 준비'), '달력에서 날을 누르고 바로 일정 넣기');
  // 일정을 누르면 [고치기] [✓ 완료] [지우기] : 지우기는 두 번 눌러 자료까지
  await page.click('.cal7 .cell.today button.it:has-text("진로 상담 자료 준비")');
  await page.waitForSelector('.modal .itembtns');
  const btnText = await page.innerText('.modal .itembtns');
  check(/고치기/.test(btnText) && /완료/.test(btnText) && /지우기/.test(btnText), '일정 창 : [고치기] [✓ 완료] [지우기]');
  await shot(page, '22e-선생님-일정창-PC');
  const delBtn = await page.$('.modal .itembtns button:has-text("지우기")');
  await delBtn.click();
  await page.waitForTimeout(800);
  await delBtn.click();
  await page.waitForSelector('.modal', { state: 'detached' });
  await page.waitForSelector('.cal7 .cell.today button.it:has-text("진로 상담 자료 준비")', { state: 'detached', timeout: 3000 });
  await page.waitForTimeout(800);
  check(!S(srv.call('t.list', { tab: 'events' }, T)).list.some((t) => t.title === '진로 상담 자료 준비') && !doneNow().includes('진로 상담 자료 준비'), '지우기 : 자료까지 지움 (완료한 일에도 없음)');
  await shot(page, '22-선생님-교무수첩-달력-PC');
  await page.click('.subnav a:has-text("메모")');
  await page.click('button:has-text("새 메모")');
  await page.waitForSelector('.note-title');
  await page.fill('.note-title', '1학기 학부모 상담 정리');
  await page.fill('.note-body', '김하나 : 진로 고민 (간호학과)\n이두리 : 수학 학원 상담 원함');
  await page.waitForFunction(() => /저장됨/.test(document.querySelector('.saved').innerText), null, { timeout: 8000 }).catch((e) => dump(page, e));
  const note = S(srv.call('t.list', { tab: 'notes' }, T)).list.find((n) => n.title === '1학기 학부모 상담 정리');
  check(note && /간호학과/.test(note.body), '메모 : 치는 대로 저절로 저장');
  check(/#todos\/note\/./.test(page.url()) && !/new$/.test(page.url()), '메모 : 저장하면 주소가 메모 번호로');
  await shot(page, '23-선생님-교무수첩-메모-PC');
  await page.fill('.note-body', '김하나 : 진로 고민 (간호학과)\n이두리 : 수학 학원 상담 원함\n박세나 : 교우 관계');
  await page.click('.note-top a');   // 1.2초를 기다리지 않고 바로 나가도 저장
  await page.waitForSelector('.note-card');
  await page.waitForTimeout(500);
  check(/교우 관계/.test(S(srv.call('t.list', { tab: 'notes' }, T)).list.find((n) => n.id === note.id).body), '메모 : 쓰다가 바로 나가도 저장');
  await shot(page, '24-선생님-교무수첩-메모목록-PC');
  await page.goto('https://app.test/uriban/t/#home'); await settle(page);
  // 홈 : 달력 + 옆에 메모 (고른 날 칸 · 빠른 추가 없음), 급식 칸
  {
    await page.waitForSelector('.calcard .cal7 .cell');
    check(!(await page.$('main .quick')) && !(await page.$('.daycard')), '홈 : 고른 날 칸 · 빠른 추가 없음');
    check(await page.$('.bento > .memocard') !== null, '홈 : 달력 옆에 메모');
    await page.fill('.memocard .memopad', '내일 아침 체육복 챙기라고 말하기');
    await page.waitForFunction(() => /저장함/.test(document.querySelector('.memofoot').innerText), null, { timeout: 8000 }).catch((e) => dump(page, e));
    const hm = S(srv.call('t.list', { tab: 'notes' }, T)).list.find((n) => n.title === '홈 메모');
    check(hm && /체육복/.test(hm.body), '홈 메모 : 적는 대로 저장 (교무수첩 메모에도)');
    const mealText = await page.innerText('.mealcard');
    check(/급식/.test(mealText) && /현미밥|다음 급식/.test(mealText), '홈 : 급식 칸 (' + mealText.replace(/\s+/g, ' ').slice(0, 60) + ')');
    const today = await page.evaluate(() => UB.today());
    const ym = today.slice(0, 7);
    check(await page.$eval('.bento > .card', (e) => e.classList.contains('calcard')), '홈 맨 위가 달력');
    check((await page.innerText('.calcard h2')).trim() === +ym.slice(0, 4) + '년 ' + +ym.slice(5, 7) + '월', '달력은 이번 달');
    check(await page.$('.calcard .cell.today.sel') !== null, '처음에는 오늘을 골라 둠');
    const day = ym + (today.slice(8) === '15' ? '-16' : '-15');
    const label = await page.evaluate((d) => UB.dayLabel(d), day);
    await page.click('.calcard .cell[aria-label^="' + label + '"]', { position: { x: 10, y: 10 } });
    await page.waitForSelector('.modal');
    check((await page.innerText('.modal .mhead')).includes(label), '날을 누르면 그날 넣기 창');
    await page.fill('.modal input[aria-label="제목"]', '면담 준비 회의');
    await page.fill('.modal input[type=time]', '16:00');
    await page.fill('.modal textarea', '자료 : https://docs.example.com/meeting');
    await page.click('.modal button[type=submit]');
    await page.waitForSelector('.calcard .cell.sel >> text=면담 준비 회의');
    const last = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
    const evNow = () => S(srv.call('calendar', { from: ym + '-01', to: last }, T)).events;
    await until(() => evNow().some((e) => e.title === '면담 준비 회의'), 8000);
    await page.waitForFunction(() => !/저장 중/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});
    const evs = evNow();
    check(evs.some((e) => e.date === day && e.time === '16:00' && e.title === '면담 준비 회의'), '고른 날에 넣은 일정이 서버에 (날짜 · 시각)');
    await shot(page, '10c-선생님-홈-달력-PC');
    await page.waitForSelector('.calcard .cell.sel button.it:has-text("면담 준비 회의")');
    await page.click('.calcard .cell.sel button.it:has-text("면담 준비 회의")');
    await page.waitForSelector('.modal .mbody a[href="https://docs.example.com/meeting"]');
    check(/오후 4시/.test(await page.innerText('.modal .mmeta')), '일정을 누르면 자세히 (시각 · 누를 수 있는 주소)');
    await shot(page, '10d-선생님-일정자세히-PC');
    await page.click('.modal .itembtns button:has-text("완료")');
    await page.waitForSelector('.modal', { state: 'detached' });
    await page.waitForSelector('.calcard .cell.sel button.it:has-text("면담 준비 회의")', { state: 'detached', timeout: 1000 });
    await page.waitForTimeout(800);
    check(doneNow().includes('면담 준비 회의') && S(srv.call('t.list', { tab: 'events' }, T)).list.some((e) => e.title === '면담 준비 회의'), '[✓ 완료] : 달력에서만 빠지고 자료는 남음');
    await page.click('#toast .tact');
    await page.waitForSelector('.calcard .cell.sel button.it:has-text("면담 준비 회의")');
    await page.waitForTimeout(800);
    for (const m of ['교무수첩', '학급 달력', '모두']) {
      await page.click('.calcard .calmode button:has-text("' + m + '")');
      await page.waitForSelector('.calcard .calmode button.on:has-text("' + m + '")');
      const txt = await page.innerText('.calcard .cal7');
      if (m === '교무수첩') check(!/학급 회의/.test(txt) && /면담 준비 회의/.test(txt), '보기 "교무수첩" : 나만 보기 (학급 일정 빠짐)');
      if (m === '학급 달력') check(/학급 회의/.test(txt) && !/면담 준비 회의/.test(txt), '보기 "학급 달력" : 학생 · 학부모가 보는 것만');
    }
    await page.click('.calcard [aria-label="다음 달"]');
    const next = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 1)).toISOString().slice(0, 7);
    await page.waitForFunction((t) => document.querySelector('.calcard h2').innerText.trim() === t, +next.slice(0, 4) + '년 ' + +next.slice(5, 7) + '월');
    await page.waitForSelector('.calcard .cal7 .cell');
    check(true, '다음 달로 넘김');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('.calcard [aria-label="이전 달"]').catch(() => {});
    await page.waitForTimeout(300);
    await shot(page, '10-선생님-홈-PC');
  }
  // 설정 : 기능 켜고 끄기 (선생님 · 학생 · 학부모 모두) · 홈 꾸미기
  {
    await page.goto('https://app.test/uriban/t/#settings'); await settle(page);
    await page.waitForSelector('#feat .switch');
    await shot(page, '27-선생님-설정-기능-PC');
    await page.click('#feat .switch[aria-label="출결"]');
    await page.waitForFunction(() => /출결 기능을 숨겼습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
    check(!(await page.$('#side a[data-k="#att"]')), '출결을 숨기면 옆 메뉴에서 빠짐');
    const offSet = S(srv.call('t.settings', {}, T)).list.find((x) => x.key === '숨긴 기능');
    check(offSet && offSet.value === '출결', '서버 설정에 저장 (학생 · 학부모도 숨김) ' + JSON.stringify(offSet && offSet.value));
    await page.goto('https://app.test/uriban/t/#att'); await settle(page);
    await page.waitForSelector('text=숨겨 둔 기능입니다');
    check(true, '숨긴 기능 주소로 가면 "숨겨 둔 기능"');
    await page.goto('https://app.test/uriban/t/#settings'); await settle(page);
    await page.waitForSelector('#feat .switch[aria-label="출결"]');
    await page.click('#feat .switch[aria-label="출결"]');
    await page.waitForFunction(() => /출결 기능을 다시 켰습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
    check(await page.$('#side a[data-k="#att"]') !== null, '다시 켜면 메뉴에 돌아옴');
    await page.click('.setnav a:has-text("홈 꾸미기")'); await page.waitForSelector('#home .olist');
    await page.click('#home .olist label:has-text("빠른 실행") input');
    await page.click('#home button:has-text("홈 저장")');
    await page.waitForFunction(() => /홈을 바꿨습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
    await shot(page, '27b-선생님-설정-홈꾸미기-PC');
    await page.goto('https://app.test/uriban/t/#home'); await settle(page);
    await page.waitForSelector('.calcard');
    check(!(await page.$('.qrun')), '홈 꾸미기 : 끈 칸(빠른 실행)은 홈에서 빠짐');
    await page.goto('https://app.test/uriban/t/#settings/home'); await settle(page);
    await page.click('#home button:has-text("처음대로")');
    await page.waitForFunction(() => /처음대로 되돌렸습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
  }
  check(page.errors.length === 0, '선생님 PC 화면 오류 없음 ' + page.errors.join(' | '));
  await page.setViewportSize(LAPTOP);
  await page.goto('https://app.test/uriban/t/#students'); await settle(page);
  await page.waitForSelector('button:has-text("링크 복사")');
  await shot(page, '15-선생님-학생-노트북');
  check(/지정/.test(await page.innerText('main table')), '학생 명단 : 학급 달력 지정인 단추');
  await page.click('tr:has-text("박세나") button:has-text("지정")');
  await page.waitForFunction(() => /지정인이 되었습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.students', {}, T)).list.find((x) => x.sid === '20303').calEdit, '지정인 켜기 → 서버에도');
  await page.goto('https://app.test/uriban/t/#att'); await settle(page);
  await page.waitForSelector('text=출결 적기');
  await page.waitForSelector('.req:has-text("박세나")');
  await shot(page, '16-선생님-출결-노트북');
  await page.click('.req:has-text("박세나") button:has-text("그냥 확인")');
  await page.waitForFunction(() => /확인했습니다/.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
  check(S(srv.call('t.list', { tab: 'attendance', from: '2027-03-01', to: '2027-03-31' }, T)).list.some((a) => a.sid === '20303' && a.type === '결석'), '출결 신청 [확인] → 출결 기록에 바로');
  await page.waitForSelector('main table:has-text("박세나")');
  await page.click('details.neis summary');
  await page.fill('details.neis textarea', '2027.03.02\t1\t김하나\t지각\t질병\n2027-03-09 15번 권하늘 결석 질병');
  await page.click('details.neis button:has-text("맞춰 보기")');
  await page.waitForSelector('details.neis b:has-text("앱에만 있음")');
  const nv = await page.innerText('details.neis');
  check(/앱에만 있음 \(나이스에 넣을 것\) 2/.test(nv) && /3번 박세나/.test(nv) && /지각 확인 전/.test(nv) && /나이스에만 있음.*1/.test(nv) && /권하늘/.test(nv), '나이스와 맞춰 보기 : 앱에만 · 나이스에만 있는 것');
  await shot(page, '16b-선생님-나이스비교-노트북');
  await page.goto('https://app.test/uriban/t/#cal'); await settle(page);
  await page.waitForSelector('.ccal .cal7 .cell');
  await page.click('.ccal button.it:has-text("학급 회의")');
  await page.waitForSelector('.modal .mbody a[href="https://www.pyeongtaek.hs.kr/vote"]');
  check(true, '학급 달력 : 일정 자세히의 주소를 누를 수 있음');
  await shot(page, '25-선생님-학급달력-자세히-노트북');
  await page.keyboard.press('Escape');
  check(page.errors.length === 0, '선생님 노트북 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}

// ④-2 선생님 : 아이패드 가로
{
  const page = await open('t', IPAD, { token: T });
  await page.goto('https://app.test/uriban/t/'); await settle(page);
  await page.waitForSelector('text=오늘의 업무');
  await shot(page, '10b-선생님-홈-아이패드');
  await page.goto('https://app.test/uriban/t/#chat/20302/p'); await settle(page);
  await page.waitForSelector('.chatcard .msg');
  await shot(page, '14b-선생님-대화-아이패드');
  await page.goto('https://app.test/uriban/t/#cal'); await settle(page);
  await page.waitForSelector('.ccal .cal7 .cell');
  await shot(page, '25b-선생님-학급달력-아이패드');
  await page.goto('https://app.test/uriban/t/#todos'); await settle(page);
  await page.waitForSelector('main .todo');
  await shot(page, '21b-선생님-교무수첩-아이패드');
  await page.goto('https://app.test/uriban/t/#todos/cal'); await settle(page);
  await page.waitForSelector('.cal7 .cell');
  await shot(page, '22b-선생님-달력-아이패드');
  check(page.errors.length === 0, '선생님 아이패드 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}

// ⑤ 선생님 : 폰
{
  const page = await open('t', PHONE, { mobile: true, token: T });
  await page.goto('https://app.test/uriban/t/#chat'); await settle(page);
  await page.waitForSelector('.rooms .room');
  await shot(page, '17-선생님-대화목록-폰');
  await page.click('.rooms .room:has-text("김하나 학부모")');
  await page.waitForSelector('.chatcard .msg:has-text("가족 행사")');
  check(!(await page.isVisible('.roomcard')), '폰 : 방을 열면 목록은 숨기고 대화만');
  await shot(page, '17b-선생님-대화-폰');
  await page.goto('https://app.test/uriban/t/'); await settle(page);
  await page.waitForSelector('text=오늘의 업무');
  await shot(page, '18-선생님-홈-폰');
  await page.goto('https://app.test/uriban/t/#todos'); await settle(page);
  await page.waitForSelector('main .todo');
  await shot(page, '21c-선생님-교무수첩-폰');
  await page.goto('https://app.test/uriban/t/#todos/cal'); await settle(page);
  await page.waitForSelector('.cal7 .cell');
  await page.click('.cal7 .cell.today', { position: { x: 10, y: 10 } });
  await page.waitForSelector('.modal .mbox');
  await page.waitForTimeout(200);
  await shot(page, '22c-선생님-달력-넣기창-폰');
  await page.click('.modal .mhead button');
  await shot(page, '22d-선생님-달력-폰');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  check(wide <= 390, '폰 : 달력이 화면 밖으로 넘치지 않음 (' + wide + ')');
  check(page.errors.length === 0, '선생님 폰 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}

// ⑥ 선생님 처음 설정 : 코드 → 비밀번호 → OTP (새 서버)
{
  const fresh = makeServer();
  fresh.run('setup()');
  const code = fresh.logs.join('\n').match(/처음 설정 코드 : (\d{4}-\d{4})/)[1];
  const real = srv.call;
  srv.call = fresh.call;   // 이 시험만 새 서버로
  const page = await open('t', PHONE, { mobile: true });
  await page.goto('https://app.test/uriban/t/');
  await page.waitForSelector('text=처음 설정 코드');
  await shot(page, '19-선생님-처음설정-폰');
  const ins = await page.$$('form input');
  await ins[0].fill(code); await ins[1].fill('my-teacher-pass'); await ins[2].fill('my-teacher-pass');
  await page.click('form button[type=submit]');
  await page.waitForSelector('text=QR 코드 만들기', { timeout: 15000 });
  await page.click('button:has-text("QR 코드 만들기")');
  await page.waitForSelector('text=키 직접 넣기');
  await page.fill('form input', totp(srv.lastOtp, fresh.now));
  await page.click('text=확인하고 등록');
  await page.waitForSelector('text=오늘의 업무', { timeout: 15000 });
  check(true, '선생님 처음 설정 → OTP 등록 → 홈');
  check(page.errors.length === 0, '처음 설정 화면 오류 없음 ' + page.errors.join(' | '));
  check(await page.evaluate(async () => !localStorage.getItem('uriban:t:token') && !!sessionStorage.getItem('uriban:t:token') && !(await (await caches.open('uriban-t-log')).match('token'))),
    '선생님 로그인은 이 창에만 (기기 저장소 · Cache 에 없음)');
  await page.reload(); await page.waitForSelector('text=오늘의 업무', { timeout: 15000 });
  check(true, '선생님 : 새로 고침해도 로그인 그대로');
  const again = await page.context().newPage();   // 앱을 껐다 다시 켬 = 새 창
  await again.goto('https://app.test/uriban/t/');
  await again.waitForSelector('text=선생님 비밀번호', { timeout: 15000 });
  check(/다시 열면 로그인을 한 번 더/.test(await again.innerText('main')), '선생님 : 앱을 껐다 켜면 다시 로그인 (안내 글도)');
  await shot(again, '19b-선생님-다시로그인-폰');
  srv.call = real;
  await page.context().close();
}

// ⑦ 통합 플랫폼 : 옆 메뉴 · 찾기 (Ctrl+K) · 학생 · 학부모 화면 보기 (누른 것은 연습으로만) · 다크 · 크기
{
  const page = await open('t', PC, { token: T });
  await page.goto('https://app.test/uriban/t/'); await settle(page);
  await page.waitForSelector('text=오늘의 업무');
  check(await page.isVisible('#side') && /담임 업무/.test(await page.innerText('#side')), 'PC : 왼쪽 옆 메뉴 (담임 업무 · 학생 · 보호자 …)');
  check(!(await page.isVisible('#tnav')), 'PC : 아래 메뉴는 숨김');
  const w1 = await page.evaluate(() => document.getElementById('side').getBoundingClientRect().width);
  await page.click('#menuBtn');
  const w2 = await page.evaluate(() => document.getElementById('side').getBoundingClientRect().width);
  check(w1 > 200 && w2 < 100, 'PC : 옆 메뉴 접기 (' + Math.round(w1) + ' → ' + Math.round(w2) + ')');
  await page.click('#menuBtn');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#finder input');
  await page.fill('#finder input', '김하');
  await page.waitForSelector('#finder a.row:has-text("1번 김하나")', { timeout: 2000 }).catch((e) => dump(page, e));
  await page.fill('#finder input', '현장');
  await page.waitForSelector('#finder a.row:has-text("현장체험학습")', { timeout: 2000 }).catch((e) => dump(page, e));
  check(true, '찾기 : 학생 · 공지를 기기에 받아 둔 것에서 바로 찾음');
  const hitsBefore = srv.hits, actsBefore = (srv.acts || []).length;
  await page.fill('#finder input', '자리');
  await page.waitForTimeout(300);
  check(srv.hits === hitsBefore, '찾기 : 글자를 칠 때 서버를 부르지 않음 ' + (srv.acts || []).slice(actsBefore).join(', '));
  await shot(page, '30-선생님-찾기-PC');
  await page.fill('#finder input', '김하나');
  await page.waitForSelector('#finder a.row:has-text("1번 김하나")');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash === '#one/20301');   // 학생을 고르면 모아 보기 → 거기서 화면 보기 (1.9.0)
  await page.click('.onehead a:has-text("화면 보기")');
  await page.waitForFunction(() => location.hash === '#view/20301/s');
  const fr = page.frameLocator('iframe.vframe');
  await fr.locator('#viewbar:has-text("연습")').waitFor({ timeout: 10000 }).catch((e) => dump(page, e));
  await fr.locator('text=새 소식').first().waitFor({ timeout: 10000 });
  check(/김하나/.test(await fr.locator('#who').innerText()), '화면 보기 : 김하나 학생 화면이 열림 (위에 "연습" 띠)');
  check(await page.evaluate((t) => sessionStorage.getItem('uriban:t:token') === t, T), '화면 보기 : 선생님 로그인은 그대로');
  check(page.url().indexOf('u1.') < 0 && !(await page.evaluate(() => Object.keys(localStorage).some((k) => k.indexOf('uriban:s:') === 0))), '화면 보기 : 주소 · 기기 저장소에 학생 로그인을 남기지 않음');
  await shot(page, '31-선생님-학생화면보기-PC');
  const statBefore = S(srv.call('t.noticeStatus', { id: n1.id }, T)).people.find((p) => p.sid === '20301');
  await fr.locator('a:has-text("현장체험학습 참가 동의서")').first().click();
  await fr.locator('text=동의합니다').waitFor();
  await fr.locator('button:has-text("동의합니다")').click();
  await fr.locator('text=보낸 답').waitFor({ timeout: 5000 }).catch((e) => dump(page, e));   // 그 화면에서는 답이 되고 (연습)
  const statAfter = S(srv.call('t.noticeStatus', { id: n1.id }, T)).people.find((p) => p.sid === '20301');
  check(JSON.stringify(statBefore) === JSON.stringify(statAfter), '화면 보기 : 답을 눌러도 진짜 답은 바뀌지 않고, 열어 본 것도 학생 읽음으로 남지 않음');
  await page.click('label:has-text("학부모 화면")');
  await page.waitForFunction(() => location.hash === '#view/20301/p');
  await fr.locator('#nav:has-text("가정통신문")').waitFor({ timeout: 10000 }).catch((e) => dump(page, e));
  check(/학부모/.test(await fr.locator('#who').innerText()) && !/게시판/.test(await fr.locator('#nav').innerText()), '화면 보기 : 학부모 화면 (홈 · 가정통신문 · 일정 · 대화 · 설정)');
  await fr.locator('#nav a[data-k="#more"]').click();
  await fr.locator('a:has-text("우리 아이 출결")').click();
  await fr.locator('text=참고 기록').waitFor({ timeout: 5000 });
  await shot(page, '32-선생님-학부모화면보기-PC');
  check(page.errors.length === 0, '통합 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
}
// 다크 · 크기 (320 · 768 · 1024) · 움직임 줄이기
{
  const dark = async (kind, size, opt, url, name, wait) => {
    const page = await open(kind, size, opt);
    await page.addInitScript(() => localStorage.setItem('uriban:theme', 'dark'));
    await page.goto(url); await settle(page);
    await page.waitForSelector(wait);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(bg === 'rgb(23, 21, 30)', name + ' : 어두운 화면 (' + bg + ')');
    await shot(page, name);
    await page.context().close();
  };
  await dark('t', PC, { token: T }, 'https://app.test/uriban/t/', '40-선생님-홈-다크-PC', 'text=오늘의 업무');
  await dark('s', PHONE, { mobile: true, token: kim }, 'https://app.test/uriban/s/', '41-학생-홈-다크-폰', 'text=새 소식');
  for (const [w, h] of [[320, 640], [768, 1024], [1024, 768]]) {
    const ps = await open('s', { width: w, height: h }, { mobile: w < 768, token: kim });
    await ps.goto('https://app.test/uriban/s/'); await settle(ps);
    await ps.waitForSelector('text=새 소식');
    const sw = await ps.evaluate(() => document.documentElement.scrollWidth);
    check(sw <= w, '학생 홈 ' + w + 'px : 옆으로 넘치지 않음 (' + sw + ')');
    await shot(ps, '42-학생-홈-' + w);
    await ps.context().close();
    const pt = await open('t', { width: w, height: h }, { mobile: w < 768, token: T });
    await pt.goto('https://app.test/uriban/t/'); await settle(pt);
    await pt.waitForSelector('text=오늘의 업무');
    const tw = await pt.evaluate(() => document.documentElement.scrollWidth);
    check(tw <= w, '선생님 홈 ' + w + 'px : 옆으로 넘치지 않음 (' + tw + ')');
    if (w < 1024) {
      check(await pt.isVisible('#tnav') && !(await pt.isVisible('#side')), '선생님 ' + w + 'px : 아래 메뉴, 옆 메뉴는 숨김');
      await pt.click('#tnav button');
      await pt.waitForTimeout(300);
      check(await pt.isVisible('#side'), '선생님 ' + w + 'px : [메뉴]를 누르면 서랍이 열림');
      await shot(pt, '43-선생님-서랍-' + w);
      await pt.keyboard.press('Escape');
    } else {
      check(await pt.isVisible('#side'), '선생님 1024px : 옆 메뉴');
    }
    await shot(pt, '44-선생님-홈-' + w);
    await pt.context().close();
  }
  const rm = await open('s', PHONE, { mobile: true, token: kim });
  await rm.emulateMedia({ reducedMotion: 'reduce' });
  await rm.goto('https://app.test/uriban/s/'); await settle(rm);
  await rm.waitForSelector('text=새 소식');
  const tr = await rm.evaluate(() => getComputedStyle(document.querySelector('#nav .pill')).transitionDuration);
  check(/^0s/.test(tr), '움직임 줄이기 설정이면 움직임 없음 (' + tr + ')');
  await rm.context().close();
}

// ⑧ 앱 설치 : 크롬이 설치를 허락하면 위 막대 [앱 설치] · 학생 홈 첫 카드, 누르면 설치 창
{
  const page = await open('s', PHONE, { mobile: true, token: kim });
  await page.goto('https://app.test/uriban/s/'); await settle(page);
  await page.waitForSelector('text=새 소식');
  check(await page.$eval('#installTop', (b) => b.hidden), '설치할 수 없을 때는 [앱 설치] 숨김');
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = true; };
    e.userChoice = new Promise((ok) => setTimeout(() => ok({ outcome: 'accepted' }), 50));
    window.dispatchEvent(e);
  });
  check(!(await page.$eval('#installTop', (b) => b.hidden)), '위 막대에 [앱 설치]');
  await shot(page, '50-학생-앱설치-폰');
  await page.goto('https://app.test/uriban/s/#more');
  await page.waitForSelector('.card.tip button:has-text("앱 설치")');
  await page.click('.card.tip button:has-text("앱 설치")');
  await page.waitForFunction(() => window.__prompted === true);
  await page.waitForFunction(() => document.getElementById('installTop').hidden);
  check(true, '[앱 설치]를 누르면 설치 창, 설치하면 단추가 사라짐');
  check(page.errors.length === 0, '앱 설치 화면 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();
  const tp = await open('t', PC, { token: T });
  await tp.goto('https://app.test/uriban/t/'); await settle(tp);
  await tp.waitForSelector('text=오늘의 업무');
  await tp.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(e); });
  check(!(await tp.$eval('#installTop', (b) => b.hidden)), '선생님 위 막대에도 [앱 설치]');
  await tp.context().close();
}

// ⑨ 교과 앱 잇기 : 우리 반 학생은 [수업] 카드로 바로, 수업만 듣는 학생은 교과 앱 계정으로 로그인, 선생님은 [교과 업무]가 이 화면 안에
{
  withSchool(srv, { key: 'abc123teacherhash' });
  // 우리 반 학생 (20301 은 계정 시트에도 있다)
  const page = await open('s', PHONE, { mobile: true, token: kim });
  await page.goto('https://app.test/uriban/s/'); await settle(page);
  await page.waitForSelector('button.row.subj', { timeout: 15000 });
  check((await page.$$('button.row.subj')).length === 2, '우리 반 학생 홈 : 수업 카드에 학업 관리 · 수행평가');
  await page.locator('.card:has(button.row.subj)').screenshot({ path: path.join(OUT, '60-학생-수업카드-폰.png') });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('button.row.subj:has-text("수행평가")')]);
  await pop.waitForFunction(() => /가짜 학생 화면/.test(document.body.innerText), null, { timeout: 10000 });
  const purl = await pop.$eval('#u', (e) => e.textContent);
  check(/^https:\/\/ark001-lgtm\.github\.io\/student\/assess\/#sso=sso1\.assess\.20301\./.test(purl), '누르면 새 창에 수행평가 학생 화면 (#sso= 링크, 로그인 없이)');
  check(page.errors.length === 0, '수업 카드 오류 없음 ' + page.errors.join(' | '));
  await page.context().close();

  // 수업만 듣는 학생 : 우리 반 명단에 없는 학번 → 교과 앱 비밀번호로
  const k = await open('s', PHONE, { mobile: true });
  await k.goto('https://app.test/uriban/s/');
  await k.waitForSelector('form input[inputmode=numeric]');
  await k.fill('form input[inputmode=numeric]', '10101');
  await k.fill('form input[type=password]', 'wrong-pass');
  await k.click('form button[type=submit]');
  await k.waitForFunction(() => /맞지 않습니다/.test(document.querySelector('.err').textContent), null, { timeout: 15000 });
  check(true, '수업 학생 : 틀린 비밀번호는 막힘');
  await k.fill('form input[type=password]', 'k-pass-123');
  await k.click('form button[type=submit]');
  await k.waitForSelector('text=내 수업', { timeout: 15000 });
  const nav = await k.$$eval('#nav a', (as) => as.map((a) => a.textContent.trim()));
  check(nav.join(',') === '홈,공지,대화,전체', '수업 학생 아래 메뉴 : 홈 · 공지 · 대화 · 전체 (' + nav.join(',') + ')');
  check(await k.$eval('#bell', (b) => !b.hidden) && !/현장체험학습/.test(await k.innerText('main')), '수업 학생 : 알림 종은 있고(수업 공지) 우리 반 공지는 안 보임');
  check(/최수업/.test(await k.$eval('#who', (e) => e.textContent)), '이름이 위에 보임');
  check((await k.$$('button.row.subj')).length === 2, '수업 학생 홈 : 교과 앱 둘');
  await shot(k, '61-수업학생-홈-폰');
  await k.goto('https://app.test/uriban/s/#n'); await settle(k);
  check(!/공지 · 가정통신문/.test(await k.innerText('main')), '수업 학생은 우리 반 공지 화면을 못 봄');
  await k.goto('https://app.test/uriban/s/#pw');
  await k.waitForSelector('text=학업 관리 · 수행평가 앱도');
  const pws = await k.$$('form input[type=password]');
  await pws[0].fill('k-pass-123'); await pws[1].fill('new-k-pass-9'); await pws[2].fill('new-k-pass-9');
  await k.click('form button[type=submit]');
  await k.waitForSelector('text=내 수업');
  check(srv.run('pwOk_(schoolUser_("10101", true).hash, "' + require('node:crypto').createHash('sha256').update('new-k-pass-9').digest('hex') + '")') === true, '수업 학생 비밀번호를 바꾸면 계정 시트(교과 앱 비밀번호)가 바뀜');
  await k.reload(); await k.waitForSelector('text=내 수업', { timeout: 15000 });
  check(true, '비밀번호를 바꾼 뒤에도 로그인 유지 (새 표)');
  check(k.errors.length === 0, '수업 학생 화면 오류 없음 ' + k.errors.join(' | '));
  await k.context().close();

  // 선생님 : 교과 업무 (PC 는 이 화면 안에, 다른 메뉴에 다녀와도 그대로)
  const tp = await open('t', PC, { token: T });
  await tp.goto('https://app.test/uriban/t/'); await settle(tp);
  await tp.waitForSelector('text=오늘의 업무');
  check(await tp.$('#side a[href="#subj/assess"]') !== null && !(await tp.$('#side a[href="#subj/accounts"]')), '옆 메뉴에 교과 업무 (학업 관리 · 수행평가), 학생 계정은 학생 명단 · 계정으로');
  await tp.click('#side a[href="#subj/assess"]');
  await tp.waitForFunction(() => { const f = document.querySelector('#sframes iframe:not([hidden])'); return f && /hub=/.test(f.src); }, null, { timeout: 10000 });
  const src = await tp.$eval('#sframes iframe:not([hidden])', (f) => f.src);
  check(/^https:\/\/script\.google\.com\/macros\/s\/AKfycbESSAY\/exec\?hub=essay\.teacher\./.test(src), '에세이 : 교사 관리와 같은 서명 링크로 이 화면 안에 열림');
  check(await tp.$eval('#side a[href="#subj/assess"]', (a) => a.classList.contains('on')) && !(await tp.$eval('#side a[href="#subj/academic"]', (a) => a.classList.contains('on'))), '고른 앱만 옆 메뉴에 표시');
  const fr = tp.frameLocator('#sframes iframe:not([hidden])');
  await fr.locator('#keep').fill('쓰던 내용');
  await shot(tp, '62-선생님-교과업무-PC');
  await tp.click('#side a[href="#home"]'); await tp.waitForSelector('text=오늘의 업무');
  check(await tp.$eval('#sframes', (l) => l.hidden), '다른 메뉴로 가면 교과 앱은 숨김');
  await tp.click('#side a[href="#subj/assess"]');
  await tp.waitForTimeout(300);
  check(await fr.locator('#keep').inputValue() === '쓰던 내용', '돌아오면 쓰던 것이 그대로 (다시 열지 않음)');
  check(!(await tp.$('.stabs')) && /수행평가/.test(await tp.$eval('#side a.on', (a) => a.textContent)), '교과 업무 위쪽에 옆 메뉴와 겹치는 탭이 없음');
  await tp.evaluate(() => { location.hash = '#subj/experiment'; });
  await tp.waitForFunction(() => { const f = document.querySelector('#sframes iframe:not([hidden])'); return f && /hub=experiment/.test(f.src); }, null, { timeout: 10000 });
  check(await tp.evaluate(() => location.hash) === '#subj/assess' && /수행평가/.test(await tp.$eval('#side a.on', (a) => a.textContent)), '합치기 전 주소(#subj/experiment)도 수행평가의 실험으로');
  await tp.evaluate(() => { location.hash = '#subj/essay'; });
  await tp.waitForTimeout(300);
  check(await fr.locator('#keep').inputValue() === '쓰던 내용', '메뉴를 오가도 쓰던 것이 그대로');
  await tp.goto('https://app.test/uriban/t/#subj/accounts');
  await tp.waitForFunction(() => location.hash === '#students/acc', null, { timeout: 10000 });
  check(true, '예전 주소(학생 계정)는 학생 명단 · 계정으로');
  await tp.goto('https://app.test/uriban/t/#subj/experiment'); await settle(tp);
  await tp.waitForSelector('button:has-text("테스트 학생")');
  const [tpop] = await Promise.all([tp.waitForEvent('popup'), tp.click('button:has-text("테스트 학생")')]);
  await tpop.frameLocator('iframe:not([hidden])').locator('h1:has-text("가짜 교과 앱")').waitFor({ timeout: 10000 });
  check(/hub=experiment\.test\./.test(await tpop.frameLocator('iframe:not([hidden])').locator('#u').textContent()), '[테스트 학생] : 새 창에 테스트 학생 링크');
  await tpop.close(); await tp.bringToFront();
  await tp.goto('https://app.test/uriban/t/#home'); await settle(tp);
  await tp.waitForSelector('.calcard');
  check((await tp.$$('main .stile')).length === 3 && !!(await tp.$('main .stile[href="#subj/academic"]')), '홈 [교과 업무] : 수업 자료 · 학업 관리 · 수행평가 바로가기');
  check(tp.errors.length === 0, '선생님 교과 업무 오류 없음 ' + tp.errors.join(' | '));

  // 학생 명단 · 계정 : 한 화면에서 우리 반 명단 + 교과 계정 (수강 과목 · 1234 · 더하기 · 지우기)
  const acct = srv.ctx.SpreadsheetApp.openById(srv.run('SCHOOL_CONFIG.accounts')).getSheetByName('edu_users');
  const cellOf = (sid, col) => { const hd = acct.data[0]; const row = acct.data.find((r) => String(r[hd.indexOf('학번')]) === sid); return row ? row[hd.indexOf(col)] : undefined; };
  const sha = (x) => require('node:crypto').createHash('sha256').update(x).digest('hex');
  await tp.goto('https://app.test/uriban/t/#students'); await settle(tp);
  await tp.waitForSelector('#acc .acct tbody tr', { timeout: 15000 });
  check(/교과 계정/.test(await tp.innerText('main table')), '우리 반 명단에 교과 계정(수강 과목) 칸');
  check(/물리학/.test(await tp.innerText('main table tbody tr:has-text("김하나")')), '김하나 : 수강 과목 물리학');
  check(/우리 반 1번/.test(await tp.innerText('#acc')), '교과 계정 목록에 우리 반 학생 표시');
  // 우리 반 학생 계정 만들기 (이두리 20302 는 계정이 없음)
  await tp.click('main table tbody tr:has-text("이두리") button:has-text("계정 만들기")');
  await tp.waitForSelector('.modal .check');
  await tp.click('.modal .check:has-text("통합과학")');
  await tp.click('.modal button[type=submit]');
  await tp.waitForFunction(() => !document.querySelector('.modal'), null, { timeout: 10000 });
  await tp.waitForTimeout(400);
  check(cellOf('20302', '비밀번호') === sha('1234') && cellOf('20302', '수강과목') === '통합과학', '계정 만들기 : 처음 비밀번호 1234 · 고른 과목');
  // [관리] 에서 과목 고치기
  await tp.click('#acc tr:has-text("김하나") button:has-text("관리")');
  await tp.waitForSelector('.modal .check');
  await tp.click('.modal .check:has-text("통합과학")');
  await shot(tp, '65-선생님-교과계정-과목고르기-PC');
  await tp.click('.modal button[type=submit]');
  await tp.waitForFunction(() => !document.querySelector('.modal'), null, { timeout: 10000 });
  await tp.waitForTimeout(400);
  check(cellOf('20301', '수강과목') === '물리학,통합과학', '수강 과목 고치기 (계정 시트에)');
  // 거르기 · 찾기
  await tp.click('#acc .seg label:has-text("통합과학")');
  const shownN = await tp.$$eval('#acc .acct tbody tr', (r) => r.length);
  check(shownN === 4, '과목으로 거르기 (통합과학 ' + shownN + '명)');
  await tp.fill('#acc input[type=search]', '최수업');
  check((await tp.$$eval('#acc .acct tbody tr', (r) => r.length)) === 1, '학번 · 이름 찾기');
  // 1234 로 되돌리기 (최수업은 위에서 비밀번호를 바꿨다)
  await tp.waitForTimeout(800);   // 저장한 뒤 서버의 새 자료로 한 번 더 그려진다 : 다 그려진 뒤 누른다
  const rb = await tp.$('#acc tr:has-text("최수업") button:has-text("비밀번호 초기화")');   // 한 번 누르면 글자가 바뀐다 (두 번 눌러 확인)
  await rb.click(); await rb.click();
  await tp.waitForFunction(() => /비밀번호를 초기화했습니다/.test(document.getElementById('toast').textContent), null, { timeout: 10000 });
  check(cellOf('10101', '비밀번호') === sha('1234'), '교과 비밀번호 초기화 (1234)');
  await tp.fill('#acc input[type=search]', '');
  await tp.click('#acc .seg label:has-text("전체")');
  // 여러 명 고르기 → 과목 더하기 → 지우기
  await tp.check('#acc tr:has-text("정처음") input[type=checkbox]');
  await tp.check('#acc tr:has-text("최수업") input[type=checkbox]');
  await tp.waitForSelector('.accbulk:not([hidden])');
  check(/2명 고름/.test(await tp.innerText('.accbulk')), '고르면 한꺼번에 고치는 막대');
  await tp.selectOption('.accbulk select', '물리학');
  await tp.click('.accbulk button:has-text("과목 더하기")');
  await tp.waitForTimeout(600);
  check(/물리학/.test(String(cellOf('10102', '수강과목'))) && /물리학/.test(String(cellOf('10101', '수강과목'))), '고른 학생에게 과목 더하기');
  await tp.waitForSelector('.accbulk:not([hidden])');
  await tp.waitForTimeout(800);
  const db = await tp.$('.accbulk button:has-text("계정 지우기")');
  await db.click(); await db.click();
  await tp.waitForFunction(() => /계정을 지웠습니다/.test(document.getElementById('toast').textContent), null, { timeout: 10000 });
  check(cellOf('10102', '학번') === undefined && cellOf('10101', '학번') === undefined, '고른 학생 계정 지우기');
  // 붙여 넣어 더하기
  await tp.click('.seg label:has-text("교과 계정")');
  await tp.click('.oldpaste:visible summary');
  await tp.fill('.oldpaste[open] textarea', '20304\t최네모\t물리학\n20399 새학생');
  await tp.click('.oldpaste[open] .check:has-text("통합과학")');
  await tp.click('.oldpaste[open] button:has-text("계정 넣기")');
  await tp.waitForFunction(() => /새 계정 2명/.test(document.getElementById('toast').textContent), null, { timeout: 10000 });
  check(cellOf('20304', '수강과목') === '물리학,통합과학' && cellOf('20399', '이름') === '새학생', '붙여 넣어 계정 더하기 (모든 줄에 더할 과목도)');
  await tp.waitForSelector('#acc .acct tbody tr');
  await shot(tp, '66-선생님-학생명단계정-PC');
  check(tp.errors.length === 0, '학생 명단 · 계정 오류 없음 ' + tp.errors.join(' | '));
  await tp.context().close();
  for (const [size, name] of [[IPAD, '67-선생님-학생명단계정-iPad'], [PHONE, '68-선생님-학생명단계정-폰']]) {
    const t2 = await open('t', size, { token: T, mobile: size === PHONE });
    await t2.goto('https://app.test/uriban/t/#students/acc'); await settle(t2);
    await t2.waitForSelector('#acc .acct tbody tr', { timeout: 15000 });
    await t2.waitForTimeout(300);
    await shot(t2, name);
    check(t2.errors.length === 0, name + ' 오류 없음 ' + t2.errors.join(' | '));
    await t2.context().close();
  }
  for (const [size, name] of [[IPAD, '63-선생님-교과업무-iPad'], [PHONE, '64-선생님-교과업무-폰']]) {
    const t2 = await open('t', size, { token: T, mobile: size === PHONE });
    await t2.goto('https://app.test/uriban/t/#subj/academic'); await settle(t2);
    await t2.waitForFunction(() => { const f = document.querySelector('#sframes iframe:not([hidden])'); return f && /hub=academic/.test(f.src); }, null, { timeout: 10000 });
    await t2.waitForTimeout(300);
    await shot(t2, name);
    check(t2.errors.length === 0, name + ' 오류 없음 ' + t2.errors.join(' | '));
    await t2.context().close();
  }
}

await browser.close();
console.log(fail.length ? '\n실패 ' + fail.length + '개' : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
