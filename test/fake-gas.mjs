// 가짜 구글 Apps Script : 서버 코드(gas/*.js)를 Node 에서 그대로 돌려 본다.
//  시트 · 기억(Cache) · 스크립트 속성 · 잠금 · Utilities · 드라이브 · 자동 일 · 바깥 요청(알림 서비스 · 나이스)을 흉내 낸다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const GAS = new URL('../gas/', import.meta.url);
export const gasFiles = () => fs.readdirSync(GAS).filter((f) => f.endsWith('.js')).sort();
export const readGas = (f) => fs.readFileSync(new URL(f, GAS), 'utf8');

const signedOnly = (bytes) => {
  for (const b of bytes) if (!Number.isInteger(b) || b < -128 || b > 127) throw new Error('Apps Script 바이트가 아님 : ' + b);
  return Buffer.from(bytes.map((b) => b & 255));
};
const toSigned = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b));
const bytesOf = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : signedOnly(v));

class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) { const v = (this.sheet.data[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); }
      out.push(row);
    }
    return out;
  }
  setValues(v) {
    if (v.length !== this.nr || v.some((row) => row.length !== this.nc)) throw new Error('setValues 크기가 다름');
    if (this.r - 1 + this.nr > this.sheet.max) throw new Error('시트의 줄 수를 넘음');
    dirty = true;
    v.forEach((row, i) => row.forEach((x, j) => {
      const d = this.sheet.data;
      while (d.length < this.r + i) d.push([]);
      d[this.r - 1 + i][this.c - 1 + j] = x;
    }));
    return this;
  }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
}
let sheetReads = 0, dirty = false;   // dirty : 시트에 썼지만 아직 flush 하지 않은 것이 있음 (구글은 모아 두었다가 나중에 쓴다)
class Sheet {
  constructor(name) { this.name = name; this.data = []; this.max = 1000; }
  getName() { return this.name; }
  getLastRow() { let n = 0; this.data.forEach((row, i) => { if (row && row.some((v) => v !== '' && v !== undefined && v !== null)) n = i + 1; }); return n; }
  getLastColumn() { let n = 0; this.data.forEach((row) => row && row.forEach((v, j) => { if (v !== '' && v !== undefined && v !== null) n = Math.max(n, j + 1); })); return n; }
  getMaxRows() { return this.max; }
  insertRowsAfter(at, n) { if (at !== this.max) throw new Error('맨 뒤에만'); this.max += n; return this; }
  getMaxColumns() { return Math.max(26, this.getLastColumn()); }
  getDataRange() { sheetReads++; return new Range(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)); }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  setFrozenRows() { return this; }
  protect() { const s = this; const p = { setDescription() { return p; }, setWarningOnly(v) { s.warn = v; return p; } }; return p; }
  deleteRow(i) { this.deleteRows(i, 1); }
  deleteRows(i, n) { if (i < 1 || i + n - 1 > this.max) throw new Error('없는 줄'); if (n >= this.max) throw new Error('모든 줄을 지울 수 없음'); dirty = true; this.data.splice(i - 1, n); this.max -= n; }
  getMaxColumns() { return this.maxC || 26; }
  insertColumnsAfter(at, n) { if (at !== this.getMaxColumns()) throw new Error('맨 뒤에만'); this.maxC = at + n; return this; }
  clear() { this.data = []; return this; }
}
class Book {
  constructor(id, name) { this.id = id; this.name = name; this.sheets = [new Sheet('시트1')]; }
  getId() { return this.id; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n) { if (this.getSheetByName(n)) throw new Error('같은 이름 탭'); const s = new Sheet(n); this.sheets.push(s); return s; }
  getSheets() { return this.sheets.slice(); }
  getName() { return this.name; }
  rename(n) { this.name = n; }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
}

/**
 * opt.push(url, n) : 알림 서비스 응답 번호 (n 은 그 주소로 몇 번째). 'throw' 면 연결 오류
 * opt.neis(url) : 나이스 응답 (객체) 또는 'throw'
 */
