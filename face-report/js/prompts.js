// The instructions sent to the AI for each step: A analysis, A2 side profile, B guide, C similar-mood celebrities.
// No person's name is ever included; only the 7 fields of pickAiInput.
import {
  KEYWORDS, KEYWORD_CRITERIA, FACE_SHAPES, FACE_SHAPE_HINTS, BANNED_TERMS, COPY,
} from "./constants.js";
import { topKeywords, typeNameFromScores, guideTwoMode } from "./type-name.js";

export const PROMPT_TAGS = { analysis: "[A:분석]", profile: "[A2:옆모습]", guide: "[B:가이드]", muse: "[C:연예인]" };

export const ANALYSIS_EXAMPLE = {
  photoIssues: [],
  faceShape: "계란형",
  faceShapeReason: "얼굴형을 고른 이유 1~2문장",
  ratioNotes: {
    midLower: "중안부/하안부 비율이 인상에 주는 느낌 1문장",
    eyeGap: "눈 가로/눈 사이 비율이 주는 느낌 1문장",
    jawCheek: "턱 너비/광대 너비가 주는 느낌 1문장",
    faceHW: "얼굴 세로/가로가 주는 느낌 1문장",
  },
  features: {
    eyes: "눈매 설명 1~2문장",
    brows: "눈썹 설명 1~2문장",
    nose: "코 설명 1~2문장",
    lips: "입매 설명 1~2문장",
    jaw: "턱선 설명 1~2문장",
    forehead: "이마 설명 1~2문장",
    profile: "옆모습 라인 설명 1~2문장",
  },
  keywordScores: Object.fromEntries(KEYWORDS.map((k) => [k, 0])),
  firstImpression: "첫인상 한 문장",
  typeDescription: "가장 높은 두 키워드가 얼굴에서 어떻게 드러나는지 2문장",
  charms: [1, 2, 3].map(() => ({ title: "매력 포인트 이름(짧게)", body: "그 매력이 드러나는 이유 1~2문장" })),
  hairObservation: "지금 머리 상태(모질·숱·볼륨) 관찰 1~2문장",
};

export const PROFILE_EXAMPLE = { profile: "이마·코·입·턱으로 이어지는 옆선 설명 1~2문장", photoIssues: [] };

const hairExample = (dir) => ({
  name: `${dir} 스타일 이름`,
  length: { top: "윗머리 길이(cm)", sides: "옆머리 길이(cm)와 귀가 덮이는 정도", back: "뒷머리 길이(cm)" },
  parting: "가르마 위치와 비율",
  fringe: "앞머리 길이와 방향",
  perm: "펌 종류, 필요 없으면 펌 없음",
  styling: "매일 하는 손질 방법 1~2문장",
  avoid: "피할 스타일",
  avoidReason: "피해야 하는 이유 1문장",
  barberScript: "미용실에서 그대로 읽을 2~3문장, ~해 주세요로 끝나게",
});

export const GUIDE_EXAMPLE = {
  hairForFace: hairExample("①"),
  hairForGoal: hairExample("②"),
  brows: { shape: "추천 눈썹 모양", thickness: "추천 두께", trim: "정리 범위와 방법 1문장" },
  glasses: { frameShape: "추천 안경테 모양", thickness: "테 두께", color: "테 색", why: "어울리는 이유 1문장" },
  beard: "수염을 기를지 말지와 면도 라인 1~2문장",
  skin: ["피부 기본 관리 1", "피부 기본 관리 2", "피부 기본 관리 3"],
};

export const MUSE_EXAMPLE = {
  people: [
    { name: "연예인 이름", reason: "분위기가 비슷한 이유 한 줄" },
    { name: "연예인 이름", reason: "분위기가 비슷한 이유 한 줄" },
  ],
};

const AI_FIELDS = ["age", "glasses", "hairTexture", "hairDensity", "hairConcern", "wanted", "memo"];

export function pickAiInput(src) {
  return Object.fromEntries(AI_FIELDS.map((k) => [k, src?.[k]]));
}

const MEASURE_NAMES = [
  ["faceHW", "얼굴 세로/가로"],
  ["midLower", "중안부/하안부"],
  ["jawCheek", "턱 너비/광대 너비"],
  ["eyeGap", "눈 가로/눈 사이"],
  ["eyeOpen", "눈 세로/가로"],
  ["eyeTiltDeg", "눈꼬리 기울기(도, +는 올라감)"],
  ["noseGap", "코 너비/눈 사이"],
  ["mouthNose", "입 너비/코 너비"],
  ["asymmetry", "좌우 차이(0이면 대칭)"],
];

const json = (v) => JSON.stringify(v, null, 2);
const banned = `다음 단어는 쓰지 않아요: ${BANNED_TERMS.join(", ")}`;
const answerRule = "아래 출력 형식과 같은 모양의 JSON만 출력해요. 형식의 값은 설명일 뿐이니 그대로 베끼지 말고 실제 내용으로 채워요.";

function common() {
  return [
    "이 요청은 가족에게 줄 헤어·스타일링 참고용 인상 리포트예요. 외모를 평가하는 일이 아니에요.",
    "해요체로, 구체적으로 써요.",
    banned,
    "연예인이나 실존 인물은 언급하지 않아요.",
    "보완할 점은 \"~하면 더 살아나요\"처럼 좋아지는 방향으로만 써요.",
    answerRule,
  ].join("\n");
}

