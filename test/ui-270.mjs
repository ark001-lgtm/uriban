// 화면 시험 : 이름 보호 (names.js · Token.js) — 새 학년을 토큰으로 시작 · 이름은 이 PC 에만 · 다른 기기 · 학생 · 학부모
//   node test/ui-270.mjs <사진 폴더> [시작|선생님|기기|학생|수업|끔]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { readyClass, parentCode, studentLogin, withSchool, totp, sha } from './fake-gas.mjs';
const { chromium } = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], ONLY = process.argv[3] || '';
if (!OUT) { console.log('쓰는 법 : node test/ui-270.mjs <사진 폴더> [부분]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run', PW = 'teacher-pass-123';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const fail = [], check = (c, w) => { console.log((c ? '✓ ' : '✗ ') + w); if (!c) fail.push(w); };
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t > ms) return false; await new Promise((ok) => setTimeout(ok, 60)); } };
const b = await chromium.launch();
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
const text = (p, sel = 'main') => p.innerText(sel);
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const nav = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
/** 기기 하나 (같은 기기에서 창을 여러 번 열 수 있다). sent : 서버로 보낸 글 전부 */
async function device(srv, size = PC) {
  const ctx = await b.newContext({ viewport: size, hasTouch: size !== PC, isMobile: size === PHONE, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route('https://app.test/**', (r) => {
    let p = new URL(r.request().url()).pathname.replace(/^\/uriban\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return r.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? r.fulfill({ contentType: TY[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  const d = { ctx, sent: [], got: [] };
  await ctx.route(EXEC + '**', (r) => { const raw = r.request().postData() || '{}', { action, token, ...body } = JSON.parse(raw); const out = srv.call(action, body, token); d.sent.push([action, raw]); d.got.push([action, JSON.stringify(out)]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) }); });
  await ctx.route(/jsdelivr|github\.io|script\.google/, (r) => r.fulfill({ contentType: TY['.html'], body: '<!doctype html><h1>가짜</h1>' }));
  d.open = async (kind, hash) => {
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
    await p.addInitScript((now) => { const real = Date.now.bind(Date), off = now - real(); Date.now = () => real() + off; }, srv.now);
    await p.goto('https://app.test/uriban/' + kind + '/' + (hash || '')); return p;
  };
  /** 선생님 앱을 새 창으로 열고 비밀번호와 OTP 로 로그인 */
  d.login = async (hash, pw = PW) => {
    srv.advance(61000); const p = await d.open('t', hash); await p.waitForSelector('input[type=password]');
    await p.fill('input[type=password]', pw); await p.locator('form input:not([type=password])').first().fill(totp(srv.otpSecret, srv.now));
    if (!await until(async () => !!(await p.$('#side a[data-k="#home"]')) && !(await p.$('.login')))) throw new Error('로그인 못 함 : ' + await text(p));
    return p;
  };
  return d;
}
const end = async (p, w) => { check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), w + ' : 옆으로 넘치지 않음'); check(!p.errors.length, w + ' : 오류 없음 ' + p.errors.join(' / ')); };
const KIDS = [[3, '새세나', '30105'], [1, '새하나', '20301'], [2, '새두리', '20302'], [4, '이나무', '30107']], ROSTER = KIDS.map((k) => k.join('\t')).join('\n'), NAMES = KIDS.map((k) => k[1]);
async function world() {
  const { srv, T } = readyClass({ hideAlerts: true });
  withSchool(srv, { subjects: ['물리학', '통합과학'], users: [['u1', '20301', '새하나', sha('a1-pass'), '물리학'], ['u2', '10215', '수업이', sha('k-pass-123'), '통합과학'], ['u0', '00000', '테스트 학생', sha('x'), '']] });
  const d0 = await device(srv), p = await d0.open('t'); await p.waitForSelector('.login'); const hash = await p.evaluate((pw) => self.UB.clientHash('teacher', pw), PW); await d0.ctx.close();
  srv.run(`var __t = teacher_(); __t.h = mac_(__t.s + '|${hash}'); saveTeacher_(__t);`);
  return { srv, T };
}
/** 화면으로 새 학년을 이름 보호로 시작한다 */
async function startYear(d, pics) {
  const p = await d.login('#settings/year'); await p.waitForSelector('#year .dotile'); await p.click('#year .dotile:has-text("새 학년")'); await p.waitForSelector('#year h2:has-text("새 학년 시작")');
  const two = p.locator('#year .two input'); await two.nth(0).fill('3'); await two.nth(1).fill('1');
  await p.click('#year summary:has-text("엑셀 없이")'); await p.fill('#year textarea', ROSTER); await p.click('#year button:has-text("이 명단으로")');
  if (pics) { check(!!(await p.$('.yrcheck:has-text("이름 보호") input:checked')), '이름 보호는 처음부터 켜져 있음'); await p.locator('.yrcheck:has-text("이름 보호")').scrollIntoViewIfNeeded(); await shot(p, 'a1-새학년-PC'); }
  await p.click('.yrcheck:has-text("위 내용을 읽었습니다") input'); await p.click('#year button:has-text("시작하기")'); await p.click('#year button:has-text("한 번 더")'); await p.waitForSelector('h2:has-text("새 학년을 시작했습니다")');
  return p;
}
/** 새 학년의 교과 계정을 화면에서 엑셀(csv)로 넣는다 : 우리 반 두 명 + 수업만 듣는 학생 */
const ACC = [['10215', '수업이', '', 'O'], ['20301', '새하나', 'O', ''], ['20302', '새두리', 'O', 'O']], accFile = (l = ACC) => ({ name: '교과.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff학번,이름,물리학,통합과학\n' + l.map((x) => x.join(',')).join('\n')) });
async function putAcc(p, pics) {
  await nav(p, '#home'); await nav(p, '#students/acc'); await p.waitForSelector('.seg label:has-text("교과 계정")'); await p.click('.seg label:has-text("교과 계정")'); await p.locator('.xls:visible input[type=file]').first().setInputFiles(accFile()); await p.waitForSelector('.xprev');
  if (pics) { check(/새 계정 3/.test(await text(p)) && /이 기기에만 저장/.test(await text(p)), '교과 계정 엑셀 : 새 계정 3명, 이름은 이 기기에만'); await shot(p, 'a6-교과계정-PC'); }
  await p.click('button:has-text("3명 넣기")'); return until(async () => /수업이/.test(await text(p, '#acc')));
}
const plainIn = (p, names) => p.evaluate((l) => { let s = ''; for (let i = 0; i < localStorage.length; i++) s += localStorage.key(i) + localStorage.getItem(localStorage.key(i)); return l.filter((x) => s.includes(x)); }, names);
/** 서버로 보낸 글에 있는 이름 */
const leaked = (d, words) => d.sent.filter(([, raw]) => words.some((w) => raw.includes(w))).map(([a, raw]) => a + ' ' + raw.slice(0, 160));

if (!ONLY || ONLY === '시작' || ONLY === '선생님') {
  const { srv, T } = await world(), d = await device(srv), p = await startYear(d, true); await p.click('a[href="#students"] >> nth=0'); await nav(p, '#students'); await p.waitForSelector('h2:has-text("이름 보호 켜짐")');
  const rows = await until(async () => { const l = await p.$$eval('table.t tbody tr', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' '))); return l.some((x) => /새하나/.test(x)) && l; });
  check(!!rows && /새하나 20301/.test(rows[0]) && /새두리 20302/.test(rows[1]) && /새세나 30105/.test(rows[2]) && /이나무 30107/.test(rows[3]), '명단 : 번호 차례로 이름과 학번이 보임'); check(/4명/.test(await text(p, '.card:has(h2:has-text("이름 보호"))')), '이 기기에 이름 4명'); await shot(p, 'a2-명단-PC');
  check(!leaked(d, NAMES).length, '새 학년 : 서버로 보낸 글에 이름이 없음 ' + leaked(d, NAMES).join(' / ')); const book = JSON.stringify(srv.books.get(srv.props.get('sheet')).sheets.map((s) => s.data)); check(![...NAMES, '20301', '30105'].some((x) => book.includes(x)), '시트에 이름과 학번이 없음');
  check(!(await plainIn(p, NAMES)).length && !(await plainIn(p, ['20301'])).length, '기기 저장 공간에 풀린 이름 · 학번이 없음 ' + await plainIn(p, NAMES));
  check(await putAcc(p, true), '교과 계정을 엑셀로 넣음'); check(!leaked(d, [...NAMES, '수업이']).length, '교과 계정 : 서버로 보낸 글에 이름이 없음 ' + leaked(d, [...NAMES, '수업이']).join(' / '));
  const school = JSON.stringify(srv.school.users.data.filter((r) => r[0] === '고유값' || /^S-/.test(r[1]))); check(!/새하나|수업이|20301|10215/.test(school) && (school.match(/"S-/g) || []).length === 3, '계정 시트의 새 학년 줄에도 이름과 학번이 없음');
  const acc = await text(p, '#acc'); check(/수업이/.test(acc) && /10215/.test(acc) && /우리 반 1번/.test(acc), '교과 계정 : 학번과 이름, 우리 반 1번 표시');
  await end(p, '명단 PC');
  if (!ONLY || ONLY === '선생님') {
    // 학생들이 학번으로 들어와서 쓴 것이 선생님 화면에는 이름으로
    const s1 = S(studentLogin(srv, '20301')).token, k0 = S(srv.call('login', { sid: '10215', h: 'x', sh: sha('1234') })).token, k1 = S(srv.call('password', { sh: sha('kk-22-pass') }, k0)).token, day = srv.run('today_()');
    S(srv.call('chatSend', { text: '선생님 안녕하세요' }, s1)); srv.advance(2000); S(srv.call('chatSend', { text: '수업 질문입니다' }, k1)); S(srv.call('attReqSend', { date: day, type: '지각', why: '질병', text: '병원' }, s1));
    await p.evaluate(() => UB.stale('t.')); await nav(p, '#chat'); check(await until(async () => /새하나/.test(await text(p)) && /수업이/.test(await text(p))), '대화 목록 : 우리 반 · 수업 학생 이름'); await p.click('a.row:has-text("새하나")'); check(await until(async () => /안녕하세요/.test(await text(p))), '대화 열기'); check(/#chat\/20301/.test(p.url()), '주소도 예전처럼 학번');
    await p.fill('.cin', '새하나 학생, 내일 봐요'); await p.press('.cin', 'Enter'); check(await until(async () => S(srv.call('chat', {}, s1)).list.some((m) => /내일 봐요/.test(m.text))), '답장이 학생에게 감 (학생에게 보내는 글은 쓴 그대로)'); d.sent = d.sent.filter((x) => x[0] !== 't.chatSend');
    await nav(p, '#att'); check(await until(async () => /1번 새하나/.test(await text(p))), '출결 : 번호와 이름'); await shot(p, 'a3-출결-PC');
    await nav(p, '#one/20301'); check(await until(async () => /1번 새하나/.test(await text(p)) && /학번 20301/.test(await text(p))), '한 명 모아 보기'); await shot(p, 'a4-모아보기-PC');
    // 상담 기록 : 글 속의 이름도 토큰으로 저장되고, 볼 때는 이름
    await nav(p, '#counsel'); await p.waitForSelector('main'); await p.evaluate(async (day) => { await UB.api('t.crecSave', { row: { sid: '20302', date: day, text: '새하나와 다툼. 새두리는 화해하고 싶어 함' } }); }, day);
    const raw = srv.run(`JSON.stringify(rows_('crecs'))`); check(!/새하나|새두리/.test(raw) && /@S-/.test(raw), '상담 글 속의 이름 : 서버에는 토큰'); const back = await p.evaluate(async () => (await UB.api('t.crecs')).list[0]); check(back.text === '새하나와 다툼. 새두리는 화해하고 싶어 함' && back.sid === '20302' && back.no === 2 && back.name === '새두리', '다시 볼 때는 이름 그대로');
    // 공지 대상 고르기 · 제출함 · 알림 · 찾기
    await nav(p, '#n/new'); await until(async () => (await p.$$('main input, main textarea')).length > 1); const sent = await p.evaluate(async () => { const r = await UB.api('t.noticeSave', { notice: { title: '골라서', body: 'x', pick: { who: 's', sids: ['20301', '10215'] } } }); const id = (r.notice || r.row || r).id || (await UB.api('t.notices')).list[0].id; return (await UB.api('t.noticeStatus', { id })).people.map((x) => [x.sid, x.name, x.no]); });
    check(JSON.stringify(sent) === JSON.stringify([['20301', '새하나', 1], ['10215', '수업이', 0]]), '고른 학생에게 공지 : ' + JSON.stringify(sent)); check(S(srv.call('notices', {}, s1)).list.some((n) => n.title === '골라서'), '고른 학생에게 보임');
    const col = await p.evaluate(async (day) => { await UB.api('t.collectSave', { row: { title: '회신', due: day } }); const c = (await UB.api('t.collects')).list[0]; const r = await UB.api('t.collectMark', { id: c.id, marks: { 20302: 'O' } }); const g = (await UB.api('t.collects')).groups; return [Object.keys(r.row.done), Object.values(g)[0].map((x) => x.no)]; }, day); check(col[0].join() === '20302' && col[1].join() === '1,2,3,4', '제출함 : 표시와 번호 차례 ' + JSON.stringify(col));
    // 전화 : 이 기기에만
    await nav(p, '#att'); await p.click('button:has-text("학부모 전화번호 넣기")'); await p.waitForSelector('.telform'); check(/이 기기에만 잠가서/.test(await text(p, '.modal')), '전화 넣는 창의 안내'); await p.fill('.telform input[type=tel] >> nth=0', '01011112222'); await p.fill('.telform input[type=text] >> nth=0', '어머니'); await p.click('.telform button[type=submit]');
    check(await until(async () => !!(await p.$('a.call[href="tel:01011112222"]')) && /어머니께 전화/.test(await text(p))), '출결 화면의 전화 단추'); check(!d.sent.some((x) => /1111/.test(x[1])), '학부모 전화 : 서버로 보내지 않음');
    // 이름 고치기
    await nav(p, '#students'); await p.waitForSelector('#acc'); await p.click('button[aria-label="새두리 관리"]'); await p.fill('.modal input:not([inputmode])', '새둘이'); await p.click('.modal button:has-text("저장")'); check(await until(async () => /새둘이/.test(await text(p)) && !/새두리/.test(await text(p))), '이름 고치기'); check(!leaked(d, [...NAMES, '새둘이']).length, '여기까지 서버로 보낸 글에 이름이 없음 ' + leaked(d, [...NAMES, '새둘이']).join(' / '));
    // 화면 보기 : 학생이 보는 그대로 (학번)
    await nav(p, '#view/20301/s'); const f = await until(async () => /20301/.test(await p.frameLocator('iframe.vframe').locator('#who').textContent({ timeout: 1500 }))); check(!!f, '화면 보기 : 학생 화면에는 자기 학번'); await shot(p, 'a5-화면보기-PC'); await end(p, '선생님 PC');
    // 새로 고침 → 그대로, 창을 닫고 다시 로그인 → 비밀번호로 이름표가 열림
    await nav(p, '#students'); await p.reload(); check(await until(async () => /새둘이/.test(await text(p))), '새로 고침해도 그대로'); await p.close(); const q0 = await d.open('t', '#students'); await q0.waitForSelector('.login'); check(!(await plainIn(q0, [...NAMES, '새둘이', '010-1111'])).length && !/새하나|20301/.test(await q0.evaluate(() => JSON.stringify(sessionStorage))), '창을 닫으면 잠근 것만 남음'); await q0.close();
    const q = await d.login('#students'); check(await until(async () => /새둘이/.test(await text(q)) && /이름 보호 켜짐/.test(await text(q))), '다시 로그인하면 이름이 바로 보임 (파일을 다시 고르지 않음)');
    // 비밀번호 바꾸기 → 새 비밀번호로 열림
    await nav(q, '#settings/me'); await q.waitForSelector('input[autocomplete=new-password]'); await q.fill('main input[autocomplete=current-password]', PW); await q.fill('input[autocomplete=new-password]', 'new-teacher-pass-9'); await q.click('button:has-text("비밀번호 바꾸기")'); await until(async () => q.evaluate(() => !document.querySelector('input[autocomplete=new-password]').value)); await q.close();
    const r = await d.login('#students', 'new-teacher-pass-9'); check(await until(async () => /새둘이/.test(await text(r))), '비밀번호를 바꾼 뒤에도 열림'); const w = r.locator('button:has-text("이 기기에서 이름 지우기")'); await w.click(); await r.click('button:has-text("한 번 더")'); check(await until(async () => /이름표가 없습니다|일부만/.test(await text(r))), '이 기기에서 이름 지우기'); await end(r, '다시 로그인');
  }
  await d.ctx.close();
}
if (!ONLY || ONLY === '기기') {
  const { srv } = await world(), d1 = await device(srv); await putAcc(await startYear(d1)); await d1.ctx.close();
  for (const [w, size] of [['다른PC', PC], ['아이패드', IPAD], ['폰', PHONE]]) {
    const d = await device(srv, size), p = size === PC ? await d.login('#students') : await (async () => { srv.advance(61000); const x = await d.open('t', '#students'); await x.fill('input[type=password]', PW); await x.locator('form input:not([type=password])').first().fill(totp(srv.otpSecret, srv.now)); return x; })();
    check(await until(async () => /이 기기에는 이름표가/.test(await text(p)) && /S-[A-Z2-9]{7}/.test(await text(p))), w + ' : 이름표가 없으면 토큰과 안내'); await shot(p, 'b1-이름표없음-' + w);
    await p.locator('.xls:visible input[type=file]').first().setInputFiles({ name: '명단.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff번호,이름,학번,학부모 전화\n' + [...KIDS].sort((a, c) => a[0] - c[0]).map((k) => k.join(',') + (k[0] === 1 ? ',어머니 010-3333-4444' : ',')).join('\n')) });
    check(await until(async () => /새하나/.test(await text(p)) && /일부만 있습니다/.test(await text(p)) && /토큰으로 보임 1명/.test(await text(p))), w + ' : 명단 파일을 고르면 우리 반 이름이 바로 보임 (수업만 듣는 학생 1명 남음)'); check(!(await p.$('.xprev')), w + ' : 넣기 단추를 누르지 않아도 됨');
    check(await p.evaluate(async () => Object.keys((await UB.api('t.tels')).tels).join()) === '20301', w + ' : 파일의 학부모 전화도 되살아남');
    await p.click('.seg label:has-text("교과 계정")'); await p.locator('.xls:visible input[type=file]').first().setInputFiles(accFile()); check(await until(async () => /이름 보호 켜짐/.test(await text(p)) && /수업이/.test(await text(p)) && !/S-[A-Z2-9]{7}/.test(await text(p))), w + ' : 교과 계정 파일을 고르면 수업 학생 이름도 보임'); check(S(srv.call('t.accounts', {}, await p.evaluate(() => UB.token()))).list.length === 3, w + ' : 계정이 겹쳐 생기지 않음'); check(S(srv.call('t.students', {}, await p.evaluate(() => UB.token()))).list.length === 4, w + ' : 학생이 겹쳐 생기지 않음'); check(!leaked(d, [...NAMES, '3333']).length, w + ' : 서버로 보낸 글에 이름 · 전화가 없음'); await shot(p, 'b2-이름표만듦-' + w); await end(p, w); await d.ctx.close();
  }
}
if (!ONLY || ONLY === '학생') {
  const { srv } = await world(), d1 = await device(srv); await startYear(d1); await d1.ctx.close(); const tok = S(srv.call('t.tokens', { sids: ['20301', '20302'] }, srv.run(`issue_('t', 't', teacher_().v)`))).toks;
  const d = await device(srv, PHONE); let p = await d.open('s'); await p.fill('input[autocomplete=username]', '20301'); await p.fill('input[type=password]', '1234'); await shot(p, 'c1-학생로그인-폰'); await p.click('.login button[type=submit]');
  await p.waitForSelector('input[autocomplete=new-password]'); check(/^20301$/.test((await text(p, '#who')).trim()), '학생 : 예전처럼 학번 + 1234 로 들어오고, 위에는 내 학번'); const pws = p.locator('input[autocomplete=new-password]'); for (let i = 0; i < await pws.count(); i++) await pws.nth(i).fill('mypass-77'); await p.click('main button[type=submit]');
  check(await until(async () => !(await p.$('input[autocomplete=new-password]'))), '새 비밀번호 정하기'); await nav(p, '#home'); await p.waitForTimeout(400); check(!/S-[A-Z2-9]{7}/.test(await text(p, 'body')), '홈에 토큰이 보이지 않음'); await shot(p, 'c2-학생홈-폰');
  await nav(p, '#chat'); await p.waitForSelector('main textarea'); await p.fill('main textarea', '질문 있어요'); await p.click('main button:has-text("보내기")'); check(await until(async () => /질문 있어요/.test(await text(p))), '대화 보내기'); await p.close();
  p = await d.open('s'); check(await until(async () => /^20301$/.test((await text(p, '#who')).trim())), '창을 닫았다 열어도 로그인 그대로'); await nav(p, '#pw'); await p.waitForSelector('input[autocomplete=current-password]'); await p.fill('input[autocomplete=current-password]', 'mypass-77'); const pw2 = p.locator('input[autocomplete=new-password]'); for (let i = 0; i < await pw2.count(); i++) await pw2.nth(i).fill('mypass-88'); await p.click('main button[type=submit]'); check(await until(async () => d.got.filter((x) => x[0] === 'password').length === 2 && /"ok":true/.test(d.got.filter((x) => x[0] === 'password')[1][1])), '비밀번호 다시 바꾸기'); await end(p, '학생 폰');
  const e = await device(srv, PHONE), q = await e.open('s'); await q.fill('input[autocomplete=username]', '20301'); await q.fill('input[type=password]', 'mypass-88'); await q.click('.login button[type=submit]'); check(await until(async () => /^20301$/.test((await text(q, '#who')).trim()) && !(await q.$('.login'))), '다른 기기에서도 학번 + 새 비밀번호로 로그인');
  // 기기가 학번을 잊어버렸으면 다시 로그인
  await q.evaluate(async () => { localStorage.removeItem('uriban:s:hak'); const c = await caches.open('uriban-s-log'); await c.delete('hak'); }); await q.reload(); check(await until(async () => !!(await q.$('.login'))), '학번을 잊은 기기는 다시 로그인'); await e.ctx.close();
  const code = parentCode(srv, tok['20301']); const f = await device(srv, PHONE), m = await f.open('p', '#p=' + code); check(await until(async () => (await text(m, '#who')).trim() === '학부모'), '학부모 : 링크로 들어옴'); await m.waitForTimeout(400); check(!/S-[A-Z2-9]{7}/.test(await text(m, 'body')), '학부모 화면에 토큰이 보이지 않음'); await shot(m, 'c3-학부모홈-폰'); await nav(m, '#att'); await m.waitForTimeout(300); await shot(m, 'c4-학부모출결-폰'); await end(m, '학부모 폰'); await f.ctx.close(); await d.ctx.close();
}
if (!ONLY || ONLY === '수업') {
  const { srv } = await world(), d1 = await device(srv); await putAcc(await startYear(d1)); await d1.ctx.close(); const d = await device(srv, PHONE), p = await d.open('s'); await p.fill('input[autocomplete=username]', '10215'); await p.fill('input[type=password]', '1234'); await p.click('.login button[type=submit]');
  await p.waitForSelector('input[autocomplete=new-password]'); const np = p.locator('input[autocomplete=new-password]'); for (let i = 0; i < await np.count(); i++) await np.nth(i).fill('kpass-99'); await p.click('main button[type=submit]'); await until(async () => !(await p.$('input[autocomplete=new-password]')));
  check(await until(async () => /^10215$/.test((await text(p, '#who')).trim())), '수업만 듣는 학생 : 학번 + 1234 로 들어와 새 비밀번호를 정함'); await nav(p, '#home'); await until(async () => /에세이|실험|학업/.test(await text(p))); await shot(p, 'd1-수업학생-폰'); const url = await p.evaluate(async () => (await UB.api('subject', { app: 'assess' })).url); check(/sso1\.assess\.S-[A-Z2-9]{7}\./.test(url) && !/10215/.test(url), '교과 앱 링크는 토큰으로'); await nav(p, '#more'); check(await until(async () => /수업 학생 · 10215/.test(await text(p)) && !/10215 10215/.test(await text(p))), '더보기의 내 학번'); await end(p, '수업 학생 폰'); await d.ctx.close();
}
if (!ONLY || ONLY === '끔') {
  // 켜지 않은 지금 학년 : 아무것도 달라지지 않는다
  const { srv } = await world(), d = await device(srv), p = await d.login('#students'); check(await until(async () => /김하나/.test(await text(p))), '켜지 않은 학년 : 이름 그대로'); check(!/이름 보호|토큰/.test(await text(p)), '새 안내가 끼어들지 않음'); check(!(await p.evaluate(() => localStorage.getItem('uriban:t:names'))), '이름표를 만들지 않음'); check(!d.sent.some((x) => x[0] === 't.tokens'), '토큰을 묻지 않음'); await end(p, '끔'); await d.ctx.close();
}
await b.close();
console.log(fail.length ? '\n✗ 안 된 것 ' + fail.length + '\n' + fail.join('\n') : '\n모두 통과'); process.exit(fail.length ? 1 : 0);
