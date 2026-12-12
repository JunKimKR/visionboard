import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMeasurements, displayRatios } from "../js/measure.js";
import { makeFace } from "./helpers/face.js";

const BASE = { faceHW: 1.5, midLower: 0.976, jawCheek: 0.8, eyeGap: 1, eyeOpen: 0.375, eyeTiltDeg: 0,
  noseGap: 1.125, mouthNose: 1.333, asymmetry: 0, rollDeg: 0, yaw: 0 };
const run = (o, opt) => computeMeasurements(makeFace(o, opt), opt?.width ?? 1000, opt?.height ?? 1000);

test("measures a frontal synthetic face", () => {
  const r = run();
  assert.equal(r.ok, true); assert.deepEqual(r.m, BASE); assert.deepEqual(r.warnings, []);
});
test("scales x and y by width and height separately", () => {
  assert.deepEqual(run({}, { width: 2000, height: 1000 }).m, BASE);
});
test("removes head roll before measuring", () => {
  const r = run({}, { rotateDeg: 10 });
  assert.equal(r.m.rollDeg, 10);
  for (const k of ["faceHW", "midLower", "jawCheek", "eyeGap", "noseGap", "mouthNose"])
    assert.ok(Math.abs(r.m[k] - BASE[k]) <= 0.002, k);
  assert.deepEqual(r.warnings, ["사진이 기울어져 있어요"]);
});
test("eye tilt is positive when outer corners are higher", () => {
  assert.equal(run({ 33: [380, 410], 263: [620, 410] }).m.eyeTiltDeg, 7.1);
});
test("warns on mild yaw", () => {
  const r = run({ 1: [540, 540] });
  assert.equal(r.ok, true); assert.equal(r.m.yaw, 0.1);
  assert.deepEqual(r.warnings, ["얼굴이 정면을 보고 있지 않아요"]);
});
test("rejects profile-like yaw", () => {
  const r = run({ 1: [620, 540] });
  assert.deepEqual([r.ok, r.reason], [false, "정면 사진이 아니라서 측정하지 않았어요"]);
});
test("rejects missing landmarks", () => {
  for (const lm of [null, [], makeFace().slice(0, 100)])
    assert.equal(computeMeasurements(lm, 1000, 1000).reason, "얼굴을 찾지 못했어요");
});
test("rejects implausible values", () => {
  for (const o of [{ 152: [500, 1400] }, { 234: [NaN, 450] }])
    assert.equal(run(o).reason, "측정값이 정상 범위를 벗어나 측정하지 않았어요");
});
test("asymmetry grows when one side is wider", () => {
  assert.ok(run({ 454: [740, 450] }).m.asymmetry > 0);
});
test("displayRatios formats the four shown ratios", () => {
  assert.deepEqual(displayRatios(BASE), [
    { key: "midLower", label: "중안부 : 하안부", value: "1 : 1.02", reference: "1 : 1" },
    { key: "eyeGap", label: "눈 가로 : 눈 사이", value: "1 : 1.00", reference: "1 : 1" },
    { key: "jawCheek", label: "턱 너비 / 광대 너비", value: "0.80", reference: null },
    { key: "faceHW", label: "얼굴 세로 / 가로", value: "1.50", reference: null },
  ]);
  assert.equal(displayRatios(null), null);
});
