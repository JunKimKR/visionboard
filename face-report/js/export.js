// 리포트를 PNG로 그리고 downloads로 저장한다. html2canvas는 jsdelivr(버전 고정)에서 필요할 때 불러온다.
import { H2C_URL } from "./tools.js";

const codeError = (code) => Object.assign(new Error(code), { code });

// 화면의 리포트를 복제해 버튼을 빼고, 화면 밖 고정 폭 상자에서 밝은 테마로 그린다. 화면의 리포트는 건드리지 않는다.
export async function renderReportPng(el, { width = 420, maxScale = 2, maxHeightPx = 16000 } = {}) {
  const box = document.createElement("div");
  box.className = "export-light";
  box.style.cssText = `position:fixed;top:0;left:-${width + 200}px;width:${width}px;margin:0;`;
  const clone = el.cloneNode(true);
  clone.querySelectorAll('[data-export="hide"]').forEach((n) => n.remove());
  box.append(clone);
  document.body.append(box);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    const { default: html2canvas } = await import(H2C_URL);
    const height = Math.max(1, box.getBoundingClientRect().height);
    const scale = Math.min(maxScale, maxHeightPx / height);
    const canvas = await html2canvas(box, { backgroundColor: "#ffffff", logging: false, scale });
    return await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(codeError("export_failed"))), "image/png");
    });
  } finally {
    box.remove();
  }
}

// 문서상 오류 코드 중 호출 쪽 문제는 error, 결정을 받은 것은 declined/rate_limited, 그 밖(모르는 코드 포함)은 unavailable.
const CALLER_ERRORS = new Set(["bad_request", "too_large", "transform_error", "request_unknown", "not_signed"]);

export async function saveReportPng(downloads, blob, filename) {
  if (!downloads) return "unavailable";
  try {
    await downloads.save({ filename, data: blob });
    return "saved";
  } catch (e) {
    const code = typeof e?.code === "string" ? e.code : null;
    if (!code) return "error";
    if (code === "declined" || code === "rate_limited") return code;
    if (CALLER_ERRORS.has(code)) return "error";
    return "unavailable";
  }
}
