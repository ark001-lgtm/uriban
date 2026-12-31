/**
 * Data.js — 구글 시트 「우리 반 데이터」 읽고 쓰기
 *  · 탭마다 1행이 머리줄. 서버는 머리줄 글자로 열을 찾으므로 선생님이 열 순서를 바꾸거나 열을 더해도 된다.
 *  · 읽기는 6시간 기억해 둔다 (구글 시트는 느리다). 앱에서 쓰면 시트를 다시 읽지 않고 기억도 같이 고친다.
 *    선생님이 시트를 직접 고치면 onSheetEdit(설치형 트리거)가 기억을 바로 지우고,
 *    그래도 놓친 것은 15분마다 tick 이 드라이브 수정 시각을 보고 새로 읽어 둔다 (그래서 앱 쪽은 거의 늘 기억에서 바로 읽는다).
 *  · 모든 칸은 글자로 쓴다 (날짜 · 학번이 숫자 · 날짜로 바뀌지 않게).
 */
var TABS_ = {
  settings: { title: '설정', id: 'key', cols: [['key', '항목'], ['value', '값'], ['note', '설명']] },
  students: { title: '학생', id: 'sid', cols: [['no', '번호'], ['name', '이름'], ['sid', '학번'], ['pcode', '학부모 코드'], ['pw', '비밀번호'], ['memo', '메모'],
    ['state', '학적'], ['stateAt', '학적 바뀐 날'], ['tel', '학부모 전화']] },
  notices: {
    title: '공지', cols: [['id', 'ID'], ['kind', '종류'], ['title', '제목'], ['body', '내용'], ['files', '첨부'], ['important', '알림'], ['target', '대상'],
      ['ack', '확인 받기'], ['publishAt', '게시 시각'], ['pushed', '알림 보냄'], ['state', '상태'], ['created', '올린 시각'], ['updated', '고친 시각'],
      ['due', '언제까지'], ['paper', '종이로 받기']],
  },
  reads: { title: '공지 확인', cols: [['id', 'ID'], ['nid', '공지 ID'], ['sid', '학번'], ['name', '이름'], ['who', '누가'], ['answer', '답'], ['at', '시각']] },
  attendance: {
    title: '출결', cols: [['id', 'ID'], ['date', '날짜'], ['sid', '학번'], ['name', '이름'], ['type', '구분'], ['reason', '사유'], ['period', '교시'],
      ['doc', '서류'], ['memo', '메모 (선생님만)'], ['created', '적은 시각'], ['by', '알린 사람'], ['check', '학부모 확인']],
  },
  contacts: {
    title: '연락', cols: [['id', 'ID'], ['at', '시각'], ['sid', '학번'], ['name', '이름'], ['who', '누가'], ['kind', '종류'], ['date', '날짜'],
      ['text', '내용'], ['done', '확인'], ['reply', '선생님 답']],
  },
  events: {
    title: '학급 일정', cols: [['id', 'ID'], ['date', '날짜'], ['end', '끝'], ['title', '제목'], ['body', '내용'], ['target', '대상'], ['time', '시각'], ['by', '넣은 사람'],
      ['done', '완료'], ['doneAt', '완료 시각']],
  },
  todos: {
    title: '교무수첩', cols: [['id', 'ID'], ['title', '할 일'], ['memo', '메모'], ['due', '마감'], ['tag', '분류'], ['important', '중요'],
      ['done', '완료'], ['doneAt', '완료 시각'], ['created', '만든 시각']],
  },
  neisfix: {
    title: '학사일정 고침', cols: [['id', 'ID'], ['key', '나이스 원래 날짜|이름'], ['date', '날짜'], ['title', '제목'], ['body', '내용'], ['off', '쉬는 날'], ['hide', '달력에서 뺌'], ['at', '고친 시각']],
  },
  notes: { title: '메모', cols: [['id', 'ID'], ['title', '제목'], ['body', '내용'], ['tag', '태그'], ['pinned', '고정'], ['created', '만든 시각'], ['updated', '고친 시각'], ['url', '링크']] },
  posts: {
    title: '게시판', cols: [['id', 'ID'], ['board', '게시판'], ['title', '제목'], ['body', '내용'], ['sid', '학번'], ['name', '이름'],
      ['state', '상태'], ['answer', '선생님 답'], ['answerAt', '답 시각'], ['created', '시각']],
  },
  comments: { title: '댓글', cols: [['id', 'ID'], ['pid', '글 ID'], ['sid', '학번'], ['name', '이름'], ['body', '내용'], ['state', '상태'], ['created', '시각']] },
  seatlog: { title: '자리 기록', cols: [['id', 'ID'], ['at', '바꾼 때'], ['grid', '배치 (번호)'], ['memo', '메모']] },
  chat: { title: '대화', cols: [['id', 'ID'], ['at', '시각'], ['sid', '학번'], ['name', '이름'], ['who', '방'], ['from', '보낸 사람'], ['text', '내용'], ['ref', '이어진 것']] },
  attreq: {
    title: '출결 신청', cols: [['id', 'ID'], ['at', '신청 시각'], ['sid', '학번'], ['name', '이름'], ['date', '날짜'], ['type', '구분'], ['why', '까닭'], ['period', '교시'],
      ['text', '학생 설명'], ['state', '상태'], ['reply', '선생님 답'], ['attId', '출결 ID'], ['doneAt', '처리 시각'], ['who', '신청한 사람']],
  },
  counsel: {
    title: '상담', cols: [['id', 'ID'], ['date', '날짜'], ['time', '시작'], ['end', '끝'], ['place', '장소'], ['sid', '학번'], ['name', '이름'], ['topic', '주제'],
      ['bookedAt', '예약 시각'], ['memo', '상담 메모 (선생님만)'], ['who', '예약한 사람'], ['openAt', '예약 받기 시작']],
  },
  cwait: { title: '상담 대기', cols: [['id', 'ID'], ['at', '시각'], ['sid', '학번'], ['name', '이름'], ['who', '누가'], ['topic', '주제']] },
  crecs: {
    title: '상담 기록', cols: [['id', 'ID'], ['date', '날짜'], ['time', '시각'], ['sid', '학번'], ['name', '이름'], ['with', '누구와'], ['way', '방법'], ['topic', '주제'],
      ['text', '내용 (선생님만)'], ['created', '적은 시각'], ['updated', '고친 시각']],
  },
  collects: {
    /* 앱에서는 [제출함]. 시트 탭 이름은 처음 그대로 둔다 (바꾸면 적어 둔 자료와 지난 학기 사본을 못 찾는다) */
    title: '걷을 것', cols: [['id', 'ID'], ['title', '무엇'], ['due', '언제까지'], ['note', '설명'], ['target', '대상'], ['share', '학생 화면에 보임'], ['done', '낸 사람 (학번 날짜)'],
      ['skip', '해당 없음 (학번)'], ['state', '상태'], ['doneAt', '끝낸 시각'], ['created', '만든 시각'], ['nid', '공지 ID']],
  },
  /* 학급 특색 활동 [칭찬합니다] (2026-12-31 선생님 요청) */
  praises: {
    title: '칭찬합니다', cols: [['id', 'ID'], ['at', '쓴 시각'], ['sid', '쓴 학생 (학번)'], ['name', '쓴 학생'], ['to', '칭찬받은 학생 (학번)'], ['toName', '칭찬받은 학생'], ['text', '내용'],
      ['anon', '익명'], ['state', '상태'], ['shownAt', '올린 시각'], ['why', '돌려준 까닭']],
  },
  /* 끌어서 정한 차례 : ID = 날짜(그날 달력 안의 차례) 또는 links(저장한 링크) (2026-12-24 선생님 요청) */
  dayord: { title: '차례', cols: [['id', '어디'], ['ids', '차례']] },
  sends: {
    title: '알림 기록', cols: [['id', 'ID'], ['at', '시각'], ['title', '제목'], ['body', '내용'], ['to', '받는 사람'], ['sent', '보냄'],
      ['failed', '못 보냄'], ['why', '못 보낸 까닭']],
  },
};
var SEAT_TAB_ = '자리';
var SHOW_ = '보임', HIDE_ = '숨김', GONE_ = '지움';

