// Probe page: checks, on the viewer's own device, the platform features the face report needs.
// Results are shown on the page and written to the shared db doc probe/<runId> (no photos).
window.__probeLoaded = true;

const $ = (id) => document.getElementById(id);
// Libraries load from jsdelivr at pinned versions (the viewer allows scripts from there).
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3";
const H2C = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.esm.js";
// The two binary files the viewer cannot fetch: the person picks them once; they are checked by SHA-256.
const TOOL_FILES = [
  { key: "wasm", label: "측정 프로그램", type: "application/wasm", sha256: "225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf" },
  { key: "model", label: "얼굴 모델", type: "application/octet-stream", sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff" },
];
const tools = { wasm: null, model: null };
let idbOk = null;
const KEYWORDS = ["부드러운", "시크한", "지적인", "남성적인", "소년미", "댄디한", "청량한", "섹시한"];

const runId = `${Date.now()}-${/Mobi/.test(navigator.userAgent) ? "m" : "d"}`;
const results = {
  startedAt: new Date().toISOString(),
  ua: navigator.userAgent,
  viewport: { w: window.innerWidth, h: window.innerHeight },
  checks: {},
};
const caps = { sample: null, db: null, user: null, downloads: null, ui: null };

let writes = Promise.resolve();
function persist() {
  if (!caps.db) return;
  const snapshot = JSON.parse(JSON.stringify(results));
  writes = writes
    .then(() => caps.db.doc("probe/" + runId).set(snapshot))
    .catch((e) => {
      $("run").textContent = `결과를 저장하지 못했어요 (${e?.code ?? e}). 이 화면을 캡처해 주세요.`;
    });
}

function record(name, value, ok, text) {
  results.checks[name] = value;
  const st = $("row-" + name).querySelector(".st");
  st.className = "st " + (ok ? "ok" : "bad");
  st.textContent = (ok ? "✅ " : "❌ ") + text;
  persist();
}

function errCode(e) {
  if (typeof e?.code === "string") return e.code;
  return e?.name ?? String(e);
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([promise, new Promise((r) => setTimeout(() => r(fallback), ms))]);
}

async function useCap(name) {
  if (!window.claude?.use) return null;
  try {
    return (await withTimeout(window.claude.use(name), 30000, null)) ?? null;
  } catch {
    return null;
  }
}

function idbOpen() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open("face-report", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("tools");
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
    rq.onblocked = () => rej(new Error("blocked"));
  });
}

