// 앱 흐름: 화면 전환, 입력, 단계 실행, 리포트 동작. HTML은 views.js가 만들고 여기서는 상태와 이벤트만 다룬다.
// 화면이 바뀔 때만 #app 전체를 다시 그리고, 한 화면 안에서는 data-role 노드만 고친다(입력 중인 칸은 건드리지 않는다).
// 사진은 메모리에만 두고, 리포트가 완성되면 버린다(설계 §6.7).
import { PHOTO_SLOTS, PHOTO_GUIDE_TEXT, STEPS, COPY, LIMITS } from "./constants.js";
import { computeMeasurements } from "./measure.js";
import { typeNameFromScores } from "./type-name.js";
import { buildReportModel, reportFilename } from "./report-model.js";
import { pickAiInput } from "./prompts.js";
import { runAnalysis, runGuide, runMuse, errorCopy } from "./ai.js";
import { createStore, normalizePerson, auditReports } from "./store.js";
import { TOOL_FILES, addToolFiles, getToolFiles } from "./tools.js";
import { loadPhoto } from "./photos.js";
import { detectFront } from "./landmarker.js";
import { renderReportPng, saveReportPng } from "./export.js";
import * as V from "./views.js";

const app = document.getElementById("app");
const modalRoot = document.getElementById("modal-root");
const toastEl = document.getElementById("toast");
const $ = (sel) => app.querySelector(sel);

const CAP_TIMEOUT_MS = 20000;
const STEP = { photos: 0, measure: 1, analysis: 2, guide: 3, done: 4 };
const PHOTOS_AGAIN = "사진을 다시 골라 주세요.";
const NOT_KEPT = "이 리포트는 기록에 보관되지 않았어요.";
const SAVE_NOTES = {
  saved: "저장했어요.",
  declined: "저장을 취소했어요.",
  rate_limited: "잠시 뒤 다시 눌러 주세요.",
};

const codeError = (code) => Object.assign(new Error(code), { code });

const caps = { db: null, user: null, sample: null, downloads: null };
const capSettled = {};
const capRequests = {};
let store = null;

const state = {
  screen: "home",
  booting: true,
  home: { loading: true, failed: false, loaded: false },
  people: [],
  latest: {},
  form: { personId: null, person: null, errors: [] },
  slots: {}, // key -> { status, error, photo, token }
  tools: { status: "checking", note: "" },
  run: null,
  view: null, // 리포트 화면: { person, report, notSaved }
  history: null, // 기록 화면: { person, reports, audit }
  modal: null,
};

// ---------- 시작 ----------

