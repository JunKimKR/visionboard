// e2e 공용: 로컬 서버, Chromium, CDN 주소를 vendor/ 파일로 돌려주는 route, 작은 테스트 러너.
// 바깥 네트워크로 나가는 요청은 모두 막고 기록한다(테스트가 인터넷에 기대지 않게).
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const VENDOR = path.join(ROOT, "vendor");
const CDN = {
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs": "mediapipe/vision_bundle.esm.js",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm/vision_wasm_internal.js": "mediapipe/wasm/vision_wasm_internal.js",
  "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.esm.js": "html2canvas.esm.js",
};

async function start({ port = Number(process.env.PORT) || 8765 } = {}) {
  const { startServer } = await import(pathToFileURL(path.join(ROOT, "scripts/serve.mjs")).href);
  const server = await startServer({ port });
  const browser = await chromium.launch();
  const problems = [];
  const base = `http://127.0.0.1:${port}`;

  async function newContext(options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ...options });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      const file = CDN[route.request().url()];
      if (!file) {
        problems.push(`blocked network request: ${route.request().url()}`);
        return route.abort();
      }
      return route.fulfill({ path: path.join(VENDOR, file), contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" } });
    });
    return context;
  }

  async function openPage(context, urlPath) {
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(base + urlPath);
    return page;
  }

  async function close() {
    await browser.close();
    await new Promise((r) => server.close(r));
  }

  return { base, newContext, openPage, problems, close };
}

function createRunner() {
  let passed = 0;
  let failed = 0;
  return {
    async test(name, fn) {
      if (process.env.ONLY && !name.includes(process.env.ONLY)) return; // 한 테스트만: ONLY="이름 일부"
      try {
        await fn();
        passed++;
        console.log(`ok - ${name}`);
      } catch (e) {
        failed++;
        console.log(`not ok - ${name}\n    ${String(e?.stack ?? e).split("\n").slice(0, 4).join("\n    ")}`);
      }
    },
    finish(problems = []) {
      for (const p of problems) console.log(`problem: ${p}`);
      if (problems.length) failed++;
      console.log(`${passed} passed, ${failed} failed`);
      return failed ? 1 : 0;
    },
  };
}

module.exports = { ROOT, VENDOR, start, createRunner };
