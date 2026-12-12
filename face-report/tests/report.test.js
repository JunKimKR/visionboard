import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYWORDS } from "../js/constants.js";
import { topKeywords, typeNameFromScores, guideTwoMode } from "../js/type-name.js";
import { radarGeometry, radarSvg } from "../js/radar.js";
import { buildReportModel, localDateString, reportFilename } from "../js/report-model.js";
import { SAMPLE_PERSON, makeSampleReport } from "./helpers/sample-report.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));
const parts = { analysis: fx("analysis"), guide: fx("guide"), muse: fx("muse") };

test("type name from top two scores", () => {
  const s = fx("analysis").keywordScores;
  assert.deepEqual(topKeywords(s), ["지적인", "댄디한"]);
  assert.equal(typeNameFromScores(s), "지적·댄디형");
  assert.equal(typeNameFromScores(Object.fromEntries(KEYWORDS.map((k) => [k, 50]))), "부드러운·시크형");
});
test("guideTwoMode", () => {
  assert.equal(guideTwoMode([], ["지적인", "댄디한"]), "boost");
  assert.equal(guideTwoMode(["지적인"], ["지적인", "댄디한"]), "boost");
  assert.equal(guideTwoMode(["청량한"], ["지적인", "댄디한"]), "toward");
  assert.equal(guideTwoMode(["지적인", "청량한"], ["지적인", "댄디한"]), "toward");
});
test("radar geometry", () => {
  const all = (v) => Object.fromEntries(KEYWORDS.map((k) => [k, v]));
  assert.deepEqual(radarGeometry(all(100)).points[0].map(Math.round), [160, 60]);
  assert.deepEqual(radarGeometry({ ...all(0), 지적인: 50 }).points[2].map(Math.round), [210, 160]);
  const g = radarGeometry({ 부드러운: 150, 시크한: -5, 지적인: NaN });
  assert.deepEqual(g.points[0].map(Math.round), [160, 60]);
  assert.deepEqual(g.points[1].map(Math.round), [160, 160]);
  assert.deepEqual(g.points[3].map(Math.round), [160, 160]);
});
test("radar svg has the 8 labels and no numbers", () => {
  const svg = radarSvg(fx("analysis").keywordScores);
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(texts, KEYWORDS);
  assert.ok(svg.includes('viewBox="0 0 320 320"'));
});
test("localDateString uses local time", () => {   // npm test가 TZ=Asia/Seoul로 실행
  assert.equal(localDateString(new Date("2026-12-12T23:30:00Z")), "2026-12-13");
  assert.equal(localDateString(new Date("2026-12-12T00:30:00+09:00")), "2026-12-12");
});
test("reportFilename sanitizes the name", () => {
  const d = new Date("2026-12-12T10:00:00+09:00");
  assert.equal(reportFilename("홍 길/동", d), "리포트_홍_길_동_2026-12-12.png");
  assert.equal(reportFilename("  ", d), "리포트_가족_2026-12-12.png");
});
test("complete report model", () => {
  const m = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport(parts) });
  assert.equal(m.title.typeName, "지적·댄디형"); assert.equal(m.title.date, "2026-12-12");
  assert.equal(m.face.ratios.length, 4); assert.equal(m.face.measureNote, null);
  assert.equal(m.hair.goalMode, "boost"); assert.equal(m.hair.goalLabel, "지금 인상을 한 단계 더 살리는 스타일");
  assert.equal(m.status, "complete"); assert.ok(m.footer.tiers.includes("complex"));
});
test("toward goal label", () => {
  const r = makeSampleReport(parts, { input: { ...makeSampleReport(parts).input, wanted: ["청량한"] } });
  assert.equal(buildReportModel({ person: SAMPLE_PERSON, report: r }).hair.goalLabel, "청량한 이미지로 가는 스타일");
});
test("no measurement shows the fixed note with the reason", () => {
  const r = makeSampleReport(parts, { measurements: null, measureFailReason: "얼굴을 찾지 못했어요" });
  const m = buildReportModel({ person: SAMPLE_PERSON, report: r });
  assert.equal(m.face.ratios, null);
  assert.equal(m.face.measureNote, "측정 없음(사진 판단만) · 얼굴을 찾지 못했어요");
});
test("partial report and glasses rule", () => {
  const p = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport({ ...parts, guide: null }, { status: "partial" }) });
  assert.deepEqual([p.hair, p.care, p.status, p.missing], [null, null, "partial", ["guide"]]);
  const r = makeSampleReport(parts, { input: { ...makeSampleReport(parts).input, glasses: false } });
  assert.equal(buildReportModel({ person: SAMPLE_PERSON, report: r }).care.glasses, null);
});
test("photo issues are merged without duplicates", () => {
  const a = { ...parts.analysis, photoIssues: ["사진이 기울어져 있어요"] };
  const r = makeSampleReport({ ...parts, analysis: a }, { quality: ["사진이 기울어져 있어요"] });
  assert.deepEqual(buildReportModel({ person: SAMPLE_PERSON, report: r }).face.photoIssues, ["사진이 기울어져 있어요"]);
});
