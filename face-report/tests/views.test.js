import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STEPS } from "../js/constants.js";
import { findBannedTerms } from "../js/validate.js";
import { buildReportModel } from "../js/report-model.js";
import { esc, formatElapsed, homeView, inputView, progressView, reportView, historyView, confirmView, copyFallbackView } from "../js/views.js";
import { SAMPLE_PERSON, makeSampleReport } from "./helpers/sample-report.js";
import { TOOL_FILES } from "../js/tools.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));
const parts = { analysis: fx("analysis"), guide: fx("guide"), muse: fx("muse") };
const model = (o = {}) => buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport(parts, o) });
const XSS = '<img src=x onerror="a">';

test("esc escapes the five characters", () => {
  assert.equal(esc(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
  assert.equal(esc(undefined), "");
});
test("formatElapsed", () => { assert.equal(formatElapsed(45), "45초"); assert.equal(formatElapsed(65), "1분 05초"); });
test("user and AI text are escaped everywhere", () => {
  const home = homeView({ people: [{ ...SAMPLE_PERSON, id: "p1", name: XSS }], latest: {}, storeAvailable: true });
  const m = model(); m.title.name = XSS; m.charms[0].body = "<script>x</script>";
  for (const html of [home, reportView(m)]) { assert.ok(!html.includes("<img src=x")); assert.ok(!html.includes("<script>")); }
});
test("report shows fixed copy, ratios and radar", () => {
  const html = reportView(model());
  for (const s of ["지적·댄디형", "중안부 : 하안부", "눈 가로 : 눈 사이", "턱 너비 / 광대 너비", "얼굴 세로 / 가로",
    "미용에서 흔히 쓰는 기준이며 정답이 아니에요", "얼굴 비교가 아니라 이미지 타입 기준", "AI 분석 결과이며 전문가 상담을 대신하지 않아요", "<svg"])
    assert.ok(html.includes(s), s);
});
test("report without measurement shows the note and no ratio table", () => {
  const html = reportView(model({ measurements: null, measureFailReason: "얼굴을 찾지 못했어요" }));
  assert.ok(html.includes("측정 없음(사진 판단만)")); assert.ok(!html.includes("중안부 : 하안부"));
});
test("glasses section only when worn; partial report offers resume", () => {
  const noGlasses = model({ input: { ...makeSampleReport(parts).input, glasses: false } });
  assert.ok(!reportView(noGlasses).includes("안경테"));
  const partial = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport({ ...parts, guide: null }, { status: "partial" }) });
  const html = reportView(partial);
  assert.ok(html.includes('data-action="resume"')); assert.ok(!html.includes("미용실에서 이렇게 말해요"));
});
test("screens use no banned terms", () => {
  const htmls = [homeView({ people: [], latest: {}, storeAvailable: false }),
    inputView({ people: [], personId: null, person: null, errors: [], slots: {}, canStart: false }),
    progressView({ steps: STEPS.map((label) => ({ label, status: "wait" })), elapsedSec: 0, error: null, running: true }),
    historyView({ person: { ...SAMPLE_PERSON, id: "p1" }, reports: [], audit: { count: 0, photoLike: 0, bannedTerms: [] } }),
    reportView(model())];
  for (const h of htmls) assert.deepEqual(findBannedTerms(h), []);
});
test("progress marks the current step and offers retry on error", () => {
  const steps = STEPS.map((label, i) => ({ label, status: i < 2 ? "done" : i === 2 ? "error" : "wait" }));
  const html = progressView({ steps, elapsedSec: 65, error: { message: "중단했어요." }, running: false });
  assert.ok(html.includes('aria-current="step"') && html.includes("1분 05초") && html.includes('data-action="retry"'));
});
test("input view has 8 wanted checkboxes and the guide copy button", () => {
  const html = inputView({ people: [], personId: null, person: null, errors: [], slots: {}, canStart: false });
  assert.equal((html.match(/name="wanted"/g) || []).length, 8);
  assert.ok(html.includes('data-action="copy-guide"'));
});

