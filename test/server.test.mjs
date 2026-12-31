// 시험 : 서버(gas/)를 가짜 Apps Script 위에서 돌려 로그인 · 누가 무엇을 보나 · 알림 · 자리 · 일정을 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeServer, readyClass, clientHash, totp, fakeSub, studentLogin, parentCode, gasFiles, readGas, withSchool, hubKey, PEPPER, sha } from './fake-gas.mjs';

const ok = (r) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false, '막혀야 함'); if (re) assert.match(r.error, re); return r; };

test('Apps Script 가 막는 글자 (BigInt 0n, ?. ?? **) 가 서버 코드에 없다', () => {
  for (const f of gasFiles()) {
    const code = readGas(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''").replace(/\/(?:[^/\\\n]|\\.)+\/[gimsuy]*/g, '/x/');
    assert.doesNotMatch(code, /\b\d+n\b/, f + ' : BigInt 글자');
    assert.doesNotMatch(code, /\?\.|\?\?|\*\*/, f + ' : ?. ?? **');
  }
});

test('setup : 시트 탭 · 설정 · 15분 자동 일 · 처음 설정 코드', () => {
  const srv = makeServer();
  srv.run('setup()');
  const names = srv.book().getSheets().map((s) => s.getName());
  for (const t of ['설정', '학생', '공지', '공지 확인', '출결', '연락', '학급 일정', '교무수첩', '메모', '게시판', '댓글', '자리 기록', '알림 기록', '자리', '대화', '출결 신청', '상담']) assert.ok(names.includes(t), t);
  assert.ok(!names.includes('시트1'), '빈 첫 탭은 지운다');
  const kinds = () => srv.triggers.map((t) => t.fn + ':' + t.kind).sort();
  assert.deepEqual(kinds(), ['onSheetEdit:change', 'onSheetEdit:edit', 'tick:time']);
  assert.match(srv.logs.join('\n'), /처음 설정 코드 : \d{4}-\d{4}/);
  srv.run('setup()');
  assert.deepEqual(kinds(), ['onSheetEdit:change', 'onSheetEdit:edit', 'tick:time'], '두 번 실행해도 자동 일은 그대로');
  assert.equal(srv.tab('설정').getLastRow(), 27, '설정 26줄 + 머리줄 (자리 · 게시판은 넣지 않음, 두 번 넣지 않음)');
});

test('선생님 : 처음 설정 코드 → 비밀번호 → OTP 등록 전에는 다른 일 못 함 → 로그인에 OTP', () => {
  const srv = makeServer();
  srv.run('setup()');
  const code = srv.logs.join('\n').match(/처음 설정 코드 : (\d{4}-\d{4})/)[1];
  no(srv.call('tsetup', { code: '0000-0000', h: clientHash('t', 'x') }), /맞지 않습니다/);
  const r = ok(srv.call('tsetup', { code, h: clientHash('t', 'teacher-pass-123') }));
  no(srv.call('tsetup', { code, h: clientHash('t', 'other') }), /이미/);
  no(srv.call('t.students', {}, r.token), /OTP/);
  const b = ok(srv.call('t.otpBegin', {}, r.token));
  assert.match(b.uri, /^otpauth:\/\/totp\//);
  no(srv.call('t.otpConfirm', { code: '000000' }, r.token), /맞지 않습니다/);
  const c = ok(srv.call('t.otpConfirm', { code: totp(b.secret, srv.now) }, r.token));
  no(srv.call('t.students', {}, r.token), /다시 로그인/);   // OTP 전 표는 풀린다
  ok(srv.call('t.students', {}, c.token));
  // 로그인 : 비밀번호 + OTP, 같은 코드 두 번은 안 됨
  no(srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123') }), /OTP/);
  no(srv.call('tlogin', { h: clientHash('t', 'wrong'), otp: totp(b.secret, srv.now) }), /비밀번호/);
  srv.advance(30000);
  const l = ok(srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123'), otp: totp(b.secret, srv.now) }));
  no(srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123'), otp: totp(b.secret, srv.now) }), /방금/);
  ok(srv.call('t.home', {}, l.token));
  // 다섯 번 틀리면 10분 막힘
  const s2 = readyClass();
  for (let i = 0; i < 5; i++) no(s2.srv.call('tlogin', { h: clientHash('t', 'bad' + i), otp: '123456' }));
  no(s2.srv.call('tlogin', { h: clientHash('t', 'teacher-pass-123'), otp: totp(s2.srv.otpSecret, s2.srv.now) }), /10분/);
});

test('resetTeacher : 선생님 로그인을 지우고 새 코드 (학생 자료는 그대로)', () => {
  const { srv, T } = readyClass();
  srv.run('resetTeacher()');
  no(srv.call('t.home', {}, T), /다시 로그인/);
  assert.match(srv.logs.join('\n'), /새 처음 설정 코드 : \d{4}-\d{4}/);
  assert.equal(srv.tab('학생').getLastRow(), 5);
});

test('학생 : 처음 1234 → 바꾸기 권함 → 바꾼 뒤 예전 표 · 1234 안 됨 → 선생님이 되돌리면 1234', () => {
  const { srv, T } = readyClass();
  no(studentLogin(srv, '20301', '1111'), /맞지 않습니다/);
  no(studentLogin(srv, '29999'), /맞지 않습니다/);
  const a = ok(studentLogin(srv, '20301'));
  assert.equal(a.me.first, true);
  assert.equal(a.me.name, '김하나');
  const b = ok(srv.call('password', { h: clientHash('20301', 'new-secret-9') }, a.token));
  no(srv.call('home', {}, a.token), /다시 로그인/);
  ok(srv.call('home', {}, b.token));
  no(studentLogin(srv, '20301'), /맞지 않습니다/);
  const c = ok(studentLogin(srv, '20301', 'new-secret-9'));
  assert.equal(c.me.first, false);
  no(srv.call('password', { old: clientHash('20301', 'nope'), h: clientHash('20301', 'x') }, c.token), /지금 비밀번호/);
  assert.match(srv.tab('학생').data[1].join(','), /바꿈/);
  assert.ok(!JSON.stringify(srv.tab('학생').data).includes(clientHash('20301', 'new-secret-9')), '시트에 비밀번호 값 없음');
  ok(srv.call('t.resetPw', { sid: '20301' }, T));
  no(srv.call('home', {}, c.token), /다시 로그인/);
  const d = ok(studentLogin(srv, '20301'));
  assert.equal(d.me.first, true);
  no(srv.call('home', {}, a.token), /다시 로그인/, '바꾸기 전 1234 표도 다시 살아나지 않는다');
});

test('로그인 표 : 고친 표 · 끝난 표는 안 됨, 7일 지나면 새 표', () => {
  const { srv } = readyClass();
  const a = ok(studentLogin(srv, '20302'));
  const [p, body, sig] = a.token.split('.');
  const forged = Buffer.from(JSON.stringify({ r: 't', u: 't', v: 2, i: 0, e: 9e9 })).toString('base64url');
  no(srv.call('home', {}, [p, forged, sig].join('.')), /다시 로그인/);
  no(srv.call('t.home', {}, a.token), /선생님만/);
  srv.advance(8 * 86400e3);
  const r = ok(srv.call('me', {}, a.token));
  assert.ok(r.token && r.token !== a.token, '새 표');
  srv.advance(400 * 86400e3);
  no(srv.call('me', {}, a.token), /다시 로그인/);
});

test('학부모 : 링크 코드로 로그인, 새 링크를 만들면 예전 기기는 풀린다, 게시판 · 비밀번호는 못 함', () => {
  const { srv, T } = readyClass();
  no(srv.call('parent', { code: 'WRONGCODE' }), /맞지 않습니다/);
  const code = parentCode(srv, '20303');
  const p = ok(srv.call('parent', { code: code.toLowerCase() }));
  assert.equal(p.me.role, 'p');
  assert.equal(p.me.name, '박세나');
  no(srv.call('board', { board: '자유게시판' }, p.token), /학생만/);
  no(srv.call('password', { h: clientHash('x', 'y') }, p.token), /학생만/);
  const n = ok(srv.call('t.newParent', { sid: '20303' }, T));
  assert.match(n.parentLink, /#p=[A-Z0-9]{8}$/);
  no(srv.call('home', {}, p.token), /새 링크/);
});

test('공지 : 대상에 맞게 보임, 열면 읽음 한 번, 동의 답, 숨김 · 예약', () => {
  const { srv, T } = readyClass();
  const s = ok(studentLogin(srv, '20301')).token;
  const p = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  const all = ok(srv.call('t.noticeSave', { notice: { title: '방학식 안내', body: '12월 24일', target: '전체' } }, T)).notice;
  const onlyP = ok(srv.call('t.noticeSave', { notice: { title: '체험학습 동의서', kind: '가정통신문', target: '학부모', ack: '동의' } }, T)).notice;
  const onlyS = ok(srv.call('t.noticeSave', { notice: { title: '체육복', target: '학생' } }, T)).notice;
  const titles = (tok) => ok(srv.call('notices', {}, tok)).list.map((n) => n.title);
  assert.deepEqual(titles(s).sort(), ['방학식 안내', '체육복'].sort());
  assert.deepEqual(titles(p).sort(), ['방학식 안내', '체험학습 동의서'].sort());
  no(srv.call('notice', { id: onlyP.id }, s), /없거나/);
  // 읽음은 한 번만
  ok(srv.call('notice', { id: all.id }, s));
  ok(srv.call('notice', { id: all.id }, s));
  assert.equal(srv.tab('공지 확인').getLastRow(), 2);
  assert.equal(ok(srv.call('notices', {}, s)).list.find((n) => n.id === all.id).read, true);
  // 동의
  no(srv.call('answer', { id: onlyP.id, answer: '확인' }, p), /골라/);
  ok(srv.call('answer', { id: onlyP.id, answer: '동의' }, p));
  ok(srv.call('answer', { id: onlyP.id, answer: '동의 안 함' }, p));
  const st = ok(srv.call('t.noticeStatus', { id: onlyP.id }, T));
  const kim = st.people.find((x) => x.sid === '20301');
  assert.equal(kim.p.answer, '동의 안 함');
  assert.equal(kim.s, null);
  const list = ok(srv.call('t.notices', {}, T)).list.find((n) => n.id === onlyP.id);
  assert.equal(list.pAns, 1);
  // 숨김
  ok(srv.call('t.noticeState', { id: onlyS.id, state: '숨김' }, T));
  assert.ok(!titles(s).includes('체육복'));
  // 예약 : 게시 시각 전에는 안 보임
  ok(srv.call('t.noticeSave', { notice: { title: '내일 아침 공지', target: '전체', publishAt: '2027-03-03 08:00' } }, T));
  assert.ok(!titles(s).includes('내일 아침 공지'));
  srv.now = Date.UTC(2027, 2, 2, 23, 1);   // 03-03 08:01 서울
  assert.ok(titles(s).includes('내일 아침 공지'));
});

test('누가 무엇을 보나 : 출결 · 연락 · 건의함은 자기 것만, 출결 메모는 선생님만', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  const lee = ok(studentLogin(srv, '20302')).token;
  const leeP = ok(srv.call('parent', { code: parentCode(srv, '20302') })).token;
  ok(srv.call('t.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20301', type: '결석', reason: '질병', memo: '병원 진단서 받기' } }, T));
  ok(srv.call('t.save', { tab: 'attendance', row: { date: '2027-03-02', sid: '20302', type: '지각', reason: '기타' } }, T));
  const a = ok(srv.call('attendance', {}, kim)).list;
  assert.equal(a.length, 1);
  assert.equal(a[0].memo, undefined, '메모는 학생에게 안 감');
  assert.equal(ok(srv.call('attendance', {}, leeP)).list[0].type, '지각');
  ok(srv.call('t.list', { tab: 'attendance' }, T)).list.forEach((x) => assert.ok('memo' in x));
  ok(srv.call('t.settingsSave', { values: { '건의함': '켬', '자유게시판': '켬' } }, T));   // 예전 기능 (화면에서는 뺐고 서버에만 남음)
  // 연락 : 학부모가 보낸 것은 그 학부모만, 선생님은 모두
  ok(srv.call('contact', { kind: '결석', date: '2027-03-03', text: '독감입니다' }, leeP));
  assert.equal(ok(srv.call('contacts', {}, leeP)).list.length, 1);
  assert.equal(ok(srv.call('contacts', {}, lee)).list.length, 0, '학생은 학부모 연락을 못 봄');
  assert.equal(ok(srv.call('contacts', {}, kim)).list.length, 0);
  assert.equal(ok(srv.call('t.contacts', {}, T)).list.length, 1);
  // 건의함 : 쓴 학생과 선생님만
  const post = ok(srv.call('write', { board: '건의함', title: '에어컨', body: '너무 추워요' }, kim)).post;
  assert.equal(ok(srv.call('board', { board: '건의함' }, lee)).list.length, 0);
  no(srv.call('post', { id: post.id }, lee), /없거나/);
  assert.equal(ok(srv.call('board', { board: '건의함' }, kim)).list.length, 1);
  ok(srv.call('t.postAnswer', { id: post.id, answer: '온도를 올릴게요' }, T));
  assert.equal(ok(srv.call('post', { id: post.id }, kim)).post.answer, '온도를 올릴게요');
  // 자유게시판 : 학생끼리 보고 댓글, 선생님이 숨기면 안 보임
  const free = ok(srv.call('write', { board: '자유게시판', title: '안녕', body: '반가워' }, kim)).post;
  const c = ok(srv.call('comment', { pid: free.id, body: '나도!' }, lee)).post;
  assert.equal(c.comments.length, 1);
  ok(srv.call('t.postState', { id: free.id, state: '숨김' }, T));
  assert.equal(ok(srv.call('board', { board: '자유게시판' }, lee)).list.length, 0);
  // 게시판을 끄면
  ok(srv.call('t.settingsSave', { values: { '자유게시판': '끔' } }, T));
  no(srv.call('board', { board: '자유게시판' }, kim), /쓰지 않는/);
});

test('알림 : 주인별 기기, 골라 보내기 (학부모만), 알림함은 자기 것만, 연락 · 건의는 선생님께', () => {
  const { srv, T } = readyClass();
  const tok = {
    kim: ok(studentLogin(srv, '20301')).token,
    lee: ok(studentLogin(srv, '20302')).token,
    kimP: ok(srv.call('parent', { code: parentCode(srv, '20301') })).token,
    leeP: ok(srv.call('parent', { code: parentCode(srv, '20302') })).token,
  };
  const sub = {};
  for (const k of Object.keys(tok)) { sub[k] = fakeSub(); ok(srv.call('subscribe', { sub: sub[k], label: k }, tok[k])); }
  sub.T = fakeSub('https://web.push.apple.com/');
  ok(srv.call('subscribe', { sub: sub.T, label: '선생님 폰' }, T));
  assert.equal(srv.devs().length, 5);
  // 골라서 : 김하나 학부모만
  const r = ok(srv.call('t.send', { to: 'pick', sids: ['20301'], who: 'p', body: '내일 상담 오세요' }, T));
  assert.equal(r.sent, 1);
  assert.equal(r.results[0].who, '1번 김하나 학부모');
  assert.ok(r.noDevice.length === 0);
  const inbox = (k) => ok(srv.call('inbox', { endpoint: sub[k].endpoint })).msgs.map((m) => m.body);
  assert.deepEqual(inbox('kimP'), ['내일 상담 오세요']);
  assert.deepEqual(inbox('kim'), []);
  assert.deepEqual(inbox('leeP'), []);
  // 학생 모두
  assert.equal(ok(srv.call('t.send', { to: 'students', body: '체육복' }, T)).sent, 2);
  assert.deepEqual(inbox('lee'), ['체육복']);
  assert.deepEqual(inbox('leeP'), []);
  // 모두 : 기기 없는 학생 · 학부모 목록
  const all = ok(srv.call('t.send', { to: 'all', body: '방학' }, T));
  assert.equal(all.sent, 4);
  assert.ok(all.noDevice.includes('3번 박세나') && all.noDevice.includes('4번 최네모 학부모'));
  assert.equal(srv.tab('알림 기록').getLastRow(), 4);
  // 연락 → 선생님 기기에만
  ok(srv.call('contact', { kind: '지각', text: '병원 들렀다 가요' }, tok.lee));
  assert.match(inbox('T')[0], /지각 .* 병원/);
  assert.equal(inbox('kim').length, 2);
  // 다른 사람이 같은 기기에 로그인하면 알림함을 비운다
  ok(srv.call('subscribe', { sub: sub.kim, label: 'kim' }, tok.lee));
  assert.deepEqual(inbox('kim'), []);
  // 로그아웃 : 남의 기기는 못 지움
  ok(srv.call('unsubscribe', { endpoint: sub.kimP.endpoint }, tok.leeP));
  assert.equal(srv.devs().length, 5);
  ok(srv.call('unsubscribe', { endpoint: sub.kimP.endpoint }, tok.kimP));
  assert.equal(srv.devs().length, 4);
  no(srv.call('t.send', { to: 'pick', sids: [], body: 'x' }, T), /골라/);
  no(srv.call('t.send', { to: 'nobody', body: 'x' }, T), /골라/);
});

test('알림 : 중요 공지는 대상에게 바로, 안 읽은 사람에게만 다시 알림, 410 은 지우고 까닭', () => {
  const gone = new Set();
  const { srv, T } = readyClass({ push: (url) => (gone.has(url) ? 410 : 201) });
  const kim = ok(studentLogin(srv, '20301')).token;
  const lee = ok(studentLogin(srv, '20302')).token;
  const kimP = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  const subs = [fakeSub(), fakeSub(), fakeSub()];
  [kim, lee, kimP].forEach((t, i) => ok(srv.call('subscribe', { sub: subs[i] }, t)));
  const n = ok(srv.call('t.noticeSave', { notice: { title: '시험 범위', target: '학생', important: true } }, T));
  assert.equal(n.push.sent, 2, '학생에게만');
  assert.match(srv.tab('공지').data[1].join('|'), /\|O \d{4}-/);
  ok(srv.call('notice', { id: n.notice.id }, kim));
  gone.add(subs[1].endpoint);
  const r = ok(srv.call('t.remind', { id: n.notice.id }, T));
  assert.equal(r.results.length, 1, '안 읽은 이두리만');
  assert.equal(r.results[0].ok, false);
  assert.match(r.results[0].reason, /없어졌습니다/);
  assert.equal(srv.devs().length, 2, '사라진 등록은 지움');
  assert.ok(r.noDevice.includes('3번 박세나'));
});

test('알림 : 잠깐 오류는 2초 뒤 한 번 더, 기기 150대 · 속성 크기 안에서', () => {
  const { srv, T } = readyClass({ push: (url, n) => (n === 1 ? 503 : 201) });
  const kim = ok(studentLogin(srv, '20301')).token;
  ok(srv.call('subscribe', { sub: fakeSub() }, kim));
  const r = ok(srv.call('t.send', { to: 'all', body: 'x' }, T));
  assert.equal(r.sent, 1);
  for (let i = 0; i < 149; i++) ok(srv.call('subscribe', { sub: fakeSub() }, kim));
  no(srv.call('subscribe', { sub: fakeSub() }, kim), /꽉 찼습니다/);
  for (let i = 0; i < 3; i++) ok(srv.call('t.send', { to: 'all', body: '가'.repeat(120) }, T));   // 알림함이 꽉 차도 500KB 안
});

test('예약 공지 + 15분 자동 일 : 시각이 되면 알림, 저녁 7시 내일 일정, 아침 할 일', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  const sub = fakeSub(), tsub = fakeSub();
  ok(srv.call('subscribe', { sub }, kim));
  ok(srv.call('subscribe', { sub: tsub }, T));
  ok(srv.call('t.noticeSave', { notice: { title: '아침 공지', important: true, publishAt: '2027-03-02 10:00' } }, T));
  const inbox = (s) => ok(srv.call('inbox', { endpoint: s.endpoint })).msgs.map((m) => m.body);
  srv.run('tick()');
  assert.deepEqual(inbox(sub), []);
  srv.now = Date.UTC(2027, 2, 2, 1, 5);   // 10:05
  srv.run('tick()');
  assert.deepEqual(inbox(sub), ['[공지] 아침 공지']);
  srv.run('tick()');
  assert.equal(inbox(sub).length, 1, '두 번 보내지 않음');
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-03', title: '진단평가' } }, T));
  ok(srv.call('t.save', { tab: 'todos', row: { title: '생기부 점검', due: '2027-03-03' } }, T));
  srv.now = Date.UTC(2027, 2, 2, 10, 0);   // 19:00
  srv.run('tick()'); srv.run('tick()');
  assert.deepEqual(inbox(sub).filter((b) => /내일/.test(b)), ['내일 (03/03) : 진단평가']);
  srv.now = Date.UTC(2027, 2, 2, 22, 31);   // 03-03 07:31
  srv.run('tick()');
  assert.match(inbox(tsub)[0], /생기부 점검/);
});

test('자리 : 섞어 보기 → 정하기 → 학생은 반 전체 · 내 자리, 학부모는 내 아이 자리만', () => {
  const { srv, T } = readyClass();
  ok(srv.call('t.settingsSave', { values: { '자리 크기': '2x3', '자리 짝': '2', '자리 빈칸': '2-3', '자리 떨어뜨리기': '1/2' } }, T));
  const sh = ok(srv.call('t.seatsShuffle', {}, T));
  assert.equal(sh.rows, 2); assert.equal(sh.cols, 3);
  assert.equal(sh.grid[1][2], 'X');
  assert.deepEqual(sh.grid.flat().filter((v) => typeof v === 'number').sort(), [1, 2, 3, 4]);
  ok(srv.call('t.seatsApply', { grid: sh.grid }, T));
  assert.match(srv.tab('자리').data.flat().join(','), /김하나/);
  assert.equal(srv.tab('자리 기록').getLastRow(), 2);
  const kim = ok(studentLogin(srv, '20301')).token;
  const s = ok(srv.call('seats', {}, kim)).seats;
  assert.ok(s.mine);
  assert.equal(s.grid[s.mine.row - 1][s.mine.col - 1].name, '김하나');
  const p = ok(srv.call('seats', {}, ok(srv.call('parent', { code: parentCode(srv, '20302') })).token)).seats;
  const names = p.grid.flat().filter((x) => x && x !== 'X' && x.name).map((x) => x.name);
  assert.deepEqual(names, ['이두리']);
  // 시트에서 직접 고친 칸도 그대로
  srv.tab('자리').data[0][0] = '4';
  srv.cache.delete('seats');
  assert.equal(ok(srv.call('seats', {}, kim)).seats.grid[0][0].name, '최네모');
  no(srv.call('t.seatsApply', { grid: [[1, 1, null], [2, 3, 'X']] }, T), /두 번/);
});

test('일정 · 급식 : 나이스 + 학급 일정, 선생님만 일정은 선생님만, 나이스가 안 돼도 학급 일정은 보임', () => {
  let neisDown = false;
  const neis = (url) => {
    if (neisDown) return 'throw';
    if (/schoolInfo/.test(url)) return { schoolInfo: [{ head: [{ list_total_count: 1 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [{ SCHUL_NM: '평택여자고등학교', ATPT_OFCDC_SC_CODE: 'J10', SD_SCHUL_CODE: '7530000' }] }] };
    if (/SchoolSchedule/.test(url)) return { SchoolSchedule: [{ head: [{ list_total_count: 2 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [
      { AA_YMD: '20270302', EVENT_NM: '입학식', TW_GRADE_EVENT_YN: 'N', ONE_GRADE_EVENT_YN: 'Y' },
      { AA_YMD: '20270303', EVENT_NM: '개학', SBTR_DD_SC_NM: '해당없음' },
    ] }] };
    if (/mealServiceDietInfo/.test(url)) return { mealServiceDietInfo: [{ head: [{ list_total_count: 1 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [
      { MLSV_YMD: '20270302', MMEAL_SC_NM: '중식', DDISH_NM: '쌀밥<br/>미역국 (5.6.)<br/>제육볶음*', CAL_INFO: '800 Kcal' },
    ] }] };
    return { RESULT: { CODE: 'INFO-200' } };
  };
  const { srv, T } = readyClass({ neis });
  const kim = ok(studentLogin(srv, '20301')).token;
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-04', title: '반 회의' } }, T));
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-04', title: '학부모 상담 준비', target: '선생님' } }, T));
  const c = ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31', meal: true }, kim));
  assert.deepEqual(c.events.map((e) => e.title), ['개학', '반 회의'], '1학년 행사(입학식) · 선생님 일정은 빠짐');
  assert.deepEqual(c.meals['2027-03-02'][0].dishes, ['쌀밥', '미역국', '제육볶음']);
  assert.ok(ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, T)).events.some((e) => e.title === '학부모 상담 준비'));
  const h = ok(srv.call('home', {}, kim));
  assert.equal(h.meal[0].type, '중식');
  neisDown = true;
  ok(srv.call('t.refresh', {}, T));
  const d = ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, kim));
  assert.deepEqual(d.events.map((e) => e.title), ['반 회의']);
  assert.match(d.neisError, /연결/);
});

test('첨부 : 선생님이 올리고, 공지를 볼 수 있는 사람만 받는다', () => {
  const { srv, T } = readyClass();
  const data = Buffer.from('%PDF-1.4 가정통신문').toString('base64');
  const f = ok(srv.call('t.upload', { name: '통신문.pdf', type: 'application/pdf', data }, T)).file;
  const n = ok(srv.call('t.noticeSave', { notice: { title: '통신문', target: '학부모', files: [f] } }, T)).notice;
  const p = ok(srv.call('parent', { code: parentCode(srv, '20301') })).token;
  const s = ok(studentLogin(srv, '20301')).token;
  const got = ok(srv.call('file', { nid: n.id, fid: f.id }, p));
  assert.equal(Buffer.from(got.data, 'base64').toString(), '%PDF-1.4 가정통신문');
  no(srv.call('file', { nid: n.id, fid: f.id }, s), /없거나/);
  no(srv.call('file', { nid: n.id, fid: 'file000000000000000000' }, p), /첨부/);
  assert.equal(ok(srv.call('notice', { id: n.id }, p)).notice.fileList[0].name, '통신문.pdf');
});

test('시트를 선생님이 직접 고쳐도 : 날짜 칸 · 숫자 학번 · 열 순서', () => {
  const { srv, T } = readyClass();
  const sh = srv.tab('학생');
  // 열 순서를 바꾸고 학번을 숫자로
  sh.data = sh.data.map((r) => [r[2], r[1], r[0], ...r.slice(3)]);
  sh.data[1][0] = 20301;
  ok(srv.call('t.refresh', {}, T));
  ok(studentLogin(srv, '20301'));
  const ev = srv.tab('학급 일정');
  ev.data.push(['x1', new Date(Date.UTC(2027, 2, 9, -9)), '', '날짜로 적은 일정', '', '']);
  ok(srv.call('t.refresh', {}, T));
  assert.ok(ok(srv.call('t.list', { tab: 'events' }, T)).list.some((e) => e.date === '2027-03-09'));
});

test('명단 붙여넣기 : 엑셀 · 띄어쓰기, 같은 학번은 고침, 못 읽은 줄 알려 줌', () => {
  const { srv, T } = readyClass();
  const r = ok(srv.call('t.studentsPaste', { text: '5 정다섯 20305\n20301 김하나나 1\n아무말\n' }, T));
  assert.equal(r.added, 1); assert.equal(r.updated, 1);
  assert.deepEqual(r.skipped, ['아무말']);
  const list = ok(srv.call('t.students', {}, T)).list;
  assert.equal(list.length, 5);
  assert.equal(list.find((s) => s.sid === '20301').name, '김하나나');
  assert.match(list.find((s) => s.sid === '20305').parentLink, /^https:\/\/ark001-lgtm\.github\.io\/uriban\/p\/#p=[A-Z0-9]{8}$/);
  assert.equal(list[0].pw, '처음 1234');
});

test('교무수첩 · 학급 일정 : 쓰기 · 고치기 · 지우기, 학생은 못 함', () => {
  const { srv, T } = readyClass();
  const t = ok(srv.call('t.save', { tab: 'todos', row: { title: '상담 일지', due: '2027-03-05', important: true } }, T)).row;
  ok(srv.call('t.save', { tab: 'todos', row: { id: t.id, title: '상담 일지', done: true } }, T));
  assert.equal(ok(srv.call('t.list', { tab: 'todos' }, T)).list.length, 0, '끝낸 할 일은 목록에 안 보임');
  ok(srv.call('t.del', { tab: 'todos', id: t.id }, T));
  assert.equal(srv.tab('교무수첩').getLastRow(), 1, '지우면 시트에서도 없어짐');
  const kim = ok(studentLogin(srv, '20301')).token;
  no(srv.call('t.save', { tab: 'todos', row: { title: 'x' } }, kim), /선생님만/);
  no(srv.call('t.save', { tab: 'students', row: {} }, T), /알 수 없는/);
});

test('선생님 첫 화면 · 설정 · 다른 기기 로그아웃', () => {
  const { srv, T } = readyClass();
  const kim = ok(studentLogin(srv, '20301')).token;
  ok(srv.call('contact', { kind: '결석', text: '아파요' }, kim));
  ok(srv.call('t.settingsSave', { values: { '건의함': '켬' } }, T));
  ok(srv.call('write', { board: '건의함', title: '건의', body: '내용' }, kim));
  const h = ok(srv.call('t.home', {}, T));
  assert.equal(h.contactsNew, 1); assert.equal(h.postsNew, 1); assert.equal(h.students, 4);
  const s = ok(srv.call('t.settings', {}, T));
  assert.ok(s.list.find((x) => x.key === '앱 이름'));
  assert.ok(!s.list.find((x) => /^자리|게시판|건의함/.test(x.key)), '자리 · 게시판 설정은 화면에 안 보임');
  assert.ok(s.list.find((x) => x.key === '학급 달력 지정인') && s.list.find((x) => x.key === '출결 신청'));
  ok(srv.call('t.settingsSave', { values: { '앱 이름': '2학년 3반', '없는 항목': 'x' } }, T));
  assert.equal(ok(srv.call('hello', {})).app, '2학년 3반');
  const r = ok(srv.call('t.logoutAll', {}, T));
  no(srv.call('t.home', {}, T), /다시 로그인/);
  ok(srv.call('t.home', {}, r.token));
  assert.deepEqual(srv.errors, []);
});

test('빠르게 : 쓴 뒤에도 시트를 다시 읽지 않는다 · 묶어 받기 · 시트 직접 고치면 바로 · 15분마다 미리 읽기', () => {
  const { srv, T } = readyClass();
  const kim = ok(srv.call('login', { sid: '20301', first: '1234' })).token;
  ok(srv.call('home', {}, kim));
  ok(srv.call('t.list', { tab: 'todos' }, T));
  // 쓰기 : 시트에 한 번 쓰고, 읽기는 기억에서
  ok(srv.call('t.save', { tab: 'todos', row: { title: '생기부 입력' } }, T));
  const before = srv.reads;
  const l = ok(srv.call('t.list', { tab: 'todos' }, T));
  assert.equal(srv.reads, before, '쓴 뒤 목록은 시트를 다시 읽지 않음');
  assert.ok(l.list.some((t) => t.title === '생기부 입력'));

  // 묶어 받기 : 한 번에 여러 화면, 읽기만
  const m = ok(srv.call('many', { calls: [['notices', {}], ['seats', {}], ['attendance', {}], ['notice', { id: 'x' }], ['t.students', {}]] }, kim));
  assert.equal(m.results.length, 5);
  assert.ok(m.results[0].ok && Array.isArray(m.results[0].list));
  assert.ok(m.results[1].ok && m.results[2].ok);
  assert.match(m.results[3].error, /묶어 부를 수 없는/, '공지 열기(읽음 남김)는 묶지 않음');
  assert.match(m.results[4].error, /묶어 부를 수 없는/, '학생은 선생님 것을 못 부름');
  const mt = ok(srv.call('many', { calls: [['t.home', {}], ['t.list', { tab: 'todos' }], ['t.students', {}]] }, T));
  assert.ok(mt.results.every((r) => r.ok));
  no(srv.call('many', { calls: [['notices', {}]] }, 'u1.bad.token'), /로그인/);

  // 선생님이 시트를 직접 고침 → onSheetEdit 가 기억을 지움 → 바로 보임
  const sh = srv.tab('교무수첩');
  const head = sh.data[0];
  sh.data[1][head.indexOf('할 일')] = '시트에서 고친 할 일';
  assert.ok(!ok(srv.call('t.list', { tab: 'todos' }, T)).list.some((t) => t.title === '시트에서 고친 할 일'), '트리거 전에는 기억한 것');
  srv.run('onSheetEdit({})');
  assert.ok(ok(srv.call('t.list', { tab: 'todos' }, T)).list.some((t) => t.title === '시트에서 고친 할 일'));

  // 트리거가 놓쳐도 : 15분 자동 일이 드라이브 수정 시각을 보고 새로 읽음
  sh.data[1][head.indexOf('할 일')] = '트리거가 놓친 고침';
  srv.advance(60000);
  srv.touch();
  srv.run('tick()');
  assert.ok(ok(srv.call('t.list', { tab: 'todos' }, T)).list.some((t) => t.title === '트리거가 놓친 고침'));

  // 미리 읽기 : 기억이 비어도 15분 자동 일이 채워 둠 → 앱 요청은 시트를 읽지 않음
  srv.cache.clear();
  srv.run('tick()');
  const r0 = srv.reads;
  ok(srv.call('home', {}, kim));
  ok(srv.call('t.home', {}, T));
  ok(srv.call('notices', {}, kim));
  assert.equal(srv.reads, r0, '미리 읽어 둔 뒤에는 시트를 읽지 않음');
  assert.deepEqual(srv.errors, []);
});

test('교무수첩 : 메모 · 시각 있는 내 일정', () => {
  const { srv, T } = readyClass();
  const n = ok(srv.call('t.save', { tab: 'notes', row: { title: '학부모 상담 메모', body: '1. 진로\n2. 성적', tag: '상담' } }, T)).row;
  assert.ok(n.id && n.created && n.updated);
  srv.advance(60000);
  ok(srv.call('t.save', { tab: 'notes', row: { title: '고정 메모', pinned: true } }, T));
  ok(srv.call('t.save', { tab: 'notes', row: { id: n.id, title: '학부모 상담 메모', body: '1. 진로\n2. 성적\n3. 교우' } }, T));
  const list = ok(srv.call('t.list', { tab: 'notes' }, T)).list;
  assert.equal(list[0].title, '고정 메모', '고정한 메모가 위');
  assert.match(list[1].body, /교우/);
  assert.equal(list[1].created, n.created, '고쳐도 만든 시각은 그대로');
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-04', time: '15:30', title: '학부모 상담', target: '선생님' } }, T));
  no(srv.call('t.save', { tab: 'events', row: { date: '2027-03-04', time: '25:00', title: 'x' } }, T), /시각/);
  const cal = ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, T));
  const ev = cal.events.find((e) => e.title === '학부모 상담');
  assert.equal(ev.time, '15:30');
  const kim = ok(srv.call('login', { sid: '20301', first: '1234' })).token;
  assert.ok(!ok(srv.call('calendar', { from: '2027-03-01', to: '2027-03-31' }, kim)).events.some((e) => e.title === '학부모 상담'), '학생에게 안 보임');
  // 아침 알림에 오늘 내 일정도
  ok(srv.call('t.save', { tab: 'events', row: { date: '2027-03-02', time: '16:00', title: '학년 협의회', target: '선생님' } }, T));
  ok(srv.call('subscribe', { sub: fakeSub(), label: 'PC' }, T));
  srv.now = Date.UTC(2027, 2, 1, 22, 45);   // 3/2 07:45 (서울)
  srv.run('tick()');
  const d = srv.devs().find((x) => x.r === 't');
  assert.ok(d.inbox.some((m) => /학년 협의회/.test(m.body) && /16:00/.test(m.body)), JSON.stringify(d.inbox));
  ok(srv.call('t.del', { tab: 'notes', id: n.id }, T));
  assert.equal(ok(srv.call('t.list', { tab: 'notes' }, T)).list.length, 1);
});

test('학생 · 학부모 화면 보기 : 선생님만, 진짜 자료는 그대로, 읽음 안 남김, 2시간, 선생님 로그아웃하면 끝', () => {
  const { srv, T } = readyClass();
  no(srv.call('t.viewAs', { sid: '20301', as: 's' }, studentLogin(srv, '20302').token), /선생님만/);
  no(srv.call('t.viewAs', { sid: '99999', as: 's' }, T), /학생을 골라/);
  const n = ok(srv.call('t.noticeSave', { notice: { kind: '공지', title: '미리 보기 시험 공지', target: '전체', body: '내용' } }, T)).notice;
  const v = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T));
  assert.equal(v.name, '김하나');
  assert.equal(v.token, undefined, '답에 token 이라는 이름을 쓰지 않는다 (앱이 선생님 로그인으로 바꿔 끼우므로)');
  const home = ok(srv.call('home', {}, v.viewToken));
  assert.equal(home.me.name, '김하나');
  assert.ok(home.notices.some((x) => x.title === '미리 보기 시험 공지'));
  ok(srv.call('notice', { id: n.id }, v.viewToken));
  const st = ok(srv.call('t.noticeStatus', { id: n.id }, T));
  assert.ok(!st.people.find((p) => p.sid === '20301').s, '선생님이 본 것은 학생 읽음으로 남지 않는다');
  ok(srv.call('many', { calls: [['notices'], ['seats'], ['attendance']] }, v.viewToken));
  for (const [a, b] of [['write', { board: '건의함', title: 't', body: 'b' }], ['contact', { kind: '결석', date: '2027-03-02', text: 'x' }],
    ['subscribe', { sub: fakeSub() }], ['unsubscribe', { endpoint: 'x' }], ['pushTest', { endpoint: 'x' }], ['delMine', { id: 'x' }], ['t.home', {}], ['t.try', { sid: '20301' }]]) {
    no(srv.call(a, b, v.viewToken), /미리 보기|선생님만/);
  }
  const p = ok(srv.call('t.viewAs', { sid: '20301', as: 'p' }, T));
  const ph = ok(srv.call('home', {}, p.viewToken));
  assert.equal(ph.me.role, 'p');
  no(srv.call('board', { board: '자유게시판' }, p.viewToken), /학생만/);
  srv.advance(2 * 3600 * 1000 + 1000);
  no(srv.call('home', {}, v.viewToken), /미리 보기 시간이 끝났습니다/);
  const v2 = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T));
  ok(srv.call('t.logoutAll', {}, T));
  no(srv.call('home', {}, v2.viewToken), /미리 보기 시간이 끝났습니다/);
  // 학생 본인 로그인은 그대로
  ok(srv.call('home', {}, studentLogin(srv, '20301').token));
});