export function makeServer(opt = {}) {
  const props = new Map();
  const cache = new Map();
  const books = new Map();
  const files = new Map();
  const trash = new Set();
  const folders = new Map();
  const triggers = [];
  const logs = [];
  const errors = [];
  const fetched = [];
  const tries = new Map();
  let now = opt.now || Date.UTC(2027, 2, 2, 0, 0, 0);   // 2027-03-02 09:00 (서울)
  let lockDepth = 0;
  const hooks = {};
  let sheetUpdated = now;   // 드라이브가 아는 시트 수정 시각 (선생님이 직접 고친 것을 흉내 : srv.touch())
  const checkSize = (k, v) => { if (String(v).length > 9000) throw new Error('스크립트 속성 하나는 9KB 까지 : ' + k); };
  const totalSize = () => [...props].reduce((n, [k, v]) => n + k.length + v.length, 0);

  const answer = (url, r) => {
    const n = (tries.get(url) || 0) + 1; tries.set(url, n);
    fetched.push({ url, ...r });
    if (/open\.neis\.go\.kr/.test(url)) {
      const d = opt.neis ? opt.neis(url) : { RESULT: { CODE: 'INFO-200', MESSAGE: '없음' } };
      if (d === 'throw') throw new Error('나이스 연결 오류');
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify(d) };
    }
    const c = opt.push ? opt.push(url, n) : 201;
    if (c === 'throw') throw new Error('연결 오류');
    return { getResponseCode: () => c, getContentText: () => '' };
  };
  const fmt = (d, tz, p) => {
    const t = new Date((d instanceof Date ? d.getTime() : +d) + 9 * 3600e3);
    const two = (n) => ('0' + n).slice(-2);
    const map = { yyyy: t.getUTCFullYear(), MM: two(t.getUTCMonth() + 1), dd: two(t.getUTCDate()), HH: two(t.getUTCHours()), H: t.getUTCHours(), mm: two(t.getUTCMinutes()), m: t.getUTCMinutes(), ss: two(t.getUTCSeconds()) };
    return p.replace(/yyyy|MM|dd|HH|H|mm|m|ss/g, (k) => String(map[k]));
  };
  const blob = (bytes, type, name) => ({ getBytes: () => bytes.slice(), getContentType: () => type, getName: () => name });

  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  }
  const ctx = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) },
    Date: FakeDate,
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      MacAlgorithm: { HMAC_SHA_1: 'sha1' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, v) => toSigned(crypto.createHash(alg).update(bytesOf(v)).digest()),
      computeHmacSha256Signature: (v, k) => toSigned(crypto.createHmac('sha256', bytesOf(k)).update(bytesOf(v)).digest()),
      computeHmacSignature: (alg, v, k) => toSigned(crypto.createHmac(alg, bytesOf(k)).update(bytesOf(v)).digest()),
      base64Encode: (v) => bytesOf(v).toString('base64'),
      base64EncodeWebSafe: (v) => bytesOf(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
      base64DecodeWebSafe: (s) => toSigned(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      getUuid: () => crypto.randomUUID(),
      formatDate: fmt,
      sleep: (ms) => { now += ms; },
      newBlob: (bytes, type, name) => blob(toSigned(Buffer.from(bytes.map((b) => b & 255))), type, name),
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (props.has(k) ? props.get(k) : null),
      getProperties: () => Object.fromEntries(props),
      setProperty: (k, v) => { checkSize(k, v); props.set(k, String(v)); if (totalSize() > 500000) throw new Error('스크립트 속성 500KB 넘음'); },
      setProperties: (o) => { for (const [k, v] of Object.entries(o)) { checkSize(k, v); props.set(k, String(v)); } if (totalSize() > 500000) throw new Error('스크립트 속성 500KB 넘음'); },
      deleteProperty: (k) => props.delete(k),
    }) },
    LockService: { getScriptLock: () => ({
      // srv.onLock(ms) : 차례를 기다리는 동안 다른 사람의 요청이 끼어드는 것을 흉내 낸다. 'busy' 를 돌려주면 그 시간 동안 차례가 오지 않은 것
      tryLock(ms) {
        if (lockDepth > 0) throw new Error('잠금 안에서 또 잠금');
        if (hooks.onLock && hooks.onLock(ms) === 'busy') { now += ms; return false; }
        dirty = false; lockDepth++; return true;
      },
      waitLock(ms) { if (!this.tryLock(ms)) throw new Error('Lock timeout'); },
      releaseLock() { lockDepth--; if (dirty) throw new Error('시트에 다 쓰기 전에(flush) 잠금을 풂'); },
    }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => (cache.has(k) ? cache.get(k) : null),
      put: (k, v) => { if (Buffer.byteLength(String(v)) > 100000) throw new Error('기억 한 칸 100KB 넘음'); cache.set(k, String(v)); },
      putAll: (o) => { if (lockDepth > 0 && dirty && Object.keys(o).some((k) => k.startsWith('t:'))) hooks.early = Object.keys(o)[0]; for (const [k, v] of Object.entries(o)) { if (Buffer.byteLength(String(v)) > 100000) throw new Error('기억 100KB'); cache.set(k, String(v)); } },
      getAll: (ks) => Object.fromEntries(ks.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)])),
      remove: (k) => cache.delete(k),
    }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }) },
    SpreadsheetApp: {
      flush() { hooks.flushes = (hooks.flushes || 0) + 1; dirty = false; },
      create: (name) => { if (opt.create) opt.create(name); const id = 'sheet' + crypto.randomBytes(8).toString('hex'); const b = new Book(id, name); books.set(id, b); return b; },
      openById: (id) => { if (!books.has(id) || trash.has(id)) throw new Error('시트 없음'); return books.get(id); },
    },
    DriveApp: {
      createFolder: (name) => { const id = 'folder' + (folders.size + 1); folders.set(id, name); return { getId: () => id, name, isTrashed: () => trash.has(id) }; },
      getFolderById: (fid) => ({
        getId: () => fid, isTrashed: () => trash.has(fid),
        createFile: (b) => { const id = 'file' + crypto.randomBytes(10).toString('hex'); files.set(id, b); return { getId: () => id }; },
      }),
      getFileById: (id) => {
        if (books.has(id)) return { makeCopy: (name, folder) => {
          if (dirty) throw new Error('다 쓰기 전에(flush) 사본을 만듦');
          if (opt.copy) opt.copy(name);
          const cid = 'copy' + crypto.randomBytes(8).toString('hex'), b = new Book(cid, name), from = books.get(id);
          b.sheets = from.sheets.map((s) => { const n = new Sheet(s.name); n.data = s.data.map((r) => (r || []).slice()); n.max = s.max; return n; });
          b.folder = folder && folders.get(folder.getId()); books.set(cid, b); return { getId: () => cid };
        }, getLastUpdated: () => new FakeDate(sheetUpdated), setTrashed: (v) => { if (v) trash.add(id); else trash.delete(id); } };
        if (!files.has(id)) throw new Error('파일 없음');
        return { getBlob: () => files.get(id) };
      },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => {
        const make = (kind, n) => ({ create: () => { const t = { fn, n, kind, getHandlerFunction: () => fn }; triggers.push(t); return t; } });
        return {
          timeBased: () => ({ everyMinutes: (n) => make('time', n) }),
          forSpreadsheet: (ss) => { if (!ss || !books.has(ss.getId())) throw new Error('시트가 아님'); return { onEdit: () => make('edit', ss.getId()), onChange: () => make('change', ss.getId()) }; },
        };
      },
    },
    UrlFetchApp: {
      fetch: (url, r = {}) => answer(url, r),
      fetchAll: (reqs) => reqs.map((r) => { try { return answer(r.url, r); } catch (e) { return { getResponseCode: () => 0, getContentText: () => '' }; } }),
    },
    Logger: { log: (s) => logs.push(String(s)) },
  };
  vm.createContext(ctx);
  for (const f of gasFiles()) vm.runInContext(readGas(f), ctx, { filename: f });
  vm.runInContext(readGas('Push.js'), ctx, { filename: 'Push.js (다시)' });   // 읽는 차례가 바뀌어도 되는지

  const call = (action, body = {}, token) => {
    const outer = ctx.MEMO_;
    vm.runInContext('MEMO_ = {}', ctx);   // 요청마다 새 실행
    const out = ctx.doPost({ postData: { contents: JSON.stringify({ ...body, action, token }) } });
    if (lockDepth !== 0) throw new Error('잠금이 풀리지 않음');
    if (hooks.early) throw new Error('시트에 다 쓰기 전에 기억함 : ' + hooks.early);
    ctx.MEMO_ = outer;   // 다른 요청이 도는 사이에 끼어든 것이면 그 요청의 기억을 돌려준다
    return JSON.parse(out.text);
  };
  const run = (code) => { vm.runInContext('MEMO_ = {}', ctx); return vm.runInContext(code, ctx); };
  const book = () => books.get(props.get('sheet')) || [...books.values()][0];   // 앱이 지금 보는 시트 (새 학년으로 바꾸면 새 시트)
  const tab = (name) => book().getSheetByName(name);
  return {
    ctx, call, run, props, cache, hooks, logs, errors, fetched, triggers, files, book, tab, books, trash,
    get reads() { return sheetReads; },
    touch: () => { sheetUpdated = now; },
    get now() { return now; }, set now(v) { now = v; }, advance: (ms) => { now += ms; },
    devs: () => [...props.keys()].filter((k) => k.startsWith('dev:')).map((k) => JSON.parse(props.get(k))),
  };
}

