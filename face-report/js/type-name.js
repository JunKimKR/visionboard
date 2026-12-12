// The image type name comes from the two highest keyword scores; ties keep the KEYWORDS order.
import { KEYWORDS, TYPE_STEMS } from "./constants.js";

export function topKeywords(scores, n = 2) {
  const value = (k) => (Number.isFinite(scores?.[k]) ? scores[k] : 0);
  return KEYWORDS.map((k, i) => ({ k, i, v: value(k) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, n)
    .map((x) => x.k);
}

export function typeNameFromScores(scores) {
  const [a, b] = topKeywords(scores);
  return `${TYPE_STEMS[a]}·${TYPE_STEMS[b]}형`;
}

export function guideTwoMode(wanted, top2) {
  return !wanted?.length || wanted.every((w) => top2.includes(w)) ? "boost" : "toward";
}
