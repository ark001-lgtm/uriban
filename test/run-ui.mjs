// 화면 시험을 브라우저 하나로 모두 돌린다
//   node test/run-ui.mjs <사진 · 기록 폴더> [고르기(정규식)] [동시에 몇 개, 기본 5]
//   node test/run-ui.mjs <폴더> --serve &        (하나 띄워 두고 주소를 <폴더>/ws.txt 에 적는다. UB_WS=$(cat …/ws.txt) 로 시험을 몇 번이고 돌린다. <폴더>/stop 을 만들면 닫는다)
//   node test/run-ui.mjs <폴더> --cmd "이름|명령" "이름|명령" …      (다른 저장소의 화면 시험도 같은 브라우저로)
// 띄우기 전 · 10초마다 · 닫은 뒤에 Windows 로그인 실패 횟수를 보고, 3 이상이면 모두 멈춘다
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const one = createRequire(import.meta.url)('./one-browser.cjs');
const OUT = process.argv[2], args = process.argv.slice(3), DIR = path.join(import.meta.dirname);
if (!OUT) { console.log('쓰는 법 : node test/run-ui.mjs <폴더> [고르기] [동시에 몇 개]'); process.exit(1); }
fs.mkdirSync(path.join(OUT, 'log'), { recursive: true });
if (args[0] === '--serve') {   // 한 번 띄운 것을 계속 쓴다
  const ws = path.join(OUT, 'ws.txt'), stopFile = path.join(OUT, 'stop'), n0 = one.failures(), s = await one.server(); fs.rmSync(stopFile, { force: true }); fs.writeFileSync(ws, s.wsEndpoint());
  console.log('띄움. 로그인 실패 횟수 (띄우기 전)', n0); let top = n0, i = 0;
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 2000)); const end = fs.existsSync(stopFile); if (!end && ++i % 5) continue;
    const n = one.failures(); if (n !== top) console.log(new Date().toLocaleTimeString('ko-KR'), '로그인 실패 횟수', n); top = Math.max(top, n);
    if (end || n >= one.LIMIT) { await s.close(); fs.rmSync(ws, { force: true }); console.log((end ? '닫음' : '✗ 실패가 많아 멈춤') + '. 가장 많을 때 ' + top + ' · 닫은 뒤 ' + one.failures()); process.exit(end ? 0 : 1); }
  }
}
let jobs = [], N = 5;
if (args[0] === '--cmd') jobs = args.slice(1).map((x) => ({ name: x.split('|')[0], cmd: x.slice(x.indexOf('|') + 1) }));
else {
  for (const f of fs.readdirSync(DIR).filter((x) => /^ui.*\.mjs$/.test(x)).sort()) {
    const base = f.slice(0, -4), src = fs.readFileSync(path.join(DIR, f), 'utf8'), parts = [...new Set([...src.matchAll(/ONLY === '([^']*)'/g)].map((m) => m[1]))].filter(Boolean);
    for (const p of parts.length ? parts : ['']) jobs.push({ name: base + (p ? '-' + p : ''), cmd: `node "${path.join(DIR, f)}"` + (/ONLY = process\.argv\[2\]/.test(src) ? '' : ` "${path.join(OUT, base)}"`) + (p ? ` "${p}"` : '') });
  }
  if (args[0]) jobs = jobs.filter((j) => new RegExp(args[0]).test(j.name));
  N = Number(args[1]) || N;
}
const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000), before = one.failures();
console.log('로그인 실패 횟수 (띄우기 전)', before);
const server = process.env.UB_WS ? null : await one.server(), env = { ...process.env, UB_WS: process.env.UB_WS || server.wsEndpoint() }, running = new Set();
let worst = before, stop = false;
const watch = setInterval(() => {
  const n = one.failures(); worst = Math.max(worst, n);
  if (n >= one.LIMIT && !stop) { stop = true; console.log('✗ 로그인 실패가 ' + n + '번 → 모두 멈춥니다'); running.forEach((c) => c.kill()); }
}, 10000);
const run = (j) => new Promise((ok) => {
  const log = path.join(OUT, 'log', j.name + '.log'), w = fs.createWriteStream(log), c = spawn(j.cmd, { shell: true, env, cwd: path.join(DIR, '..') }), s = Date.now();
  running.add(c); c.stdout.pipe(w); c.stderr.pipe(w);
  const kill = setTimeout(() => c.kill(), 170000);
  c.on('close', (code) => {
    clearTimeout(kill); running.delete(c);
    const text = fs.readFileSync(log, 'utf8'), bad = text.split('\n').filter((l) => /^\s*✗|Error:/.test(l));
    j.ok = code === 0 && !bad.length;
    console.log((j.ok ? '✓ ' : '✗ ') + j.name + ' : ' + (text.match(/✓/g) || []).length + '개, ' + Math.round((Date.now() - s) / 1000) + '초' + (j.ok ? '' : ' (끝 ' + code + ')\n    ' + bad.slice(0, 5).join('\n    ').slice(0, 900)));
    ok();
  });
});
const line = jobs.slice(); await Promise.all(Array.from({ length: Math.min(N, jobs.length) }, async () => { while (line.length && !stop) await run(line.shift()); }));
clearInterval(watch); if (server) await server.close();
const after = one.failures(), bad = jobs.filter((j) => !j.ok);
console.log(`\n묶음 ${jobs.length}개 가운데 ${jobs.length - bad.length}개 통과, ${sec()}초. 브라우저 ${server ? '1번 띄움' : '새로 띄우지 않음'}. 로그인 실패 횟수 : 앞 ${before} · 가장 많을 때 ${Math.max(worst, after)} · 뒤 ${after}`);
if (bad.length) console.log('다시 볼 것 : ' + bad.map((j) => j.name).join(', '));
process.exit(bad.length || stop ? 1 : 0);