/** 설정 화면에 보이지 않는 (쓰지 않는) 항목 : 자리 · 게시판 · 이름 학부모 */
var HIDE_SETTINGS_ = ['학부모 이름 로그인', '건의함', '자유게시판', '자리 크기', '자리 짝', '자리 빈칸', '자리 고정', '자리 앞쪽', '자리 떨어뜨리기', '자리 같은 짝 피하기'];
/** 설정 탭에 처음 넣는 항목 [항목, 값, 설명] */
var SETTINGS_ = [
  ['앱 이름', '우리 반', '앱 맨 위와 알림에 보이는 이름'],
  ['학교 이름', '평택여자고등학교', '나이스에서 학사일정 · 급식을 가져올 때 씁니다 (정식 이름)'],
  ['학년', '', '숫자만 (예 : 2). 나이스 학사일정에서 우리 학년 행사만 고릅니다'],
  ['반', '', '숫자만 (예 : 3)'],
  ['담임 이름', '', '학생 · 학부모 화면에 보입니다 (예 : 김○○ 선생님)'],
  ['나이스 인증키', '', 'open.neis.go.kr (나이스 교육정보 개방 포털) → 로그인 → 마이페이지 → 인증키 신청에서 무료로 받습니다. 비워 두어도 되지만 한 번에 조금씩만 가져옵니다'],
  ['급식 보이기', '켬', '켬 / 끔'],
  ['건의함', '끔', '(쓰지 않음 · 선생님과 대화로 바뀜)'],
  ['자유게시판', '끔', '(쓰지 않음)'],
  ['연락 받기', '켬', '학생 · 학부모가 앱에서 선생님과 1:1 대화 (카톡방처럼, 선생님하고만) : 켬 / 끔'],
  ['출결 신청', '켬', '학생 · 학부모(링크)가 앱(대화창 · 홈)으로 결석 · 지각 · 조퇴 · 결과를 알리면 출결 표에 바로 적힘 (오늘 · 내일 것만) : 켬 / 끔'],
  ['상담 예약', '켬', '선생님이 연 상담 시간에 학생 · 학부모(링크)가 예약 : 켬 / 끔'],
  ['학급 달력 지정인', '', '선생님 말고 학급 달력에 일정을 넣을 수 있는 학생 (번호, 쉼표로. 예 : 3, 15). [학생 명단]에서 고를 수 있습니다'],
  ['내일 일정 알림', '켬', '다음 날 학급 일정이 있으면 저녁 7시에 학생 · 학부모에게 알림 (예약한 상담은 이 설정과 상관없이 예약한 사람에게) : 켬 / 끔'],
  ['할 일 아침 알림', '켬', '오늘 상담 · 일정과 오늘까지인 할 일을 아침 7시 30분에 선생님께 알림 : 켬 / 끔'],
  ['숨긴 기능', '', '선생님 · 학생 · 학부모 화면에서 모두 숨길 기능 (쉼표로) : 대화, 출결, 상담, 제출함, 학급 달력, 칭찬합니다, 급식, 교과 업무, 알림 보내기, 화면 보기. 앱 [설정 → 기능 켜고 끄기]에서 고릅니다'],
  ['홈 칸', '', '선생님 홈에 보일 칸과 차례 (쉼표로). 비우면 기본. 앱 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['홈 칸 아이패드', '', '아이패드 홈에 보일 칸과 차례 (쉼표로). 비우면 [홈 칸]과 같고 교과 업무가 맨 앞. 앱 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['홈 칸 휴대폰', '', '휴대폰 홈에 보일 칸과 차례 (쉼표로). 비우면 [홈 칸]과 같고 달력 · 오늘의 업무 · 다가오는 일정 · 빠른 실행이 먼저. 휴대폰의 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['다가오는 일정', '', '선생님 홈 [다가오는 일정]에 보일 개수와 휴일 (예 : 7개, 휴일 빼기). 비우면 7개, 휴일 빼기. 앱 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['홈 크기', '', '선생님 홈 칸의 크기 (이름:너비x높이, 앞은 PC · | 뒤는 아이패드). 비우면 기본. 앱 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['빠른 실행', '', '선생님 홈 [빠른 실행] 칸에 넣을 것과 차례 (쉼표로). 비우면 기본. 앱 [설정 → 홈 꾸미기]에서 고릅니다'],
  ['메뉴 칸', '', '선생님 옆 메뉴에 보일 것과 차례 (쉼표로). 비우면 기본. 앱 [설정 → 옆 메뉴 꾸미기]에서 고릅니다'],
  ['닫은 홈 안내', '', '선생님 홈에서 다시 안 보기로 한 안내 (쉼표로) : 명단, 알림, 설치. 앱 [설정 → 홈 꾸미기]에서 다시 켭니다'],
  ['개인정보 보호책임자', '', '개인정보 처리방침에 보입니다. 학교가 정한 책임자의 직위나 부서와 전화 (예 : 교감 · 031-000-0000). 학교 홈페이지의 처리방침과 같게'],
  ['개인정보 담당자', '', '개인정보 처리방침에 보입니다. 보여 달라 · 고쳐 달라는 요청을 받을 사람과 전화 (예 : 과학과 교무실 · 031-000-0000)'],
  ['처리방침 시행일', '', '학교의 확인을 받은 날 (예 : 2027-03-02). 비워 두면 처리방침 맨 위에 [초안]이라고 보입니다'],
  ['지난 학기 보관', '1년', '우리 반 앱의 지난 학기 기록을 언제까지 둘지 : 학년 끝 / 1년 / 졸업까지. 처리방침에 그대로 보입니다'],
  ['선생님 알림 내용', '숨김', '선생님 기기 알림에 학생 이름 · 내용을 보일지 : 숨김 (수업 화면에 떠도 안전, 아침 할 일은 이름만 가림) / 보임'],
  ['자리 크기', '6x6', '자리 바꾸기 : 줄 수 x 한 줄의 자리 수 (칠판 쪽이 1줄, 칠판을 볼 때 왼쪽이 1칸)'],
  ['자리 짝', '2', '옆으로 붙은 책상 수 (2 = 두 명씩 짝, 1 = 모두 따로)'],
  ['자리 빈칸', '', '앉지 않는 자리 (줄-칸). 예 : 6-5, 6-6'],
  ['자리 고정', '', '늘 같은 자리 (번호=줄-칸). 예 : 7=1-1'],
  ['자리 앞쪽', '', '앞 두 줄에 앉힐 학생 번호 (시력 등). 예 : 3, 15'],
  ['자리 떨어뜨리기', '', '짝 · 앞뒤 · 옆이 되지 않게 할 두 학생 번호. 예 : 4/9, 12/20'],
  ['자리 같은 짝 피하기', '켬', '지난 두 번의 짝과 다시 짝이 되지 않게 : 켬 / 끔'],
];

/**
 * 기능 숨기기 (2026-12-22 선생님 요청) : 설정 '숨긴 기능'에 적은 기능은 선생님 메뉴 · 홈과 학생 · 학부모 화면에서 모두 사라지고,
 * 학생 · 학부모가 그 기능을 부르면 서버가 막는다. 공지 · 가정통신문은 앱의 바탕이라 숨기지 않는다.
 */
var FEATS_ = { chat: '대화', att: '출결', counsel: '상담', collect: '제출함', classcal: '학급 달력', praise: '칭찬합니다', meal: '급식', lesson: '수업 자료', subj: '교과 업무', push: '알림 보내기', view: '화면 보기' };
/** 숨긴 기능 id 목록 */
function featOff_() {
  var names = String(settings_()['숨긴 기능'] || '').split(/\s*[,，\/]\s*/).map(function (x) { return x.trim(); }).filter(String);
  if (names.indexOf('걷을 것') >= 0) names.push('제출함');   // 2026-12-24 전의 이름으로 적어 둔 것
  return Object.keys(FEATS_).filter(function (k) { return names.indexOf(FEATS_[k]) >= 0; });
}
function feat_(id) { return featOff_().indexOf(id) < 0; }
/** 학생 · 학부모 요청 → 그 요청이 속한 기능 (숨기면 막는다) */
var FEAT_ACTS_ = {
  chat: 'chat', chatSend: 'chat', contact: 'chat', contacts: 'chat',
  attendance: 'att', attReqs: 'att', attReqSend: 'att', attReqCancel: 'att',
  counsel: 'counsel', counselBook: 'counsel', counselCancel: 'counsel', counselWait: 'counsel',
  calSave: 'classcal', calDel: 'classcal', subject: 'subj',
  praise: 'praise', praiseSend: 'praise', praiseCancel: 'praise',
};

var MEMO_ = {};     // 요청 하나 안에서 다시 읽지 않게
var CACHE_SEC_ = 21600, CHUNK_ = 30000;   // 6시간 (구글 기억이 허락하는 가장 긴 시간)

/** 데이터 시트 (create : 없으면 만든다 — setup 에서만) */
function book_(create) {
  if (MEMO_.book) return MEMO_.book;
  if (MEMO_.past) {   // 지난 학기 보기 (Past.js) : 그 학기의 사본
    try { return (MEMO_.book = SpreadsheetApp.openById(MEMO_.past.id)); }
    catch (e) { console.error('지난 학기 시트', e); fail_('지난 학기 시트를 열 수 없습니다. 선생님 드라이브의 휴지통에 있는지 봐 주세요.'); }
  }
  var id = props_().getProperty('sheet');
  if (id) return (MEMO_.book = SpreadsheetApp.openById(id));
  if (!create) fail_('선생님이 아직 처음 설정(setup)을 하지 않았습니다.');
  var ss = SpreadsheetApp.create('우리 반 데이터');
  props_().setProperty('sheet', ss.getId());
  return (MEMO_.book = ss);
}

/** 첨부 파일 폴더 (공개 링크 없이 선생님 드라이브에만) */
function folder_(create) {
  var id = props_().getProperty('folder');
  if (id) return DriveApp.getFolderById(id);
  if (!create) fail_('첨부 폴더가 없습니다. 선생님이 setup 을 다시 실행해 주세요.');
  var f = DriveApp.createFolder('우리 반 첨부 파일');
  props_().setProperty('folder', f.getId());
  return f;
}

/** 탭 (없으면 머리줄과 함께 만든다. 없어진 머리줄은 맨 뒤에 다시 만든다) */
function tab_(key) {
  var T = TABS_[key];
  var ss = book_();
  var sh = ss.getSheetByName(T.title);
  if (!sh) {
    try { sh = ss.insertSheet(T.title); }
    catch (e) { sh = ss.getSheetByName(T.title); if (sh) return sh; throw e; }   // 같은 때에 다른 사람이 먼저 만들었다
    sh.getRange(1, 1, Math.max(sh.getMaxRows(), 2), T.cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, T.cols.length).setValues([T.cols.map(function (c) { return c[1]; })]).setFontWeight('bold');
    sh.setFrozenRows(1);
    return sh;
  }
  var head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) { return String(h).trim(); });
  var missing = T.cols.filter(function (c) { return head.indexOf(c[1]) < 0; });
  if (missing.length) {
    var at = head.filter(String).length ? sh.getLastColumn() + 1 : 1;
    sh.getRange(1, at, 1, missing.length).setValues([missing.map(function (c) { return c[1]; })]).setFontWeight('bold');
  }
  return sh;
}

function ensureTabs_() {
  Object.keys(TABS_).forEach(tab_);
  var ss = book_();
  if (!ss.getSheetByName(SEAT_TAB_)) ss.insertSheet(SEAT_TAB_);
  var first = ss.getSheets()[0];
  if (first && first.getName() !== TABS_.settings.title && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  ensureSettings_();
}
/** 설정 탭에 없는 (새로 생긴) 항목을 넣는다 (잠금 안에서) */
function ensureSettings_() {
  var have = rows_('settings', true).map(function (r) { return r.key; });
  var add = SETTINGS_.filter(function (s) { return have.indexOf(s[0]) < 0 && HIDE_SETTINGS_.indexOf(s[0]) < 0; });
  add.forEach(function (s) { insert_('settings', { key: s[0], value: s[1], note: s[2] }); });
  return add.length;
}

/** 시간표 기능을 없애며 (2026-12-28 선생님 요청 : "데이터 자체도 없애면") 설정에 남은 것을 지운다 : 고른 과목과 반, 홈 · 메뉴 · 빠른 실행에 적힌 칸. 한 번만 (Code.js tick) */
function timeGone_() {
  if (props_().getProperty('timeGone')) return;
  withLock_(function () {
    var word = /^-?(오늘 )?시간표(:.*)?$/, r = readSheet_('settings'), patch = {}, n = 0;
    rows_('settings', true).forEach(function (x) {
      if (['홈 칸', '홈 칸 아이패드', '홈 크기', '빠른 실행', '메뉴 칸', '숨긴 기능'].indexOf(x.key) < 0 || String(x.value).indexOf('시간표') < 0) return;
      patch[x.key] = { value: String(x.value).split('|').map(function (half) { return half.split(',').map(function (w) { return w.trim(); }).filter(function (w) { return w && !word.test(w); }).join(', '); }).join(' | ') };
      n++;
    });
    if (n) patchRows_('settings', r, patch);
    if (rows_('settings', true).some(function (x) { return x.key === '내 시간표'; })) remove_('settings', '내 시간표');
    props_().setProperty('timeGone', '1');
  });
}

/** 칸 값 → 글자 */
function cell_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    var hm = fmt_(v, 'HH:mm');
    return hm === '00:00' ? fmt_(v, 'yyyy-MM-dd') : fmt_(v, 'yyyy-MM-dd HH:mm');
  }
  if (v === true) return 'O';
  if (v === false || v === null || v === undefined) return '';
  return String(v).trim();
}

