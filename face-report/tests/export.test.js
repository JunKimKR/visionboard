import { test } from "node:test";
import assert from "node:assert/strict";
import { saveReportPng } from "../js/export.js";

const failing = (err) => ({ save: async () => { throw err; } });

test("saveReportPng hands the blob over and reports saved", async () => {
  const calls = [];
  const blob = new Blob(["png"], { type: "image/png" });
  const downloads = { save: async (req) => { calls.push(req); return { status: "saved" }; } };
  assert.equal(await saveReportPng(downloads, blob, "리포트_가람_2026-12-12.png"), "saved");
  assert.deepEqual(calls, [{ filename: "리포트_가람_2026-12-12.png", data: blob }]);
});
test("saveReportPng without downloads is unavailable", async () => {
  assert.equal(await saveReportPng(null, new Blob(["x"]), "a.png"), "unavailable");
});
test("saveReportPng maps rejection codes", async () => {
  const cases = { declined: "declined", rate_limited: "rate_limited", rejected_extension: "unavailable",
    extension_not_enabled: "unavailable", host_unavailable: "unavailable", unavailable: "unavailable", not_granted: "unavailable",
    capability_disabled: "unavailable", capability_removed: "unavailable", bad_request: "error", too_large: "error",
    transform_error: "error", some_new_code: "unavailable" };
  for (const [code, want] of Object.entries(cases)) {
    assert.equal(await saveReportPng(failing({ code, message: "x" }), new Blob(["x"]), "a.png"), want, code);
  }
  assert.equal(await saveReportPng(failing(new TypeError("boom")), new Blob(["x"]), "a.png"), "error");
});