async function idb(mode, fn) {
  const db = await withTimeout(idbOpen(), 5000, null);
  if (!db) throw new Error("idb_timeout");
  try {
    return await new Promise((res, rej) => {
      const tx = db.transaction("tools", mode);
      const rq = fn(tx.objectStore("tools"));
      tx.oncomplete = () => res(rq.result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  } finally {
    db.close();
  }
}

async function sha256Hex(blob) {
  const d = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function recordTools(unknown = []) {
  const missing = TOOL_FILES.filter((t) => !tools[t.key]).map((t) => t.label);
  const ok = missing.length === 0;
  let text = ok ? "두 파일 모두 준비됐어요" : `아직 없음: ${missing.join(", ")} (0번에서 준비해 주세요)`;
  if (idbOk === false) text += " · 이 기기에 저장이 안 돼서 다음에 다시 골라야 해요";
  else if (ok) text += " · 이 기기에 저장돼 있어요";
  if (unknown.length) text += ` · 맞지 않는 파일: ${unknown.join(", ")}`;
  record("tools", { wasm: !!tools.wasm, model: !!tools.model, idb: idbOk, unknown: unknown.length }, ok, text);
}

async function loadStoredTools() {
  try {
    for (const t of TOOL_FILES) {
      const b = await idb("readonly", (s) => s.get(t.key));
      if (b instanceof Blob) tools[t.key] = b;
    }
    idbOk = true;
  } catch {
    idbOk = false;
  }
  recordTools();
}

async function cdnCheck() {
  const t0 = performance.now();
  try {
    const both = Promise.all([import(MP + "/vision_bundle.mjs"), import(H2C)]);
    const got = await withTimeout(both, 30000, null);
    if (!got) throw new Error("30초 안에 못 불러왔어요");
    const ok = typeof got[0].FaceLandmarker === "function" && typeof got[1].default === "function";
    const ms = Math.round(performance.now() - t0);
    record("cdn", { ok, ms }, ok, ok ? `불러왔어요 (${ms}ms)` : "불러왔지만 내용이 달라요");
  } catch (e) {
    record("cdn", { ok: false, error: String(e?.message ?? e).slice(0, 200) }, false, `실패: ${String(e?.message ?? e).slice(0, 120)}`);
  }
}

function parseLoose(text) {
  const s = String(text ?? "");
  try { return JSON.parse(s); } catch {}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch {} }
  return null;
}

function radarSvg(values) {
  const c = 160, r = 100, lr = 118;
  const pt = (i, f) => {
    const a = ((-90 + 45 * i) * Math.PI) / 180;
    return [c + Math.cos(a) * r * f, c + Math.sin(a) * r * f];
  };
  const poly = (f) => KEYWORDS.map((_, i) => pt(i, typeof f === "number" ? f : f[i]).map((n) => n.toFixed(1)).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${poly(f)}" fill="none" stroke="#cfd6dc"/>`).join("");
  const axes = KEYWORDS.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#cfd6dc"/>`; }).join("");
  const labels = KEYWORDS.map((k, i) => {
    const a = ((-90 + 45 * i) * Math.PI) / 180;
    const x = c + Math.cos(a) * lr, y = c + Math.sin(a) * lr;
    const anchor = x < c - 1 ? "end" : x > c + 1 ? "start" : "middle";
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-size="13" fill="#15181c">${k}</text>`;
  }).join("");
  const data = `<polygon points="${poly(values.map((v) => v / 100))}" fill="rgba(11,122,59,0.25)" stroke="#0b7a3b" stroke-width="2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320" role="img" aria-label="인상 키워드 차트">${rings}${axes}${data}${labels}</svg>`;
}

function letterJpeg(letter) {
  const cv = document.createElement("canvas");
  cv.width = 400;
  cv.height = 400;
  const g = cv.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 400, 400);
  g.fillStyle = "#000000";
  g.font = "bold 280px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(letter, 200, 210);
  return new Promise((res) => cv.toBlob(res, "image/jpeg", 0.9));
}

async function autoChecks() {
  record("modules", { ok: true }, true, "스크립트 파일을 불러왔어요");
  $("status").textContent = "기능 연결을 확인하고 있어요…";
  const side = Promise.all([cdnCheck(), loadStoredTools()]);

  const names = Object.keys(caps);
  const got = await Promise.all(names.map(useCap));
  names.forEach((n, i) => { caps[n] = got[i]; });
  const capFlags = Object.fromEntries(names.map((n) => [n, caps[n] !== null]));
  const missing = names.filter((n) => !capFlags[n]);
  record("caps", capFlags, missing.length === 0, missing.length ? `없음: ${missing.join(", ")}` : "모두 연결됐어요");

  if (caps.sample) {
    try {
      const limits = await caps.sample.limits();
      const n = limits?.images?.maxCount ?? 0;
      record("limits", limits ?? null, n >= 3, `한 번에 사진 ${n}장까지`);
    } catch (e) {
      record("limits", { code: errCode(e) }, false, `한도 확인 실패 (${errCode(e)})`);
    }
  } else {
    record("limits", null, false, "AI 기능이 연결되지 않았어요");
  }

  if (caps.db && caps.user) {
    try {
      const uid = await caps.user.id();
      if (!uid) throw { code: "no_user_id" };
      const ref = caps.db.collection("data/users/" + uid + "/lists/probe").doc("t");
      await ref.set({ at: Date.now() });
      const snap = await ref.get();
      await ref.delete();
      record("dbPrivate", { ok: snap.exists === true }, snap.exists === true, snap.exists ? "본인 전용 경로에 쓰고 읽고 지웠어요" : "쓴 문서를 다시 읽지 못했어요");
    } catch (e) {
      record("dbPrivate", { ok: false, code: errCode(e) }, false, `실패 (${errCode(e)})`);
    }
  } else {
    record("dbPrivate", { ok: false, code: "no_capability" }, false, "저장 기능이 연결되지 않았어요");
  }

  await side;
  $("ai").disabled = !caps.sample;
  $("status").textContent = "자동 점검이 끝났어요. 아래 0번부터 차례로 해 주세요.";
}

let landmarkerPromise = null;
async function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      if (!tools.wasm || !tools.model) throw new Error("측정 도구 파일이 아직 없어요. 0번을 먼저 해 주세요");
      const { FaceLandmarker } = await import(MP + "/vision_bundle.mjs");
      const wasmUrl = URL.createObjectURL(tools.wasm);
      try {
        return await FaceLandmarker.createFromOptions(
          { wasmLoaderPath: MP + "/wasm/vision_wasm_internal.js", wasmBinaryPath: wasmUrl },
          {
            baseOptions: { modelAssetBuffer: new Uint8Array(await tools.model.arrayBuffer()), delegate: "CPU" },
            runningMode: "IMAGE",
            numFaces: 1,
          },
        );
      } finally {
        URL.revokeObjectURL(wasmUrl);
      }
    })();
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

$("tools").addEventListener("change", async (ev) => {
  const files = [...(ev.target.files ?? [])];
  ev.target.value = "";
  if (!files.length) return;
  const st = $("row-tools").querySelector(".st");
  st.className = "st";
  st.textContent = "파일을 확인하는 중…";
  const unknown = [];
  for (const f of files) {
    try {
      const hex = await sha256Hex(f);
      const match = TOOL_FILES.find((t) => t.sha256 === hex);
      if (!match) {
        unknown.push(f.name);
        continue;
      }
      const blob = new Blob([f], { type: match.type });
      tools[match.key] = blob;
      try {
        await idb("readwrite", (s) => s.put(blob, match.key));
        idbOk = true;
      } catch {
        idbOk = false;
      }
    } catch {
      unknown.push(f.name);
    }
  }
  recordTools(unknown);
});

$("photo").addEventListener("change", async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = "";
  if (!file) return;
  const st = $("row-mediapipe").querySelector(".st");
  st.className = "st";
  st.textContent = "측정 도구를 불러오는 중…";
  try {
    const t0 = performance.now();
    const lm = await getLandmarker();
    const t1 = performance.now();
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    cv.getContext("2d").drawImage(bmp, 0, 0);
    bmp.close?.();
    const t2 = performance.now();
    const r = lm.detect(cv);
    const t3 = performance.now();
    const n = r.faceLandmarks?.[0]?.length ?? 0;
    const value = { ok: n > 0, loadMs: Math.round(t1 - t0), detectMs: Math.round(t3 - t2), landmarks: n, w: cv.width, h: cv.height };
    cv.width = 0;
    record("mediapipe", value, n > 0, n > 0 ? `얼굴 점 ${n}개 · 불러오기 ${value.loadMs}ms · 측정 ${value.detectMs}ms` : "사진에서 얼굴을 찾지 못했어요");
  } catch (e) {
    record("mediapipe", { ok: false, error: String(e?.message ?? e).slice(0, 300) }, false, `실패: ${String(e?.message ?? e).slice(0, 120)}`);
  }
});

$("ai").addEventListener("click", async () => {
  const btn = $("ai");
  btn.disabled = true;
  const st = $("row-aiImages").querySelector(".st");
  st.className = "st";
  st.textContent = "AI에 보내는 중… (보통 5~60초)";
  try {
    const maxCount = results.checks.limits?.images?.maxCount ?? 0;
    const sent = Math.min(3, maxCount);
    if (!sent) {
      record("aiImages", { ok: false, sent: 0, code: "images_unavailable" }, false, "사진을 보낼 수 없어요 (한도 0)");
      return;
    }
    const blobs = await Promise.all(["A", "B", "C"].slice(0, sent).map(letterJpeg));
    const prompt = `이미지 ${sent}장에 각각 큰 영문 대문자가 하나씩 있어요. 보낸 순서대로 글자만 골라 JSON으로만 답해요. 형식: {"letters":["?"]}`;
    const t0 = performance.now();
    const res = await caps.sample(prompt, { images: blobs, modelTier: "quick", cache: false });
    const ms = Math.round(performance.now() - t0);
    const parsed = parseLoose(res?.text);
    const letters = Array.isArray(parsed?.letters) ? parsed.letters.map(String) : [];
    const ok = letters.join("") === "ABC".slice(0, sent);
    record("aiImages", { ok, sent, letters, ms, tier: res?.modelTierApplied ?? null, truncated: !!res?.truncated }, ok,
      `${sent}장 보냄 · 읽은 글자 ${letters.join(",") || "없음"} · ${(ms / 1000).toFixed(1)}초`);
  } catch (e) {
    record("aiImages", { ok: false, code: errCode(e) }, false, `실패 (${errCode(e)})`);
  } finally {
    btn.disabled = !caps.sample;
  }
});

$("export").addEventListener("click", async () => {
  const btn = $("export");
  btn.disabled = true;
  const st = $("row-export").querySelector(".st");
  st.className = "st";
  st.textContent = "그림을 만드는 중…";
  let pngW = 0, pngH = 0;
  try {
    const { default: html2canvas } = await import(H2C);
    const canvas = await html2canvas($("card"), { scale: 2, backgroundColor: "#ffffff", logging: false });
    pngW = canvas.width;
    pngH = canvas.height;
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw { code: "png_failed" };
    const img = $("png");
    img.src = URL.createObjectURL(blob);
    img.hidden = false;
    if (!caps.downloads) {
      record("export", { ok: false, pngW, pngH, code: "no_downloads" }, false, `그림은 만들었지만 (${pngW}×${pngH}) 저장 기능이 없어요`);
      return;
    }
    const res = await caps.downloads.save({ filename: "프로브_테스트.png", data: blob });
    const ok = res?.status === "saved";
    record("export", { ok, pngW, pngH, status: res?.status ?? null }, ok, `${pngW}×${pngH} · 저장 결과: ${res?.status ?? "알 수 없음"}`);
  } catch (e) {
    record("export", { ok: false, pngW, pngH, code: errCode(e) }, false, `실패 (${errCode(e)})`);
  } finally {
    btn.disabled = false;
  }
});

$("copy").addEventListener("click", () => {
  const fail = (e) => record("clipboard", { ok: false, error: errCode(e) }, false, `막혔어요 (${errCode(e)})`);
  try {
    navigator.clipboard.writeText("프로브").then(() => record("clipboard", { ok: true }, true, "복사됐어요"), fail);
  } catch (e) {
    fail(e);
  }
});

$("radar").innerHTML = radarSvg([45, 55, 80, 50, 25, 75, 60, 35]);
$("ai").disabled = true;
$("run").textContent = `점검 기록 ID: ${runId}`;
autoChecks();
