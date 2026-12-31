// 화면 시험 : 1.9.0 (공지 대상 고르기 · 상담 기록 · 한 명 모아 보기 · 제출함 · 대화 빨간 점 · 낼 것 · 수업 공지 · 새 학년)
//   node test/ui-190.mjs <사진 폴더> [공지|상담|모아|걷기|학생|수업|새학년]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, studentLogin, parentCode, withSchool, sha, clientHash } from './fake-gas.mjs';
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-190.mjs <사진 폴더> [부분]'); process.exit(1); }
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

if (!ONLY || ONLY === '공지') {
  const o = make(); const p = await open(o.srv, 't', PC, '#n', o.T); await p.waitForSelector('.seg label:has-text("과목별 학생")');
  check(/학생 골라서/.test(await text(p)), '누구에게 : 과목별 학생 · 학생 골라서');
  await p.click('label:has-text("과목별 학생")'); await p.waitForSelector('.subjp .qpill');
  const subs = await p.$$eval('.subjp .qpill', (l) => l.map((x) => x.textContent));
  check(subs.length === 3 && /물리학 \d+명/.test(subs[0]), '과목마다 단추 하나 (' + subs.join() + ')');
  await p.fill('form input[maxlength="80"]', '실험복 챙기기'); await p.fill('form textarea', '다음 시간은 실험실입니다.');
  await p.click('form button[type=submit]'); check(await until(async () => /과목을 하나 이상/.test(await text(p, '#toast'))), '과목을 안 고르면 알려 줌');
  await p.click('.subjp .qpill:has-text("물리학")'); await shot(p, 'a1-공지-과목별-PC');
  await p.click('form button[type=submit]'); await p.waitForSelector('.notice-body');
  const n = live(o, 't.notices').list[0];
  check(n.target === '수업:물리학', '물리학만 (' + n.target + ')');
  check(/물리학 수업/.test(await text(p)) && !/<th>학부모/.test(await p.innerHTML('main table')), '누가 읽었나 : 물리학 수업 학생만'); await shot(p, 'a2-공지-과목별-상태-PC');
  await p.click('button:has-text("고치기")'); await p.waitForSelector('.subjp .qpill.on');
  check(await p.$eval('.subjp .qpill.on', (x) => x.textContent.startsWith('물리학')), '고치기 : 고른 과목이 그대로');
  await p.click('.subjp .qpill:has-text("통합과학")'); await p.click('form button[type=submit]');
  check(await until(() => live(o, 't.notices').list[0].target === '수업:물리학,통합과학'), '과목을 여러 개 함께 (' + live(o, 't.notices').list[0].target + ')'); await p.waitForSelector('.notice-body');
  await p.goto(HH + 't/#n'); await p.waitForSelector('.list a.row'); await p.click('label:has-text("학생 골라서")'); await p.waitForSelector('.peoplep .qpill');
  await pick(p, '김하나'); await p.click('.whobox label:has-text("둘 다")'); await p.fill('form input[maxlength="80"]', '장학금 안내'); await p.fill('form textarea', '서류를 내 주세요.');
  check(/1명 고름/.test(await text(p, '.whobox')), '고른 수'); await shot(p, 'a3-공지-학생골라서-PC');
  await p.click('label:has-text("알림 안 보내기")'); await p.click('form button[type=submit]'); await p.waitForSelector('.notice-body');
  check(live(o, 't.notices').list.some((x) => x.pick && x.pick.sids.length === 1 && x.pick.who === 'sp'), '고른 학생과 학부모에게만');
  await p.click('button:has-text("고치기")'); await p.waitForSelector('.peoplep .qpill.on'); check((await p.$$('.peoplep .qpill.on')).length === 1, '고치기 : 고른 학생이 그대로');
  await p.goto(HH + 't/#push'); await p.click('label:has-text("과목별 학생")'); await p.waitForSelector('.subjp .qpill:visible'); check(true, '알림만 보내기에도 과목별 학생');
  await end(p, '공지 대상');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) {
    const q = await open(o.srv, 't', s, '#n', o.T); if (s === PHONE) await q.click('.foldb'); await q.waitForSelector('label:has-text("학생 골라서")'); await q.click('label:has-text("학생 골라서")'); await q.waitForSelector('.peoplep .qpill'); await shot(q, 'a4-공지-골라서-' + w);
    await q.click('label:has-text("과목별 학생")'); await q.waitForSelector('.subjp .qpill'); await shot(q, 'a5-공지-과목별-' + w); await end(q, '공지 ' + w);
  }
}

