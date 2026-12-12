// 앱 전체 흐름 테스트: 가짜 window.claude(tests/helpers/fake-claude.js)로 입력 → 분석 → 리포트 → 저장·기록까지.
// 실행: node tests/e2e/app.e2e.cjs   (vendor/가 있어야 함: npm run vendor)
// 완성된 리포트 화면은 REPORT_SHOT(기본: 임시 폴더의 face-report-app-report.png)에 스크린샷으로 남긴다.
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { ROOT, VENDOR, start, createRunner } = require("./lib.cjs");

const REPORT_SHOT = process.env.REPORT_SHOT || path.join(os.tmpdir(), "face-report-app-report.png");
const INIT = path.join(ROOT, "tests/e2e/init-claude.js");
const PORTRAIT = path.join(VENDOR, "test/portrait.jpg");
const TOOL_PATHS = [path.join(VENDOR, "mediapipe/wasm/vision_wasm_internal.wasm"), path.join(VENDOR, "mediapipe/face_landmarker.bin")];
const GUIDE = require(path.join(ROOT, "tests/fixtures/guide.valid.json"));
const NO_STORE = "저장 기능을 쓸 수 없어요. 리포트는 만들 수 있지만 보관되지 않아요.";

(async () => {
  const env = await start({ port: 8765 });
  const t = createRunner();

  async function openApp(fake = {}, { clipboardFails = false } = {}) {
    const context = await env.newContext({ timezoneId: "Asia/Seoul" });
    await context.addInitScript((f) => {
      window.__fake = f;
    }, fake);
    if (clipboardFails) {
      await context.addInitScript(() => {
        if (navigator.clipboard) navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
      });
    }
    await context.addInitScript({ path: INIT });
    const page = await env.openPage(context, "/");
    return { context, page };
  }

  // 새 리포트 화면에서 측정 도구 파일, 기본 정보, 사진 3장을 넣는다.
  async function fill(page, { name = "테스트", memo = "", front = PORTRAIT } = {}) {
    await page.click('[data-action="new"]');
    await page.setInputFiles("input[data-tools]", TOOL_PATHS);
    await page.waitForSelector(".tools-ok");
    await page.fill('input[name="name"]', name);
    await page.fill('input[name="age"]', "52");
    for (const [field, value] of [["glasses", "yes"], ["hairTexture", "직모"], ["hairDensity", "보통"], ["hairConcern", "정수리"], ["wanted", "지적인"]]) {
      await page.click(`input[name="${field}"][value="${value}"] + span`);
    }
    if (memo) await page.fill('input[name="memo"]', memo);
    for (const key of ["front", "left", "right"]) {
      await page.setInputFiles(`input[data-slot="${key}"]`, key === "front" ? front : PORTRAIT);
    }
    await page.waitForSelector('[data-action="start"]:not([disabled])');
  }

  async function makeReport(page, options) {
    await fill(page, options);
    await page.click('[data-action="start"]');
    await page.waitForSelector('[data-role="report"]', { timeout: 30000 });
  }

  const calls = (page) => page.evaluate(() => window.__calls.map((c) => ({ tag: c.tag, images: c.images, modelTier: c.modelTier, prompt: c.prompt })));
  const countTag = async (page, tag) => (await calls(page)).filter((c) => c.tag === tag).length;
  const dbState = (page) => page.evaluate(() => {
    const dump = window.__dbDump();
    const entries = Object.entries(dump);
    return {
      people: entries.filter(([p]) => p.includes("/lists/people/")).map(([, body]) => body),
      reports: entries.filter(([p]) => p.includes("/lists/reports/")).map(([, body]) => body),
      raw: JSON.stringify(dump),
    };
  });
  const reportText = (page) => page.locator('[data-role="report"]').innerText();

  await t.test("happy path report", async () => {
    const { context, page } = await openApp();
    await fill(page);
    await page.evaluate(() => {
      window.__previews = [...document.querySelectorAll(".slot-preview canvas")];
    });
    await page.click('[data-action="start"]');
    await page.waitForSelector('[data-role="report"]', { timeout: 30000 });
    // 완료되면 사진을 메모리에서 버린다(canvas 폭 0).
    assert.deepEqual(await page.evaluate(() => window.__previews.map((c) => c.width)), [0, 0, 0]);
    const text = await reportText(page);
    assert.match(text, /지적·댄디형/);
    assert.equal(await page.locator(".ratio").count(), 4);
    assert.match(await page.locator('[data-role="report"]').innerHTML(), /<svg/);
    assert.match(text, /안경테 모양/);
    assert.match(text, /비슷한 분위기 연예인/);
    assert.match(text, /complex/);
    const list = await calls(page);
    assert.deepEqual(list.map((c) => [c.tag, c.images, c.modelTier]),
      [["[A:분석]", 3, "complex"], ["[B:가이드]", 0, "complex"], ["[C:연예인]", 0, "default"]]);
    assert.ok(list.every((c) => !c.prompt.includes("테스트")), "a prompt contains the name");
    const db = await dbState(page);
    assert.equal(db.people.length, 1);
    assert.equal(db.reports.length, 1);
    assert.equal(db.reports[0].status, "complete");
    assert.ok(!db.raw.includes("data:") && !db.raw.includes("blob:"), "photo data in db");
    await page.screenshot({ path: REPORT_SHOT, fullPage: true });
    await context.close();
  });

  await t.test("save png", async () => {
    const { context, page } = await openApp();
    await makeReport(page);
    await page.click('[data-action="save-png"]');
    await page.waitForFunction(() => window.__saved !== null, null, { timeout: 30000 });
    const today = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    });
    const saved = await page.evaluate(() => window.__saved);
    assert.equal(saved.filename, `리포트_테스트_${today}.png`);
    assert.ok(saved.size > 50000, `png is only ${saved.size} bytes`);
    await page.getByText("저장했어요.").waitFor();
    await context.close();
  });

  await t.test("copy falls back to textarea", async () => {
    const { context, page } = await openApp({}, { clipboardFails: true });
    await makeReport(page);
    await page.click('[data-action="copy-barber"][data-which="forFace"]');
    const box = page.locator("textarea.copy-text");
    await box.waitFor();
    assert.equal(await box.inputValue(), GUIDE.hairForFace.barberScript);
    await context.close();
  });

  await t.test("no-face front shows 측정 없음", async () => {
    const { context, page } = await openApp();
    const gray = await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = 600;
      c.height = 800;
      const g = c.getContext("2d");
      g.fillStyle = "#808080";
      g.fillRect(0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    await makeReport(page, { front: { name: "gray.jpg", mimeType: "image/jpeg", buffer: Buffer.from(gray) } });
    assert.match(await reportText(page), /측정 없음\(사진 판단만\)/);
    assert.equal(await page.locator(".ratio").count(), 0);
    const a = (await calls(page)).find((c) => c.tag === "[A:분석]");
    assert.match(a.prompt, /측정값 없음/);
    await context.close();
  });

  await t.test("guide failure then retry keeps one report", async () => {
    const { context, page } = await openApp({ failGuideOnce: "upstream_error" });
    await fill(page);
    await page.click('[data-action="start"]');
    await page.getByText("일시적인 문제가 생겼어요").waitFor({ timeout: 30000 });
    await page.locator('[data-action="retry"]', { hasText: "다시 시도" }).waitFor();
    let db = await dbState(page);
    assert.equal(db.reports.length, 1);
    assert.equal(db.reports[0].status, "partial");
    await page.click('[data-action="retry"]');
    await page.waitForSelector('[data-role="report"]', { timeout: 30000 });
    db = await dbState(page);
    assert.equal(db.reports.length, 1);
    assert.equal(db.reports[0].status, "complete");
    assert.equal(await countTag(page, "[A:분석]"), 1);
    await context.close();
  });

  // 분석 중 페이지가 닫히는 경우: 미완성 리포트를 기록에서 열어 남은 단계만 다시 만든다.
  await t.test("resume finishes a saved partial report", async () => {
    const { context, page } = await openApp({ failGuideOnce: "upstream_error" });
    await fill(page);
    await page.click('[data-action="start"]');
    await page.getByText("일시적인 문제가 생겼어요").waitFor({ timeout: 30000 });
    await page.click('[data-role="progress-error"] [data-action="home"]');
    await page.click('[data-action="open-person"]');
    await page.click('[data-action="open-report"]');
    await page.getByText("가이드가 아직 없어요.").waitFor();
    await page.locator('[data-action="resume"]').first().click();
    await page.waitForSelector('[data-role="report"] [data-section="hair"]', { timeout: 30000 });
    const db = await dbState(page);
    assert.equal(db.reports.length, 1);
    assert.equal(db.reports[0].status, "complete");
    assert.equal(await countTag(page, "[A:분석]"), 1);
    await context.close();
  });

  // 실제 db는 저장에 시간이 걸려 그동안 입력 화면이 남는다. 쓰기를 늦춰 두 번째 누름이 같은 버튼에 닿게 한다.
  await t.test("double start runs once", async () => {
    const { context, page } = await openApp({ dbDelayMs: 300 });
    await fill(page);
    await page.dblclick('[data-action="start"]');
    await page.waitForSelector('[data-role="report"]', { timeout: 30000 });
    assert.equal(await countTag(page, "[A:분석]"), 1);
    assert.equal((await dbState(page)).reports.length, 1);
    await context.close();
  });

  await t.test("abort shows retry", async () => {
    const { context, page } = await openApp({ delayMs: 5000 });
    await fill(page);
    await page.click('[data-action="start"]');
    await page.waitForSelector('[data-step="2"][data-status="run"]', { timeout: 30000 });
    await page.click('[data-action="abort"]');
    await page.getByText("중단했어요.").waitFor();
    await page.locator('[data-action="retry"]', { hasText: "다시 시도" }).waitFor();
    const first = await page.locator('[data-role="elapsed"]').innerText();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('[data-role="elapsed"]').innerText(), first);
    await context.close();
  });

  // 이름은 20자 제한이라 특수문자 이름이 글자 그대로 보이는지 보고, 스크립트 문자열은 100자까지 되는 메모에 넣는다.
  await t.test("escapes names", async () => {
    const name = `<b>"아빠"&'형'</b>`;
    const memo = `"><img src=x onerror="window.__xss=1">`;
    const { context, page } = await openApp();
    await makeReport(page, { name, memo });
    assert.ok((await page.locator(".report-meta").innerText()).includes(name));
    await page.click('[data-role="report"] [data-action="home"]');
    await page.locator(".person-name", { hasText: name }).click();
    assert.equal(await page.locator(".history h1").innerText(), name);
    await page.click('[data-action="new"]');
    assert.equal(await page.inputValue('input[name="name"]'), name);
    assert.equal(await page.inputValue('input[name="memo"]'), memo);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    await context.close();
  });

  await t.test("history audit and delete person", async () => {
    const { context, page } = await openApp();
    await makeReport(page);
    await page.click('[data-role="report"] [data-action="home"]');
    await page.click('[data-action="open-person"]');
    const audit = await page.locator('[data-role="audit"]').innerText();
    assert.match(audit, /사진 데이터 없음/);
    assert.match(audit, /금지 표현 없음/);
    await page.getByRole("button", { name: "가족 정보 삭제" }).click();
    await page.click('[data-action="confirm-yes"]');
    await page.waitForSelector(".screen.home");
    const db = await dbState(page);
    assert.equal(db.people.length, 0);
    assert.equal(db.reports.length, 0);
    await context.close();
  });

  // claude.use()는 늦게 올 수 있다(없으면 null까지 60초 넘게). 늦은 기능 하나가 다른 기능을 붙잡지 않고, 늦게 와도 쓴다.
  await t.test("a slow capability does not hold up the home", async () => {
    const { context, page } = await openApp({ useDelayMs: { downloads: 5000 } });
    await page.getByText("아직 등록한 가족이 없어요").waitFor({ timeout: 2500 });
    await context.close();
  });

  await t.test("analysis waits for a late sample capability", async () => {
    const { context, page } = await openApp({ useDelayMs: { sample: 6000 } });
    await makeReport(page);
    assert.equal(await countTag(page, "[A:분석]"), 1);
    await context.close();
  });

  await t.test("store unavailable banner", async () => {
    const { context, page } = await openApp({ noDb: true });
    await page.getByText(NO_STORE).waitFor();
    await context.close();
  });

  const code = t.finish(env.problems);
  await env.close();
  process.exit(code);
})();