/* ───────── 교과 앱 잇기 (School.js) ───────── */
import crypto from 'node:crypto';
const hmac = (payload, key) => crypto.createHmac('sha256', Buffer.from(key, 'utf8')).update(payload).digest('base64url');
/** 교과 앱이 하는 것과 같은 확인 (School 의 hubRole_ · ssoUser_) */
function schoolCheck(token, key, now) {
  const p = String(token).split('.');
  const body = p.slice(0, -1).join('.');
  assert.equal(hmac(body, key), p[p.length - 1], '서명이 교과 앱 열쇠(교사 비밀번호 해시)와 맞음');
  const exp = Number(p[p.length - 3]);
  assert.ok(exp > now && exp <= now + 10 * 60000, '만료 3분 (교과 앱은 10분 넘으면 받지 않음)');
  assert.match(p[p.length - 2], /^[0-9a-f]{16,64}$/i, '난수 모양');
  return p;
}
test('교과 앱 잇기 : 설정이 없으면 꺼짐 (명단에 없는 학번은 지금처럼 막힘)', () => {
  const { srv, T } = readyClass();
  no(srv.call('login', { sid: '10101', h: clientHash('10101', 'k-pass-123') }), /맞지 않습니다/);
  assert.equal(ok(srv.call('me', {}, T)).me.school, false);
  no(srv.call('t.school', { app: 'essay' }, T), /설정되지 않았습니다/);
  assert.deepEqual(ok(srv.call('me', {}, studentLogin(srv, '20301').token)).me.subjects, []);
});

