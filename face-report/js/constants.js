// Fixed values shared by the face report: keywords, shapes, options, limits and copy.
export const KEYWORDS = ["부드러운", "시크한", "지적인", "남성적인", "소년미", "댄디한", "청량한", "섹시한"];
export const TYPE_STEMS = { 부드러운: "부드러운", 시크한: "시크", 지적인: "지적", 남성적인: "남성적",
  소년미: "소년미", 댄디한: "댄디", 청량한: "청량", 섹시한: "섹시" };
export const KEYWORD_CRITERIA = {
  부드러운: "둥근 눈매와 완만한 눈썹, 둥글거나 갸름한 턱선, 끝이 살짝 올라간 입매",
  시크한: "가로로 길고 눈꼬리가 일자이거나 올라간 눈매, 직선 눈썹, 다문 입매, 날렵한 턱선",
  지적인: "또렷한 눈썹과 차분한 눈매, 곧은 콧대, 이마·광대·턱의 균형",
  남성적인: "굵고 진한 눈썹, 각이 있는 턱, 뚜렷한 광대와 콧대, 넓은 얼굴 폭",
  소년미: "동그랗고 큰 눈, 짧은 하안부, 둥근 볼과 턱, 가는 눈썹",
  댄디한: "정돈된 눈썹, 균형 잡힌 비율, 단정한 입매, 갸름한 턱선",
  청량한: "밝고 또렷한 눈매, 맑은 피부 표현, 시원하게 퍼지는 입매, 가벼운 이목구비",
  섹시한: "가늘고 긴 그윽한 눈매, 도톰한 입술, 선명한 턱선과 광대",
};
export const FACE_SHAPES = ["계란형", "둥근형", "긴형", "각진형", "역삼각형", "육각형", "땅콩형"];
export const FACE_SHAPE_HINTS = {
  계란형: "광대가 가장 넓고 이마·턱이 비슷하며 턱끝이 부드럽게 좁아짐",
  둥근형: "세로와 가로가 비슷하고 턱선이 둥긂",
  긴형: "세로가 가로보다 확연히 길고 이마·광대·턱 폭이 비슷함",
  각진형: "턱 각이 뚜렷하고 이마·광대·턱 폭이 비슷함",
  역삼각형: "이마가 넓고 턱이 좁고 뾰족함",
  육각형: "광대가 도드라지고 이마와 턱이 좁으며 턱에 각이 있음",
  땅콩형: "이마와 턱 쪽이 넓고 관자놀이·볼이 들어가 가운데가 잘록해 보임",
};
export const HAIR_TEXTURES = ["직모", "반곱슬", "곱슬", "모름"];
export const HAIR_DENSITIES = ["많음", "보통", "적음", "모름"];
export const HAIR_CONCERNS = ["없음", "앞머리선", "정수리", "모름"];
export const BANNED_TERMS = ["점수", "등급", "순위", "단점", "시술", "성형", "보톡스", "필러"];
export const PHOTO_SLOTS = [
  { key: "front", label: "정면", hint: "무표정 · 안경 벗기 · 앞머리 넘기기 · 눈높이" },
  { key: "left", label: "왼쪽 옆", hint: "고개를 90도 돌려 귀가 보이게" },
  { key: "right", label: "오른쪽 옆", hint: "고개를 90도 돌려 귀가 보이게" },
];
export const PHOTO_GUIDE_TEXT = [
  "[얼굴 리포트 사진 찍는 법]",
  "사진 3장을 보내 주세요: ① 정면 ② 왼쪽 옆모습 ③ 오른쪽 옆모습",
  "- 무표정, 안경은 벗고, 앞머리는 넘겨서 이마와 눈썹이 보이게",
  "- 밝은 곳에서, 빛이 얼굴 정면에 오게 (창문을 마주 보기)",
  "- 다른 사람이 1m 이상 떨어져서 2배 줌으로, 카메라는 눈높이에",
  "- 옆모습은 고개를 90도 돌려 귀가 보이게",
  "- 보정·필터 없이 원본으로 보내 주세요",
].join("\n");
export const LIMITS = { nameMax: 20, memoMax: 100, ageMin: 10, ageMax: 99, wantedMax: 2, maxPixels: 1200000 };
export const QUALITY = { rollWarnDeg: 5, yawWarn: 0.08, yawReject: 0.25 };
export const STEPS = ["사진 준비", "얼굴 측정", "분석", "가이드 작성", "완료"];
export const COPY = {
  noMeasure: "측정 없음(사진 판단만)",
  ratioNote: "기준값은 미용에서 흔히 쓰는 기준이며 정답이 아니에요.",
  museNote: "얼굴 비교가 아니라 이미지 타입 기준이에요.",
  disclaimer: "AI 분석 결과이며 전문가 상담을 대신하지 않아요.",
  boostGoal: "지금 인상을 한 단계 더 살리는 스타일",
  emptyWanted: "지금 장점 강화",
  screenshotHint: "이 화면에서는 이미지 저장을 쓸 수 없어요. 스크린샷으로 저장해 주세요.",
  noStore: "저장 기능을 쓸 수 없어요. 리포트는 만들 수 있지만 보관되지 않아요.",
  decodeFailed: "이 사진은 열 수 없어요. JPG나 PNG로 다시 보내 달라고 해 주세요.",
  firstConsent: "처음 실행할 때 Claude가 AI 사용 허용을 물어봐요.",
};
