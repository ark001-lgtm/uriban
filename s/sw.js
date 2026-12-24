// 학생 · 학부모 앱 서비스 워커 (알림 · 화면 파일 기억). 화면 파일을 바꾸면 cache 번호를 올린다.
importScripts('../common/config.js');
self.UB_SW = {
  prefix: 'uriban-s-', cache: 'uriban-s-v19', log: 'uriban-s-log', title: '우리 반',
  files: ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/badge-72.png',
    '../common/ub.js', '../common/lessons.js', '../common/past.js', '../common/ub.css', '../common/config.js', '../common/inapp.js'],
};
importScripts('../common/sw-core.js');
