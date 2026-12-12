// 테스트용: 페이지 스크립트보다 먼저 실행돼 가짜 window.claude를 단다(Playwright addInitScript).
window.claude = { use: (n) => import("/tests/helpers/fake-claude.js").then((m) => m.use(n)) };