const photoLine = (labels) => labels.map((l, i) => `${i + 1}번 사진: ${l}`).join(", ");

function measureBlock(measurements, reason) {
  if (!measurements) {
    return `측정값 없음(이유: ${reason || "알 수 없음"}). 비율·부위 설명은 사진을 보고 '사진상 추정'이라고 밝혀서 써요.`;
  }
  const lines = MEASURE_NAMES.map(([k, name]) => `- ${name}: ${Number(measurements[k]).toFixed(3)}`);
  return ["얼굴 측정값(정면 사진의 얼굴 점으로 잰 값, 고개 기울기는 보정함):", ...lines].join("\n");
}

export function buildAnalysisPrompt({ input, measurements, measureFailReason, quality, photoLabels }) {
  return [
    PROMPT_TAGS.analysis,
    common(),
    "",
    `사진: ${photoLine(photoLabels)}`,
    `참고 정보: ${JSON.stringify(pickAiInput(input))}`,
    "",
    measureBlock(measurements, measureFailReason),
    "얼굴 점의 맨 위는 헤어라인이 아니에요. 이마 길이는 사진을 보고 추정해요.",
    `사진 품질 경고: ${quality?.length ? quality.join(", ") : "없음"}`,
    "",
    "faceShape는 아래 7개 중 정확히 하나를 골라요.",
    ...FACE_SHAPES.map((s) => `- ${s}: ${FACE_SHAPE_HINTS[s]}`),
    "",
    "keywordScores는 아래 8개 키워드마다 0~100 정수로 매겨요. 키워드끼리는 서로 독립이라 합이 100일 필요가 없어요.",
    ...KEYWORDS.map((k) => `- ${k}: ${KEYWORD_CRITERIA[k]}`),
    "",
    "charms는 매력 포인트 정확히 3개예요.",
    "photoIssues에는 사진 문제(어두움, 흔들림, 기울어짐, 가림 등)를 한 줄씩 쓰고, 없으면 []로 둬요.",
    "",
    "출력 형식:",
    json(ANALYSIS_EXAMPLE),
  ].join("\n");
}

export function buildProfilePrompt({ input, photoLabels }) {
  return [
    PROMPT_TAGS.profile,
    common(),
    "",
    `사진: ${photoLine(photoLabels)}`,
    `참고 정보: ${JSON.stringify(pickAiInput(input))}`,
    "옆모습 사진만 보고 이마·코·입·턱으로 이어지는 옆선을 설명해요.",
    "photoIssues에는 사진 문제를 한 줄씩 쓰고, 없으면 []로 둬요.",
    "",
    "출력 형식:",
    json(PROFILE_EXAMPLE),
  ].join("\n");
}

export function buildGuidePrompt({ input, analysis }) {
  const top2 = topKeywords(analysis.keywordScores);
  const wanted = input.wanted ?? [];
  const goal = guideTwoMode(wanted, top2) === "boost" ? COPY.boostGoal : `원하는 이미지(${wanted.join("·")})로 가는 스타일`;
  const needsCare = input.age >= 50 || ["앞머리선", "정수리"].includes(input.hairConcern);
  const example = { ...GUIDE_EXAMPLE, glasses: input.glasses ? GUIDE_EXAMPLE.glasses : null };
  return [
    PROMPT_TAGS.guide,
    common(),
    "",
    "얼굴 분석 요약:",
    `- 얼굴형: ${analysis.faceShape}`,
    `- 이미지 타입: ${typeNameFromScores(analysis.keywordScores)} (가장 높은 키워드: ${top2.join(", ")})`,
    `- 부위: ${JSON.stringify(analysis.features)}`,
    `- 지금 머리: ${analysis.hairObservation}`,
    `참고 정보: ${JSON.stringify(pickAiInput(input))}`,
    "",
    "헤어스타일을 두 방향으로 하나씩 제안해요. hairForFace는 ①, hairForGoal은 ②예요.",
    "① 방향: 내 얼굴에 맞는 스타일",
    `② 방향: ${goal}`,
    ...(needsCare ? ["두 스타일 모두 숱·헤어라인 고민을 고려한 스타일로 제안해요."] : []),
    "barberScript는 미용실에서 그대로 읽어 줄 2~3문장으로, \"~해 주세요\"로 끝나게 써요.",
    input.glasses
      ? "안경을 쓰니 glasses에 어울리는 안경테 모양·두께·색과 이유를 써요."
      : "안경을 쓰지 않으니 \"glasses\": null로 답해요.",
    "skin은 피부 기본 관리 2~3개예요.",
    "",
    "출력 형식:",
    json(example),
  ].join("\n");
}

export function buildMusePrompt({ age, analysis }) {
  const top2 = topKeywords(analysis.keywordScores);
  return [
    PROMPT_TAGS.muse,
    `분위기가 비슷한 한국 남자 연예인 2~3명, 나이 ${age - 10}~${age + 10}세 위주로 골라 주세요.`,
    `기준: 이미지 타입 ${typeNameFromScores(analysis.keywordScores)}, 가장 높은 키워드 ${top2.join("·")}.`,
    "얼굴이 닮았는지가 아니라 분위기가 비슷한지를 기준으로 골라요.",
    "이유는 한 줄로, 해요체로 써요.",
    banned,
    answerRule,
    "",
    "출력 형식:",
    json(MUSE_EXAMPLE),
  ].join("\n");
}
