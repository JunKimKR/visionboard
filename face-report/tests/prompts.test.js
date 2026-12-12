import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYWORDS, FACE_SHAPES, BANNED_TERMS } from "../js/constants.js";
import { validateAnalysis, validateGuide, validateMuse, validateProfileNotes } from "../js/validate.js";
import {
  pickAiInput, buildAnalysisPrompt, buildGuidePrompt, buildMusePrompt,
  ANALYSIS_EXAMPLE, PROFILE_EXAMPLE, GUIDE_EXAMPLE, MUSE_EXAMPLE,
} from "../js/prompts.js";
import { SAMPLE_MEASUREMENTS } from "./helpers/sample-report.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));
const INPUT = { name: "홍길동", age: 52, glasses: true, hairTexture: "직모", hairDensity: "보통",
  hairConcern: "정수리", wanted: ["지적인"], memo: "인상이 세 보인다는 말을 들음", extra: 1 };
const LABELS = ["정면", "왼쪽 옆", "오른쪽 옆"];

test("pickAiInput keeps only the 7 allowed fields", () => {
  assert.deepEqual(Object.keys(pickAiInput(INPUT)).sort(),
    ["age", "glasses", "hairConcern", "hairDensity", "hairTexture", "memo", "wanted"]);
});
test("analysis prompt has tag, labels, keywords, shapes, banned list and no name", () => {
  const p = buildAnalysisPrompt({ input: INPUT, measurements: SAMPLE_MEASUREMENTS, measureFailReason: null, quality: [], photoLabels: LABELS });
  assert.ok(p.startsWith("[A:분석]"));
  assert.ok(p.includes("1번 사진: 정면") && p.includes("3번 사진: 오른쪽 옆"));
  for (const w of [...KEYWORDS, ...FACE_SHAPES, ...BANNED_TERMS, "1.500"]) assert.ok(p.includes(w), w);
  assert.ok(!p.includes("홍길동"));
});
test("analysis prompt without measurement asks for 사진상 추정", () => {
  const p = buildAnalysisPrompt({ input: INPUT, measurements: null, measureFailReason: "얼굴을 찾지 못했어요", quality: [], photoLabels: LABELS });
  assert.ok(p.includes("측정값 없음") && p.includes("사진상 추정") && p.includes("얼굴을 찾지 못했어요"));
});
test("guide prompt picks the ② direction", () => {
  const a = fx("analysis");
  const line = (p) => p.split("\n").find((l) => l.startsWith("② 방향:"));
  assert.ok(line(buildGuidePrompt({ input: { ...INPUT, wanted: [] }, analysis: a })).includes("지금 인상을 한 단계 더 살리는 스타일"));
  assert.ok(line(buildGuidePrompt({ input: { ...INPUT, wanted: ["청량한"] }, analysis: a })).includes("청량한"));
});
test("guide prompt glasses and care rules", () => {
  const a = fx("analysis");
  assert.ok(buildGuidePrompt({ input: INPUT, analysis: a }).includes("안경테"));
  assert.ok(buildGuidePrompt({ input: { ...INPUT, glasses: false }, analysis: a }).includes('"glasses": null'));
  assert.ok(buildGuidePrompt({ input: INPUT, analysis: a }).includes("숱·헤어라인"));
  assert.ok(!buildGuidePrompt({ input: { ...INPUT, age: 30, hairConcern: "없음" }, analysis: a }).includes("숱·헤어라인"));
  assert.ok(!buildGuidePrompt({ input: INPUT, analysis: a }).includes("홍길동"));
});
test("muse prompt uses age range and type, no photo words", () => {
  const p = buildMusePrompt({ age: 52, analysis: fx("analysis") });
  assert.ok(p.startsWith("[C:연예인]") && p.includes("42~62세") && p.includes("지적·댄디형"));
  assert.ok(!p.includes("사진"));
});
test("format examples pass validation", () => {
  assert.equal(validateAnalysis(ANALYSIS_EXAMPLE).ok, true);
  assert.equal(validateGuide(GUIDE_EXAMPLE, { wearsGlasses: true }).ok, true);
  assert.equal(validateMuse(MUSE_EXAMPLE).ok, true);
  assert.equal(validateProfileNotes(PROFILE_EXAMPLE).ok, true);
});
