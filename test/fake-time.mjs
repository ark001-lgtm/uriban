// 가짜 나이스 시간표 : 3학년 × 12반 × 5일 × 7교시 (1000줄이 넘는 큰 학교). 시험에서만 쓴다
const days = (a, b) => { const o = []; for (let d = new Date(a + 'T00:00:00Z'); d <= new Date(b + 'T00:00:00Z'); d = new Date(+d + 864e5)) o.push(d.toISOString().slice(0, 10)); return o; };
const COMMON = ['공통국어1', '공통수학1', '공통영어1', '통합사회1', '통합과학1', '한국사1', '정보', '체육1', '음악', '미술'];
const PICK = { A: ['역학과 에너지A', '세계사A', '생물의 유전A', '법과 사회A'], B: ['경제B', '역학과 에너지B', '화학 반응의 세계B', '한국지리 탐구B'] };
/** 그날 그 반 그 교시의 과목 */
export function subjectAt(day, g, c, p) {
  const w = new Date(day + 'T00:00:00Z').getUTCDay();
  if (day >= '2027-07-19' && day <= '2027-08-15') return '여름방학';
  if (day === '2027-03-01') return '삼일절';
  if (day >= '2027-07-12' && day <= '2027-07-16') return p <= 3 ? '기말고사(1,2)' + COMMON[(g === 1 ? p + w : p) % (g === 1 ? 5 : 4)] : '';
  if (g === 1) return COMMON[(w * 3 + p + c) % COMMON.length];
  if (g === 2 && ((w === 1 && p === 1) || (w === 3 && p === 4) || (w === 5 && p === 6))) return PICK.A[c % 4 === 3 || c % 4 === 0 ? 0 : c % 4];   // 이동 수업 A : 3 · 4반이 함께
  if (g === 2 && ((w === 2 && p === 3) || (w === 4 && p === 5))) return PICK.B[c % 4 === 1 ? 1 : (c + 2) % 4 === 1 ? 2 : c % 4];
  if (g === 2 && w === 4 && p === 2 && c === 6) return '[보강]역학과 에너지B';
  return ['문학', '대수', '영어Ⅰ', '스포츠 생활1', '진로활동', '자율·자치활동', '확률과 통계', '미적분Ⅰ', '현대사회와 윤리', '일본어 회화'][(w * 2 + p * 3 + c + g) % 10];
}
export function fakeTimes(o = {}) {
  const pages = [], head = (n) => ({ head: [{ list_total_count: n }, { RESULT: { CODE: 'INFO-000' } }] });
  const neis = (url) => {
    const q = new URL(url).searchParams;
    if (/schoolInfo/.test(url)) return { schoolInfo: [head(1), { row: [{ SCHUL_NM: q.get('SCHUL_NM'), ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
    if (/hisTimetable/.test(url)) {
      const a = q.get('TI_FROM_YMD'), b = q.get('TI_TO_YMD'), iso = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6); pages.push(a + '/' + q.get('pIndex'));
      const all = (o.extra || []).filter((r) => r.ALL_TI_YMD >= a && r.ALL_TI_YMD <= b);
      if (iso(a) >= '2027-02-22' && iso(a) < '2027-12-01') for (const day of days(iso(a), iso(b))) for (let g = 1; g <= 3; g++) for (let c = 1; c <= 12; c++) for (let p = 1; p <= 7; p++) { const s = subjectAt(day, g, c, p); if (s) all.push({ ALL_TI_YMD: day.replace(/-/g, ''), GRADE: String(g), CLASS_NM: String(c), CLRM_NM: String(c), PERIO: String(p), ITRT_CNTNT: s, LOAD_DTM: '20270307' }); }
      if (!all.length) return { RESULT: { CODE: 'INFO-200', MESSAGE: '없음' } };
      const n = +q.get('pSize'), p = +q.get('pIndex');
      return { hisTimetable: [head(all.length), { row: q.get('KEY') ? all.slice((p - 1) * n, p * n) : all.slice(0, 5) }] };
    }
    return { RESULT: { CODE: 'INFO-200', MESSAGE: '없음' } };
  };
  return { neis, pages };
}