/** 시트에서 바로 읽기 { sh, col: {코드이름: 열번호(0부터)}, values } */
function readSheet_(key) {
  if (MEMO_.tryOn) return trySheet_(key);   // 화면 보기의 연습 (Try.js)
  var T = TABS_[key];
  var sh = book_().getSheetByName(T.title) || (MEMO_.past ? null : tab_(key));
  for (var again = 0; ; again++) {
    var values = sh ? sh.getDataRange().getValues() : [[]];
    var head = (values[0] || []).map(function (h) { return String(h).trim(); });
    var col = {};
    T.cols.forEach(function (c) { col[c[0]] = head.indexOf(c[1]); });
    // 새로 생긴 열이 아직 시트에 없으면 머리줄을 만들고 한 번 더 읽는다 (지난 학기 사본은 건드리지 않는다)
    if (again || MEMO_.past || T.cols.every(function (c) { return col[c[0]] >= 0; })) return { sh: sh, col: col, values: values };
    tab_(key);
  }
}

function toObjs_(key, r) {
  var T = TABS_[key];
  var out = [];
  for (var i = 1; i < r.values.length; i++) {
    var row = r.values[i];
    var o = {};
    var any = false;
    T.cols.forEach(function (c) {
      var j = r.col[c[0]];
      o[c[0]] = j >= 0 ? cell_(row[j]) : '';
      if (o[c[0]]) any = true;
    });
    if (any) out.push(o);
  }
  return out;
}

