/**
 * Seats.js — 자리 바꾸기 (예전 학급 앱 homeroom 의 seats.js 를 Apps Script 용으로 옮김)
 *  · 교실 모양 : 설정 탭의 '자리 크기'(줄 x 칸, 칠판 쪽이 1줄), '자리 짝'(옆으로 붙은 책상 수), '자리 빈칸'
 *  · 지킬 것 (어기면 큰 벌점) : 자리 고정, 앞쪽 두 줄 (시력 등), 떨어뜨리기 (짝 · 앞뒤 · 옆 · 대각선 모두 안 됨)
 *  · 되도록 지킬 것 (작은 벌점) : 지난 두 번의 짝과 또 짝이 되지 않기
 *  · 학생이 자리보다 적으면 앞쪽부터 채우고 뒤쪽이 빈다
 *  · 방법 : 무작위로 앉힌 뒤 두 학생씩 바꿔 보며 벌점을 줄인다 (여러 번 해서 가장 좋은 것). 30명이면 몇 ms.
 *
 *  grid : 줄마다 칸의 목록. 칸 값은 학생 번호(숫자) · null(빈자리) · 'X'(앉지 않는 자리)
 */
var seatClamp_ = (n, a, b) => Math.max(a, Math.min(b, n));
var seatList_ = (s) => String(s == null ? '' : s).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
var seatOn_ = (v) => !/^(끔|x|off|아니오|no|false|0)$/i.test(String(v == null ? '' : v).trim());
var SEAT_FRONT_ROWS_ = 2;

/** 설정 탭 값 → 교실 모양과 지킬 것. warnings : 읽지 못한 설정 */
function seatLayout_(cfg) {
  const warnings = [];
  const size = String(cfg['자리 크기'] || '6x6').match(/(\d+)\s*[x×X*]\s*(\d+)/);
  if (!size) warnings.push('자리 크기를 "6x6" 처럼 쓰세요. 6x6 으로 했습니다.');
  const rows = seatClamp_(size ? +size[1] : 6, 1, 15), cols = seatClamp_(size ? +size[2] : 6, 1, 15);
  const pair = seatClamp_(parseInt(cfg['자리 짝'], 10) || 2, 1, cols);
  const inside = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols;
  const blocked = new Set();
  for (const s of seatList_(cfg['자리 빈칸'])) {
    const m = s.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m && inside(+m[1] - 1, +m[2] - 1)) blocked.add((+m[1] - 1) + '-' + (+m[2] - 1));
    else warnings.push('자리 빈칸 "' + s + '" 을(를) 읽지 못했습니다 (줄-칸).');
  }
  const fixed = new Map();
  for (const s of seatList_(cfg['자리 고정'])) {
    const m = s.match(/^(\d+)\s*[=:]\s*(\d+)\s*-\s*(\d+)$/);
    if (m && inside(+m[2] - 1, +m[3] - 1)) fixed.set(+m[1], [+m[2] - 1, +m[3] - 1]);
    else warnings.push('자리 고정 "' + s + '" 을(를) 읽지 못했습니다 (번호=줄-칸).');
  }
  const front = new Set();
  for (const s of seatList_(cfg['자리 앞쪽'])) { if (/^\d+$/.test(s)) front.add(+s); else warnings.push('자리 앞쪽 "' + s + '" 은(는) 번호가 아닙니다.'); }
  const apart = [];
  for (const s of seatList_(cfg['자리 떨어뜨리기'])) {
    const m = s.match(/^(\d+)\s*[/~&\-\s]\s*(\d+)$/);
    if (m && m[1] !== m[2]) apart.push([+m[1], +m[2]]); else warnings.push('자리 떨어뜨리기 "' + s + '" 을(를) 읽지 못했습니다 (번호/번호).');
  }
  return { rows, cols, pair, blocked, fixed, front, apart, avoid: seatOn_(cfg['자리 같은 짝 피하기'] == null ? '켬' : cfg['자리 같은 짝 피하기']), warnings };
}

/** 그 칸의 짝 칸들 (같은 줄, 같은 책상 묶음) */
function seatPartnerCols_(L, c) {
  if (L.pair < 2) return [];
  const g = Math.floor(c / L.pair), out = [];
  for (let k = g * L.pair; k < Math.min(L.cols, (g + 1) * L.pair); k++) if (k !== c) out.push(k);
  return out;
}