/* ───────── 시험에서 쓰는 기기 쪽 흉내 ───────── */

/** 기기가 보내는 비밀번호 값 (실제 앱은 PBKDF2 20만 번. 시험에서는 빠른 것으로 같은 모양 43글자) */
export const clientHash = (sid, pw) => crypto.createHash('sha256').update('uriban/pw/v1|' + sid + '|' + pw).digest('base64url');

export function totp(secretB32, nowMs, d = 0) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, val = 0; const key = [];
  for (const ch of secretB32) { val = (val << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { key.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(nowMs / 30000) + d;
  const msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step % 2 ** 32, 4);
  const h = crypto.createHmac('sha1', Buffer.from(key)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1000000).padStart(6, '0');
}

export function fakeSub(host = 'https://fcm.googleapis.com/fcm/send/') {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  return {
    endpoint: host + crypto.randomBytes(24).toString('base64url'),
    keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') },
  };
}

/** 처음 설정 → 선생님 비밀번호 · OTP → 학생 명단까지 마친 반. { srv, T (선생님 표), roster } */
export function readyClass(opt = {}) {
  const srv = makeServer(opt);
  srv.run('setup()');
  const code = srv.logs.join('\n').match(/처음 설정 코드 : (\d{4}-\d{4})/)[1];
  let r = srv.call('tsetup', { code, h: clientHash('t', 'teacher-pass-123') });
  if (!r.ok) throw new Error(r.error);
  const b = srv.call('t.otpBegin', {}, r.token);
  r = srv.call('t.otpConfirm', { code: totp(b.secret, srv.now) }, r.token);
  if (!r.ok) throw new Error(r.error);
  const T = r.token;
  srv.otpSecret = b.secret;
  const text = opt.roster || '1\t김하나\t20301\n2\t이두리\t20302\n3\t박세나\t20303\n4\t최네모\t20304';
  r = srv.call('t.studentsPaste', { text }, T);
  if (!r.ok) throw new Error(r.error);
  const vals = { '학년': '2', '반': '3', '담임 이름': '정○○ 선생님' };
  if (!opt.hideAlerts) vals['선생님 알림 내용'] = '보임';   // 예전 시험은 알림 내용을 본다 (기본값 '숨김'은 따로 시험)
  srv.call('t.settingsSave', { values: vals }, T);
  return { srv, T };
}
export const studentLogin = (srv, sid, pw = '1234') => srv.call('login', { sid, h: clientHash(sid, pw), first: pw === '1234' ? '1234' : undefined });
export function parentCode(srv, sid) {
  const sh = srv.tab('학생');
  const head = sh.data[0];
  const row = sh.data.find((r) => String(r[head.indexOf('학번')]) === sid);
  return row[head.indexOf('학부모 코드')];
}

/** 교과 앱 계정 시트(가짜)와 SCHOOL_CONFIG 를 붙인다. key : 교사 비밀번호 해시('1234' 면 처음 값), users : [고유값, 학번, 이름, SHA-256, 수강과목] */
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const PEPPER = sha('fake-pepper');   // 비밀 열쇠 EDU_PEPPER (가짜 값)
/** 입장 링크의 서명 열쇠 : HMAC(비밀 열쇠, 'hub1|' + 교사 비밀번호 해시) */
export const hubKey = (key, pepper = PEPPER) => crypto.createHmac('sha256', pepper).update('hub1|' + (/^[0-9a-f]{64}$/.test(key) ? key : sha(key))).digest('hex');
export function withSchool(srv, { key = 'teacher-hash-x', users, pepper = PEPPER, subjects } = {}) {
  if (!/^[0-9a-f]{64}$/.test(key)) key = sha(key);
  const b = srv.ctx.SpreadsheetApp.create('계정');
  const u = b.insertSheet('edu_users');
  u.getRange(1, 1, 1, 5).setValues([['고유값', '학번', '이름', '비밀번호', '수강과목']]);
  (users || [['u1', '20301', '김하나', sha('acct-pass-1'), '물리학'], ['u2', '10101', '최수업', sha('k-pass-123'), '통합과학'], ['u3', '10102', '정처음', sha('1234'), '통합과학'],
    ['u0', '00000', '테스트 학생', sha('x'), '']]).forEach((r, i) => u.getRange(i + 2, 1, 1, 5).setValues([r]));
  const a = b.insertSheet('edu_auth_settings');
  a.getRange(1, 1, 2, 2).setValues([['key', 'value'], ['teacher_password', JSON.stringify(key)]]);
  srv.run(`SCHOOL_CONFIG = { accounts: '${b.getId()}', apps: { academic: 'https://script.google.com/macros/s/AKfycbACAD/exec', essay: 'https://script.google.com/macros/s/AKfycbESSAY/exec', experiment: 'https://script.google.com/macros/s/AKfycbEXP/exec' } }`);
  if (subjects) srv.run(`SCHOOL_CONFIG.subjects = ${JSON.stringify(subjects)}`);
  srv.run(`EDU_PEPPER_ = ${JSON.stringify(pepper || '')}`);   // 학생 비밀번호 보관 열쇠 (없으면 예전 방식)
  srv.cache.delete('school-key'); srv.cache.delete('school-users'); srv.cache.delete('school-ids');
  return (srv.school = { book: b, users: u, auth: a });
}
