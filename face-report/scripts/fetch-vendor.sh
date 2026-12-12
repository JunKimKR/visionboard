#!/usr/bin/env bash
# Downloads the pinned third-party files into face-report/vendor/ (git-ignored).
set -euo pipefail
cd "$(dirname "$0")/.."

MODEL_URL="https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
PORTRAIT_URL="https://storage.googleapis.com/mediapipe-assets/portrait.jpg"

check() {
  sha256sum -c --quiet --status - <<'SUMS'
fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5  vendor/mediapipe/vision_bundle.esm.js
2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309  vendor/mediapipe/wasm/vision_wasm_internal.js
225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf  vendor/mediapipe/wasm/vision_wasm_internal.wasm
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  vendor/mediapipe/face_landmarker.bin
c3b0b8b257996d79b5e362d2aee2411ff74fd23e984e9900f5ba005ea4753d64  vendor/html2canvas.esm.js
a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e  vendor/test/portrait.jpg
SUMS
}

if check 2>/dev/null; then
  echo "vendor OK (cached)"
  exit 0
fi

mkdir -p vendor/mediapipe/wasm vendor/test
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

(
  cd "$TMP"
  npm pack --silent @mediapipe/tasks-vision@1.2.3 html2canvas@1.4.1 >/dev/null
  for f in mediapipe-tasks-vision-1.2.3.tgz html2canvas-1.4.1.tgz; do
    mkdir "${f%.tgz}"
    tar xzf "$f" -C "${f%.tgz}"
  done
)

MP="$TMP/mediapipe-tasks-vision-1.2.3/package"
cp "$MP/vision_bundle.mjs" vendor/mediapipe/vision_bundle.esm.js
cp "$MP/wasm/vision_wasm_internal.js" "$MP/wasm/vision_wasm_internal.wasm" vendor/mediapipe/wasm/
cp "$TMP/html2canvas-1.4.1/package/dist/html2canvas.esm.js" vendor/html2canvas.esm.js
curl -fsSL -o vendor/mediapipe/face_landmarker.bin "$MODEL_URL"
curl -fsSL -o vendor/test/portrait.jpg "$PORTRAIT_URL"

if ! check; then
  echo "vendor checksum mismatch" >&2
  exit 1
fi
echo "vendor OK"
