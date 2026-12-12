// Eight-axis radar chart of the impression keywords, drawn as an SVG string with no numbers on it.
import { KEYWORDS } from "./constants.js";

const RINGS = [0.25, 0.5, 0.75, 1];

export function radarGeometry(scores, size = 320) {
  const cx = size / 2, cy = size / 2, r = size * 0.3125, lr = r + 18;
  const dir = KEYWORDS.map((_, i) => {
    const a = ((-90 + 45 * i) * Math.PI) / 180;
    return [Math.cos(a), Math.sin(a)];
  });
  const at = (i, f) => [cx + dir[i][0] * r * f, cy + dir[i][1] * r * f];
  const val = (k) => {
    const v = scores?.[k];
    return typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;
  };
  const axes = KEYWORDS.map((keyword, i) => {
    const [x, y] = at(i, 1);
    const lx = cx + dir[i][0] * lr, ly = cy + dir[i][1] * lr;
    const anchor = lx < cx - 1 ? "end" : lx > cx + 1 ? "start" : "middle";
    return { keyword, x, y, lx, ly, anchor };
  });
  return {
    cx, cy, r, axes,
    points: KEYWORDS.map((k, i) => at(i, val(k) / 100)),
    rings: RINGS.map((f) => KEYWORDS.map((_, i) => at(i, f))),
  };
}

const n = (v) => v.toFixed(1);
const pts = (list) => list.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");

export function radarSvg(scores, { size = 320 } = {}) {
  const g = radarGeometry(scores, size);
  const rings = g.rings.map((ring) => `<polygon points="${pts(ring)}" fill="none" stroke="#d9dce3" stroke-width="1"/>`).join("");
  const axes = g.axes.map((a) => `<line x1="${n(g.cx)}" y1="${n(g.cy)}" x2="${n(a.x)}" y2="${n(a.y)}" stroke="#d9dce3" stroke-width="1"/>`).join("");
  const data = `<polygon points="${pts(g.points)}" fill="rgba(29,43,216,0.18)" stroke="#1d2bd8" stroke-width="2" stroke-linejoin="round"/>`;
  const labels = g.axes.map((a) => `<text x="${n(a.lx)}" y="${n(a.ly)}" text-anchor="${a.anchor}" dominant-baseline="middle" font-size="13" fill="#14110f">${a.keyword}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="인상 키워드 차트">${rings}${axes}${data}${labels}</svg>`;
}
