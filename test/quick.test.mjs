// 빠른 추가 글 알아보기 (교무수첩)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../common/quick.js', import.meta.url), 'utf8');
const box = {};
new Function('self', src.replace('})(this);', '})(self);'))(box);
const quick = box.UB.quick;
const T = '2026-12-21';   // 월요일

const q = (s) => quick(s, T);

test('날짜 말 : 오늘 · 내일 · 모레 · 요일 · 이번 주 · 다음 주', () => {
  assert.equal(q('오늘 회의').date, '2026-12-21');
  assert.equal(q('내일 체육복').date, '2026-12-22');
  assert.equal(q('모레 상담').date, '2026-12-23');
  assert.equal(q('금요일까지 생기부 마감').date, '2026-12-25');
  assert.equal(q('금요일까지 생기부 마감').title, '생기부 마감');
  assert.equal(q('월요일 회의').date, '2026-12-21', '오늘이 그 요일이면 오늘');
  assert.equal(q('다음 주 수요일 연수').date, '2026-12-30');
  assert.equal(q('이번 주 일요일 당직').date, '2026-12-27');
  assert.equal(q('담주 화욜 협의회').date, '2026-12-29');
  assert.equal(q('3일 뒤 서류 제출').date, '2026-12-24');
});

test('날짜 말 : 월/일 · 며칠 · 범위 · 해 넘김', () => {
  assert.equal(q('12/24 방학식').date, '2026-12-24');
  assert.equal(q('1.5 개학 준비').date, '2027-01-05');
  assert.equal(q('3월 2일 입학식').date, '2027-03-02');
  assert.equal(q('12월 1일 지난 일').date, '2026-12-01', '한 달 안쪽으로 지난 날은 올해');
  assert.equal(q('28일 학년말 정리').date, '2026-12-28');
  assert.equal(q('5일 성적 입력').date, '2027-01-05', '지난 날짜면 다음 달');
  const r = q('24일~26일 겨울 캠프');
  assert.deepEqual([r.date, r.end, r.title], ['2026-12-24', '2026-12-26', '겨울 캠프']);
  const r2 = q('12/30 ~ 1/2 연수');
  assert.deepEqual([r2.date, r2.end], ['2026-12-30', '2027-01-02']);
  assert.equal(q('2/30 없는 날').date, '');
});

test('시각 · 분류 · 중요', () => {
  const r = q('내일 3시 학부모 상담 #상담 !');
  assert.deepEqual(r, { title: '학부모 상담', date: '2026-12-22', end: '', time: '15:00', tag: '상담', important: true });
  assert.equal(q('오전 9시 반 교무회의').time, '09:30');
  assert.equal(q('오후 4시 20분 동아리').time, '16:20');
  assert.equal(q('10시 협의').time, '10:00');
  assert.equal(q('15:30 상담').time, '15:30');
  assert.equal(q('저녁 7시 학부모 총회').time, '19:00');
  assert.equal(q('3시간 걸리는 일').time, '', '"3시간"은 시각이 아니다');
  assert.equal(q('3시간 걸리는 일').title, '3시간 걸리는 일');
  assert.equal(q('평균 3.5점 넘기기').date, '', '"3.5점"은 날짜가 아니다');
  assert.equal(q('그냥 할 일').title, '그냥 할 일');
  assert.equal(q('그냥 할 일').date, '');
  assert.equal(q('느낌표!는 중요 아님').important, false);
});
