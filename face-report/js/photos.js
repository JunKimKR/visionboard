// 고른 사진을 바로 선 방향으로 열고, 1.2MP 이하로 줄여 canvas와 JPEG로 만든다. 사진은 메모리에만 있다.
import { LIMITS } from "./constants.js";

const codeError = (code) => Object.assign(new Error(code), { code });

// createImageBitmap(EXIF 방향 적용)을 먼저 쓰고, 안 되면 blob URL의 <img>로 연다.
async function decode(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
  } catch {
    // 아래에서 <img>로 다시 시도한다.
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw codeError("decode_failed");
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
}

export async function loadPhoto(file, { maxPixels = LIMITS.maxPixels, quality = 0.9 } = {}) {
  const src = await decode(file);
  try {
    if (!src.width || !src.height) throw codeError("decode_failed");
    const scale = Math.min(1, Math.sqrt(maxPixels / (src.width * src.height)));
    const width = Math.max(1, Math.floor(src.width * scale));
    const height = Math.max(1, Math.floor(src.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(src.source, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(codeError("decode_failed"))), "image/jpeg", quality);
    });
    return { canvas, blob, width, height };
  } finally {
    src.release();
  }
}