// 브리프가 정한 문구를 고정하는 추가 테스트
test("history shows the audit line and report rows", () => {
  const reports = [{ id: "r1", createdAt: Date.parse("2026-12-12T10:00:00+09:00"), typeName: "지적·댄디형", status: "complete" },
    { id: "r2", createdAt: Date.parse("2026-12-11T10:00:00+09:00"), typeName: "시크·댄디형", status: "partial" }];
  const html = historyView({ person: { ...SAMPLE_PERSON, id: "p1" }, reports, audit: { count: 2, photoLike: 0, bannedTerms: [] } });
  assert.ok(html.includes("점검: 리포트 2개 · 사진 데이터 없음 · 금지 표현 없음"));
  assert.ok(html.includes("2026-12-12") && html.includes("완료") && html.includes("미완성"));
  assert.ok(html.includes('data-action="open-report" data-id="r1"') && html.includes('data-action="delete-person"'));
  const bad = historyView({ person: { ...SAMPLE_PERSON, id: "p1" }, reports: [], audit: { count: 1, photoLike: 1, bannedTerms: ["단점"] } });
  assert.ok(bad.includes("사진 데이터 1개 · 금지 표현 단점"));
});
test("dialogs: confirm buttons and an escaped copy fallback", () => {
  const c = confirmView({ message: XSS });
  assert.ok(c.includes('data-action="confirm-yes"') && c.includes('data-action="confirm-no"') && !c.includes("<img src=x"));
  const f = copyFallbackView("가 <b>나</b>");
  assert.ok(f.includes("<textarea readonly") && f.includes("길게 눌러 복사하세요") && f.includes("가 &lt;b&gt;나&lt;/b&gt;"));
});

// Task 10 시작 흐름(목록을 읽는 동안, 읽지 못했을 때)을 위해 홈이 받는 선택 값
test("home shows loading, and a reload button when the list cannot be read", () => {
  assert.ok(homeView({ people: [], latest: {}, storeAvailable: true, loading: true }).includes("불러오는 중"));
  const html = homeView({ people: [], latest: {}, storeAvailable: true, loadFailed: true });
  assert.ok(html.includes("저장된 기록을 불러오지 못했어요") && html.includes('data-action="reload"'));
});
test("care heading names glasses only when worn", () => {
  assert.ok(reportView(model()).includes("눈썹 · 안경 · 수염 · 피부"));
  const noGlasses = model({ input: { ...makeSampleReport(parts).input, glasses: false } });
  assert.ok(reportView(noGlasses).includes("눈썹 · 수염 · 피부"));
});
test("screens never show undefined, null or NaN for missing values", () => {
  const leak = (html) => html.replace(/<[^>]+>/g, " ").match(/\b(undefined|null|NaN)\b/g);
  const sparse = buildReportModel({ person: { name: "" }, report: makeSampleReport({ ...parts, guide: null, muse: null },
    { measurements: null, measureFailReason: null, input: {}, tiers: {}, status: "partial" }) });
  const htmls = [reportView(model()), reportView(sparse),
    homeView({ people: [{ id: "p1", name: "가람" }], latest: { p1: { createdAt: 0 } }, storeAvailable: true }),
    inputView({ people: [], personId: null, person: { name: "가람" }, errors: [], slots: { front: { status: "error" } }, canStart: false }),
    historyView({ person: { id: "p1", name: "가람" }, reports: [{ id: "r1" }] })];
  for (const h of htmls) assert.equal(leak(h), null);
});

// Task 10: 측정 도구 준비 칸(Task 1 판단)과 기록 화면 삭제 버튼 문구
test("input view offers tool setup when tools are missing, one line when ready", () => {
  const base = { people: [], personId: null, person: null, errors: [], slots: {}, canStart: false };
  const missing = inputView({ ...base, tools: { status: "missing", note: XSS } });
  for (const t of TOOL_FILES) assert.ok(missing.includes(`href="${t.url}"`), t.key);
  assert.ok(missing.includes("data-tools") && !missing.includes("<img src=x"));
  const ready = inputView({ ...base, tools: { status: "ready", note: "" } });
  assert.ok(ready.includes("측정 도구 준비됨") && !ready.includes("data-tools"));
});
test("history delete button names what goes", () => {
  const html = historyView({ person: { ...SAMPLE_PERSON, id: "p1" }, reports: [], audit: { count: 0, photoLike: 0, bannedTerms: [] } });
  assert.ok(html.includes(">가족 정보 삭제<"));
});
test("ready tools line keeps the note, escaped", () => {
  const base = { people: [], personId: null, person: null, errors: [], slots: {}, canStart: false };
  const html = inputView({ ...base, tools: { status: "ready", note: `다음에 다시 골라야 해요 ${XSS}` } });
  assert.ok(html.includes("측정 도구 준비됨") && html.includes("다음에 다시 골라야 해요") && !html.includes("<img src=x"));
});
test("progress puts the stop button in the header, away from where 분석 시작 was", () => {
  const steps = STEPS.map((label) => ({ label, status: "wait" }));
  const html = progressView({ steps, elapsedSec: 0, error: null, running: true });
  const head = html.slice(html.indexOf('<header class="screen-head">'), html.indexOf("</header>"));
  assert.ok(head.includes('data-role="progress-actions"') && head.includes('data-action="abort"'));
});