/** 탭의 모든 줄 (객체 목록). fresh : 기억한 것 말고 시트에서 */
function rows_(key, fresh) {
  if (MEMO_.tryOn) return tryRows_(key);   // 화면 보기의 연습 (Try.js)
  if (!fresh && MEMO_['t:' + key]) return MEMO_['t:' + key];
  var cache = CacheService.getScriptCache(), ck = (MEMO_.past ? 'p:' + MEMO_.past.k + ':' : 't:') + key;
  if (!fresh) {
    var hit = cacheGet_(cache, ck);
    if (hit) return (MEMO_['t:' + key] = hit);
  }
  var t0 = Date.now();
  var list = toObjs_(key, readSheet_(key));
  // 읽는 동안 누가 썼으면(또는 선생님이 시트를 고쳤으면) 이 읽은 것은 기억하지 않는다 : 옛것이 6시간 남지 않게
  if (MEMO_.past || ((+cache.get('wrote') || 0) < t0 && bookSame_())) cachePut_(cache, ck, list);
  return (MEMO_['t:' + key] = list);
}

/** 시트에 쓴 뒤 : 다시 읽지 않고 방금 쓴 모양으로 기억을 고친다 (다음 사람이 시트 읽기를 기다리지 않게) */
function remember_(key, r) {
  if (MEMO_.tryOn) return tryKeep_(key, r);   // 화면 보기의 연습 : 달라진 것만 상자에 (Try.js)
  var list = MEMO_['t:' + key] = toObjs_(key, r);
  var cache = CacheService.getScriptCache();
  if (MEMO_.held) (MEMO_.late = MEMO_.late || {})[key] = 1;   // 잠금 안 : 시트에 다 쓴 다음에 한 번만 기억한다 (held_ → late_)
  else { wrote_(); cachePut_(cache, 't:' + key, list); }
  if (key === 'students') { cache.remove('seats'); delete MEMO_.seats; schoolForget_(); }   // 자리 그림에 이름이 들어 있다
}
/** 잠금 안에서 바꾼 탭을 모두 기억한다 (시트에 다 쓴 다음, 잠금을 풀기 전) */
function late_() {
  var ks = Object.keys(MEMO_.late || {});
  MEMO_.late = null;
  if (!ks.length) return;
  wrote_();
  ks.forEach(function (k) { if (MEMO_['t:' + k]) cachePut_(CacheService.getScriptCache(), 't:' + k, MEMO_['t:' + k]); });
}
/** 언제 마지막으로 썼는지 (읽는 중이던 것이 옛것을 기억하지 않게) */
function wrote_() {
  try { CacheService.getScriptCache().put('wrote', String(Date.now() + 1), CACHE_SEC_); } catch (e) { /* 없어도 된다 */ }
}