if (!ONLY || ONLY === '상담') {
  const o = make(); S(o.srv.call('t.crecSave', { row: { sid: '20302', date: '2027-02-20', topic: '교우 관계', text: '새 반에 잘 적응함', with: '학부모' } }, o.T));
  const p = await open(o.srv, 't', PC, '#counsel', o.T); await p.waitForSelector('.subnav');
  await p.click('.subnav a:has-text("상담 기록")'); await p.waitForSelector('.recform');
  const sel = '.recform select';
  await p.selectOption(sel, '20301'); await p.fill('.recform input[maxlength="100"]', '진로'); await p.fill('.rectext', '물리학과에 관심이 많다.\n다음 달에 다시 이야기하기로 함.');
  await p.click('.recform label:has-text("전화")'); await shot(p, 'b1-상담기록-쓰기-PC');
  // 쓰다가 다른 화면에 다녀와도 글이 남는다
  await p.goto(HH + 't/#home'); await p.waitForSelector('.bento, .cal7'); await p.goto(HH + 't/#counsel/rec'); await p.waitForSelector('.recform .draft');
  check((await p.inputValue('.rectext')).startsWith('물리학과'), '쓰다 만 글이 남아 있음');
  await p.click('.recform button[type=submit]'); await p.waitForSelector('.recs .rec >> nth=1');
  const r = live(o, 't.crecs').list[0];
  check(r.sid === '20301' && r.way === '전화' && r.topic === '진로' && /다시 이야기/.test(r.text), '상담 기록이 저장됨');
  check(!(await p.$('.recform .draft')) && (await p.inputValue('.rectext')) === '', '저장하면 칸이 비워짐');
  await p.fill('.find input', '적응'); check(await until(async () => (await p.$$('.recs .rec')).length === 1), '내용으로 찾기'); await p.fill('.find input', ''); await shot(p, 'b2-상담기록-목록-PC');
  await p.click('.recs .rec:has-text("진로") button:has-text("고치기")'); await p.waitForSelector('.modal .rectext'); await p.fill('.modal .rectext', '물리교육과로 바꿈'); await shot(p, 'b3-상담기록-고치기-PC');
  await p.click('.modal button[type=submit]'); check(await until(async () => /물리교육과로 바꿈/.test(await text(p, '.recs')) && live(o, 't.crecs').list.some((x) => x.text === '물리교육과로 바꿈')), '고치기');
  await p.goto(HH + 't/#counsel'); await p.waitForSelector('.it.rec'); check(true, '상담 달력에 기록한 날이 보임'); await shot(p, 'b4-상담달력-기록-PC');
  await p.click('.it.rec'); await p.waitForSelector('.modal .rectext');
  await p.click('.modal .btn.danger'); await p.click('.modal .btn.danger'); check(await until(() => live(o, 't.crecs').list.length === 1), '지우기 (한 번 더 눌러야)');
  await end(p, '상담 기록');
  const q = await open(o.srv, 't', PHONE, '#counsel/rec', o.T); await q.waitForSelector('.recs .rec'); await shot(q, 'b5-상담기록-폰'); await end(q, '상담 기록 폰');
  const i = await open(o.srv, 't', IPAD, '#counsel/rec', o.T); await i.waitForSelector('.recs .rec'); await shot(i, 'b6-상담기록-아이패드'); await end(i, '상담 기록 아이패드');
}