test('교과 앱 잇기 : 선생님은 교사 관리와 같은 서명 링크로 교사 화면 · 테스트 학생 · 학생 계정', () => {
  const { srv, T } = readyClass();
  withSchool(srv, { key: '1234' });
  no(srv.call('t.school', { app: 'essay' }, T), /처음 값\(1234\)/);
  srv.cache.delete('school-key'); withSchool(srv, { key: 'abc123teacherhash', pepper: '' }); no(srv.call('t.school', { app: 'essay' }, T), /비밀 열쇠가 없습니다/);
  srv.cache.delete('school-key');
  withSchool(srv, { key: 'abc123teacherhash' });
  srv.cache.delete('school-key');
  assert.equal(ok(srv.call('me', {}, T)).me.school, true);
  const r = ok(srv.call('t.school', { app: 'essay' }, T));
  assert.match(r.url, /^https:\/\/script\.google\.com\/macros\/s\/AKfycbESSAY\/exec\?hub=/);
  const tok = decodeURIComponent(new URL(r.url).searchParams.get('hub'));
  const p = schoolCheck(tok, hubKey('abc123teacherhash'), srv.now);
  assert.deepEqual([p.length, p[0], p[1]], [5, 'essay', 'teacher']);
  const t2 = ok(srv.call('t.school', { app: 'essay' }, T));
  assert.notEqual(t2.url, r.url, '열 때마다 새 링크 (한 번만 쓰는 난수)');
  const acc = new URL(ok(srv.call('t.school', { app: 'accounts' }, T)).url);
  assert.equal(acc.searchParams.get('view'), 'users');
  assert.equal(decodeURIComponent(acc.searchParams.get('hub')).split('.')[0], 'academic');
  const test = decodeURIComponent(new URL(ok(srv.call('t.school', { app: 'experiment', role: 'test' }, T)).url).searchParams.get('hub'));
  assert.equal(test.split('.')[1], 'test');
  no(srv.call('t.school', { app: 'accounts', role: 'test' }, T), /테스트 학생으로 열 수 없습니다/);
  no(srv.call('t.school', { app: 'nope' }, T), /알 수 없는 앱/);
  no(srv.call('t.school', { app: 'essay' }, studentLogin(srv, '20301').token), /선생님만/);
});