/**
 * 선생님이 시트를 직접 고치면 (설치형 트리거 : 고칠 때 · 줄을 넣고 뺄 때) 기억을 지운다 → 앱에 바로 보인다.
 * 이름 끝에 _ 가 없어야 트리거가 부를 수 있다.
 */
function onSheetEdit(e) {
  wrote_();
  forgetAll_();
  try { if (e && e.range && e.range.getSheet().getName() === TABS_.settings.title) neisClear_(); } catch (x) { /* 없어도 된다 */ }
}
/** force : 앱이 다른 시트를 보게 바꾼 뒤 (새 학년) 예전 시트의 것을 떼고 새로 단다 */
function installSheetTriggers_(force) {
  var mine = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'onSheetEdit'; });
  if (mine.length >= 2 && !force) return;
  mine.forEach(function (t) { ScriptApp.deleteTrigger(t); });
  var ss = book_();
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onChange().create();
}

/** 15분마다 : 시트가 바뀌었으면(드라이브 수정 시각) 기억을 새로 하고, 빠진 기억을 미리 채운다 */
function staleCheck_() {
  var at = DriveApp.getFileById(book_().getId()).getLastUpdated().getTime();
  var seen = +props_().getProperty('sheetSeen') || 0;
  if (at <= seen) return false;
  props_().setProperty('sheetSeen', String(at));
  // 앱이 방금 쓴 것(기억도 같이 고침)이면 그대로 둔다. 그보다 뒤에 바뀌었으면 누가 시트를 직접 고친 것
  var w = +CacheService.getScriptCache().get('wrote') || 0;
  if (at <= w + 3000) return false;
  wrote_();
  forgetAll_();
  return true;
}
function warm_() {
  Object.keys(TABS_).forEach(function (k) { try { rows_(k); } catch (e) { console.error('미리 읽기', k, e); } });
  try { seatGrid_(); } catch (e) { console.error('미리 읽기 자리', e); }
  var day = today_();
  try { neisEvents_(day.slice(0, 8) + '01', addDays_(day, 40)); } catch (e) { /* 나이스가 잠깐 안 돼도 된다 */ }
  try { if (on_(settings_()['급식 보이기']) && feat_('meal')) neisMeals_(day, addDays_(day, 13)); } catch (e) { /* 위와 같다 */ }
}

