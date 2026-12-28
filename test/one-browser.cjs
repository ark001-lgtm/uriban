/* 화면 시험은 모두 브라우저 하나를 같이 쓴다 (2026-12-28 : 크롬을 새로 띄울 때마다 Windows 로그인 실패가 쌓여 계정이 잠길 수 있다,
 *   Chromium 541310282 · anthropics/claude-code 114083).
 *  · run-ui.mjs 가 하나를 띄우고 주소를 UB_WS 로 넘기면 거기에 붙는다 (close 는 자기 창만 닫는다)
 *  · 시험 하나만 따로 돌릴 때는 여기서 하나 띄운다. 띄우기 전에 로그인 실패 횟수를 보고 3 이상이면 띄우지 않는다
 *  · 쓰는 법 : const { chromium } = require('.../one-browser.cjs'); const b = await chromium.launch();   (넣은 설정은 무시한다) */
const { createRequire } = require('node:module'), { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const pw = createRequire('C:/Users/user/work/test/package.json')('playwright-core').chromium;
const OFF = '--disable-features=AutofillAiWalletPrivatePasses,AutofillAmbientAutofill';   // 실행 설정의 맨 끝에 : 같은 것이 여러 개면 마지막만 듣는다
const LIMIT = 3;
/** Windows 로그인 실패 횟수 */
function failures() {
  return Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', '([ADSI]("WinNT://./" + $env:USERNAME + ",user")).BadPasswordAttempts.Value'], { encoding: 'utf8' }).trim());
}
function guard() {
  const n = failures();
  if (!(n < LIMIT)) throw new Error('Windows 로그인 실패가 ' + n + '번이라 브라우저를 띄우지 않습니다. 선생님께 알리세요.');
  return n;
}
/** 화면 없는 전용 브라우저(chromium_headless_shell)가 있으면 그것을, 없으면 설치된 크롬을 */
function options() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ms-playwright');
  let shell = '';
  try {
    for (const d of fs.readdirSync(root).filter((x) => /^chromium_headless_shell-/.test(x)).sort()) for (const s of fs.readdirSync(path.join(root, d))) {
      for (const f of ['headless_shell.exe', 'chrome-headless-shell.exe']) { const p = path.join(root, d, s, f); if (fs.existsSync(p)) shell = p; }
    }
  } catch { /* 받아 둔 것이 없다 */ }
  return { executablePath: shell || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: [OFF] };
}
module.exports = {
  failures, guard, options, LIMIT, server: () => { guard(); return pw.launchServer(options()); },
  chromium: { launch: () => { if (process.env.UB_WS) return pw.connect(process.env.UB_WS); guard(); return pw.launch(options()); } },
};