function withTimeout(promise, ms, fallback) {
  let timer;
  const limit = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// 기능은 claude.use()로 하나씩 받는다. 늦게 올 수 있으니(없으면 null까지 60초 넘게 걸리기도 한다)
// 화면을 막지 않고, 각 기능은 쓰는 순간에 기다린다. 늦게 와도 버리지 않는다.
function requestCap(name) {
  capRequests[name] ??= (async () => {
    try {
      if (typeof window.claude?.use !== "function") return null;
      return (await window.claude.use(name)) ?? null;
    } catch {
      return null;
    }
  })().then((value) => {
    caps[name] = value;
    capSettled[name] = true;
    return value;
  });
  return capRequests[name];
}

async function connectStore() {
  const [db, user] = await Promise.all([requestCap("db"), requestCap("user")]);
  if (!db || !user) return null;
  const uid = await user.id();
  return createStore(db, uid == null || uid === "" ? null : String(uid));
}

async function needSample() {
  const sample = await requestCap("sample");
  if (!sample) throw codeError("capability_disabled");
  return sample;
}

async function init() {
  render();
  checkTools();
  for (const name of ["db", "user", "sample", "downloads"]) requestCap(name);
  const connecting = connectStore().catch(() => null);
  store = await withTimeout(connecting, CAP_TIMEOUT_MS, null);
  state.booting = false;
  if (!store) {
    // 시간이 넘은 뒤에 연결되면 그때 목록을 읽는다.
    connecting.then((late) => {
      if (late && !store) {
        store = late;
        loadHome();
      }
    });
  }
  await loadHome();
}

let homeToken = 0;
async function loadHome() {
  const token = ++homeToken;
  if (!store) {
    state.home = { loading: false, failed: false, loaded: false };
    if (state.screen === "home") render();
    return;
  }
  if (!state.home.loaded) {
    state.home = { loading: true, failed: false, loaded: false };
    if (state.screen === "home") render();
  }
  try {
    const [people, latest] = await Promise.all([store.listPeople(), store.latestReportByPerson()]);
    if (token !== homeToken) return;
    state.people = people;
    state.latest = latest;
    state.home = { loading: false, failed: false, loaded: true };
  } catch {
    if (token !== homeToken) return;
    state.home = { loading: false, failed: !state.home.loaded, loaded: state.home.loaded };
  }
  if (state.screen === "home") render();
}

// ---------- 화면 그리기 ----------

function render() {
  switch (state.screen) {
    case "home":
      app.innerHTML = V.homeView({
        people: state.people,
        latest: state.latest,
        storeAvailable: state.booting || !!store,
        loading: state.booting || state.home.loading,
        loadFailed: state.home.failed,
      });
      break;
    case "input":
      renderInput();
      break;
    case "progress": {
      const run = state.run;
      app.innerHTML = V.progressView({ steps: run.steps, elapsedSec: run.elapsedSec, error: run.error, running: run.running });
      break;
    }
    case "report":
      renderReport();
      break;
    case "history":
      app.innerHTML = V.historyView(state.history);
      break;
    default:
      break;
  }
}

function go(screen) {
  state.screen = screen;
  render();
  window.scrollTo(0, 0);
  const heading = app.querySelector("h1, h2");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function goHome() {
  go("home");
  loadHome();
}

let toastTimer = 0;
function toast(text) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastTimer = setTimeout(() => {
    toastEl.textContent = "";
  }, 2800);
}

// ---------- 입력 ----------

const photosReady = () => PHOTO_SLOTS.every(({ key }) => state.slots[key]?.status === "ready");

function renderInput() {
  const f = state.form;
  const slots = Object.fromEntries(PHOTO_SLOTS.map(({ key }) => [key, { status: state.slots[key]?.status ?? "empty", error: state.slots[key]?.error }]));
  app.innerHTML = V.inputView({
    people: state.people, personId: f.personId, person: f.person, errors: f.errors, slots, canStart: photosReady(), tools: state.tools,
  });
  for (const { key } of PHOTO_SLOTS) attachPreview(key);
}

function openInput(personId) {
  const person = personId ? state.people.find((p) => p.id === personId) ?? null : null;
  state.form = { personId: person ? person.id : null, person, errors: [] };
  go("input");
}

function changePerson(personId) {
  const person = personId ? state.people.find((p) => p.id === personId) ?? null : null;
  state.form = { personId: person ? person.id : null, person, errors: [] };
  renderInput();
  $('select[name="personId"]')?.focus();
}

function attachPreview(key) {
  const box = app.querySelector(`[data-preview="${key}"]`);
  if (!box) return;
  const slot = state.slots[key];
  const canvas = slot?.status === "ready" ? slot.photo?.canvas : null;
  if (canvas) {
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${PHOTO_SLOTS.find((s) => s.key === key).label} 사진 미리보기`);
  }
  box.replaceChildren(...(canvas ? [canvas] : []));
}

function patchSlot(key) {
  if (state.screen !== "input") return;
  const slot = state.slots[key];
  const box = app.querySelector(`[data-slot-box="${key}"]`);
  if (box) box.dataset.status = slot?.status ?? "empty";
  const status = app.querySelector(`[data-slot-status="${key}"]`);
  if (status) status.textContent = V.slotStatusText(slot);
  attachPreview(key);
  patchStart();
}

function patchStart() {
  if (state.screen !== "input") return;
  const ready = photosReady();
  const btn = $('[data-action="start"]');
  if (btn) btn.disabled = !ready;
  const hint = $('[data-role="start-hint"]');
  if (hint) hint.hidden = ready;
}

function patchErrors() {
  const el = $('[data-role="form-errors"]');
  if (!el) return;
  el.innerHTML = V.formErrorsHtml(state.form.errors);
  el.hidden = !state.form.errors.length;
}

function patchTools() {
  if (state.screen !== "input") return;
  const el = $('[data-role="tools"]');
  if (el) el.outerHTML = V.toolsBlockHtml(state.tools);
}

function releasePhoto(photo) {
  if (!photo) return;
  if (photo.canvas) {
    photo.canvas.width = 0;
    photo.canvas.height = 0;
    photo.canvas.remove();
  }
  photo.canvas = null;
  photo.blob = null;
}

let slotSeq = 0;
async function pickPhoto(key, file) {
  const token = ++slotSeq;
  releasePhoto(state.slots[key]?.photo);
  state.slots[key] = { status: "loading", token };
  patchSlot(key);
  let next;
  try {
    next = { status: "ready", photo: await loadPhoto(file), token };
  } catch {
    next = { status: "error", error: COPY.decodeFailed, token };
  }
  if (state.slots[key]?.token !== token) {
    releasePhoto(next.photo);
    return;
  }
  state.slots[key] = next;
  patchSlot(key);
}

function limitWanted(input) {
  if (!input.checked) return;
  if (app.querySelectorAll('input[name="wanted"]:checked').length > LIMITS.wantedMax) {
    input.checked = false;
    toast(`원하는 이미지는 ${LIMITS.wantedMax}개까지 고를 수 있어요.`);
  }
}

// ---------- 측정 도구 파일 ----------

let toolsSeq = 0;
async function checkTools() {
  const token = ++toolsSeq;
  let files = { wasm: null, model: null };
  try {
    files = await getToolFiles();
  } catch {
    // 못 읽으면 없는 것으로 본다.
  }
  if (token !== toolsSeq) return;
  state.tools = { status: files.wasm && files.model ? "ready" : "missing", note: "" };
  patchTools();
}

async function pickTools(files) {
  if (!files.length) return;
  const token = ++toolsSeq;
  state.tools = { status: "checking", note: "" };
  patchTools();
  let result = { added: [], unknown: [], persisted: false };
  try {
    result = await addToolFiles(files);
  } catch {
    result.unknown = files.map((f) => f.name);
  }
  let have = { wasm: null, model: null };
  try {
    have = await getToolFiles();
  } catch {
    // 아래에서 없는 파일로 안내한다.
  }
  if (token !== toolsSeq) return;
  const missing = TOOL_FILES.filter((t) => !have[t.key]).map((t) => t.label);
  const notes = [];
  if (result.unknown.length) notes.push(`맞지 않는 파일: ${result.unknown.join(", ")}`);
  if (missing.length) notes.push(`아직 필요한 파일: ${missing.join(", ")}`);
  else if (result.added.length && !result.persisted) notes.push("이 기기에 저장이 안 돼서 다음에 다시 골라야 해요");
  state.tools = { status: missing.length ? "missing" : "ready", note: notes.join(" · ") };
  patchTools();
}

// ---------- 분석 실행 ----------

function readForm() {
  const fd = new FormData($('[data-role="person-form"]'));
  const glasses = fd.get("glasses");
  return {
    name: String(fd.get("name") ?? ""),
    age: String(fd.get("age") ?? ""),
    glasses: glasses === "yes" ? true : glasses === "no" ? false : null,
    hairTexture: fd.get("hairTexture"),
    hairDensity: fd.get("hairDensity"),
    hairConcern: fd.get("hairConcern"),
    wanted: fd.getAll("wanted").map(String),
    memo: String(fd.get("memo") ?? ""),
  };
}

function upsertPerson(person) {
  state.people = [...state.people.filter((p) => p.id !== person.id), person]
    .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "ko"));
}

let starting = false;
async function startRun() {
  if (starting || state.run?.running || !photosReady()) return;
  starting = true;
  const btn = $('[data-action="start"]');
  if (btn) btn.disabled = true;
  try {
    let person;
    try {
      person = normalizePerson({ ...(state.form.person ?? {}), ...readForm() });
    } catch (e) {
      state.form.errors = Array.isArray(e?.errors) ? e.errors : ["입력한 내용을 확인해 주세요."];
      patchErrors();
      $('[data-role="form-errors"]')?.scrollIntoView({ block: "center" });
      return;
    }
    state.form.errors = [];
    patchErrors();
    let personId = state.form.personId ?? "local";
    if (store) {
      try {
        personId = await store.savePerson(person, state.form.personId ?? undefined);
        state.form = { personId, person: { ...person, id: personId }, errors: [] };
        upsertPerson(state.form.person);
      } catch {
        // 가족 정보를 저장하지 못해도 리포트는 만든다(기록에는 남지 않는다).
      }
    }
    const run = newRun({ ...person, id: personId }, personId);
    run.photos = PHOTO_SLOTS.map(({ key }) => state.slots[key]?.photo ?? null);
    state.run = run;
    runFrom(run, STEP.photos);
  } finally {
    starting = false;
    patchStart();
  }
}

let runSeq = 0;
function newRun(person, personId) {
  return {
    id: ++runSeq,
    person,
    personId,
    input: pickAiInput(person),
    photos: [],
    steps: STEPS.map((label) => ({ label, status: "wait" })),
    controller: null,
    timer: 0,
    startedAt: 0,
    elapsedSec: 0,
    running: false,
    error: null,
    failedStep: STEP.photos,
    measurements: null,
    measureFailReason: null,
    quality: [],
    report: null,
    reportId: null,
    saveFailed: false,
  };
}

const hasPhotos = (run) => run.photos.length === PHOTO_SLOTS.length && run.photos.every((p) => p?.blob && p?.canvas);

async function saveRun(run) {
  if (!store || run.personId === "local") {
    run.saveFailed = true;
    return;
  }
  try {
    run.reportId = await store.saveReport(run.report, run.reportId ?? undefined);
    run.saveFailed = false;
  } catch {
    run.saveFailed = true;
  }
}

// 단계마다 하는 일. 중단된 뒤에 끝난 작업은 결과를 반영하지 않는다(signal.aborted 확인).
const STEP_WORK = [
  async (run) => {
    if (!hasPhotos(run)) throw codeError("photos_missing");
  },
  async (run, signal) => {
    const det = await detectFront(run.photos[0].canvas);
    if (signal.aborted) return;
    let result = { ok: false, reason: det.error, warnings: [] };
    if (!det.error) result = computeMeasurements(det.landmarks, det.width, det.height);
    run.measurements = result.ok ? result.m : null;
    run.measureFailReason = result.ok ? null : result.reason;
    run.quality = result.warnings ?? [];
  },
  async (run, signal) => {
    if (!hasPhotos(run)) throw codeError("photos_missing");
    const sample = await needSample();
    if (signal.aborted) return;
    const limits = await sample.limits();
    if (signal.aborted) return;
    const { value, tier } = await runAnalysis(sample, {
      input: run.input,
      measurements: run.measurements,
      measureFailReason: run.measureFailReason,
      quality: run.quality,
      photos: run.photos.map((p) => p.blob),
      maxImages: limits?.images?.maxCount ?? 0,
      signal,
    });
    if (signal.aborted) return;
    run.report = {
      personId: run.personId,
      createdAt: Date.now(),
      input: run.input,
      measurements: run.measurements,
      measureFailReason: run.measureFailReason,
      quality: run.quality,
      analysis: value,
      guide: null,
      muse: null,
      typeName: typeNameFromScores(value.keywordScores),
      tiers: { analysis: tier },
      status: "partial",
    };
    await saveRun(run);
  },
  async (run, signal) => {
    const r = run.report;
    const sample = await needSample();
    if (signal.aborted) return;
    if (!r.guide) {
      const g = await runGuide(sample, { input: r.input, analysis: r.analysis, signal });
      if (signal.aborted) return;
      r.guide = g.value;
      r.tiers = { ...r.tiers, guide: g.tier };
      await saveRun(run);
      if (signal.aborted) return;
    }
    if (!r.muse) {
      const m = await runMuse(sample, { age: r.input?.age, analysis: r.analysis, signal });
      if (signal.aborted) return;
      r.muse = m.value;
      r.tiers = { ...r.tiers, muse: m.tier };
    }
    r.status = "complete";
    await saveRun(run);
  },
];

// 중단을 누르면 지금 단계의 작업이 끝나기를 기다리지 않고 바로 멈춘다.
function untilAborted(promise, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(codeError("cancelled"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function tick(run) {
  run.elapsedSec = Math.floor((Date.now() - run.startedAt) / 1000);
  if (state.screen !== "progress" || state.run !== run) return;
  const el = $('[data-role="elapsed"]');
  if (el) el.textContent = V.formatElapsed(run.elapsedSec);
}

function stopClock(run) {
  clearInterval(run.timer);
  run.timer = 0;
  run.elapsedSec = Math.floor((Date.now() - run.startedAt) / 1000);
  run.running = false;
  run.controller = null;
}

function patchProgress(run) {
  if (state.screen !== "progress" || state.run !== run) return;
  $('[data-role="steps"]').innerHTML = V.stepsListHtml(run.steps);
  $('[data-role="progress-error"]').innerHTML = V.progressErrorHtml(run.error);
  $('[data-role="progress-actions"]').innerHTML = V.progressActionsHtml(run.running);
  $('[data-role="elapsed"]').textContent = V.formatElapsed(run.elapsedSec);
}

function setStep(run, i, status) {
  run.steps[i].status = status;
  patchProgress(run);
}

async function runFrom(run, from) {
  if (run.running) return;
  run.running = true;
  run.error = null;
  run.controller = new AbortController();
  const { signal } = run.controller;
  run.steps.forEach((s, i) => {
    s.status = i < from ? "done" : "wait";
  });
  run.startedAt = Date.now();
  run.elapsedSec = 0;
  run.timer = setInterval(() => tick(run), 1000);
  if (state.screen === "progress") patchProgress(run);
  else go("progress");

  let i = from;
  try {
    for (; i < STEP.done; i++) {
      if (signal.aborted) throw codeError("cancelled");
      setStep(run, i, "run");
      await untilAborted(STEP_WORK[i](run, signal), signal);
      setStep(run, i, "done");
    }
  } catch (e) {
    stopClock(run);
    run.failedStep = i;
    run.steps[i].status = "error";
    run.error = { message: e?.code === "photos_missing" ? PHOTOS_AGAIN : errorCopy(e) };
    patchProgress(run);
    if (state.run === run) $('[data-action="retry"]')?.focus();
    return;
  }
  run.steps[STEP.done].status = "done";
  stopClock(run);
  finishRun(run);
}

function retryRun() {
  const run = state.run;
  if (!run || run.running) return;
  const from = run.report ? STEP.guide : run.failedStep;
  if (from <= STEP.analysis && !hasPhotos(run)) {
    state.form.errors = [PHOTOS_AGAIN];
    go("input");
    return;
  }
  runFrom(run, from);
}

// 완료: 사진을 메모리에서 버리고 리포트를 보여 준다.
function finishRun(run) {
  for (const p of run.photos) releasePhoto(p);
  for (const { key } of PHOTO_SLOTS) releasePhoto(state.slots[key]?.photo);
  run.photos = [];
  state.slots = {};
  if (state.run !== run) return;
  state.view = { person: run.person, report: { ...run.report, id: run.reportId }, notSaved: run.saveFailed };
  state.run = null;
  go("report");
}

// 저장된 리포트에서 가이드 작성 단계만 다시 실행한다.
function resumeReport() {
  if (state.run?.running || !state.view?.report) return;
  const { person, report } = state.view;
  const { id, ...body } = report;
  const run = newRun(person ?? { name: "" }, report.personId ?? "local");
  run.input = body.input ?? run.input;
  run.report = body;
  run.reportId = id ?? null;
  state.run = run;
  runFrom(run, STEP.guide);
}

// ---------- 리포트 ----------

function setActionNote(text) {
  const el = $('[data-role="action-note"]');
  if (el) el.textContent = text;
}

function renderReport() {
  const { person, report, notSaved } = state.view;
  app.innerHTML = V.reportView(buildReportModel({ person, report }));
  const notes = [];
  if (notSaved) notes.push(NOT_KEPT);
  if (!report.id || !store) $('[data-action="delete-report"]')?.remove();
  if (capSettled.downloads && !caps.downloads) {
    $('[data-action="save-png"]')?.remove();
    notes.push(COPY.screenshotHint);
  }
  setActionNote(notes.join(" "));
}

let saving = false;
async function savePng(btn) {
  if (saving || !state.view) return;
  saving = true;
  btn.disabled = true;
  setActionNote("이미지를 만드는 중이에요…");
  try {
    const { person, report } = state.view;
    const blob = await renderReportPng($('[data-role="report"]'));
    const downloads = await requestCap("downloads");
    const result = await saveReportPng(downloads, blob, reportFilename(person?.name, new Date(report.createdAt)));
    setActionNote(SAVE_NOTES[result] ?? COPY.screenshotHint);
  } catch {
    setActionNote(COPY.screenshotHint);
  } finally {
    saving = false;
    btn.disabled = false;
  }
}

// 클릭 처리 안에서 바로 부른다(복사 권한은 사용자 동작 직후에만 있다). 안 되면 길게 눌러 복사하는 창을 띄운다.
function copyText(text) {
  const value = String(text ?? "");
  if (!value) return;
  let pending;
  try {
    pending = navigator.clipboard.writeText(value);
  } catch (e) {
    pending = Promise.reject(e);
  }
  Promise.resolve(pending).then(() => toast("복사했어요."), () => openModal(V.copyFallbackView(value)));
}

// ---------- 기록 ----------

let busy = false;
async function openHistory(personId) {
  if (!store || busy) return;
  busy = true;
  try {
    const person = state.people.find((p) => p.id === personId) ?? { id: personId, name: "" };
    const reports = await store.listReports(personId);
    state.history = { person, reports, audit: auditReports(reports) };
    go("history");
  } catch {
    toast("기록을 불러오지 못했어요. 다시 눌러 주세요.");
  } finally {
    busy = false;
  }
}

async function openReport(id) {
  if (!store || busy) return;
  busy = true;
  try {
    const report = await store.getReport(id);
    if (!report?.analysis) {
      toast("이 리포트는 열 수 없어요.");
      return;
    }
    const person = state.history?.person?.id === report.personId
      ? state.history.person
      : state.people.find((p) => p.id === report.personId) ?? null;
    state.view = { person, report, notSaved: false };
    go("report");
  } catch {
    toast("리포트를 불러오지 못했어요. 다시 눌러 주세요.");
  } finally {
    busy = false;
  }
}

function askDeleteReport(id) {
  if (!store || !id) return;
  const personId = state.screen === "history" ? state.history?.person?.id : state.view?.report?.personId;
  openModal(V.confirmView({ message: "이 리포트를 지울까요? 지우면 되돌릴 수 없어요." }), async () => {
    try {
      await store.deleteReport(id);
    } catch {
      toast("지우지 못했어요. 다시 시도해 주세요.");
      return;
    }
    toast("리포트를 지웠어요.");
    if (personId && personId !== "local") await openHistory(personId);
    else goHome();
  });
}

function askDeletePerson(id) {
  if (!store || !id) return;
  openModal(V.confirmView({ message: "이 가족 정보와 리포트를 모두 지울까요? 지우면 되돌릴 수 없어요." }), async () => {
    try {
      await store.deletePerson(id);
    } catch {
      toast("지우지 못했어요. 다시 시도해 주세요.");
      return;
    }
    state.people = state.people.filter((p) => p.id !== id);
    state.latest = Object.fromEntries(Object.entries(state.latest).filter(([k]) => k !== id));
    toast("가족 정보를 지웠어요.");
    goHome();
  });
}

// ---------- 대화창 ----------

function openModal(html, onConfirm = null) {
  state.modal = { onConfirm, returnFocus: document.activeElement };
  modalRoot.innerHTML = html;
  const text = modalRoot.querySelector("textarea");
  if (text) {
    text.focus();
    text.select();
  } else {
    modalRoot.querySelector('[data-action="confirm-no"], button')?.focus();
  }
}

function closeModal() {
  const m = state.modal;
  modalRoot.innerHTML = "";
  state.modal = null;
  if (m?.returnFocus?.isConnected) m.returnFocus.focus();
}

// ---------- 이벤트 ----------

const ACTIONS = {
  new: (btn) => openInput(btn.dataset.person || null),
  "open-person": (btn) => openHistory(btn.dataset.id),
  "open-report": (btn) => openReport(btn.dataset.id),
  reload: () => loadHome(),
  home: () => goHome(),
  "copy-guide": () => copyText(PHOTO_GUIDE_TEXT),
  start: () => startRun(),
  abort: () => state.run?.controller?.abort(),
  retry: () => retryRun(),
  resume: () => resumeReport(),
  "copy-barber": (btn) => copyText(state.view?.report?.guide?.[btn.dataset.which === "forGoal" ? "hairForGoal" : "hairForFace"]?.barberScript),
  "save-png": (btn) => savePng(btn),
  "delete-report": (btn) => askDeleteReport(btn.dataset.id || state.view?.report?.id),
  "delete-person": (btn) => askDeletePerson(btn.dataset.id),
  "confirm-yes": () => {
    const fn = state.modal?.onConfirm;
    closeModal();
    fn?.();
  },
  "confirm-no": () => closeModal(),
  "close-modal": () => closeModal(),
};

document.addEventListener("click", (e) => {
  if (e.target === modalRoot.querySelector(".modal")) {
    closeModal();
    return;
  }
  const btn = e.target.closest?.("[data-action]");
  if (!btn || btn.disabled || !(app.contains(btn) || modalRoot.contains(btn))) return;
  const handler = Object.hasOwn(ACTIONS, btn.dataset.action) ? ACTIONS[btn.dataset.action] : null;
  if (handler) handler(btn);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.modal) closeModal();
});

app.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches("input[data-slot]")) {
    const file = t.files?.[0];
    t.value = "";
    if (file) pickPhoto(t.dataset.slot, file);
  } else if (t.matches("input[data-tools]")) {
    const files = [...(t.files ?? [])];
    t.value = "";
    pickTools(files);
  } else if (t.name === "wanted") {
    limitWanted(t);
  } else if (t.name === "personId") {
    changePerson(t.value);
  }
});

app.addEventListener("submit", (e) => e.preventDefault());

init().catch(() => {
  state.booting = false;
  state.home = { loading: false, failed: !!store, loaded: false };
  if (state.screen === "home") render();
});