/** 큰 값은 3만 글자씩 나눠 기억한다 (구글 기억 한 칸은 100KB 까지, 한글은 한 글자가 3바이트) */
function cachePut_(cache, key, value) {
  var s = JSON.stringify(value);
  var parts = {};
  var n = Math.ceil(s.length / CHUNK_) || 1;
  for (var i = 0; i < n; i++) parts[key + ':' + i] = s.slice(i * CHUNK_, (i + 1) * CHUNK_);
  parts[key] = String(n);
  try { cache.putAll(parts, CACHE_SEC_); }
  catch (e) { try { cache.remove(key); } catch (x) { /* 없어도 된다 */ } }   // 기억하지 못하면 예전 것도 지운다 : 옛것이 계속 보이지 않게
}
function cacheGet_(cache, key) {
  var n = +cache.get(key);
  if (!n) return null;
  var ks = [];
  for (var i = 0; i < n; i++) ks.push(key + ':' + i);
  var got = cache.getAll(ks);
  var s = '';
  for (var j = 0; j < n; j++) { if (got[ks[j]] === undefined || got[ks[j]] === null) return null; s += got[ks[j]]; }
  try { return JSON.parse(s); } catch (e) { return null; }
}
function forget_(key) {
  delete MEMO_['t:' + key];
  CacheService.getScriptCache().remove('t:' + key);
}
function forgetAll_() {
  Object.keys(TABS_).forEach(forget_);
  delete MEMO_.seats;
  CacheService.getScriptCache().remove('seats');
}

