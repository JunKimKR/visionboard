// 외부 라이브러리 주소와 측정 도구 파일 2개(MediaPipe wasm, 얼굴 모델).
// 아티팩트 화면은 바깥 파일을 fetch할 수 없어서(connect-src 제한) 이 두 파일은 사용자가 공식 주소에서 한 번 받아 고른다.
// 고른 파일은 SHA-256으로 확인한 뒤 이 기기의 IndexedDB에 둔다. IndexedDB를 못 쓰면 이번 방문 동안만 메모리에 둔다.
export const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3";
export const H2C_URL = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.esm.js";

export const TOOL_FILES = [
  {
    key: "wasm", label: "측정 프로그램", sizeText: "약 15MB", size: 14665716, type: "application/wasm",
    sha256: "225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf",
    url: `${MP_BASE}/wasm/vision_wasm_internal.wasm`,
  },
  {
    key: "model", label: "얼굴 모델", sizeText: "약 4MB", size: 3758596, type: "application/octet-stream",
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  },
];

const memory = {};

function timeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("idb_timeout")), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function idbOpen() {
  return new Promise((resolve, reject) => {
    const rq = indexedDB.open("face-report", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("tools");
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
    rq.onblocked = () => reject(new Error("idb_blocked"));
  });
}

async function idb(mode, fn) {
  const db = await timeout(idbOpen(), 5000);
  try {
    return await timeout(new Promise((resolve, reject) => {
      const tx = db.transaction("tools", mode);
      const rq = fn(tx.objectStore("tools"));
      tx.oncomplete = () => resolve(rq.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }), 5000);
  } finally {
    db.close();
  }
}

async function sha256Hex(blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// 크기가 맞는 파일만 해시를 계산한다(잘못 고른 큰 파일을 읽느라 멈추지 않게).
export async function addToolFiles(files) {
  const added = [];
  const unknown = [];
  for (const f of files) {
    const candidate = TOOL_FILES.find((t) => t.size === f.size);
    const hash = candidate ? await sha256Hex(f) : null;
    const match = TOOL_FILES.find((t) => t.sha256 === hash);
    if (!match) {
      unknown.push(f.name || "이름 없는 파일");
      continue;
    }
    memory[match.key] = new Blob([f], { type: match.type });
    if (!added.includes(match.key)) added.push(match.key);
  }
  let persisted = false;
  if (added.length) {
    try {
      for (const key of added) await idb("readwrite", (s) => s.put(memory[key], key));
      persisted = true;
    } catch {
      persisted = false;
    }
  }
  return { added, unknown, persisted };
}

export async function getToolFiles() {
  const out = { wasm: memory.wasm ?? null, model: memory.model ?? null };
  if (out.wasm && out.model) return out;
  try {
    for (const t of TOOL_FILES) {
      if (out[t.key]) continue;
      const b = await idb("readonly", (s) => s.get(t.key));
      if (b instanceof Blob) out[t.key] = memory[t.key] = b;
    }
  } catch {
    // IndexedDB를 못 쓰면 메모리에 있는 것만 쓴다.
  }
  return out;
}

export async function toolsReady() {
  const f = await getToolFiles();
  return !!(f.wasm && f.model);
}
