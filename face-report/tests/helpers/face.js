// Synthetic 478-point face for the measurement tests: a pinned pixel table,
// an optional roll around (500,500), then normalized by width and height.
const TABLE = {
  10: [500, 200], 152: [500, 800], 234: [300, 450], 454: [700, 450], 172: [340, 700], 397: [660, 700],
  105: [420, 380], 334: [580, 380], 52: [420, 390], 282: [580, 390], 2: [500, 590], 1: [500, 540], 168: [500, 420],
  33: [380, 420], 133: [460, 420], 362: [540, 420], 263: [620, 420], 159: [420, 405], 145: [420, 435], 386: [580, 405], 374: [580, 435],
  129: [455, 570], 358: [545, 570], 61: [440, 660], 291: [560, 660],
};

export function makeFace(overrides = {}, { width = 1000, height = 1000, rotateDeg = 0 } = {}) {
  const px = { ...TABLE, ...overrides };
  const t = (rotateDeg * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return Array.from({ length: 478 }, (_, i) => {
    const [x, y] = px[i] ?? [500, 500];
    const rx = 500 + (x - 500) * c - (y - 500) * s;
    const ry = 500 + (x - 500) * s + (y - 500) * c;
    return { x: rx / width, y: ry / height, z: 0 };
  });
}
