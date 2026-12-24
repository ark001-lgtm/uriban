// 둘러보기 : 자료가 찬 앱의 모든 화면을 크기별로 찍고, 잘린 글 · 작은 단추 · 흐린 글씨 · 넘침을 찾는다  (2026-12-22)
//   node test/tour.mjs <사진 폴더> [선생님PC|선생님아이패드|선생님폰|학생|학부모]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readyClass, studentLogin, parentCode, withSchool } from './fake-gas.mjs';
const require = createRequire('C:/Users/user/work/test/package.json');
const { chromium } = require('playwright-core');
const OUT = process.argv[2] || 'shots'; fs.mkdirSync(OUT, { recursive: true });
const ROOT = new URL('../', import.meta.url), EXEC = 'https://exec.test/run';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const head = (n) => ({ head: [{ list_total_count: n }, { RESULT: { CODE: 'INFO-000' } }] });
const vac = []; for (let d = Date.UTC(2027, 2, 24); d <= Date.UTC(2027, 3, 9); d += 864e5) vac.push({ AA_YMD: new Date(d).toISOString().slice(0, 10).replace(/-/g, ''), EVENT_NM: '봄방학', SBTR_DD_SC_NM: '휴업일' });
const plan = [{ AA_YMD: '20270301', EVENT_NM: '삼일절', SBTR_DD_SC_NM: '공휴일' }, { AA_YMD: '20270302', EVENT_NM: '개학식' }, { AA_YMD: '20270303', EVENT_NM: '진단평가' }, { AA_YMD: '20270318', EVENT_NM: '전국연합학력평가(1,2,3학년)' }, ...vac];
const dish = ['현미밥<br/>쇠고기미역국 (5.6.16.)<br/>닭갈비 (5.6.13.15.)<br/>배추김치 (9.)<br/>요구르트 (2.)', '카레라이스 (2.5.6.)<br/>유부장국 (5.6.)<br/>깍두기 (9.)', '차조밥<br/>순두부찌개 (5.9.)<br/>고등어구이 (7.)<br/>딸기', '비빔밥 (5.6.)<br/>팽이된장국 (5.6.)<br/>오징어튀김 (6.17.)'];
const neis = (url) => {
  if (/schoolInfo/.test(url)) return { schoolInfo: [head(1), { row: [{ SCHUL_NM: '가나다고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
  const q = new URL(url).searchParams;
  if (/SchoolSchedule/.test(url)) { const l = plan.filter((r) => r.AA_YMD >= q.get('AA_FROM_YMD') && r.AA_YMD <= q.get('AA_TO_YMD')); return l.length ? { SchoolSchedule: [head(l.length), { row: l }] } : { RESULT: { CODE: 'INFO-200' } }; }
  if (/mealServiceDietInfo/.test(url)) return { mealServiceDietInfo: [head(4), { row: dish.map((d, i) => ({ MLSV_YMD: '2027030' + (i + 2), MMEAL_SC_NM: '중식', DDISH_NM: d })) }] };
  return { RESULT: { CODE: 'INFO-200' } };
};
const NAMES = ['김하나', '이두리', '박세나', '최네모', '정다섯', '강여섯', '조일곱', '윤여덟', '장아홉', '임열', '한별', '오솔', '서윤', '신비', '권하늘', '황보람', '안나래', '송이든', '류하린', '전보라', '홍시아', '고은솔', '문가람', '남궁가온'];
const { srv, T } = readyClass({ neis, roster: NAMES.map((n, i) => `${i + 1}\t${n}\t203${String(i + 1).padStart(2, '0')}`).join('\n') });
withSchool(srv, { subjects: ['물리학', '통합과학', '역학과 에너지'] });
const S = (r) => { if (!r.ok) throw new Error(r.error); return r; };
const save = (tab, row) => S(srv.call('t.save', { tab, row }, T));
S(srv.call('t.settingsSave', { values: { '나이스 인증키': 'k' } }, T));
S(srv.call('t.noticeSave', { notice: { kind: '가정통신문', title: '현장체험학습 참가 동의서', target: '전체', ack: '동의', body: '3월 20일(금) 현장체험학습을 갑니다.\n참가 여부를 3월 10일까지 알려 주세요.' } }, T));
S(srv.call('t.noticeSave', { notice: { title: '내일 진단평가 · 체육복 챙기기', target: '학생', ack: '확인', body: '1교시 국어부터 시작합니다.' } }, T));
S(srv.call('t.noticeSave', { notice: { title: '학부모 상담 주간 안내', target: '학부모', body: '3월 16일 ~ 20일' } }, T));
[['2027-03-05', '학급 회의 (반장 선거)'], ['2027-03-09', '학급 단체 사진 찍는 날'], ['2027-03-05', '청소 구역 바꾸기'], ['2027-03-16', '자리 바꾸기']].forEach(([date, title]) => save('events', { date, title }));
save('events', { date: '2027-03-04', title: '상담 준비', target: '선생님' });
[['학생 기초 조사서 걷기', '2027-03-02', true, '담임'], ['생기부 진로 희망 입력', '2027-03-12', false, '생기부'], ['학급 운영 계획서 내기', '2027-03-05', false, '담임'], ['교실 비품 신청', '', false, '']].forEach(([title, due, important, tag]) => save('todos', { title, due, important, tag }));
save('notes', { title: '학급 규칙', body: '1. 휴대폰은 아침에 걷기\n2. 지각하면 칠판 닦기' }); save('notes', { title: '학부모 총회 준비물', body: '명찰, 방명록, 물' });
[['2027-03-02', '20301', '지각', '질병'], ['2027-03-02', '20303', '결석', '질병'], ['2027-03-02', '20308', '조퇴', '질병']].forEach(([date, sid, type, reason]) => save('attendance', { date, sid, type, reason }));
S(srv.call('t.counselOpen', { date: '2027-03-04', time: '16:30', len: 20, count: 4, place: '2-3 교실' }, T));
const kim = S(studentLogin(srv, '20301')).token, park = S(studentLogin(srv, '20303')).token, mom = S(srv.call('parent', { code: parentCode(srv, '20302') })).token;
S(srv.call('counselBook', { id: S(srv.call('counsel', {}, kim)).list[0].id, topic: '진로 (간호학과) 상담' }, kim));
S(srv.call('attReqSend', { date: '2027-03-03', type: '결석', why: '아파서', text: '감기 몸살로 병원에 갑니다' }, park));
S(srv.call('chatSend', { text: '선생님, 두리가 열이 나서 오늘 병원에 들렀다 가겠습니다.' }, mom)); S(srv.call('chatSend', { text: '내일 체육복 입고 와도 되나요?' }, kim));

/* 1.9.0 : 상담 기록 · 걷을 것 · 수업 공지 */
const T9 = (a, b) => S(srv.call(a, b, T));
[['나이스', 'neis.go.kr'], ['학교 홈페이지', 'school.example.kr'], ['구글 드라이브', 'drive.google.com'], ['수행평가 채점표', 'docs.google.com/spreadsheets'], ['에듀넷', 'edunet.net'], ['업무포털', 'eduptl.kr'], ['EBSi', 'ebsi.co.kr'], ['대입정보포털 어디가', 'adiga.kr'], ['커리어넷', 'career.go.kr'], ['물리 시뮬레이션', 'phet.colorado.edu'], ['학교 메신저', 'msg.example.kr'], ['급식 신청', 'meal.example.kr']].forEach(([title, u]) => save('notes', { title, url: 'https://' + u }));
const pn = T9('t.noticeSave', { notice: { kind: '가정통신문', title: '개인정보 활용 동의서', target: '전체', paper: true, due: '2027-03-08', body: '나누어 드린 종이에 학부모 서명을 받아 3월 8일까지 내 주세요.' } }).notice;
T9('t.crecSave', { row: { sid: '20301', date: '2027-02-25', time: '16:10', topic: '진로', text: '간호학과에 관심이 많다. 화학 성적을 걱정한다.\n다음 달에 모의고사 결과를 보고 다시 이야기하기로 함.' } });
T9('t.crecSave', { row: { sid: '20301', date: '2027-02-10', topic: '건강', text: '무릎을 다쳐 체육 실기를 쉬어야 한다고 하심. 진단서는 다음 주에 보내 주시기로.', with: '학부모', way: '전화' } });
T9('t.crecSave', { row: { sid: '20305', date: '2027-02-26', topic: '교우 관계', text: '새 반에 잘 적응하고 있다. 짝과 사이가 좋다.' } });
T9('t.crecSave', { row: { sid: '10101', date: '2027-02-24', topic: '탐구 주제', text: '역학 실험 주제를 정하지 못해 자료를 알려 줌.' } });
save('attendance', { date: '2027-02-22', sid: '20301', type: '결석', reason: '질병', doc: '미제출' }); save('attendance', { date: '2027-02-23', sid: '20312', type: '조퇴', reason: '질병', doc: '미제출' });
const c9 = T9('t.collectSave', { row: { title: '현장체험학습 참가 동의서', due: '2027-03-05', target: '우리 반', share: true, note: '학부모 서명 꼭' } }).row;
T9('t.collectSave', { row: { title: '물리학 실험 보고서', due: '2027-03-09', target: '수업:물리학' } });
const m9 = {}; NAMES.forEach((n, i) => { if (i % 5 !== 1 && i % 7 !== 3) m9['203' + String(i + 1).padStart(2, '0')] = 'O'; }); m9['20304'] = '-'; T9('t.collectMark', { id: c9.id, marks: m9 });
T9('t.chatSend', { sid: '20301', who: 's', text: '내일 체육복 입고 와도 돼요.' });

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
async function open(kind, size, token, touch) {
  const ctx = await browser.newContext({ viewport: size, hasTouch: !!touch, isMobile: !!touch, locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: process.env.DARK ? 'dark' : 'light' });
  await ctx.addInitScript((now) => { const real = Date.now.bind(Date); const off = now - real(); Date.now = () => real() + off; }, srv.now);
  await ctx.route('https://app.test/**', (route) => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/uriban\//, '')); if (!p || p.endsWith('/')) p += 'index.html';
    if (p === 'common/config.js') return route.fulfill({ contentType: 'text/javascript', body: `self.UB_EXEC = '${EXEC}';` });
    const f = new URL(p, ROOT); return fs.existsSync(f) ? route.fulfill({ contentType: TYPES[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
  });
  await ctx.route(EXEC + '**', (route) => { const { action, token: tk, ...body } = JSON.parse(route.request().postData() || '{}'); route.fulfill({ contentType: 'application/json', body: JSON.stringify(srv.call(action, body, tk)) }); });
  await ctx.route(/jsdelivr|github\.io/, (r) => (/qrcode/.test(r.request().url()) ? r.continue() : r.abort()));
  await ctx.route('https://script.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>가짜 교과 앱</h1>' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.errors = []; page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.addInitScript(([k, t, tt]) => (tt ? sessionStorage : localStorage).setItem(k, t), ['uriban:' + kind + ':token', token, kind === 't']);
  return page;
}
/** 화면 안에서 찾는 것 */
const audit = () => {
  const out = [], seen = new Set(), vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  const name = (e) => (e.innerText || e.getAttribute('aria-label') || e.placeholder || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 34) + ' <' + e.tagName.toLowerCase() + (e.className && e.className.split ? '.' + e.className.trim().split(/\s+/).join('.') : '') + '>';
  const put = (k, e, v) => { const key = k + e.tagName + e.className + v; if (!seen.has(key)) { seen.add(key); out.push(k + ' ' + v + ' : ' + name(e)); } };
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const bg = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length === 3 || c[3] > 0.9)) return c; } return [255, 255, 255]; };
  const over = document.documentElement.scrollWidth - innerWidth; if (over > 1) out.push('넘침 ' + over);
  document.querySelectorAll('button, a, input, select, summary, [role=button], label.check').forEach((e) => { if (!vis(e)) return; const r = e.getBoundingClientRect(); if (r.height < 36 && !e.closest('p') && e.type !== 'checkbox' && e.type !== 'radio' && !e.classList.contains('it')) put('작음', e, Math.round(r.width) + 'x' + Math.round(r.height)); });
  document.querySelectorAll('main *, header *, nav *').forEach((e) => {
    if (!vis(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    if (px < 12) put('글씨', e, px);
    const a = lum(rgb(s.color)), b = lum(bg(e)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < 4.5 && !e.closest('[disabled]') && !e.disabled) put('흐림', e, k.toFixed(1));
    if (s.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3)) put('잘림', e, e.scrollWidth - e.clientWidth + ',' + (e.scrollHeight - e.clientHeight));
  });
  const cards = [...document.querySelectorAll('main .card')].filter(vis).map((e) => [e, e.getBoundingClientRect()]);
  cards.forEach(([e, r], i) => cards.forEach(([f, q], j) => { if (i !== j && !e.contains(f) && !f.contains(e) && q.top >= r.bottom - 1 && q.top - r.bottom < 9 && q.left < r.right && r.left < q.right) put('붙음', f, Math.round(q.top - r.bottom)); }));
  return out;
};
const PC = { width: 1920, height: 1080 }, IPAD = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };
const TP = process.env.PAGES ? process.env.PAGES.split(',') : ['home', 'n', 'chat', 'att', 'counsel', 'cal', 'todos', 'students', 'view', 'push', 'settings', 'settings/feat', 'settings/claude', 'settings/alert', 'settings/home', 'settings/menu', 'settings/look', 'settings/class', 'settings/neis', 'settings/link', 'settings/device', 'settings/me', 'settings/year', 'counsel/rec', 'one', 'one/20301', 'collect', 'collect/docs', 'subj/essay', 'todos/cal', 'todos/notes'], SP = ['home', 'n', 'cal', 'cal/meal', 'att', 'chat', 'counsel', 'alerts', 'more', 'pw'];
async function tour(label, kind, size, token, touch, pages) {
  const page = await open(kind, size, token, touch); const lines = [];
  for (const p of pages) {
    await page.goto('https://app.test/uriban/' + kind + '/#' + p); await page.waitForTimeout(250);
    await page.waitForFunction(() => !/불러오는 중/.test(document.querySelector('main').innerText), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(250);
    if (p === 'students' && size.width < 500) { await page.locator('.clst .tgl button').nth(1).click(); await page.waitForTimeout(150); }
    const f = await page.evaluate(audit); lines.push('## ' + label + ' #' + p + '  높이 ' + await page.evaluate(() => document.documentElement.scrollHeight), ...f.map((x) => '  ' + x));
    await page.screenshot({ path: path.join(OUT, label + '-' + p.replace(/\//g, '_') + '.png'), fullPage: true });
  }
  if (page.errors.length) lines.push('!! 오류 ' + page.errors.join(' | '));
  console.log(lines.join('\n'));
}
const jobs = { 선생님PC: () => tour('선생님PC', 't', PC, T, false, TP), 선생님아이패드: () => tour('선생님아이패드', 't', IPAD, T, true, TP), 선생님폰: () => tour('선생님폰', 't', PHONE, T, true, TP),
  학생: () => tour('학생', 's', PHONE, kim, true, SP), 학부모: () => tour('학부모', 'p', PHONE, mom, true, SP) };
await Promise.all(Object.entries(jobs).filter(([k]) => !process.argv[3] || process.argv[3] === k).map(([, f]) => f()));
await browser.close();
