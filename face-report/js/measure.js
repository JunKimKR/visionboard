// Face ratios from MediaPipe's 478 landmarks (normalized x/y), measured after removing head roll.
import { QUALITY } from "./constants.js";

const REASON = {
  missing: "얼굴을 찾지 못했어요",
  yaw: "정면 사진이 아니라서 측정하지 않았어요",
  range: "측정값이 정상 범위를 벗어나 측정하지 않았어요",
};
const WARN = { roll: "사진이 기울어져 있어요", yaw: "얼굴이 정면을 보고 있지 않아요" };
const RANGES = { faceHW: [0.9, 2.0], midLower: [0.5, 2.0], jawCheek: [0.5, 1.1], eyeGap: [0.4, 1.6] };
const SIDE_PAIRS = [[33, 263], [133, 362], [61, 291], [234, 454], [172, 397], [129, 358], [105, 334]];

const toDeg = (rad) => (rad * 180) / Math.PI;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function round(v, digits) {
  const f = 10 ** digits;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

export function computeMeasurements(landmarks, width, height) {
  if (!Array.isArray(landmarks) || landmarks.length < 468) return { ok: false, reason: REASON.missing, warnings: [] };

  const raw = landmarks.map((p) => [p.x * width, p.y * height]);
  const roll = Math.atan2(raw[263][1] - raw[33][1], raw[263][0] - raw[33][0]);
  const cx = (raw[33][0] + raw[263][0]) / 2;
  const cy = (raw[33][1] + raw[263][1]) / 2;
  const c = Math.cos(-roll), s = Math.sin(-roll);
  const P = raw.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
  const X = (i) => P[i][0], Y = (i) => P[i][1];
  const d = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));

  const rollDeg = toDeg(roll);
  const yaw = (X(1) - X(234)) / (X(454) - X(234)) - 0.5;
  const warnings = [];
  if (Math.abs(rollDeg) > QUALITY.rollWarnDeg) warnings.push(WARN.roll);
  if (Math.abs(yaw) > QUALITY.yawReject) return { ok: false, reason: REASON.yaw, warnings };
  if (Math.abs(yaw) > QUALITY.yawWarn) warnings.push(WARN.yaw);

  const cheek = d(234, 454);
  const browY = mean([52, 282, 105, 334].map(Y));
  const gap = d(133, 362);
  const eyeR = d(33, 133), eyeL = d(362, 263);
  const tiltR = Math.atan2(Y(133) - Y(33), Math.abs(X(33) - X(133)));
  const tiltL = Math.atan2(Y(362) - Y(263), Math.abs(X(263) - X(362)));
  const midX = mean([10, 168, 2, 152].map(X));
  const asym = SIDE_PAIRS.map(([l, r]) => {
    const dl = Math.abs(X(l) - midX), dr = Math.abs(X(r) - midX);
    return Math.abs(dl - dr) / ((dl + dr) / 2);
  });

  const m = {
    faceHW: round(d(10, 152) / cheek, 3),
    midLower: round((Y(2) - browY) / (Y(152) - Y(2)), 3),
    jawCheek: round(d(172, 397) / cheek, 3),
    eyeGap: round(mean([eyeR, eyeL]) / gap, 3),
    eyeOpen: round(mean([d(159, 145) / eyeR, d(386, 374) / eyeL]), 3),
    eyeTiltDeg: round(toDeg(mean([tiltR, tiltL])), 1),
    noseGap: round(d(129, 358) / gap, 3),
    mouthNose: round(d(61, 291) / d(129, 358), 3),
    asymmetry: round(mean(asym), 3),
    rollDeg: round(rollDeg, 1),
    yaw: round(yaw, 3),
  };
  const inRange = Object.entries(RANGES).every(([k, [lo, hi]]) => m[k] >= lo && m[k] <= hi);
  if (!Object.values(m).every(Number.isFinite) || !inRange) return { ok: false, reason: REASON.range, warnings };
  return { ok: true, m, warnings };
}

const SHOWN = [
  { key: "midLower", label: "중안부 : 하안부", reference: "1 : 1", inverse: true },
  { key: "eyeGap", label: "눈 가로 : 눈 사이", reference: "1 : 1", inverse: true },
  { key: "jawCheek", label: "턱 너비 / 광대 너비", reference: null, inverse: false },
  { key: "faceHW", label: "얼굴 세로 / 가로", reference: null, inverse: false },
];

export function displayRatios(m) {
  if (!m) return null;
  return SHOWN.map(({ key, label, reference, inverse }) => ({
    key,
    label,
    value: inverse ? `1 : ${(1 / m[key]).toFixed(2)}` : m[key].toFixed(2),
    reference,
  }));
}
