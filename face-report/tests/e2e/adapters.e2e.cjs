// 브라우저 연결부 테스트: 측정 도구 파일, 사진 열기, 얼굴 측정, PNG 내보내기.
// 실행: node tests/e2e/adapters.e2e.cjs   (vendor/가 있어야 함: npm run vendor)
// 내보낸 PNG는 EXPORT_OUT(기본: 임시 폴더의 face-report-export-check.png)에 저장한다.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { start, createRunner } = require("./lib.cjs");

const EXPORT_OUT = process.env.EXPORT_OUT || path.join(os.tmpdir(), "face-report-export-check.png");
const HARNESS = "/tests/e2e/harness.html";

(async () => {
  const env = await start();
  const t = createRunner();
  const ready = (page) => page.waitForFunction(() => window.T_READY === true, null, { timeout: 15000 });
  const page = await env.openPage(await env.newContext(), HARNESS);
  await ready(page);

  // 측정 도구 파일 (Task 1 판단: 바이너리 2개는 사용자가 고르고, SHA-256으로 확인해 IndexedDB에 둔다)
  await t.test("detect without tool files says so", async () => {
    const r = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      return T.landmarker.detectFront(c);
    });
    assert.equal(r.error, "측정 도구 파일이 아직 없어요");
  });

  await t.test("tool files are checked by hash and kept", async () => {
    const r = await page.evaluate(async () => {
      const get = async (url, name) => new File([await (await fetch(url)).blob()], name);
      return T.tools.addToolFiles([
        await get("/vendor/mediapipe/wasm/vision_wasm_internal.wasm", "vision_wasm_internal.wasm"),
        await get("/vendor/mediapipe/face_landmarker.bin", "face_landmarker.task"),
        await get("/vendor/test/portrait.jpg", "portrait.jpg"),
      ]);
    });
    assert.deepEqual([...r.added].sort(), ["model", "wasm"]);
    assert.deepEqual(r.unknown, ["portrait.jpg"]);
    assert.equal(r.persisted, true);
    await page.reload();
    await ready(page);
    assert.equal(await page.evaluate(() => T.tools.toolsReady()), true);
  });

  await t.test("exif-rotated portrait is upright", async () => {
    const r = await page.evaluate(async () => {
      const img = await createImageBitmap(await (await fetch("/vendor/test/portrait.jpg")).blob());
      const c = document.createElement("canvas");
      c.width = img.height;
      c.height = img.width;
      const g = c.getContext("2d");
      g.translate(0, c.height);
      g.rotate(-Math.PI / 2); // 위쪽이 왼쪽으로 가게 저장 → 보기 방향은 EXIF 6(시계 방향 90°)
      g.drawImage(img, 0, 0);
      const jpeg = new Uint8Array(await (await new Promise((res) => c.toBlob(res, "image/jpeg", 0.92))).arrayBuffer());
      const photo = await T.photos.loadPhoto(new File([T.exif.withExifOrientation(jpeg, 6)], "rot.jpg", { type: "image/jpeg" }));
      const det = await T.landmarker.detectFront(photo.canvas);
      const m = T.measure.computeMeasurements(det.landmarks, det.width, det.height);
      return { w: photo.width, h: photo.height, n: det.landmarks?.length ?? 0, ok: m.ok, roll: m.m?.rollDeg };
    });
    assert.ok(r.h > r.w, `upright expected, got ${r.w}x${r.h}`);
    assert.equal(r.n, 478);
    assert.equal(r.ok, true);
    assert.ok(Math.abs(r.roll) < 5, `roll ${r.roll}`);
  });

  await t.test("portrait measures within plausible ranges", async () => {
    const m = await page.evaluate(async () => {
      const photo = await T.photos.loadPhoto(await (await fetch("/vendor/test/portrait.jpg")).blob());
      const det = await T.landmarker.detectFront(photo.canvas);
      return T.measure.computeMeasurements(det.landmarks, det.width, det.height);
    });
    assert.equal(m.ok, true, m.reason);
    const within = (v, lo, hi, name) => assert.ok(v >= lo && v <= hi, `${name} ${v} not in [${lo}, ${hi}]`);
    within(m.m.faceHW, 1.1, 1.5, "faceHW");
    within(m.m.jawCheek, 0.7, 0.9, "jawCheek");
    within(m.m.eyeGap, 0.6, 0.9, "eyeGap");
  });

  await t.test("gray image has no landmarks", async () => {
    const r = await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = c.height = 800;
      const g = c.getContext("2d");
      g.fillStyle = "#808080";
      g.fillRect(0, 0, 800, 800);
      const photo = await T.photos.loadPhoto(await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9)));
      return T.landmarker.detectFront(photo.canvas);
    });
    assert.equal(r.error, undefined);
    assert.equal(r.landmarks, null);
  });

  await t.test("undecodable file rejects decode_failed", async () => {
    const code = await page.evaluate(async () => {
      try {
        await T.photos.loadPhoto(new File([new TextEncoder().encode("not an image")], "x.jpg", { type: "image/jpeg" }));
        return "resolved";
      } catch (e) {
        return e?.code ?? String(e);
      }
    });
    assert.equal(code, "decode_failed");
  });

  await t.test("large photo is downscaled", async () => {
    const r = await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = 4000;
      c.height = 3000;
      const g = c.getContext("2d");
      g.fillStyle = "#d0c4b0";
      g.fillRect(0, 0, 4000, 3000);
      g.fillStyle = "#3a4a8a";
      g.fillRect(1000, 800, 2000, 1400);
      const photo = await T.photos.loadPhoto(await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9)));
      return { w: photo.width, h: photo.height, cw: photo.canvas.width, ch: photo.canvas.height, type: photo.blob.type };
    });
    assert.ok(r.w * r.h <= 1200000, `${r.w}x${r.h}`);
    assert.ok(Math.abs(r.w / r.h - 4 / 3) < 0.01);
    assert.deepEqual([r.cw, r.ch], [r.w, r.h]);
    assert.equal(r.type, "image/jpeg");
  });

  await t.test("report exports to png", async () => {
    const r = await page.evaluate(async () => {
      const fx = async (n) => (await fetch(`/tests/fixtures/${n}.valid.json`)).json();
      const parts = { analysis: await fx("analysis"), guide: await fx("guide"), muse: await fx("muse") };
      const m = T.model.buildReportModel({ person: T.sample.SAMPLE_PERSON, report: T.sample.makeSampleReport(parts) });
      const stage = document.getElementById("stage");
      stage.innerHTML = T.views.reportView(m);
      const blob = await T.exporter.renderReportPng(stage.querySelector('[data-role="report"]'));
      const bmp = await createImageBitmap(blob);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return {
        type: blob.type, size: blob.size, w: bmp.width, h: bmp.height, b64: btoa(bin),
        liveButtons: stage.querySelectorAll('[data-export="hide"]').length,
        leftovers: document.querySelectorAll(".export-light").length,
      };
    });
    fs.writeFileSync(EXPORT_OUT, Buffer.from(r.b64, "base64"));
    console.log(`    png ${r.w}x${r.h}, ${r.size} bytes → ${EXPORT_OUT}`);
    assert.equal(r.type, "image/png");
    assert.ok(r.size >= 30000, `size ${r.size}`);
    assert.equal(r.w, 840);
    assert.ok(r.h >= 1000, `height ${r.h}`);
    assert.ok(r.liveButtons > 0, "the screen keeps its buttons");
    assert.equal(r.leftovers, 0, "the off-screen copy is removed");
  });

  await env.close();
  process.exit(t.finish(env.problems));
})().catch((e) => {
  console.error("RUNNER FAILED", e);
  process.exit(1);
});
