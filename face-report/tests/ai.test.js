import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runAnalysis, runGuide, runMuse, errorCopy } from "../js/ai.js";
import { pickAiInput } from "../js/prompts.js";
import { SAMPLE_PERSON, SAMPLE_MEASUREMENTS } from "./helpers/sample-report.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));

function fakeSample(replies) {   // reply: 객체(JSON 답) | {raw} | {error} | {truncated, value}
  const calls = [];
  const fn = async (prompt, opts) => {
    calls.push({ prompt, opts }); const r = replies.shift();
    if (r.error) throw r.error;
    return { text: r.raw ?? JSON.stringify(r.value ?? r), truncated: !!r.truncated, modelTierApplied: opts.modelTier };
  };
  fn.calls = calls; return fn;
}
const P = [new Blob(["f"]), new Blob(["l"]), new Blob(["r"])];
const base = { input: pickAiInput(SAMPLE_PERSON), measurements: SAMPLE_MEASUREMENTS, measureFailReason: null, quality: [], photos: P };

test("analysis sends 3 photos in one complex call", async () => {
  const s = fakeSample([fx("analysis")]);
  const r = await runAnalysis(s, { ...base, maxImages: 3 });
  assert.equal(s.calls.length, 1);
  assert.deepEqual(s.calls[0].opts.images, P);
  assert.deepEqual([s.calls[0].opts.modelTier, s.calls[0].opts.cache], ["complex", false]);
  assert.deepEqual([r.value.faceShape, r.tier], [fx("analysis").faceShape, "complex"]);
});
test("splits photos when maxImages is 2", async () => {
  const s = fakeSample([fx("analysis"), { profile: "옆에서 본 턱선이 곧아요", photoIssues: [] }]);
  const r = await runAnalysis(s, { ...base, maxImages: 2 });
  assert.deepEqual(s.calls.map((c) => c.opts.images.length), [1, 2]);
  assert.ok(s.calls[1].prompt.startsWith("[A2:옆모습]"));
  assert.equal(r.value.features.profile, "옆에서 본 턱선이 곧아요");
});
test("splits photos when maxImages is 1", async () => {
  const s = fakeSample([fx("analysis"), { profile: "왼쪽 메모" }, { profile: "오른쪽 메모" }]);
  const r = await runAnalysis(s, { ...base, maxImages: 1 });
  assert.equal(s.calls.length, 3); assert.equal(r.value.features.profile, "왼쪽 메모 오른쪽 메모");
});
test("fails without image support", async () => {
  const s = fakeSample([]);
  await assert.rejects(runAnalysis(s, { ...base, maxImages: 0 }), { code: "images_unavailable" });
  assert.equal(s.calls.length, 0);
});
test("truncated, invalid json and invalid output", async () => {
  await assert.rejects(runAnalysis(fakeSample([{ value: fx("analysis"), truncated: true }]), { ...base, maxImages: 3 }), { code: "truncated" });
  await assert.rejects(runAnalysis(fakeSample([{ raw: "없음" }]), { ...base, maxImages: 3 }), { code: "invalid_json" });
  await assert.rejects(runAnalysis(fakeSample([{ ...fx("analysis"), charms: [] }]), { ...base, maxImages: 3 }), { code: "invalid_output" });
});
test("platform errors keep their code", async () => {
  await assert.rejects(runAnalysis(fakeSample([{ error: { code: "refused" } }]), { ...base, maxImages: 3 }), { code: "refused" });
});
test("does not retry", async () => {
  const s = fakeSample([{ error: { code: "upstream_error" } }, fx("analysis")]);
  await assert.rejects(runAnalysis(s, { ...base, maxImages: 3 }));
  assert.equal(s.calls.length, 1);
});
test("forwards abort signal and onText", async () => {
  const s = fakeSample([fx("analysis")]); const c = new AbortController(); const onText = () => {};
  await runAnalysis(s, { ...base, maxImages: 3, signal: c.signal, onText });
  assert.equal(s.calls[0].opts.signal, c.signal); assert.equal(s.calls[0].opts.onText, onText);
});
test("guide is a text-only complex call that checks glasses", async () => {
  const s = fakeSample([fx("guide")]);
  await runGuide(s, { input: base.input, analysis: fx("analysis") });
  assert.deepEqual([s.calls[0].opts.images, s.calls[0].opts.modelTier], [undefined, "complex"]);
  const g = fx("guide"); delete g.glasses;
  await assert.rejects(runGuide(fakeSample([g]), { input: base.input, analysis: fx("analysis") }), { code: "invalid_output" });
});
test("muse uses the default tier without images", async () => {
  const s = fakeSample([fx("muse")]);
  await runMuse(s, { age: 52, analysis: fx("analysis") });
  assert.deepEqual([s.calls[0].opts.images, s.calls[0].opts.modelTier], [undefined, "default"]);
});
test("errorCopy maps codes", () => {
  assert.ok(errorCopy({ code: "rate_limited" }).includes("사용량"));
  assert.equal(errorCopy({ code: "cancelled" }), "중단했어요.");
  assert.equal(errorCopy({ code: "???" }), "일시적인 문제가 생겼어요. 다시 시도해 주세요.");
  assert.equal(errorCopy({ code: "toString" }), "일시적인 문제가 생겼어요. 다시 시도해 주세요.");
});
