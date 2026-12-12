// 화면 HTML. 모든 함수는 문자열을 돌려주고, 버튼은 data-action을 달아 main.js가 위임 방식으로 처리한다.
// AI·db·사용자 값은 모두 esc()를 거친다. radarSvg는 숫자와 상수로만 만든 마크업이라 그대로 넣는다.
// 한 화면 안에서 main.js가 고치는 노드에는 data-role을 단다(경과 시간, 단계, 사진 칸 상태, 오류 영역).
import { KEYWORDS, HAIR_TEXTURES, HAIR_DENSITIES, HAIR_CONCERNS, PHOTO_SLOTS, LIMITS, COPY } from "./constants.js";
import { radarSvg } from "./radar.js";
import { TOOL_FILES } from "./tools.js";
import { localDateString } from "./report-model.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function esc(v) {
  return v == null ? "" : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
}

export function formatElapsed(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${String(s % 60).padStart(2, "0")}초`;
}

const dateOf = (ms) => (Number.isFinite(ms) ? localDateString(new Date(ms)) : "");
const ageText = (age) => (age == null || age === "" ? "" : `${esc(age)}세`);
const joinDot = (parts) => parts.filter(Boolean).join(" · ");

// ---------- 홈 ----------

const LOAD_FAILED = "저장된 기록을 불러오지 못했어요.";

export function homeView({ people = [], latest = {}, storeAvailable = true, loading = false, loadFailed = false } = {}) {
  const last = latest ?? {};
  const row = (p) => {
    const r = Object.hasOwn(last, p.id) ? last[p.id] : null;
    const meta = joinDot([ageText(p.age), r ? joinDot([esc(dateOf(r.createdAt)), esc(r.typeName)]) : "리포트 없음"]);
    return `<li><button type="button" class="person" data-action="open-person" data-id="${esc(p.id)}">`
      + `<span class="person-name">${esc(p.name)}</span><span class="person-meta">${meta}</span></button></li>`;
  };
  let list;
  if (!storeAvailable) list = `<p class="notice" role="status">${esc(COPY.noStore)}</p>`;
  else if (loading) list = `<p class="muted" role="status">불러오는 중…</p>`;
  else if (loadFailed) {
    list = `<div class="notice" role="alert"><p>${LOAD_FAILED}</p>`
      + `<button type="button" class="btn" data-action="reload">다시 읽기</button></div>`;
  } else if (!people.length) list = `<p class="muted">아직 등록한 가족이 없어요. 첫 리포트를 만들면 여기에 쌓여요.</p>`;
  else list = `<ul class="people">${people.map(row).join("")}</ul>`;

  return `<section class="screen home">
<header class="screen-head"><h1>남자 얼굴 리포트</h1>
<p class="lead">사진 3장으로 첫인상, 얼굴형, 헤어 가이드를 정리해요.</p></header>
<button type="button" class="btn primary block" data-action="new">새 리포트 만들기</button>
<section class="block"><h2>가족</h2>${list}</section>
</section>`;
}

// ---------- 입력 ----------

const SLOT_TEXT = { empty: "빈칸", loading: "확인 중", ready: "준비됨" };

export function slotStatusText(slot) {
  const status = slot?.status ?? "empty";
  if (status === "error") return slot?.error || "이 사진은 쓸 수 없어요.";
  return SLOT_TEXT[status] ?? SLOT_TEXT.empty;
}

function slotHtml(s, slot) {
  return `<div class="slot" data-slot-box="${s.key}" data-status="${esc(slot?.status ?? "empty")}">
<label class="slot-pick"><span class="slot-label">${esc(s.label)}</span><span class="slot-hint">${esc(s.hint)}</span>
<input type="file" accept="image/*" data-slot="${s.key}"></label>
<div class="slot-preview" data-preview="${s.key}"></div>
<p class="slot-status" data-role="slot-status" data-slot-status="${s.key}">${esc(slotStatusText(slot))}</p>
</div>`;
}

export function formErrorsHtml(errors = []) {
  return errors.map((e) => `<li>${esc(e)}</li>`).join("");
}

// 측정 도구 파일(처음 한 번). 없으면 받는 링크 두 개와 파일 고르기, 있으면 한 줄만.
export function toolsBlockHtml(tools) {
  if (!tools) return "";
  if (tools.status === "ready") {
    return `<p class="tools-ok" data-role="tools">측정 도구 준비됨${tools.note ? ` · ${esc(tools.note)}` : ""}</p>`;
  }
  const links = TOOL_FILES.map((t, i) => `<li><a href="${esc(t.url)}" target="_blank" rel="noopener">${i ? "②" : "①"} ${esc(t.label)} 받기 (${esc(t.sizeText)})</a></li>`).join("");
  return `<section class="block tools" data-role="tools"><h2>얼굴 측정 도구 (처음 한 번)</h2>
<p class="muted">얼굴 비율을 재려면 파일 2개가 필요해요. 두 링크에서 파일을 받은 뒤 "받은 파일 고르기"로 두 파일을 함께 골라 주세요. 없어도 리포트는 사진 판단만으로 만들어요.</p>
<ol class="tool-links">${links}</ol>
<label class="btn"><input type="file" multiple data-tools>받은 파일 고르기</label>
<p class="muted" data-role="tools-note" role="status">${tools.status === "checking" ? "확인 중…" : esc(tools.note)}</p></section>`;
}

export function inputView({ people = [], personId = null, person = null, errors = [], slots = {}, canStart = false, tools = null } = {}) {
  const p = person ?? {};
  const options = [`<option value=""${personId ? "" : " selected"}>새 가족</option>`,
    ...people.map((x) => `<option value="${esc(x.id)}"${x.id === personId ? " selected" : ""}>${esc(x.name)}</option>`)].join("");
  const chip = (type, name, value, label, checked) =>
    `<label class="chip"><input type="${type}" name="${name}" value="${esc(value)}"${checked ? " checked" : ""}><span>${esc(label)}</span></label>`;
  const radios = (name, values, current) => values.map((v) => chip("radio", name, v, v, v === current)).join("");
  const glasses = chip("radio", "glasses", "yes", "예", p.glasses === true) + chip("radio", "glasses", "no", "아니오", p.glasses === false);
  const wanted = Array.isArray(p.wanted) ? p.wanted : [];
  const wantedChips = KEYWORDS.map((k) => chip("checkbox", "wanted", k, k, wanted.includes(k))).join("");
  const fieldset = (legend, body, hint = "") =>
    `<fieldset class="field"><legend class="field-label">${legend}</legend>${hint}<div class="chips">${body}</div></fieldset>`;

  return `<section class="screen input">
<header class="screen-head"><button type="button" class="link" data-action="home">처음으로</button><h1>새 리포트</h1></header>
<form class="person-form" data-role="person-form" novalidate>
<label class="field"><span class="field-label">가족</span><select name="personId">${options}</select></label>
<label class="field"><span class="field-label">이름(별칭)</span>
<input name="name" type="text" maxlength="${LIMITS.nameMax}" autocomplete="off" placeholder="예: 아빠, 큰형" value="${esc(p.name)}"></label>
<label class="field"><span class="field-label">나이</span>
<input name="age" type="number" inputmode="numeric" min="${LIMITS.ageMin}" max="${LIMITS.ageMax}" value="${esc(p.age)}"></label>
${fieldset("안경 착용", glasses)}
${fieldset("모질", radios("hairTexture", HAIR_TEXTURES, p.hairTexture))}
${fieldset("숱", radios("hairDensity", HAIR_DENSITIES, p.hairDensity))}
${fieldset("머리숱 고민", radios("hairConcern", HAIR_CONCERNS, p.hairConcern))}
${fieldset("원하는 이미지", wantedChips,
    `<p class="field-hint">${LIMITS.wantedMax}개까지 골라요. 고르지 않으면 "${esc(COPY.emptyWanted)}" 방향으로 만들어요.</p>`)}
<label class="field"><span class="field-label">한 줄 메모 (선택)</span>
<input name="memo" type="text" maxlength="${LIMITS.memoMax}" placeholder="예: 회사에서 인상이 세 보인다는 말을 들음" value="${esc(p.memo)}"></label>
</form>
<ul class="errors" role="alert" data-role="form-errors"${errors.length ? "" : " hidden"}>${formErrorsHtml(errors)}</ul>
${toolsBlockHtml(tools)}
<section class="block photos"><h2>사진 3장</h2>
<p class="muted">카톡으로 받은 사진을 칸마다 골라요. 사진은 저장하지 않아요.</p>
<button type="button" class="btn" data-action="copy-guide">촬영 안내 복사</button>
<div class="slots">${PHOTO_SLOTS.map((s) => slotHtml(s, slots[s.key])).join("")}</div>
</section>
<div class="start">
<p class="muted">${esc(COPY.firstConsent)}</p>
<p class="muted" data-role="start-hint"${canStart ? " hidden" : ""}>사진 3장을 모두 고르면 시작할 수 있어요.</p>
<button type="button" class="btn primary block" data-action="start"${canStart ? "" : " disabled"}>분석 시작</button>
</div>
</section>`;
}

// ---------- 진행 ----------

const STEP_TEXT = { wait: "대기", run: "진행 중", done: "완료", error: "오류" };

export function stepsListHtml(steps = []) {
  let cur = steps.findIndex((s) => s.status === "run" || s.status === "error");
  if (cur < 0) cur = steps.findIndex((s) => s.status === "wait");
  if (cur < 0) cur = steps.length - 1;
  return steps.map((s, i) => `<li class="step" data-step="${i}" data-status="${esc(s.status)}"${i === cur ? ' aria-current="step"' : ""}>`
    + `<span class="step-label">${esc(s.label)}</span><span class="step-state">${STEP_TEXT[s.status] ?? STEP_TEXT.wait}</span></li>`).join("");
}

export function progressErrorHtml(error) {
  if (!error) return "";
  return `<div class="notice" role="alert"><p>${esc(error.message)}</p><div class="row">`
    + `<button type="button" class="btn primary" data-action="retry">다시 시도</button>`
    + `<button type="button" class="btn" data-action="home">처음으로</button></div></div>`;
}

export function progressActionsHtml(running) {
  return running ? `<button type="button" class="btn" data-action="abort">중단</button>` : "";
}

export function progressView({ steps = [], elapsedSec = 0, error = null, running = false } = {}) {
  return `<section class="screen progress">
<header class="screen-head"><div class="head-row"><h1>리포트 만드는 중</h1>
<div class="head-actions" data-role="progress-actions">${progressActionsHtml(running)}</div></div>
<p class="muted">화면을 켜 둔 채로 기다려 주세요.</p></header>
<ol class="steps" data-role="steps">${stepsListHtml(steps)}</ol>
<p class="elapsed">경과 시간 <span data-role="elapsed">${formatElapsed(elapsedSec)}</span></p>
<div data-role="progress-error">${progressErrorHtml(error)}</div>
</section>`;
}

// ---------- 리포트 ----------

const FEATURE_NAMES = [["eyes", "눈"], ["brows", "눈썹"], ["nose", "코"], ["lips", "입"], ["jaw", "턱선"],
  ["forehead", "이마·헤어라인"], ["profile", "옆모습"]];

const section = (key, title, body) => `<section class="report-section" data-section="${key}"><h2>${title}</h2>${body}</section>`;
const specs = (rows) =>
  `<dl class="specs">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const missingBlock = (text) => `<section class="report-section missing" data-section="missing"><p>${text}</p>`
  + `<div data-export="hide"><button type="button" class="btn primary" data-action="resume">남은 단계 다시 만들기</button></div></section>`;

function summarySection(t) {
  return section("summary", "첫인상 요약", `<div class="hero"><p class="report-meta">${joinDot([esc(t.name), ageText(t.age), esc(t.date)])}</p>
<p class="type-label">이미지 타입</p><p class="type-name">${esc(t.typeName)}</p>
<p class="first-impression">${esc(t.firstImpression)}</p></div>
<figure class="radar">${radarSvg(t.scores)}</figure>
<p class="type-desc">${esc(t.typeDescription)}</p>`);
}

function charmsSection(charms = []) {
  return section("charms", "매력 포인트",
    `<ol class="charms">${charms.map((c) => `<li class="charm"><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></li>`).join("")}</ol>`);
}

function faceSection(f) {
  const notes = f.ratioNotes ?? {};
  let ratios;
  if (f.measured && f.ratios) {
    ratios = `<ul class="ratios">${f.ratios.map((r) => `<li class="ratio"><div class="ratio-row"><span class="ratio-label">${esc(r.label)}</span>`
      + `<span class="ratio-value">${esc(r.value)}</span></div><p class="ratio-ref">기준 ${r.reference ? esc(r.reference) : "없음"}</p>`
      + `${typeof notes[r.key] === "string" ? `<p class="ratio-note">${esc(notes[r.key])}</p>` : ""}</li>`).join("")}</ul>`
      + `<p class="note">${esc(COPY.ratioNote)}</p>`;
  } else {
    // 측정하지 못했으면 AI가 사진만 보고 쓴 설명을 비율 이름 없이 보여 준다.
    const list = Object.values(notes).filter((v) => typeof v === "string");
    ratios = `<p class="note">${esc(f.measureNote ?? COPY.noMeasure)}</p>`
      + (list.length ? `<ul class="ratio-notes">${list.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>` : "");
  }
  const features = f.features ?? {};
  const photoIssues = f.photoIssues ?? [];
  return section("face", "얼굴 분석", `<div class="face-shape"><p class="type-label">얼굴형</p><p class="face-shape-name">${esc(f.shape)}</p>
<p>${esc(f.shapeReason)}</p></div>
<h3>비율</h3>${ratios}
<h3>부위별 특징</h3>${specs(FEATURE_NAMES.map(([k, label]) => [label, features[k] ? esc(features[k]) : ""]))}
${photoIssues.length ? `<div class="photo-notes"><h3>사진 참고</h3><ul>${photoIssues.map((v) => `<li>${esc(v)}</li>`).join("")}</ul></div>` : ""}`);
}

function styleCard(title, s, which) {
  if (!s) return "";
  const len = s.length ?? {};
  const lengths = [["윗머리", len.top], ["옆머리", len.sides], ["뒷머리", len.back]].filter(([, v]) => v)
    .map(([k, v]) => `<span class="len"><span class="len-k">${k}</span> ${esc(v)}</span>`).join("");
  const avoid = s.avoid ? `${esc(s.avoid)}${s.avoidReason ? `<span class="why">${esc(s.avoidReason)}</span>` : ""}` : "";
  return `<div class="style-card" data-style="${which}"><h3>${title}</h3>
${specs([["스타일", esc(s.name)], ["기장", lengths], ["가르마", esc(s.parting)], ["앞머리", esc(s.fringe)], ["펌", esc(s.perm)],
    ["손질법", esc(s.styling)], ["피할 스타일", avoid]])}
<div class="barber"><p class="barber-title">미용실에서 이렇게 말해요</p><p class="barber-script">${esc(s.barberScript)}</p>
<button type="button" class="btn small" data-action="copy-barber" data-which="${which}" data-export="hide">문장 복사</button></div></div>`;
}

function hairSection(h) {
  return section("hair", "헤어 가이드",
    styleCard("① 내 얼굴에 맞는 스타일", h.forFace, "forFace") + styleCard(`② ${esc(h.goalLabel)}`, h.forGoal, "forGoal"));
}

function careSection(c) {
  const b = c.brows ?? {};
  const g = c.glasses;
  const block = (title, body) => `<div class="care-block"><h3>${title}</h3>${body}</div>`;
  const skin = Array.isArray(c.skin) ? c.skin : [];
  return section("care", g ? "눈썹 · 안경 · 수염 · 피부" : "눈썹 · 수염 · 피부",
    block("눈썹", specs([["모양", esc(b.shape)], ["두께", esc(b.thickness)], ["정리", esc(b.trim)]]))
    + (g ? block("안경", specs([["안경테 모양", esc(g.frameShape)], ["테 두께", esc(g.thickness)], ["테 색", esc(g.color)], ["이유", esc(g.why)]])) : "")
    + block("수염", `<p>${esc(c.beard)}</p>`)
    + block("피부", `<ul class="skin">${skin.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>`));
}

function museSection(m) {
  return section("muse", "비슷한 분위기 연예인",
    `<ul class="muse">${(m.people ?? []).map((p) => `<li><p class="muse-name">${esc(p.name)}</p><p>${esc(p.reason)}</p></li>`).join("")}</ul>`
    + `<p class="note">${esc(m.note)}</p>`);
}

export function reportView(model) {
  return `<article class="report" data-role="report">
${summarySection(model.title)}
${charmsSection(model.charms)}
${faceSection(model.face)}
${model.hair ? hairSection(model.hair) : missingBlock("가이드가 아직 없어요.")}
${model.care ? careSection(model.care) : ""}
${model.muse ? museSection(model.muse) : missingBlock("비슷한 분위기 연예인이 아직 없어요.")}
<footer class="report-foot"><p>${esc(model.footer.disclaimer)}</p><p class="tiers">${esc(model.footer.tiers)}</p></footer>
<div class="report-actions" data-export="hide">
<button type="button" class="btn primary" data-action="save-png">이미지로 저장</button>
<button type="button" class="btn danger" data-action="delete-report">삭제</button>
<button type="button" class="btn" data-action="home">처음으로</button>
<p class="action-note" data-role="action-note" role="status"></p>
</div>
</article>`;
}

// ---------- 기록 ----------

export function historyView({ person, reports = [], audit } = {}) {
  const p = person ?? {};
  const rows = reports.length
    ? `<ul class="reports">${reports.map((r) => {
      const done = r.status === "complete";
      return `<li class="report-row"><button type="button" class="report-open" data-action="open-report" data-id="${esc(r.id)}">`
        + `<span class="report-date">${esc(dateOf(r.createdAt))}</span><span class="report-type">${esc(r.typeName)}</span>`
        + `<span class="report-status" data-status="${done ? "complete" : "partial"}">${done ? "완료" : "미완성"}</span></button>`
        + `<button type="button" class="btn small" data-action="delete-report" data-id="${esc(r.id)}">삭제</button></li>`;
    }).join("")}</ul>`
    : `<p class="muted">아직 리포트가 없어요.</p>`;
  const a = audit ?? { count: reports.length, photoLike: 0, bannedTerms: [] };
  const terms = a.bannedTerms?.length ? a.bannedTerms.map(esc).join(", ") : "없음";
  return `<section class="screen history">
<header class="screen-head"><button type="button" class="link" data-action="home">처음으로</button>
<h1>${esc(p.name)}</h1><p class="muted">${ageText(p.age)}</p></header>
<button type="button" class="btn primary block" data-action="new" data-person="${esc(p.id)}">새 리포트</button>
<section class="block"><h2>지난 리포트</h2>${rows}</section>
<p class="audit" data-role="audit">점검: 리포트 ${esc(a.count)}개 · 사진 데이터 ${a.photoLike ? `${esc(a.photoLike)}개` : "없음"} · 금지 표현 ${terms}</p>
<div class="danger-zone"><button type="button" class="btn danger" data-action="delete-person" data-id="${esc(p.id)}">가족 정보 삭제</button>
<p class="muted">이 가족의 리포트도 모두 지워져요.</p></div>
</section>`;
}

// ---------- 대화창 ----------

export function confirmView({ message } = {}) {
  return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-msg"><div class="modal-card">
<p id="modal-msg">${esc(message)}</p>
<div class="row end"><button type="button" class="btn" data-action="confirm-no">취소</button>
<button type="button" class="btn danger" data-action="confirm-yes">삭제</button></div></div></div>`;
}

export function copyFallbackView(text) {
  return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-msg"><div class="modal-card">
<p id="modal-msg">길게 눌러 복사하세요.</p>
<textarea readonly rows="6" class="copy-text">${esc(text)}</textarea>
<div class="row end"><button type="button" class="btn" data-action="close-modal">닫기</button></div></div></div>`;
}