function full() {
  const o = make(); const c = (a, b) => S(o.srv.call(a, b, o.T));
  c('t.crecSave', { row: { sid: '20301', date: '2027-02-25', topic: '진로', text: '물리학과에 관심이 많다. 다음 달에 다시 이야기하기로 함.' } });
  c('t.crecSave', { row: { sid: '20301', date: '2027-02-10', topic: '건강', text: '무릎을 다쳐 체육을 쉬어야 한다고 하심.', with: '학부모', way: '전화' } });
  c('t.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '결석', reason: '질병', doc: '미제출' } });
  c('t.save', { tab: 'attendance', row: { date: '2027-02-15', sid: '20301', type: '지각', reason: '미인정', doc: '' } });
  c('t.chatSend', { sid: '20301', who: 's', text: '내일 상담하러 올래?' });
  c('t.collectSave', { row: { title: '현장체험학습 동의서', due: '2027-03-05', target: '우리 반', share: true, note: '학부모 서명 꼭' } });
  c('t.collectSave', { row: { title: '실험 보고서', due: '2027-03-09', target: '수업:물리학' } });
  c('t.noticeSave', { notice: { kind: '가정통신문', title: '학부모 총회', body: '오시는지 알려 주세요.', target: '전체', ack: '확인', important: false } });
  return o;
}

if (!ONLY || ONLY === '모아') {
  const o = full(); const p = await open(o.srv, 't', PC, '#students', o.T); await p.waitForSelector('table.clst');
  await p.click('table.clst tr:has-text("김하나") a:has-text("모아 보기")'); await p.waitForSelector('.onehead');
  const t = await text(p);
  check(/김하나/.test(t) && /물리학과에 관심/.test(t) && /질병 결석 1/.test(t) && /내일 상담하러/.test(t) && /현장체험학습/.test(t) && /학부모 총회/.test(t), '출결 · 상담 · 대화 · 안 낸 것 · 답 안 한 공지가 한 화면에'); await shot(p, 'c1-모아보기-PC');
  await p.click('.onehead button:has-text("상담 기록 쓰기")'); await p.waitForSelector('.modal .rectext'); check(await p.$eval('.modal select', (x) => x.value === '20301'), '그 학생이 골라진 채로');
  await p.fill('.modal .rectext', '모아 보기에서 바로 씀'); await p.click('.modal button[type=submit]'); check(await until(async () => /모아 보기에서 바로 씀/.test(await text(p))), '쓰면 바로 이 화면에');
  await p.click('.onehead button:has-text("출결 적기")'); await p.waitForSelector('.modal .attform'); await p.click('.modal label:has-text("조퇴")'); await p.click('.modal button[type=submit]');
  check(await until(async () => /질병 조퇴 1/.test(await text(p)) && !!(await p.$('.onehead'))), '출결도 여기서 적고 화면은 그대로');
  await p.selectOption('.onepick select', '20302'); check(await until(async () => /이두리/.test(await text(p, '.onehead h2'))), '다른 학생으로 바로');
  await p.keyboard.press('Control+k'); await p.fill('#finder input', '김하나'); await p.waitForSelector('#finder li:has-text("모아 보기")'); await p.click('#finder li:has-text("모아 보기") a'); check(await until(async () => /김하나/.test(await text(p, '.onehead h2'))), '찾기에서 학생을 고르면 모아 보기');
  await p.goto(HH + 't/#one'); await p.waitForSelector('a.qpill'); await shot(p, 'c2-모아보기-고르기-PC'); await p.click('a.qpill:has-text("최수업")'); check(await until(async () => /수업 학생/.test(await text(p, '.onehead'))), '수업만 듣는 학생도'); await end(p, '모아 보기');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { const q = await open(o.srv, 't', s, '#one/20301', o.T); await q.waitForSelector('.onehead'); await shot(q, 'c3-모아보기-' + w); await end(q, '모아 보기 ' + w); }
}

if (!ONLY || ONLY === '걷기') {
  const o = full(); const p = await open(o.srv, 't', PC, '#home', o.T); await p.waitForSelector('a.row[href="#collect"]');
  check(/현장체험학습 동의서/.test(await text(p, 'a.row[href="#collect"]')), '홈 [오늘의 업무]에 제출함'); await shot(p, 'd0-홈-제출함-PC');
  await p.click('#side a[data-k="#n"]'); await p.click('.subnav a[href="#collect"]'); await p.waitForSelector('.hands .qpill');
  const sids = live(o, 't.students').list.map((s) => s.name);
  let calls = 0; p.on('request', (r) => { if (/collectMark/.test(r.postData() || '')) calls++; });
  await p.click('.hands .qpill:has-text("' + sids[0] + '")'); await p.click('.hands .qpill:has-text("' + sids[1] + '")');
  check((await p.$$('.hands .qpill.on')).length === 2, '이름을 누르면 바로 냄으로');
  await p.click('label:has-text("해당 없는 사람")'); await p.click('.hands .qpill:has-text("' + sids[2] + '")');
  check(await until(() => { const c = live(o, 't.collects').list.find((x) => /동의서/.test(x.title)); return Object.keys(c.done).length === 2 && Object.keys(c.skip).length === 1; }), '모아서 저장 (서버에 2명 냄 · 1명 해당 없음)');
  check(calls <= 2, '누를 때마다 보내지 않고 모아 보냄 (' + calls + '번)'); await until(async () => /저장됨/.test(await text(p, '.saved'))); await shot(p, 'd1-제출함-PC');
  // 누르자마자 다른 화면으로 가도 저장된다
  await p.click('label:has-text("낸 사람")'); await p.click('.hands .qpill:has-text("' + sids[1] + '")'); await p.click('#side a[data-k="#home"]');
  check(await until(() => Object.keys(live(o, 't.collects').list.find((x) => /동의서/.test(x.title)).done).length === 1), '표시하고 바로 다른 화면으로 가도 저장됨');
  await p.click('#side a[data-k="#n"]'); await p.click('.subnav a[href="#collect"]'); await p.waitForSelector('.hands .qpill'); await p.click('button:has-text("명에게 알림 보내기")'); check(/한 번 더/.test(await text(p, '.ringbox .btn')), '알림은 한 번 더 눌러야');
  await p.click('button:has-text("한 번 더 누르면")'); check(await until(async () => /알림을 켜지 않은 사람/.test(await text(p, '.ringbox'))), '안 낸 사람에게만 · 알림을 켜지 않은 사람도 알려 줌'); await shot(p, 'd2-제출함-알림-PC');
  await p.click('button:has-text("알림 없이 표만")'); await p.waitForSelector('.modal form'); await p.fill('.modal input[type=text]', '우유 신청서'); await p.click('.modal label:has-text("과목별 학생")'); await p.click('.modal .subjp .qpill:has-text("통합과학")'); await p.click('.modal .switch'); await shot(p, 'd3-새로걷기-PC');
  await p.click('.modal button[type=submit]'); check(await until(async () => /우유 신청서/.test(await text(p, '.colcols > :last-child h2'))), '알림 없이 표만 → 바로 표시할 수 있게');
  const mk = live(o, 't.collects').list.find((x) => x.title === '우유 신청서'); check(mk.target === '수업:통합과학' && mk.share, '과목 · 보이기');
  await p.click('.colcols > :last-child button:has-text("끝내기")'); check(await until(() => live(o, 't.collects').list.find((x) => x.title === '우유 신청서').closed), '끝내기 (자료는 남음)');
  await p.click('a[href="#collect/docs"]'); await p.waitForSelector('button:has-text("필요 없음")'); await shot(p, 'd4-출결서류-PC'); await p.click('.colcols > :last-child button:has-text("제출")');
  check(await until(() => live(o, 't.collects').docs.length === 0), '출결 서류 : 여기서 바로 제출로'); await end(p, '제출함');
  for (const [s, w] of [[IPAD, '아이패드'], [PHONE, '폰']]) { const q = await open(o.srv, 't', s, '#collect', o.T); await q.waitForSelector('.collist .row'); await shot(q, 'd5-제출함-' + w); if (s === PHONE) { await q.click('.collist .row[href^="#collect/"]'); await q.waitForSelector('.hands .qpill'); await shot(q, 'd6-제출함-표시-폰'); } await end(q, '제출함 ' + w); }
  const f = await open(o.srv, 't', PC, '#settings/feat', o.T); await f.waitForSelector('.switch[aria-label="제출함"]'); await f.click('.switch[aria-label="제출함"]'); await f.waitForTimeout(400); await f.click('#side a[data-k="#n"]'); await f.waitForSelector('main form'); check(await until(async () => !(await f.$('.subnav a[href="#collect"]'))), '기능을 끄면 [공지 · 알림]에서 빠짐'); await end(f, '제출함 끄기');
}

if (!ONLY || ONLY === '학생') {
  const o = full(); const tk = S(studentLogin(o.srv, '20301')).token;
  const p = await open(o.srv, 's', PHONE, '#home', tk); await p.waitForSelector('#hand');
  check(/현장체험학습 동의서/.test(await text(p, '#hand')) && /출결 서류/.test(await text(p, '#hand')), '학생 홈 [낼 것]'); check(!/실험 보고서/.test(await text(p, '#hand')), '보이기를 끈 것은 안 보임');
  check(await until(async () => (await p.innerText('#chatNew')) === '1'), '대화에 빨간 점 1'); await shot(p, 'e1-학생-홈-폰');
  await p.click('#nav a[data-k="#chat"]'); await p.waitForSelector('.msg'); check(await until(() => p.$eval('#chatNew', (x) => x.hidden)), '대화를 열면 빨간 점이 없어짐');
  await p.click('#nav a[data-k="#home"]'); await p.waitForSelector('#hand'); await p.waitForTimeout(900); check(await p.$eval('#chatNew', (x) => x.hidden), '홈으로 돌아와도 그대로 없음'); await end(p, '학생');
  S(o.srv.call('t.noticeSave', { notice: { kind: '공지', title: '장학금 안내', body: '서류', pick: { who: 'sp', sids: ['20301'] }, important: false } }, o.T));
  const n = live(o, 't.notices').list.find((x) => x.title === '장학금 안내').id;
  const q = await open(o.srv, 's', PHONE, '#n/' + n, tk); await q.waitForSelector('.notice-body'); check(/나에게 온 글/.test(await text(q)) && !/1명/.test(await text(q)), '골라서 보낸 공지 : 나에게 온 글'); await shot(q, 'e2-학생-나에게-폰'); await end(q, '학생 공지');
  const pt = S(o.srv.call('parent', { code: parentCode(o.srv, '20301') })).token;
  const r = await open(o.srv, 'p', PHONE, '#home', pt); await r.waitForSelector('#hand'); check(/현장체험학습/.test(await text(r, '#hand')), '학부모 홈에도 [낼 것]'); await shot(r, 'e3-학부모-홈-폰'); await end(r, '학부모');
}

if (!ONLY || ONLY === '수업') {
  const o = full(); const k = kTok(o, '10101', 'k-pass-123');
  const sub = live(o, 't.accounts').list.find((x) => x.sid === '10101').subjects;
  S(o.srv.call('t.noticeSave', { notice: { kind: '공지', title: '수업 준비물', body: '자를 가져오세요.', target: '수업:' + sub[0], important: false } }, o.T));
  S(o.srv.call('t.chatSend', { sid: '10101', who: 's', text: '보고서 잘 봤어' }, o.T));
  const p = await open(o.srv, 's', PHONE, '#home', k); await p.waitForSelector('.unread');
  check(/수업 준비물/.test(await text(p)) && !/학부모 총회/.test(await text(p)), '수업 학생 : 그 과목 공지만'); check(await until(async () => (await p.innerText('#chatNew')) === '1' && (await p.innerText('#unread')) === '1'), '공지 · 대화 빨간 점'); await shot(p, 'f1-수업학생-홈-폰');
  await p.click('#nav a[data-k="#n"]'); await p.waitForSelector('a.row'); await p.click('a.row'); await p.waitForSelector('.notice-body'); check(new RegExp(sub[0] + ' 수업').test(await text(p)), '어느 수업의 공지인지'); await shot(p, 'f2-수업학생-공지-폰'); await end(p, '수업 학생');
}

if (!ONLY || ONLY === '새학년') {
  const o = full(); const p = await open(o.srv, 't', PC, '#settings/year', o.T); await p.waitForSelector('#year');
  check(/지우지 않고/.test(await text(p)), '무엇이 바뀌는지 먼저 알려 줌'); await shot(p, 'g1-새학년-PC');
  await p.fill('#year .two label:nth-child(1) input', '3'); await p.fill('#year .two label:nth-child(2) input', '7'); await p.click('#year summary'); await p.fill('#year textarea', '1\t새하늘\t30701\n2\t한바다\t30702'); await p.click('#year button:has-text("이 명단으로")');
  await p.waitForSelector('.yrgot'); check(await p.$eval('#year .btn[disabled]', (x) => /3학년 7반 시작하기/.test(x.textContent)), '확인 칸을 켜기 전에는 못 누름');
  await p.click('.yrcheck:has-text("이름 보호") input'); check(!(await p.$('.yrcheck:has-text("이름 보호") input:checked')), '이름 보호를 끄고 시작 (켠 것은 ui-270)');
  await p.click('.yrcheck:has-text("위 내용을 읽었습니다") input'); await shot(p, 'g2-새학년-명단-PC');
  await p.click('#year button:has-text("시작하기")'); check(live(o, 't.students').list.some((s) => s.name === '김하나'), '한 번 눌러서는 안 바뀜');
  await p.click('#year button:has-text("한 번 더")'); await p.waitForSelector('h2:has-text("새 학년을 시작했습니다")');
  check(live(o, 't.students').list.map((s) => s.name).join() === '새하늘,한바다', '새 명단으로'); check(live(o, 't.crecs').list.length === 0, '상담 기록은 새로'); await shot(p, 'g3-새학년-시작함-PC');
  await p.goto(HH + 't/#students'); await p.waitForSelector('table.clst'); check(!/김하나/.test(await text(p, '#cls')) && /새하늘/.test(await text(p, '#cls')), '명단 화면에 지난 학생이 안 보임');
  await p.goto(HH + 't/#settings/year'); await p.waitForSelector('.yrrow'); await p.click('.yrrow button'); await p.click('.yrrow button');
  check(await until(() => live(o, 't.students').list.some((s) => s.name === '김하나') && live(o, 't.crecs').list.length === 2), '되돌리면 지난 명단 · 기록이 그대로'); await p.waitForTimeout(600); await shot(p, 'g4-새학년-되돌림-PC'); await end(p, '새 학년');
  const q = await open(o.srv, 't', PHONE, '#settings/year', o.T); await q.waitForSelector('#year'); await shot(q, 'g5-새학년-폰'); await end(q, '새 학년 폰');
}
await b.close();
console.log(fail.length ? '\n실패 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과');
process.exit(fail.length ? 1 : 0);