/** 시트의 줄 수가 모자라면 늘린다 (새 탭은 1000줄) */
function roomFor_(sh, last) {
  if (last < 1000) return;
  var max = sh.getMaxRows();
  if (last > max) sh.insertRowsAfter(max, last - max + 200);
}
/** 시트의 칸(열) 수가 모자라면 늘린다 */
function roomForCol_(sh, last) {
  var max = sh.getMaxColumns();
  if (last > max) sh.insertColumnsAfter(max, last - max);
}
/** 줄 더하기 (잠금 안에서 부른다). id 가 없으면 만든다 */
function insert_(key, obj) { return insertRows_(key, readSheet_(key), [obj])[0]; }
/** 여러 줄을 한 번에 더하기. r : 방금(잠금 안에서) readSheet_ 로 읽은 것 → 시트를 다시 읽지 않는다 */
function insertRows_(key, r, objs) {
  if (!objs.length) return objs;
  var T = TABS_[key];
  var idKey = T.id || 'id';
  var width = Math.max(r.values[0].length, 1);
  var rows = objs.map(function (obj) {
    if (idKey === 'id' && !obj.id) obj.id = newId_();
    var row = [];
    for (var i = 0; i < width; i++) row.push('');
    T.cols.forEach(function (c) { var j = r.col[c[0]]; if (j >= 0 && obj[c[0]] !== undefined) row[j] = String(obj[c[0]]); });
    return row;
  });
  if (!MEMO_.tryOn) {
    var at = r.sh.getLastRow() + 1;
    roomFor_(r.sh, at + rows.length - 1);
    var rng = r.sh.getRange(at, 1, rows.length, width);
    rng.setNumberFormat('@');
    rng.setValues(rows);
  }
  rows.forEach(function (row) { r.values.push(row); });
  remember_(key, r);
  return objs;
}

