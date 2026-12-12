import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYWORDS } from "../js/constants.js";
import {
  parseJsonLoose, findBannedTerms, validateAnalysis, validateGuide, validateMuse, validateProfileNotes,
} from "../js/validate.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));
const hasErr = (r, s) => !r.ok && r.errors.some((e) => e.includes(s));

test("parseJsonLoose reads fenced and wrapped JSON", () => {
  for (const t of ['{"a":1}', '```json\n{"a":1}\n```', '결과예요:\n{"a":1}\n끝'])
    assert.deepEqual(parseJsonLoose(t), { a: 1 });
  for (const bad of ["없음", "[1,2]", '{"a":'])
    assert.throws(() => parseJsonLoose(bad), (e) => e.code === "invalid_json");
});
test("findBannedTerms scans nested strings in list order", () => {
  assert.deepEqual(findBannedTerms({ a: ["좋아요", { b: "성형 없이" }], c: "단점이 없어요" }), ["단점", "성형"]);
});
test("valid analysis passes", () => {
  const r = validateAnalysis(fx("analysis"));
  assert.equal(r.ok, true);
  assert.ok(Object.values(r.value.keywordScores).every(Number.isInteger));
});
test("numeric strings and decimals are normalized", () => {
  const a = fx("analysis"); a.keywordScores.지적인 = "85"; a.keywordScores.댄디한 = 72.6;
  const r = validateAnalysis(a);
  assert.deepEqual([r.value.keywordScores.지적인, r.value.keywordScores.댄디한], [85, 73]);
});
test("out-of-range and missing scores fail", () => {
  const a = fx("analysis"); a.keywordScores.지적인 = 120; assert.ok(hasErr(validateAnalysis(a), "지적인"));
  const b = fx("analysis"); b.keywordScores.시크한 = -1; assert.ok(hasErr(validateAnalysis(b), "시크한"));
  const c = fx("analysis"); delete c.keywordScores.섹시한; assert.ok(hasErr(validateAnalysis(c), "섹시한"));
});
test("extra keyword keys are dropped", () => {
  const a = fx("analysis"); a.keywordScores.귀여운 = 50;
  assert.deepEqual(Object.keys(validateAnalysis(a).value.keywordScores), KEYWORDS);
});
test("face shape accepts missing 형 and rejects unknown", () => {
  const a = fx("analysis"); a.faceShape = "계란"; assert.equal(validateAnalysis(a).value.faceShape, "계란형");
  const b = fx("analysis"); b.faceShape = "하트형"; assert.ok(hasErr(validateAnalysis(b), "faceShape"));
});
test("charms: fewer than 3 fail, more than 3 are trimmed", () => {
  const a = fx("analysis"); a.charms = a.charms.slice(0, 2); assert.ok(hasErr(validateAnalysis(a), "charms"));
  const b = fx("analysis"); b.charms.push({ title: "넷", body: "넷째" });
  assert.equal(validateAnalysis(b).value.charms.length, 3);
});
test("banned terms fail validation", () => {
  const a = fx("analysis"); a.firstImpression = "단점이 안 보이는 얼굴이에요";
  assert.ok(hasErr(validateAnalysis(a), "단점"));
});
test("photoIssues defaults to empty list", () => {
  const a = fx("analysis"); delete a.photoIssues; assert.deepEqual(validateAnalysis(a).value.photoIssues, []);
});
test("guide requires glasses only when worn", () => {
  assert.equal(validateGuide(fx("guide"), { wearsGlasses: true }).ok, true);
  const g = fx("guide"); delete g.glasses; assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "glasses"));
  assert.equal(validateGuide(fx("guide"), { wearsGlasses: false }).value.glasses, null);
});
test("guide skin list is 2 to 3 items", () => {
  const g = fx("guide"); g.skin = ["하나"]; assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "skin"));
  const h = fx("guide"); h.skin = ["1", "2", "3", "4"]; assert.equal(validateGuide(h, { wearsGlasses: true }).value.skin.length, 3);
});
test("guide reports the missing field path", () => {
  const g = fx("guide"); delete g.hairForGoal.barberScript;
  assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "hairForGoal.barberScript"));
});
test("muse needs 2 to 3 people", () => {
  assert.equal(validateMuse(fx("muse")).ok, true);
  assert.ok(hasErr(validateMuse({ people: [{ name: "가", reason: "이유" }] }), "people"));
});
test("profile notes need a profile sentence", () => {
  assert.equal(validateProfileNotes({ profile: "옆선이 곧아요" }).value.photoIssues.length, 0);
  assert.equal(validateProfileNotes({ profile: " " }).ok, false);
});