/** 자리 배치 → 짝 쌍들 ('작은번호|큰번호') */
function seatPairs_(grid, L) {
  const out = new Set();
  grid.forEach((row) => row.forEach((a, c) => {
    if (typeof a !== 'number') return;
    for (const k of seatPartnerCols_(L, c)) { const b = row[k]; if (typeof b === 'number' && a < b) out.add(a + '|' + b); }
  }));
  return out;
}

/** 지금 배치가 무엇을 어겼는지 (선생님께 보여 줄 말) */
function seatProblems_(grid, L, prevPairs, names) {
  const pos = new Map();
  grid.forEach((row, r) => row.forEach((v, c) => { if (typeof v === 'number') pos.set(v, [r, c]); }));
  const nm = (n) => n + '번' + (names && names[n] ? ' ' + names[n] : '');
  const out = [];
  for (const [n, [r, c]] of L.fixed) { const p = pos.get(n); if (p && (p[0] !== r || p[1] !== c)) out.push(nm(n) + ' : 고정 자리(' + (r + 1) + '-' + (c + 1) + ')가 아님'); }
  for (const n of L.front) { const p = pos.get(n); if (p && p[0] >= SEAT_FRONT_ROWS_) out.push(nm(n) + ' : 앞 두 줄이 아님'); }
  for (const [a, b] of L.apart) {
    const pa = pos.get(a), pb = pos.get(b);
    if (pa && pb && Math.abs(pa[0] - pb[0]) <= 1 && Math.abs(pa[1] - pb[1]) <= 1) out.push(nm(a) + ' · ' + nm(b) + ' : 가까이 앉음');
  }
  if (L.avoid && prevPairs) for (const p of seatPairs_(grid, L)) if (prevPairs.has(p)) { const [a, b] = p.split('|').map(Number); out.push(nm(a) + ' · ' + nm(b) + ' : 지난번에도 짝'); }
  return out;
}

/**
 * 자리 섞기
 *  nos : 앉힐 학생 번호들, history : 지난 배치들 (최근 것 먼저), rand : 0~1 난수 함수 (시험에서는 정해진 것)
 *  → { grid, score, problems, warnings }
 */