/** id 로 줄 찾아 고치기 (잠금 안에서). 없으면 null */
function update_(key, id, patch) { var p = {}; p[id] = patch; return patchRows_(key, readSheet_(key), p)[id] || null; }
/** 여러 줄을 한 번에 고치기 { id : 바꿀 것 } → { id : 고친 줄 }. r : 방금(잠금 안에서) readSheet_ 로 읽은 것 */
function patchRows_(key, r, patches) {
  var T = TABS_[key], out = {};
  var idCol = r.col[T.id || 'id'];
  if (idCol < 0) return out;
  for (var i = 1; i < r.values.length; i++) {
    var id = cell_(r.values[i][idCol]), patch = patches[id];
    if (!id || !patch || out[id]) continue;
    var row = r.values[i].map(cell_);
    T.cols.forEach(function (c) { var j = r.col[c[0]]; if (j >= 0 && patch[c[0]] !== undefined) row[j] = String(patch[c[0]]); });
    if (!MEMO_.tryOn) {
      var rng = r.sh.getRange(i + 1, 1, 1, row.length);
      rng.setNumberFormat('@');
      rng.setValues([row]);
    }
    r.values[i] = row;
    var o = {};
    T.cols.forEach(function (c) { var j = r.col[c[0]]; o[c[0]] = j >= 0 ? row[j] : ''; });
    out[id] = o;
  }
  if (Object.keys(out).length) remember_(key, r);
  return out;
}

/** id 로 줄 지우기 (잠금 안에서) */
function remove_(key, id) {
  var T = TABS_[key];
  var r = readSheet_(key);
  var idCol = r.col[T.id || 'id'];
  for (var i = r.values.length - 1; i >= 1; i--) {
    if (idCol >= 0 && cell_(r.values[i][idCol]) === String(id)) { if (!MEMO_.tryOn) r.sh.deleteRow(i + 1); r.values.splice(i, 1); remember_(key, r); return true; }
  }
  return false;
}

function find_(key, id) {
  var idKey = TABS_[key].id || 'id';
  return rows_(key).filter(function (r) { return r[idKey] === String(id); })[0] || null;
}

/** 설정 { 항목: 값 } (기본값 위에 시트 값) */
function settings_() {
  if (MEMO_.settings) return MEMO_.settings;
  var out = {};
  SETTINGS_.forEach(function (s) { out[s[0]] = s[1]; });
  rows_('settings').forEach(function (r) { if (r.key) out[r.key] = r.value; });
  return (MEMO_.settings = out);
}

/** 학적 (12-22) : 전출 · 자퇴로 바꾼 학생은 명단 · 로그인 · 알림에서 빠진다. 줄과 기록은 시트에 그대로 (되돌릴 수 있다) */
var LEFT_ = ['전출', '자퇴'];
function leftWord_(v) { v = String(v || '').trim(); return LEFT_.indexOf(v) >= 0 ? v : ''; }
/** 전출 · 자퇴한 우리 반 학생 */
function left_() {
  if (MEMO_.left) return MEMO_.left;
  return (MEMO_.left = rows_('students').filter(function (s) { return s.sid && leftWord_(s.state); }).map(function (s) {
    return { no: parseInt(s.no, 10) || 0, name: s.name, sid: s.sid, state: leftWord_(s.state), at: s.stateAt };
  }));
}
/** 지금 학생 또는 전출 · 자퇴한 학생 (예전 기록에 번호 · 이름을 보일 때) */
function person_(sid) { return student_(sid) || left_().filter(function (s) { return s.sid === String(sid); })[0] || null; }

/** 학생 명단 (번호 차례) — 학번이 있고 전출 · 자퇴가 아닌 줄만 */
function roster_() {
  if (MEMO_.roster) return MEMO_.roster;
  var list = rows_('students').filter(function (s) { return s.sid && !leftWord_(s.state); }).map(function (s) {
    return { no: parseInt(s.no, 10) || 0, name: s.name, sid: s.sid, pcode: s.pcode, pw: s.pw, memo: s.memo };
  });
  list.sort(function (a, b) { return a.no - b.no || (a.sid < b.sid ? -1 : 1); });
  return (MEMO_.roster = list);
}
/** 예시 학생은 화면 보기의 연습에서만 안다 */
function student_(sid) {
  if (MEMO_.tryOn && String(sid) === DEMO_SID_) return DEMO_ST_;
  return roster_().filter(function (s) { return s.sid === String(sid); })[0] || null;
}
function studentByNo_(no) { return roster_().filter(function (s) { return s.no === +no; })[0] || null; }
/** 화면에 보일 이름 '3번 박세나' */
function label_(st) { return st ? (String(st.name).indexOf('@S-') === 0 ? '@' : st.no ? st.no + '번 ' : '') + st.name : ''; }   // '@@S-…' : 선생님 화면이 번호와 이름으로 (Token.js)
