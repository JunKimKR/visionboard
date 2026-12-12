// Calls the AI for each report step, reads and checks its JSON, and maps failures to one code each.
// No automatic retries: the person presses "다시 시도" for the step that failed.
import { PHOTO_SLOTS } from "./constants.js";
import { parseJsonLoose, validateAnalysis, validateGuide, validateMuse, validateProfileNotes } from "./validate.js";
import { buildAnalysisPrompt, buildProfilePrompt, buildGuidePrompt, buildMusePrompt } from "./prompts.js";

export const TIERS = { analysis: "complex", guide: "complex", muse: "default" };

export class AiStepError extends Error {
  constructor(code, detail) {
    super(code);
    this.name = "AiStepError";
    this.code = code;
    if (detail) this.detail = detail;
  }
}

function platformCode(e, signal) {
  if (typeof e?.code === "string" && e.code) return e.code;
  if (e?.name === "AbortError" || signal?.aborted) return "cancelled";
  return "unavailable";
}

export async function callJson(sample, prompt, { images, modelTier, signal, onText, validate }) {
  let res;
  try {
    res = await sample(prompt, { ...(images ? { images } : {}), modelTier, cache: false, signal, onText });
  } catch (e) {
    throw new AiStepError(platformCode(e, signal));
  }
  if (res?.truncated) throw new AiStepError("truncated");
  let obj;
  try {
    obj = parseJsonLoose(res?.text);
  } catch {
    throw new AiStepError("invalid_json");
  }
  const checked = validate(obj);
  if (!checked.ok) throw new AiStepError("invalid_output", checked.errors);
  return { value: checked.value, tier: res.modelTierApplied ?? modelTier };
}

export async function runAnalysis(sample, { input, measurements, measureFailReason, quality, photos, maxImages, signal, onText }) {
  if (!(maxImages > 0)) throw new AiStepError("images_unavailable");
  const labels = PHOTO_SLOTS.map((s) => s.label);
  const opts = { modelTier: TIERS.analysis, signal, onText };
  const prompt = (photoLabels) => buildAnalysisPrompt({ input, measurements, measureFailReason, quality, photoLabels });
  if (maxImages >= photos.length) {
    return callJson(sample, prompt(labels), { ...opts, images: photos, validate: validateAnalysis });
  }
  const main = await callJson(sample, prompt(labels.slice(0, 1)), { ...opts, images: photos.slice(0, 1), validate: validateAnalysis });
  const notes = [];
  const issues = [...main.value.photoIssues];
  for (let i = 1; i < photos.length; i += maxImages) {
    const side = await callJson(sample, buildProfilePrompt({ input, photoLabels: labels.slice(i, i + maxImages) }), {
      ...opts, images: photos.slice(i, i + maxImages), validate: validateProfileNotes,
    });
    notes.push(side.value.profile);
    issues.push(...side.value.photoIssues);
  }
  return {
    value: {
      ...main.value,
      features: { ...main.value.features, profile: notes.join(" ") },
      photoIssues: [...new Set(issues)].slice(0, 5),
    },
    tier: main.tier,
  };
}

export function runGuide(sample, { input, analysis, signal, onText }) {
  return callJson(sample, buildGuidePrompt({ input, analysis }), {
    modelTier: TIERS.guide, signal, onText, validate: (o) => validateGuide(o, { wearsGlasses: !!input.glasses }),
  });
}

export function runMuse(sample, { age, analysis, signal }) {
  return callJson(sample, buildMusePrompt({ age, analysis }), { modelTier: TIERS.muse, signal, validate: validateMuse });
}

const READ_FAILED = "AI 답을 읽지 못했어요. 다시 시도해 주세요.";
const NO_AI_HERE = "이 화면에서는 AI 기능을 쓸 수 없어요. claude.ai에서 페이지를 열어 주세요.";
const COPY_BY_CODE = {
  cancelled: "중단했어요.",
  not_granted: "AI 사용을 허용해야 리포트를 만들 수 있어요. 다시 시도를 누르고 허용해 주세요.",
  sampling_disabled: NO_AI_HERE,
  capability_disabled: NO_AI_HERE,
  capability_removed: NO_AI_HERE,
  not_declared: NO_AI_HERE,
  rate_limited: "Claude 사용량 한도에 걸렸어요. 한도가 풀린 뒤 다시 시도해 주세요.",
  session_expired: "로그인이 만료됐어요. 페이지를 새로 고친 뒤 다시 시도해 주세요.",
  images_unavailable: "이 환경에서는 사진을 AI에 보낼 수 없어요.",
  image_rejected: "사진 한 장을 AI가 받지 못했어요. 다른 사진(JPG)으로 바꿔 주세요.",
  refused: "AI가 이 요청에 답하지 않았어요. 사진을 바꾸거나 다시 시도해 주세요.",
  prompt_too_large: "보낼 내용이 너무 커요. 사진을 다시 골라 주세요.",
  truncated: "답이 중간에 잘렸어요. 다시 시도해 주세요.",
  invalid_json: READ_FAILED,
  invalid_output: READ_FAILED,
  empty_completion: READ_FAILED,
};

export function errorCopy(err) {
  return Object.hasOwn(COPY_BY_CODE, err?.code ?? "") ? COPY_BY_CODE[err.code] : "일시적인 문제가 생겼어요. 다시 시도해 주세요.";
}