function seatShuffle_(nos, L, history, rand, names) {
  rand = rand || Math.random;
  const warnings = L.warnings.slice();
  const seats = [];
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (!L.blocked.has(r + '-' + c)) seats.push([r, c]);
  if (nos.length > seats.length) throw new Error('자리가 ' + (nos.length - seats.length) + '개 모자랍니다. 설정 탭의 자리 크기 · 자리 빈칸을 고치세요.');
  const have = new Set(nos);
  for (const n of L.front) if (!have.has(n)) warnings.push('자리 앞쪽 : ' + n + '번 학생이 명단에 없습니다.');
  for (const [a, b] of L.apart) for (const n of [a, b]) if (!have.has(n)) warnings.push('자리 떨어뜨리기 : ' + n + '번 학생이 명단에 없습니다.');

  // 고정 자리 먼저
  const fixedAt = new Map(), taken = new Set();
  for (const [n, [r, c]] of L.fixed) {
    const k = r + '-' + c;
    if (!have.has(n)) { warnings.push('자리 고정 : ' + n + '번 학생이 명단에 없습니다.'); continue; }
    if (L.blocked.has(k)) { warnings.push('자리 고정 : ' + n + '번의 자리(' + (r + 1) + '-' + (c + 1) + ')가 빈칸으로 되어 있습니다.'); continue; }
    if (taken.has(k)) { warnings.push('자리 고정 : ' + (r + 1) + '-' + (c + 1) + ' 에 두 명을 고정했습니다.'); continue; }
    fixedAt.set(n, [r, c]); taken.add(k);
  }
  const movable = nos.filter((n) => !fixedAt.has(n));
  // 앉을 자리 : 고정 자리를 빼고 앞쪽부터 (뒤쪽이 빈다)
  const open = seats.filter(([r, c]) => !taken.has(r + '-' + c)).slice(0, movable.length);

  const prev = new Set();
  for (const g of (history || []).slice(0, 2)) for (const p of seatPairs_(g, L)) prev.add(p);
  const apartPairs = L.apart.filter(([a, b]) => have.has(a) && have.has(b));
  const front = [...L.front].filter((n) => have.has(n) && !fixedAt.has(n));

  const pos = new Map();
  const at = new Map(); // 'r-c' → 번호
  const score = () => {
    let s = 0;
    for (const n of front) if (pos.get(n)[0] >= SEAT_FRONT_ROWS_) s += 50;
    for (const [a, b] of apartPairs) { const pa = pos.get(a), pb = pos.get(b); if (Math.abs(pa[0] - pb[0]) <= 1 && Math.abs(pa[1] - pb[1]) <= 1) s += 100; }
    if (L.avoid && prev.size) {
      for (const [n, [r, c]] of pos) for (const k of seatPartnerCols_(L, c)) {
        const m = at.get(r + '-' + k);
        if (m != null && n < m && prev.has(n + '|' + m)) s += 1;
      }
    }
    return s;
  };
  const place = (n, p) => { pos.set(n, p); at.set(p[0] + '-' + p[1], n); };
  const shuffled = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let best = null;
  for (let attempt = 0; attempt < 40 && !(best && best.score === 0); attempt++) {
    pos.clear(); at.clear();
    for (const [n, p] of fixedAt) place(n, p);
    // 앞쪽 학생은 앞 두 줄 자리에 먼저
    const frontSeats = shuffled(open.filter(([r]) => r < SEAT_FRONT_ROWS_));
    const order = shuffled(movable);
    const fs = order.filter((n) => front.includes(n)), rest = order.filter((n) => !front.includes(n));
    const used = new Set();
    fs.forEach((n, i) => { if (frontSeats[i]) { place(n, frontSeats[i]); used.add(frontSeats[i].join('-')); } });
    const left = shuffled(open.filter((p) => !used.has(p.join('-'))));
    fs.filter((n) => !pos.has(n)).concat(rest).forEach((n, i) => place(n, left[i]));
    // 두 명씩 바꿔 보며 벌점 줄이기
    let s = score();
    for (let i = 0; i < 400 && s > 0 && movable.length > 1; i++) {
      const a = movable[Math.floor(rand() * movable.length)], b = movable[Math.floor(rand() * movable.length)];
      if (a === b) continue;
      const pa = pos.get(a), pb = pos.get(b);
      place(a, pb); place(b, pa);
      const s2 = score();
      if (s2 <= s) s = s2; else { place(a, pa); place(b, pb); }
    }
    if (!best || s < best.score) best = { score: s, pos: new Map(pos) };
  }
  const grid = [];
  for (let r = 0; r < L.rows; r++) { const row = []; for (let c = 0; c < L.cols; c++) row.push(L.blocked.has(r + '-' + c) ? 'X' : null); grid.push(row); }
  for (const [n, [r, c]] of best.pos) grid[r][c] = n;
  return { grid, score: best.score, problems: seatProblems_(grid, L, prev, names), warnings };
}

/** 시트 '자리' 탭의 칸 글 → 번호 · 이름 ('3 박세나', '박세나', 'X', '') */
function seatCell_(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  if (/^[xX×]$/.test(s)) return 'X';
  const m = s.match(/^(\d+)\s*(?:번)?\s*(.*)$/);
  return m ? { no: +m[1], name: m[2].trim() } : { no: 0, name: s };
}

/** 배치 ↔ 글 ('자리 기록' 탭) : 줄은 /, 칸은 쉼표, 빈자리 -, 앉지 않는 자리 X. 예 : 3,15,-,X/7,1,2,- */
function seatText_(grid) {
  if (!grid) return '';
  return grid.map((row) => row.map((v) => (v === 'X' ? 'X' : typeof v === 'number' ? String(v) : '-')).join(',')).join('/');
}
function seatParse_(text) {
  const s = String(text || '').trim();
  if (!/^[\dX,\-/\s]+$/.test(s)) return null;
  return s.split('/').map((row) => row.split(',').map((v) => { v = v.trim(); return v === 'X' ? 'X' : /^\d+$/.test(v) ? +v : null; }));
}
