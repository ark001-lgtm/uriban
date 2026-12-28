// 앱 껍데기 시험 : 설치 정보 · 서비스 워커가 기억할 파일 · 화면이 부르는 파일이 모두 있는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const has = (p) => fs.existsSync(new URL(p, ROOT));

for (const app of ['s', 'p', 't']) {
  test(app + '/ : 설치 정보와 아이콘', () => {
    const m = JSON.parse(read(app + '/manifest.webmanifest'));
    assert.equal(m.id, '/uriban/' + app + '/');
    assert.equal(m.start_url, './');
    assert.equal(m.scope, './');
    assert.equal(m.display, 'standalone');
    for (const i of m.icons) assert.ok(has(app + '/' + i.src), i.src);
    assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
    assert.ok(has(app + '/icons/icon-180.png') && has(app + '/icons/badge-72.png'));
  });

  test(app + '/ : 서비스 워커가 기억할 파일이 모두 있다', () => {
    const ctx = { self: {}, importScripts() {} };
    vm.runInNewContext(read(app + '/sw.js'), ctx);
    const sw = ctx.self.UB_SW;
    assert.ok(sw.cache.startsWith(sw.prefix));
    assert.equal(sw.log, 'uriban-' + app + '-log');   // ub.js 가 로그인을 적어 두는 곳과 같아야 한다
    for (const f of sw.files) if (f !== './') assert.ok(has(app + '/' + f), f);
  });

  test(app + '/ : 화면이 부르는 파일이 있고 순서가 맞다', () => {
    const html = read(app + '/index.html');
    const ctx = { self: {}, importScripts() {} };
    vm.runInNewContext(read(app + '/sw.js'), ctx);
    const sw = ctx.self.UB_SW;
    const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map((x) => x[1]).filter((s) => !/^https:/.test(s));
    for (const s of srcs) assert.ok(has(app + '/' + s), s);
    const order = ['../common/inapp.js', '../common/config.js', '../common/ub.js', '../common/lessons.js'].concat(app === 't' ? ['../common/quick.js', '../common/xls.js', '../common/names.js', '../common/past.js'] : [], [app === 'p' ? '../s/app.js' : 'app.js']);
    assert.deepEqual(srcs, order);
    assert.ok(sw.files.includes('../common/lessons.js'), '서비스 워커가 수업 자료 화면도 기기에 둔다');
    assert.equal(sw.files.includes('../common/past.js'), app === 't', '지난 학기 화면은 선생님 앱에만');
    assert.ok(sw.files.includes(app === 'p' ? '../s/app.js' : 'app.js'));
    if (app === 't') for (const f of ['../common/quick.js', '../common/xls.js', 'win.html']) assert.ok(sw.files.includes(f), '선생님 앱 서비스 워커가 ' + f + ' 도 기기에 둔다');
    assert.match(html, new RegExp("self\\.UB = \\{ APP: '" + app + "' \\}"));
    assert.ok(html.indexOf("APP: '" + app + "'") < html.indexOf('ub.js'), 'APP 을 ub.js 보다 먼저');
    for (const l of html.matchAll(/(?:href|src)="((?!https?:|#)[^"]+)"/g)) assert.ok(has(app + '/' + l[1]), l[1]);
  });
}

test('바깥에서 불러오는 파일은 무결성 확인(SRI)을 한다', () => {
  for (const app of ['s', 'p', 't']) {
    for (const tag of read(app + '/index.html').matchAll(/<script src="https:[^>]+>/g)) {
      assert.match(tag[0], /integrity="sha384-/);
      assert.match(tag[0], /crossorigin="anonymous"/);
    }
  }
});

test('첫 주소는 학생 앱으로 · 학부모 앱은 주소가 따로 (학생 앱에는 학부모로 들어가는 길이 없다)', () => {
  assert.match(read('index.html'), /location\.replace\('s\/' \+ location\.search \+ location\.hash\)/);
  for (const f of ['s/index.html', 's/manifest.webmanifest', 'index.html']) assert.doesNotMatch(read(f).replace(/<!--[^]*?-->|\/\/.*$/gm, ''), /학부모/, f);
  assert.match(read('p/index.html'), /우리 반 학부모/);
  const a = read('s/app.js');
  assert.match(a, /var P = UB\.APP === 'p';/);
  assert.match(a, /P && \/\[#&\]p=/, '링크 코드는 학부모 앱에서만 읽는다');
  assert.doesNotMatch(a, /'pname'|=== 'q'/, '이름으로 들어오는 학부모는 없다');
});

test('화면 안의 옆 메뉴 : 한 줄 단추(nbseg · pasttabs)는 남아 있지 않다', () => {
  for (const f of ['t/app.js', 's/app.js', 'common/past.js', 'common/ub.css']) assert.doesNotMatch(read(f), /nbseg|pasttabs|ntabs/, f);
});

test('화면 파일에 Apps Script 주소 말고 다른 서버가 없다', () => {
  const cfg = read('common/config.js');
  assert.match(cfg, /self\.UB_EXEC = 'https:\/\/script\.google\.com\/macros\/s\/[^']+\/exec';/);
  for (const f of ['common/ub.js', 's/app.js', 't/app.js', 'common/sw-core.js']) {
    const urls = [...read(f).matchAll(/https?:\/\/[^\s'"`)]+/g)].map((x) => x[0]);
    for (const u of urls) if (u !== 'http://www.w3.org/2000/svg' && u !== 'https://open.neis.go.kr/') assert.match(u, /^https:\/\/(ark001-lgtm\.github\.io|script\.google\.com)/, f + ' : ' + u);   // svg 는 이름표(서버 아님), 나이스는 [설정]의 인증키 신청 안내 링크(선생님이 누를 때만 열림)
  }
});

test('학생 앱에 window.confirm · alert 가 없다 (두 번 누르기로)', () => {
  for (const f of ['s/app.js', 't/app.js', 'common/ub.js']) assert.doesNotMatch(read(f), /(^|[^.\w])(confirm|alert|prompt)\(|window\.(confirm|alert|prompt)/m, f);
});
