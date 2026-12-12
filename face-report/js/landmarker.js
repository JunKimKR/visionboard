// MediaPipe 얼굴 랜드마커. 라이브러리 JS는 jsdelivr(버전 고정)에서, wasm과 모델은 사용자가 고른 도구 파일에서 가져온다.
import { MP_BASE, getToolFiles } from "./tools.js";

const codeError = (code) => Object.assign(new Error(code), { code });

// detectFront가 돌려주는 사유는 리포트의 "측정 없음(사진 판단만) · 사유"에 그대로 들어간다.
const REASONS = {
  tools_missing: "측정 도구 파일이 아직 없어요",
  timeout: "측정 도구를 불러오는 데 시간이 너무 걸렸어요",
};
const REASON_OTHER = "이 기기에서는 얼굴 측정을 할 수 없어요";

let pending = null;

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(codeError("timeout")), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

async function create() {
  const { wasm, model } = await getToolFiles();
  if (!wasm || !model) throw codeError("tools_missing");
  const { FaceLandmarker } = await import(`${MP_BASE}/vision_bundle.mjs`);
  const wasmBinaryPath = URL.createObjectURL(wasm);
  try {
    return await FaceLandmarker.createFromOptions(
      { wasmLoaderPath: `${MP_BASE}/wasm/vision_wasm_internal.js`, wasmBinaryPath },
      {
        baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate: "CPU" },
        runningMode: "IMAGE",
        numFaces: 1,
      },
    );
  } finally {
    URL.revokeObjectURL(wasmBinaryPath);
  }
}

// 한 번 만든 것을 다시 쓴다. 실패하면 비워서 다음 호출(예: 도구 파일을 고른 뒤)에 다시 만든다.
export function loadLandmarker({ timeoutMs = 30000 } = {}) {
  if (!pending) {
    pending = withTimeout(create(), timeoutMs);
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

export async function detectFront(canvas) {
  let landmarker;
  try {
    landmarker = await loadLandmarker();
  } catch (e) {
    return { error: Object.hasOwn(REASONS, e?.code ?? "") ? REASONS[e.code] : REASON_OTHER };
  }
  try {
    const points = landmarker.detect(canvas)?.faceLandmarks?.[0];
    return {
      landmarks: points?.length ? points.map(({ x, y, z }) => ({ x, y, z })) : null,
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return { error: REASON_OTHER };
  }
}
