// 테스트용 가짜 window.claude 기능(sample, db, user, downloads). 브라우저에서만 쓴다.
// 설정: window.__fake = { maxCount = 3, delayMs = 0, failGuideOnce: code | null, noDb = false, dbDelayMs = 0,
//   useDelayMs: { 기능 이름: ms } } — useDelayMs는 claude.use(이름)이 늦게 오는 경우(실제로 60초 넘게 걸릴 수 있음)
// 기록: window.__calls(AI 호출), window.__saved(이미지 저장), window.__dbDump()(저장된 db 본문)
import { createFakeDb } from "./fake-db.js";

const config = () => ({ maxCount: 3, delayMs: 0, failGuideOnce: null, noDb: false, dbDelayMs: 0, useDelayMs: {}, ...(window.__fake ?? {}) });
const fail = (code) => ({ code, message: `fake ${code}` });

window.__calls = [];
window.__saved = null;
const fakeDb = createFakeDb({ writeDelayMs: config().dbDelayMs });
window.__dbDump = () => fakeDb.dump();

let fixtures = null;
const loadFixtures = () => (fixtures ??= Promise.all(["analysis", "guide", "muse"].map(async (name) => {
  const res = await fetch(`/tests/fixtures/${name}.valid.json`);
  return [name, await res.text()];
})).then(Object.fromEntries));

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(fail("cancelled"));
    const onAbort = () => {
      clearTimeout(timer);
      reject(fail("cancelled"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

let guideFailed = false;

async function sample(prompt, opts = {}) {
  const tag = String(prompt).split("\n", 1)[0];
  window.__calls.push({ tag, images: opts.images?.length ?? 0, modelTier: opts.modelTier, prompt });
  const c = config();
  await wait(c.delayMs, opts.signal);
  if (tag === "[B:가이드]" && c.failGuideOnce && !guideFailed) {
    guideFailed = true;
    throw fail(c.failGuideOnce);
  }
  const f = await loadFixtures();
  const text = {
    "[A:분석]": f.analysis,
    "[A2:옆모습]": JSON.stringify({ profile: "옆선이 곧아요" }),
    "[B:가이드]": f.guide,
    "[C:연예인]": f.muse,
  }[tag];
  if (text === undefined) throw fail("bad_request");
  return { text, truncated: false, modelTierApplied: opts.modelTier };
}
sample.limits = async () => ({
  maxPromptBytes: 262144,
  images: { maxCount: config().maxCount, maxInputBytes: 5e6, mediaTypes: ["image/jpeg", "image/png"] },
});

const user = { id: async () => "u1" };

const downloads = {
  async save({ filename, data }) {
    window.__saved = { filename, size: data?.size ?? 0 };
    return { status: "saved" };
  },
};

export async function use(name) {
  const late = config().useDelayMs?.[name] ?? 0;
  if (late > 0) await new Promise((r) => setTimeout(r, late));
  if (name === "db") {
    if (config().noDb) throw fail("not_declared");
    return fakeDb.db;
  }
  const caps = { sample, user, downloads };
  if (!Object.hasOwn(caps, name)) throw fail("not_declared");
  return caps[name];
}