test('교과 앱 잇기 : 우리 반 학생은 로그인 한 번으로 교과 앱 학생 화면 (#sso), 학부모 · 미리 보기는 안 됨', () => {
  const { srv, T } = readyClass();
  withSchool(srv, { key: 'abc123teacherhash' });
  const kim = studentLogin(srv, '20301').token;
  const me = ok(srv.call('me', {}, kim)).me;
  assert.deepEqual(me.subjects.map((s) => s.id), ['academic', 'assess']);
  assert.ok(ok(srv.call('home', {}, kim)).me.subjects.length === 2, '홈에도');
  const r = ok(srv.call('subject', { app: 'essay' }, kim));
  assert.match(r.url, /^https:\/\/ark001-lgtm\.github\.io\/student\/assess\/#sso=sso1\.assess\.20301\./);
  assert.match(ok(srv.call('subject', { app: 'assess' }, kim)).url, /sso1\.assess\.20301\./);
  const p = schoolCheck(r.url.split('#sso=')[1], hubKey('abc123teacherhash'), srv.now);
  assert.deepEqual([p.length, p[0], p[1], p[2]], [6, 'sso1', 'assess', '20301']);
  const lee = studentLogin(srv, '20302').token;   // 계정 시트에 없는 우리 반 학생
  assert.deepEqual(ok(srv.call('me', {}, lee)).me.subjects, []);
  no(srv.call('subject', { app: 'essay' }, lee), /교과 앱 계정이 없습니다/);
  no(srv.call('subject', { app: 'nope' }, kim), /알 수 없는 앱/);
  const code = parentCode(srv, '20301');
  const par = ok(srv.call('parent', { code })).token;
  assert.equal(ok(srv.call('me', {}, par)).me.subjects, undefined, '학부모에게는 교과 앱이 없다');
  no(srv.call('subject', { app: 'academic' }, par), /학생만/);
  const v = ok(srv.call('t.viewAs', { sid: '20301', as: 's' }, T));
  no(srv.call('subject', { app: 'essay' }, v.viewToken), /미리 보기/);
});

test('교과 앱 잇기 : 수업만 듣는 학생은 교과 앱 계정으로 로그인 (역할 k), 우리 반 기능은 못 씀, 비밀번호 바꾸기', () => {
  const { srv } = readyClass();
  const { users } = withSchool(srv, { key: 'abc123teacherhash', pepper: '' });
  const first = ok(srv.call('login', { sid: '10101', h: clientHash('10101', 'k-pass-123') }));
  assert.equal(first.school, true, '기기에게 교과 앱 방식 비밀번호 값을 달라고 함');
  assert.equal(first.token, undefined);
  no(srv.call('login', { sid: '10101', h: 'x', sh: sha('wrong') }), /맞지 않습니다/);
  const k = ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('k-pass-123') }));
  assert.equal(k.me.role, 'k');
  assert.equal(k.me.name, '최수업');
  assert.equal(k.me.first, false);
  assert.equal(k.me.subjects.length, 2);
  srv.run(`EDU_PEPPER_ = ${JSON.stringify(PEPPER)}`); ok(srv.call('subject', { app: 'experiment' }, k.token)); srv.run("EDU_PEPPER_ = ''");   // 입장 링크에는 비밀 열쇠가 꼭 있어야 한다
  assert.deepEqual(ok(srv.call('notices', {}, k.token)).list, [], '과목별 공지만 (여기서는 없음)');
  for (const a of ['home', 'calendar', 'board', 'seats', 'attendance', 'contact', 'attReqs', 'attReqSend', 'counsel', 'counselBook', 'read']) no(srv.call(a, {}, k.token), /우리 반 학생만/);
  const m = ok(srv.call('many', { calls: [['me'], ['home']] }, k.token));
  assert.equal(m.results[0].ok, true);
  assert.equal(m.results[1].ok, false);
  no(srv.call('t.home', {}, k.token), /선생님만|우리 반 학생만/);
  no(srv.call('login', { sid: '00000', h: 'x', sh: sha('x') }), /맞지 않습니다/, '교과 앱 테스트 학생은 들어올 수 없음');
  // 비밀번호 바꾸기 : 계정 시트의 비밀번호 칸이 바뀌고, 예전 표는 못 씀
  no(srv.call('password', { sh: sha('new-k-pass'), osh: sha('wrong') }, k.token), /지금 비밀번호/);
  no(srv.call('password', { sh: sha('1234'), osh: sha('k-pass-123') }, k.token), /1234/);
  const np = ok(srv.call('password', { sh: sha('new-k-pass'), osh: sha('k-pass-123') }, k.token));
  assert.equal(users.getRange(3, 4).getValues()[0][0], sha('new-k-pass'));
  no(srv.call('me', {}, k.token), /비밀번호가 바뀌어서/);
  ok(srv.call('me', {}, np.token));
  ok(srv.call('login', { sid: '10101', h: 'x', sh: sha('new-k-pass') }));
  // 처음 비밀번호(1234) 학생 : 바꾸도록 (지금 비밀번호 없이)
  const f = ok(srv.call('login', { sid: '10102', h: 'x', sh: sha('1234') }));
  assert.equal(f.me.first, true);
  ok(srv.call('password', { sh: sha('my-new-pass') }, f.token));
  // 다섯 번 틀리면 잠시 막음
  for (let i = 0; i < 5; i++) srv.call('login', { sid: '10101', h: 'x', sh: sha('bad' + i) });
  no(srv.call('login', { sid: '10101', h: 'x', sh: sha('new-k-pass') }), /여러 번 틀려서/);
});
