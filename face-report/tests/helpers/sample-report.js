// Sample person and report for tests. Also loaded in the browser tests, so no Node APIs here.
export const SAMPLE_PERSON = {
  name: "테스트", age: 52, glasses: true, hairTexture: "직모", hairDensity: "보통", hairConcern: "정수리",
  wanted: ["지적인"], memo: "회사에서 인상이 세 보인다는 말을 들음", createdAt: 0, updatedAt: 0,
};

export const SAMPLE_MEASUREMENTS = { faceHW: 1.5, midLower: 0.976, jawCheek: 0.8, eyeGap: 1, eyeOpen: 0.375, eyeTiltDeg: 0,
  noseGap: 1.125, mouthNose: 1.333, asymmetry: 0, rollDeg: 0, yaw: 0 };

export function makeSampleReport({ analysis, guide, muse }, overrides = {}) {
  const { name, createdAt, updatedAt, ...input } = SAMPLE_PERSON;
  return {
    personId: "p1",
    createdAt: Date.parse("2026-12-12T10:00:00+09:00"),
    input,
    measurements: SAMPLE_MEASUREMENTS,
    measureFailReason: null,
    quality: [],
    analysis,
    guide,
    muse,
    typeName: "지적·댄디형",
    tiers: { analysis: "complex", guide: "complex", muse: "default" },
    status: "complete",
    ...overrides,
  };
}
