# 남자 얼굴 리포트(가족용) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사진 3장과 기본 정보를 넣으면 6개 섹션짜리 남성 이미지 리포트를 만든다. 리포트는 가족별로 보관하고 PNG로 저장할 수 있다. 이 도구를 claude.ai 아티팩트 페이지로 만든다.

**Architecture:** 빌드 단계 없는 바닐라 ES 모듈 페이지(`face-report/`)로 만든다.
- 순수 로직은 Node 내장 테스트로 검증한다: 측정 계산, AI 답 검증, 지시문, 리포트 모델, 화면 HTML, 저장소.
- 브라우저 부분은 로컬 Chromium과 가짜 `window.claude`로 검증한다: 사진 열기, MediaPipe, PNG 내보내기, 화면 흐름.
- 배포는 `publish_files`로 페이지와 고정 버전 라이브러리 파일을 함께 올린다. 실제 AI·저장·다운로드 동작은 사용자가 claude.ai에서 확인한다.

**Tech Stack:**
- HTML/CSS/JS(ES2022 모듈)
- `@mediapipe/tasks-vision` 1.2.3, 모델 `face_landmarker.task`(float16/1)
- `html2canvas` 1.4.1
- 아티팩트 기능: `sample`, `db`, `user`, `downloads`, `ui`
- 테스트: Node 22 `node --test`, Playwright(사전 설치된 Chromium; `.cjs`에서 `require('playwright')`)

**Spec:** `docs/superpowers/specs/2026-12-12-mens-face-report-design.md`

## Global Constraints

- **파일 위치:** 새 파일은 모두 `face-report/` 아래에 둔다(docs 제외). 비전보드 파일은 수정하지 않는다: `index.html`, `app.js`, `style.css`, `sw.js`, `manifest.webmanifest`, `icons/`, 루트 `vendor/`, 루트 `README.md`. (§6.9)
- **vendor 폴더:** `face-report/vendor/`는 커밋하지 않는다(`face-report/.gitignore`에 `vendor/`). 내려받기는 `scripts/fetch-vendor.sh`로만 한다. (§6.9)
- **라이브러리 버전 고정:**
  - `@mediapipe/tasks-vision@1.2.3`
  - 모델 `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
  - `html2canvas@1.4.1`
  - CDN을 쓰지 않고 아티팩트에 같이 올린 파일로만 로드한다. vendor 경로는 모듈의 `import.meta.url` 기준으로 만든다. (§6.4, §6.8)
- **키워드:** 8개를 이 순서로 쓴다: `부드러운, 시크한, 지적인, 남성적인, 소년미, 댄디한, 청량한, 섹시한`. 키워드마다 0~100 정수이고, 키워드끼리는 서로 독립이다. (§6.5)
- **얼굴형:** 정확히 하나를 고른다: `계란형, 둥근형, 긴형, 각진형, 역삼각형, 육각형, 땅콩형`. (§6.5)
- **타입 이름:** 코드가 상위 2개 키워드로 만든다(예: `지적·댄디형`). (§6.5)
- **AI에 보내는 정보:** 이름은 보내지 않는다. 보내는 것은 나이·안경·모질·숱·머리숱 고민·원하는 이미지·메모뿐이다. (§6.6)
- **금지 표현:** AI 출력과 화면 문구 모두에 `점수, 등급, 순위, 단점, 시술, 성형, 보톡스, 필러`를 쓰지 않는다. 레이더 차트에는 숫자를 표시하지 않는다. (§4, §6.6, §8.7. 보톡스·필러는 "시술"의 예로 추가함)
- **고정 문구(`COPY`):**
  - `측정 없음(사진 판단만)`
  - `기준값은 미용에서 흔히 쓰는 기준이며 정답이 아니에요.`
  - `얼굴 비교가 아니라 이미지 타입 기준이에요.`
  - `AI 분석 결과이며 전문가 상담을 대신하지 않아요.`
  - `지금 인상을 한 단계 더 살리는 스타일`
  - `지금 장점 강화`
- **AI 호출:**
  - 등급: A 분석은 `complex`(사진 3장), B 가이드는 `complex`(사진 없음), C 연예인은 `default`(사진 없음).
  - 모든 호출에 `cache: false`를 준다.
  - 자동 재시도는 하지 않는다. 사람이 누르는 단계별 "다시 시도"만 있다. (§6.1, §6.6)
- **사진:** db에도 파일로도 저장하지 않는다. 분석이 끝나면 메모리에서 버린다. (§6.7, §8.6)
- **db 경로:** 가족은 `data/users/<uid>/lists/people/<personId>`, 리포트는 `data/users/<uid>/lists/reports/<reportId>`. (§6.7 수정: 설계의 `data/users/<id>/people/<personId>`는 세그먼트가 5개라 문서가 아니라 컬렉션 경로가 됨. 그래서 `lists/`를 넣음)
- **PNG 파일명:** `리포트_<이름>_<YYYY-MM-DD>.png`. 날짜는 현지 날짜를 쓴다. (§6.8)
- **이스케이프:** AI·db·사용자 값을 HTML/SVG에 넣을 때는 모두 `esc()`를 거치거나 textContent로 넣는다. (아티팩트 런타임 규칙)
- **문체와 화면:** 해요체로 쓴다. 폰 우선으로, 터치 영역은 44px 이상, 입력 글자는 16px. 경고창(alert/confirm)은 쓰지 않고 페이지 안 대화창을 쓴다. (§6.1, §6.6)

## Review Focus

1. **폰 사진 파일:** EXIF 회전 JPEG, HEIC처럼 열 수 없는 파일, 12MP 이상 큰 사진이 들어올 수 있다.
   - 기대 동작: 바로 선 이미지로 열고 1.2MP 이하로 줄인다. 열 수 없으면 한국어 오류를 보여 준다. 멈추지 않는다.
   - 테스트: Task 9 `exif-rotated portrait is upright`, `undecodable file rejects decode_failed`, `large photo is downscaled`.
2. **정면 칸에 쓸 수 없는 사진:** 얼굴이 없거나, 옆모습이거나, 크게 기울어진 사진.
   - 기대 동작: `측정 없음(사진 판단만)`을 표시하거나 경고를 띄운다. NaN, 무한대, 터무니없는 비율이 화면에 나오지 않는다.
   - 테스트: Task 2 `rejects profile-like yaw`, `rejects implausible values` / Task 9 `gray image has no landmarks` / Task 10 `no-face front shows 측정 없음`.
3. **AI JSON 흔들림:** 코드펜스, 숫자 문자열, 소수, 0~100 밖의 값, 키워드 누락, 목록에 없는 얼굴형, 매력 포인트 2개나 4개, 금지 표현.
   - 기대 동작: 정규화하거나, 그 단계만 "다시 시도"로 넘긴다. 화면에 `undefined`가 나오지 않는다.
   - 테스트: Task 3 테스트 전체.
4. **현지 날짜:** 한국 시간 00:00~08:59에 만든 리포트도 날짜와 파일명이 그날로 찍혀야 한다(UTC 전날이면 안 됨).
   - 테스트: Task 4 `localDateString uses local time`.
5. **중단·연타·부분 실패:** 분석 중 "중단", "분석 시작" 연타, A 성공 후 B 실패.
   - 기대 동작: 리포트가 중복되지 않는다. A 결과는 `partial`로 저장되고 B만 다시 실행된다. 경과 시간 타이머가 멈춘다.
   - 테스트: Task 6 `does not retry`, `forwards abort signal` / Task 10 `guide failure then retry keeps one report`, `double start runs once`, `abort shows retry`.

## 확인해 둔 사실 (계획 작성 중 실측, 2026-12-12)

- **MediaPipe 1.2.3을 로컬 헤드리스 Chromium에서 실행해 봤다.**
  - 조건: 상대 경로 파일, CPU delegate, `IMAGE` 모드.
  - 결과: 478점 측정. 로드 0.28초, 측정 0.21초.
  - 경로: `FilesetResolver.forVisionTasks(base)`는 `${base}/vision_wasm_internal.js`와 `.wasm`을 쓴다. 로더는 `<script crossorigin>`로, 모델은 `fetch`로 받는다.
- **실제 얼굴 사진으로 점 번호를 확인했다(MediaPipe 테스트 사진).**
  - 가운데 선은 위에서 아래로 `10 → 9 → 168 → 1(코끝) → 2(코밑) → 0 → 152(턱끝)` 순서다.
  - 콧볼은 `129/358`이 가장 바깥쪽이다.
  - 턱 각은 `172/397`이다.
- **설치 상태:** 이 컨테이너에는 한글 글꼴(WenQuanYi)이 있다. Playwright는 `/opt/node-tools/node_modules/playwright`에 있다.
- **이 테스트 사진은 실존 공인의 사진이다.**
  - 로컬 자동 테스트에서만 쓴다. 커밋하지 않고, 배포하지 않고, 실제 AI에 보내지 않는다.
  - 실제 AI 확인은 사용자 본인 사진으로만 한다.

---

### Task 1: 뼈대, 라이브러리 내려받기, 확인용 페이지(프로브) 배포

**Files:**
- Create: `face-report/package.json`, `face-report/.gitignore`, `face-report/scripts/fetch-vendor.sh`, `face-report/scripts/serve.mjs`, `face-report/probe/index.html`, `face-report/probe/probe.js`

**Interfaces:**
- Produces:
  - `npm test`, `npm run vendor`
  - `node scripts/serve.mjs --port 8765 --entry <file>`: `/`와 `/index.html`은 `<file>`을 주고, 나머지는 `face-report/` 기준 정적 파일을 준다.
  - vendor 배치:

    | 경로 | 원본 | sha256 |
    |---|---|---|
    | `vendor/mediapipe/vision_bundle.esm.js` | 패키지 `vision_bundle.mjs` | `fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5` |
    | `vendor/mediapipe/wasm/vision_wasm_internal.js` | 패키지 `wasm/` | `2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309` |
    | `vendor/mediapipe/wasm/vision_wasm_internal.wasm` | 패키지 `wasm/` | `225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf` |
    | `vendor/mediapipe/face_landmarker.bin` | 위 모델 URL(`.task`) | `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` |
    | `vendor/html2canvas.esm.js` | 패키지 `dist/html2canvas.esm.js` | `c3b0b8b257996d79b5e362d2aee2411ff74fd23e984e9900f5ba005ea4753d64` |
    | `vendor/test/portrait.jpg` | `https://storage.googleapis.com/mediapipe-assets/portrait.jpg` (로컬 테스트 전용) | `a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e` |

  - 아티팩트 slug: 배포 후 이 계획의 "작업 기록"에 적는다.

- [ ] **Step 1: `package.json`과 `.gitignore` 작성**

```json
{
  "name": "face-report",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "TZ=Asia/Seoul node --test tests/*.test.js",
    "vendor": "bash scripts/fetch-vendor.sh",
    "e2e": "node tests/e2e/adapters.e2e.cjs && node tests/e2e/app.e2e.cjs"
  }
}
```

`.gitignore`의 내용은 `vendor/` 한 줄이다.

- [ ] **Step 2: `scripts/fetch-vendor.sh` 작성**
  - `set -euo pipefail`로 시작하고 `face-report/`로 이동한다.
  - 위 표의 6개 sha256이 모두 맞으면 `vendor OK (cached)`를 출력하고 끝낸다.
  - 아니면 임시 폴더에서 `npm pack @mediapipe/tasks-vision@1.2.3 html2canvas@1.4.1`을 받는다. tarball 이름은 `mediapipe-tasks-vision-1.2.3.tgz`, `html2canvas-1.4.1.tgz`이다. 압축을 풀어 표의 경로로 복사한다.
  - 모델과 사진은 `curl -fsSL`로 받는다.
  - 마지막에 `sha256sum -c`로 검증하고 `vendor OK`를 출력한다.

- [ ] **Step 3: 실행 확인**

Run: `cd face-report && npm run vendor && git status --short`
Expected: `vendor OK`. git 상태에는 `package.json`, `.gitignore`, `scripts/`만 나오고 `vendor/`는 나오지 않는다.

- [ ] **Step 4: `scripts/serve.mjs` 작성**
  - Node `http` 모듈만 쓴다. 기본 포트는 8765, 기본 entry는 `index.html`.
  - MIME: `.html` text/html; charset=utf-8, `.js` text/javascript, `.css` text/css, `.wasm` application/wasm, `.bin` application/octet-stream, `.json` application/json, `.png` image/png, `.jpg` image/jpeg, `.svg` image/svg+xml.
  - `face-report/` 밖을 가리키는 경로는 403을 준다. 파일이 없으면 404, 폴더 목록은 보여 주지 않는다.
  - 다른 스크립트가 쓸 수 있게 `export function startServer({port, entry}) -> Promise<http.Server>`를 내보낸다.

- [ ] **Step 5: 프로브 페이지 작성 (`probe/index.html` + `probe/probe.js`)**
  - 배포할 때는 `probe/index.html`을 `index.html`로, `probe/probe.js`는 같은 경로로 올린다.
  - `index.html`은 `<script type="module" src="probe/probe.js">`를 쓴다. probe.js는 vendor를 `new URL("../vendor/...", import.meta.url)`로 부른다.
  - 인라인 일반 스크립트를 하나 둔다. 5초 안에 `window.__probeLoaded`가 없으면 "모듈 로드 실패"를 표시한다.
  - 화면에는 점검 줄과 그 결과(✅/❌ + 내용)를 보여 준다.
  - 결과는 점검이 끝날 때마다 `db.doc("probe/" + runId).set(results)`로 쓴다. 한 번에 하나씩 쓴다. 공용 경로이고 사용자 사진은 넣지 않는다.
  - `runId`는 `${Date.now()}-${/Mobi/.test(navigator.userAgent) ? "m" : "d"}`이다.
  - 결과 문서: `{startedAt, ua, viewport:{w,h}, checks:{modules, caps, limits, dbPrivate, mediapipe, aiImages, export, clipboard}}`

  점검 항목:

  | 이름 | 언제 | 하는 일 | 기록 |
  |---|---|---|---|
  | `modules` | 자동 | probe.js가 실행됐는지 | `{ok}` |
  | `caps` | 자동 | `sample, db, user, downloads, ui`를 각각 `claude.use(name)`, null이면 false | `{sample,db,user,downloads,ui}` |
  | `limits` | 자동 | `await sample.limits()` | 객체 그대로 |
  | `dbPrivate` | 자동 | `uid=await user.id()` → `db.collection("data/users/"+uid+"/lists/probe").doc("t")`에 set, get(`exists`), delete | `{ok, code?}` |
  | `mediapipe` | "정면 사진으로 측정 테스트"(파일 선택) | `createImageBitmap(file,{imageOrientation:"from-image"})` → canvas → FaceLandmarker(`delegate:"CPU"`, `runningMode:"IMAGE"`, `numFaces:1`) | `{ok, loadMs, detectMs, landmarks, w, h, error?}`(사진은 기록 안 함) |
  | `aiImages` | "AI 사진 전송 테스트" | 400×400 흰 canvas에 큰 글자 `A`,`B`,`C`를 그려 JPEG 3장 → `sample(지시문, {images: 앞에서 min(3,maxCount)장, modelTier:"quick", cache:false})`. 지시문은 "글자를 순서대로 `{"letters":[...]}` JSON으로만 답해요" | `{ok:letters.join("")==="ABC".slice(0,sent), sent, letters, ms, tier, code?}` |
  | `export` | "이미지 저장 테스트" | 한글 문단 + 8개 한글 라벨 인라인 SVG 레이더(고정 문자열) 카드를 html2canvas(scale 2)로 PNG 만들기 → 화면에 `<img src=blob:>`로 표시 → `downloads.save({filename:"프로브_테스트.png", data})` | `{ok, status|code, pngW, pngH}` |
  | `clipboard` | "복사 테스트" | `navigator.clipboard.writeText("프로브")` | `{ok, error?}` |

- [ ] **Step 6: 로컬 실행 확인**

Run: `node scripts/serve.mjs --entry probe/index.html &`
그 다음 Playwright로 `http://127.0.0.1:8765/`를 연다. `window.claude`는 없는 상태다.
Expected: `modules` ✅, `caps`는 모두 false, 페이지 오류 없음.
"정면 사진으로 측정 테스트"에 `vendor/test/portrait.jpg`를 넣으면 `mediapipe` ✅, `landmarks: 478`.

- [ ] **Step 7: 아티팩트 가이드 다시 읽기**
  - `guide(topic:"pages")`와 `guide(topic:"design")`를 읽는다.
  - `<head>` 요구사항(`<meta name="claude:search">` 등)을 probe/index.html에 반영한다.

- [ ] **Step 8: 새 아티팩트로 배포**
  - `publish_files`: title `남자 얼굴 리포트`, icon `face`.
  - 파일: `index.html`(←`probe/index.html`), `probe/probe.js`, vendor 5개(`vendor/test/` 제외).
  - slug와 version을 기록한다.

- [ ] **Step 9: 기능 선언**
  - `declare_capabilities`에 `{"sample":{"images":true},"db":{},"user":{},"downloads":true,"ui":{"claims":"all"}}`를 준다.
  - `read_declaration`으로 같은지 확인한다.

- [ ] **Step 10: 커밋과 푸시**

```bash
git add face-report/package.json face-report/.gitignore face-report/scripts face-report/probe
git commit -m "얼굴 리포트: 뼈대, 라이브러리 내려받기 스크립트, 확인용 페이지"
git push -u origin ccr-a4fd8d33-ovq1b5
```

- [ ] **Step 11: 사용자에게 확인 요청 (기다리는 동안 Task 2~8 진행)**
  - 사용자에게 보낼 것: 링크와 할 일. 폰에서 열고, AI 사용을 허용하고, 버튼 4개를 누른다. 측정 테스트에는 본인 정면 사진을 쓴다.
  - Task 9 시작 전에 `db_list`(collection `probe`)로 결과를 읽는다. 사용자가 본 PNG 모양도 묻는다. 그다음 아래 표대로 정한다:

  | 결과 | 조치 |
  |---|---|
  | `limits.images.maxCount` ≥ 3 | A를 한 번에 보낸다(나눠 보내기 경로는 남겨 두지만 쓰이지 않음) |
  | `maxCount` 1~2 | Task 6의 나눠 보내기가 자동으로 쓰인다(변경 없음) |
  | `aiImages` 글자 순서가 틀림 | Task 9 `loadPhoto` 결과의 왼쪽 위에 "1 정면" 같은 라벨을 그려 넣는다 |
  | `mediapipe` ❌ | 오류를 기록하고 Task 9에서 원인(CSP·MIME·crossorigin)을 1회 조사한다. 고치지 못하면 측정 없이 출시한다(§6.4) |
  | PNG가 깨짐(한글이나 차트) | Task 9 Step 7(canvas 레이더)을 실행한다 |
  | `downloads` ❌ 또는 `host_unavailable` | 이미 설계된 대로 스크린샷 안내를 쓴다(변경 없음) |
  | `clipboard` ❌ | 이미 설계된 대로 복사 대체(textarea)를 쓴다(변경 없음) |
  | `dbPrivate` ❌ | 멈추고 사용자와 상의한다(목표 3: 보관) |

---

### Task 2: 상수와 얼굴 측정 계산

**Files:**
- Create: `face-report/js/constants.js`, `face-report/js/measure.js`, `face-report/tests/helpers/face.js`, `face-report/tests/measure.test.js`

**Interfaces:**
- Produces:
  - `constants.js`: `KEYWORDS`, `TYPE_STEMS`, `KEYWORD_CRITERIA`, `FACE_SHAPES`, `FACE_SHAPE_HINTS`, `HAIR_TEXTURES`, `HAIR_DENSITIES`, `HAIR_CONCERNS`, `BANNED_TERMS`, `PHOTO_SLOTS`, `PHOTO_GUIDE_TEXT`, `LIMITS`, `QUALITY`, `STEPS`, `COPY`. 값은 Step 3에 있다.
  - `computeMeasurements(landmarks: {x,y,z?}[] | null, width: number, height: number) -> {ok: true, m: Measurements, warnings: string[]} | {ok: false, reason: string, warnings: string[]}`
  - `Measurements = {faceHW, midLower, jawCheek, eyeGap, eyeOpen, eyeTiltDeg, noseGap, mouthNose, asymmetry, rollDeg, yaw}`. 비율은 소수 3자리, 각도는 1자리로 반올림하고 `-0`은 `0`으로 바꾼다.
  - `displayRatios(m: Measurements | null) -> Array<{key, label, value: string, reference: string | null}> | null`
  - 테스트 도우미 `makeFace(overrides = {}, {width = 1000, height = 1000, rotateDeg = 0} = {}) -> {x,y,z}[478]`. 아래 픽셀 표를 쓰고, 표에 없는 점은 `[500,500]`이다. 회전은 (500,500) 기준 `x'=cx+(x-cx)cosθ-(y-cy)sinθ, y'=cy+(x-cx)sinθ+(y-cy)cosθ`이고, 정규화는 x/width, y/height이다.
    - `10:[500,200] 152:[500,800] 234:[300,450] 454:[700,450] 172:[340,700] 397:[660,700]`
    - `105:[420,380] 334:[580,380] 52:[420,390] 282:[580,390] 2:[500,590] 1:[500,540] 168:[500,420]`
    - `33:[380,420] 133:[460,420] 362:[540,420] 263:[620,420] 159:[420,405] 145:[420,435] 386:[580,405] 374:[580,435]`
    - `129:[455,570] 358:[545,570] 61:[440,660] 291:[560,660]`

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/measure.test.js`)**

```js
const BASE = { faceHW: 1.5, midLower: 0.976, jawCheek: 0.8, eyeGap: 1, eyeOpen: 0.375, eyeTiltDeg: 0,
  noseGap: 1.125, mouthNose: 1.333, asymmetry: 0, rollDeg: 0, yaw: 0 };
const run = (o, opt) => computeMeasurements(makeFace(o, opt), opt?.width ?? 1000, opt?.height ?? 1000);

test("measures a frontal synthetic face", () => {
  const r = run();
  assert.equal(r.ok, true); assert.deepEqual(r.m, BASE); assert.deepEqual(r.warnings, []);
});
test("scales x and y by width and height separately", () => {
  assert.deepEqual(run({}, { width: 2000, height: 1000 }).m, BASE);
});
test("removes head roll before measuring", () => {
  const r = run({}, { rotateDeg: 10 });
  assert.equal(r.m.rollDeg, 10);
  for (const k of ["faceHW", "midLower", "jawCheek", "eyeGap", "noseGap", "mouthNose"])
    assert.ok(Math.abs(r.m[k] - BASE[k]) <= 0.002, k);
  assert.deepEqual(r.warnings, ["사진이 기울어져 있어요"]);
});
test("eye tilt is positive when outer corners are higher", () => {
  assert.equal(run({ 33: [380, 410], 263: [620, 410] }).m.eyeTiltDeg, 7.1);
});
test("warns on mild yaw", () => {
  const r = run({ 1: [540, 540] });
  assert.equal(r.ok, true); assert.equal(r.m.yaw, 0.1);
  assert.deepEqual(r.warnings, ["얼굴이 정면을 보고 있지 않아요"]);
});
test("rejects profile-like yaw", () => {
  const r = run({ 1: [620, 540] });
  assert.deepEqual([r.ok, r.reason], [false, "정면 사진이 아니라서 측정하지 않았어요"]);
});
test("rejects missing landmarks", () => {
  for (const lm of [null, [], makeFace().slice(0, 100)])
    assert.equal(computeMeasurements(lm, 1000, 1000).reason, "얼굴을 찾지 못했어요");
});
test("rejects implausible values", () => {
  for (const o of [{ 152: [500, 1400] }, { 234: [NaN, 450] }])
    assert.equal(run(o).reason, "측정값이 정상 범위를 벗어나 측정하지 않았어요");
});
test("asymmetry grows when one side is wider", () => {
  assert.ok(run({ 454: [740, 450] }).m.asymmetry > 0);
});
test("displayRatios formats the four shown ratios", () => {
  assert.deepEqual(displayRatios(BASE), [
    { key: "midLower", label: "중안부 : 하안부", value: "1 : 1.02", reference: "1 : 1" },
    { key: "eyeGap", label: "눈 가로 : 눈 사이", value: "1 : 1.00", reference: "1 : 1" },
    { key: "jawCheek", label: "턱 너비 / 광대 너비", value: "0.80", reference: null },
    { key: "faceHW", label: "얼굴 세로 / 가로", value: "1.50", reference: null },
  ]);
  assert.equal(displayRatios(null), null);
});
```

- [ ] **Step 2: 실패 확인**

Run: `cd face-report && npm test`
Expected: FAIL(`Cannot find module '../js/measure.js'`)

- [ ] **Step 3: `js/constants.js` 작성 (값 고정)**

```js
export const KEYWORDS = ["부드러운", "시크한", "지적인", "남성적인", "소년미", "댄디한", "청량한", "섹시한"];
export const TYPE_STEMS = { 부드러운: "부드러운", 시크한: "시크", 지적인: "지적", 남성적인: "남성적",
  소년미: "소년미", 댄디한: "댄디", 청량한: "청량", 섹시한: "섹시" };
export const KEYWORD_CRITERIA = {
  부드러운: "둥근 눈매와 완만한 눈썹, 둥글거나 갸름한 턱선, 끝이 살짝 올라간 입매",
  시크한: "가로로 길고 눈꼬리가 일자이거나 올라간 눈매, 직선 눈썹, 다문 입매, 날렵한 턱선",
  지적인: "또렷한 눈썹과 차분한 눈매, 곧은 콧대, 이마·광대·턱의 균형",
  남성적인: "굵고 진한 눈썹, 각이 있는 턱, 뚜렷한 광대와 콧대, 넓은 얼굴 폭",
  소년미: "동그랗고 큰 눈, 짧은 하안부, 둥근 볼과 턱, 가는 눈썹",
  댄디한: "정돈된 눈썹, 균형 잡힌 비율, 단정한 입매, 갸름한 턱선",
  청량한: "밝고 또렷한 눈매, 맑은 피부 표현, 시원하게 퍼지는 입매, 가벼운 이목구비",
  섹시한: "가늘고 긴 그윽한 눈매, 도톰한 입술, 선명한 턱선과 광대",
};
export const FACE_SHAPES = ["계란형", "둥근형", "긴형", "각진형", "역삼각형", "육각형", "땅콩형"];
export const FACE_SHAPE_HINTS = {
  계란형: "광대가 가장 넓고 이마·턱이 비슷하며 턱끝이 부드럽게 좁아짐",
  둥근형: "세로와 가로가 비슷하고 턱선이 둥긂",
  긴형: "세로가 가로보다 확연히 길고 이마·광대·턱 폭이 비슷함",
  각진형: "턱 각이 뚜렷하고 이마·광대·턱 폭이 비슷함",
  역삼각형: "이마가 넓고 턱이 좁고 뾰족함",
  육각형: "광대가 도드라지고 이마와 턱이 좁으며 턱에 각이 있음",
  땅콩형: "이마와 턱 쪽이 넓고 관자놀이·볼이 들어가 가운데가 잘록해 보임",
};
export const HAIR_TEXTURES = ["직모", "반곱슬", "곱슬", "모름"];
export const HAIR_DENSITIES = ["많음", "보통", "적음", "모름"];
export const HAIR_CONCERNS = ["없음", "앞머리선", "정수리", "모름"];
export const BANNED_TERMS = ["점수", "등급", "순위", "단점", "시술", "성형", "보톡스", "필러"];
export const PHOTO_SLOTS = [
  { key: "front", label: "정면", hint: "무표정 · 안경 벗기 · 앞머리 넘기기 · 눈높이" },
  { key: "left", label: "왼쪽 옆", hint: "고개를 90도 돌려 귀가 보이게" },
  { key: "right", label: "오른쪽 옆", hint: "고개를 90도 돌려 귀가 보이게" },
];
export const PHOTO_GUIDE_TEXT = [
  "[얼굴 리포트 사진 찍는 법]",
  "사진 3장을 보내 주세요: ① 정면 ② 왼쪽 옆모습 ③ 오른쪽 옆모습",
  "- 무표정, 안경은 벗고, 앞머리는 넘겨서 이마와 눈썹이 보이게",
  "- 밝은 곳에서, 빛이 얼굴 정면에 오게 (창문을 마주 보기)",
  "- 다른 사람이 1m 이상 떨어져서 2배 줌으로, 카메라는 눈높이에",
  "- 옆모습은 고개를 90도 돌려 귀가 보이게",
  "- 보정·필터 없이 원본으로 보내 주세요",
].join("\n");
export const LIMITS = { nameMax: 20, memoMax: 100, ageMin: 10, ageMax: 99, wantedMax: 2, maxPixels: 1200000 };
export const QUALITY = { rollWarnDeg: 5, yawWarn: 0.08, yawReject: 0.25 };
export const STEPS = ["사진 준비", "얼굴 측정", "분석", "가이드 작성", "완료"];
export const COPY = {
  noMeasure: "측정 없음(사진 판단만)",
  ratioNote: "기준값은 미용에서 흔히 쓰는 기준이며 정답이 아니에요.",
  museNote: "얼굴 비교가 아니라 이미지 타입 기준이에요.",
  disclaimer: "AI 분석 결과이며 전문가 상담을 대신하지 않아요.",
  boostGoal: "지금 인상을 한 단계 더 살리는 스타일",
  emptyWanted: "지금 장점 강화",
  screenshotHint: "이 화면에서는 이미지 저장을 쓸 수 없어요. 스크린샷으로 저장해 주세요.",
  noStore: "저장 기능을 쓸 수 없어요. 리포트는 만들 수 있지만 보관되지 않아요.",
  decodeFailed: "이 사진은 열 수 없어요. JPG나 PNG로 다시 보내 달라고 해 주세요.",
  firstConsent: "처음 실행할 때 Claude가 AI 사용 허용을 물어봐요.",
};
```

- [ ] **Step 4: `js/measure.js` 작성 (계산 순서 고정)**

  계산 순서:
  1. 픽셀로 바꾼다: `(x*width, y*height)`.
  2. `rollDeg = atan2(y263 - y33, x263 - x33)`를 도 단위로 구한다.
  3. 모든 점을 33·263의 중점을 기준으로 `-roll`만큼 돌린다.
  4. `yaw = (x1 - x234)/(x454 - x234) - 0.5`.
  5. 비율을 계산한다:
     - `faceHW = d(10,152)/d(234,454)`
     - `browY` = 52·282·105·334의 y 평균. `midLower = (y2 - browY)/(y152 - y2)`
     - `jawCheek = d(172,397)/d(234,454)`
     - `gap = d(133,362)`, `eyeGap = 평균(d(33,133), d(362,263))/gap`
     - `eyeOpen = 평균(d(159,145)/d(33,133), d(386,374)/d(362,263))`
     - 눈꼬리 기울기는 한쪽마다 `atan2(y안쪽 - y바깥, |x바깥 - x안쪽|)`이다(오른쪽 133/33, 왼쪽 362/263). `eyeTiltDeg`는 두 값의 평균이다.
     - `noseGap = d(129,358)/gap`
     - `mouthNose = d(61,291)/d(129,358)`
     - `asymmetry`: 가운데 x는 10·168·2·152의 x 평균이다. 쌍 `[33,263],[133,362],[61,291],[234,454],[172,397],[129,358],[105,334]`마다 가운데까지 거리 `dl, dr`을 구하고 `|dl-dr|/((dl+dr)/2)`의 평균을 낸다.

  거부 조건:
  - 점이 없거나 468개 미만이면 `얼굴을 찾지 못했어요`.
  - `|yaw| > 0.25`이면 `정면 사진이 아니라서 측정하지 않았어요`.
  - 값이 유한하지 않거나 다음 범위를 벗어나면 `측정값이 정상 범위를 벗어나 측정하지 않았어요`: `faceHW∈[0.9,2.0]`, `midLower∈[0.5,2.0]`, `jawCheek∈[0.5,1.1]`, `eyeGap∈[0.4,1.6]`.

  경고:
  - `|roll| > 5`이면 `사진이 기울어져 있어요`.
  - `|yaw| > 0.08`이면 `얼굴이 정면을 보고 있지 않아요`.

  `displayRatios`의 형식:
  - 중안부·눈 비율은 `` `1 : ${(1/x).toFixed(2)}` ``
  - 나머지는 `x.toFixed(2)`

- [ ] **Step 5: 통과 확인**

Run: `npm test`
Expected: PASS(10개)

- [ ] **Step 6: 커밋**

```bash
git add face-report/js/constants.js face-report/js/measure.js face-report/tests
git commit -m "얼굴 리포트: 상수와 얼굴 측정 계산"
```

---

### Task 3: AI 답 읽기와 검증

**Files:**
- Create: `face-report/js/validate.js`, `face-report/tests/validate.test.js`, `face-report/tests/fixtures/analysis.valid.json`, `face-report/tests/fixtures/guide.valid.json`, `face-report/tests/fixtures/muse.valid.json`

**Interfaces:**
- Consumes: `KEYWORDS`, `FACE_SHAPES`, `BANNED_TERMS` (Task 2)
- Produces (모두 `Result<T> = {ok: true, value: T} | {ok: false, errors: string[]}`; errors는 필드 경로를 포함):
  - `parseJsonLoose(text: string) -> object`. 실패하면 `{code: "invalid_json"}`을 throw. 최상위는 객체여야 한다.
  - `findBannedTerms(value: unknown) -> string[]`. 모든 문자열을 깊이 탐색하고, 결과는 `BANNED_TERMS` 순서이며 중복이 없다.
  - `validateAnalysis(obj) -> Result<Analysis>`
  - `validateGuide(obj, {wearsGlasses: boolean}) -> Result<Guide>`
  - `validateMuse(obj) -> Result<Muse>`
  - `validateProfileNotes(obj) -> Result<{profile: string, photoIssues: string[]}>`
  - 데이터 모양(문자열은 trim한 뒤 비어 있으면 안 됨):
    - `Analysis`:
      ```
      {photoIssues: string[] (0~5, 없으면 []), faceShape: FACE_SHAPES 중 하나, faceShapeReason,
       ratioNotes: {midLower, eyeGap, jawCheek, faceHW},
       features: {eyes, brows, nose, lips, jaw, forehead, profile},
       keywordScores: {8개 키워드: 0~100 정수}, firstImpression, typeDescription,
       charms: [{title, body}] 정확히 3개, hairObservation}
      ```
    - `HairPlan`: `{name, length: {top, sides, back}, parting, fringe, perm, styling, avoid, avoidReason, barberScript}`
    - `Guide`: `{hairForFace: HairPlan, hairForGoal: HairPlan, brows: {shape, thickness, trim}, glasses: {frameShape, thickness, color, why} | null, beard, skin: string[] (2~3)}`
    - `Muse`: `{people: [{name, reason}] (2~3)}`
  - 정규화 규칙:
    - 점수가 `"85"` 같은 문자열이거나 소수면 반올림한 정수로 바꾼다. 범위 밖이면 오류.
    - 목록에 없는 키워드 키는 버린다.
    - 얼굴형이 `"계란"`이면 `"계란형"`으로 바꾼다.
    - charms가 3개를 넘으면 앞 3개만 쓰고, 3개 미만이면 오류. skin·people이 3개를 넘으면 앞 3개, 2개 미만이면 오류.
    - 안경을 안 쓰면 `glasses`는 항상 `null`이다.
    - 금지 표현이 있으면 오류 `금지 표현: <단어들>`.

- [ ] **Step 1: 고정 예시 파일 작성**
  - 실제 같은 한국어 내용으로 쓰고 금지 표현은 넣지 않는다.
  - `analysis.valid.json`의 `keywordScores`는 `{부드러운:45, 시크한:55, 지적인:80, 남성적인:50, 소년미:25, 댄디한:75, 청량한:60, 섹시한:35}`이다(상위 2개: 지적인·댄디한).
  - `guide.valid.json`에는 glasses 객체를 넣는다.
  - `muse.valid.json`의 사람은 3명이고, 이름은 `예시 배우 가`, `예시 가수 나`, `예시 배우 다`처럼 실존하지 않는 이름을 쓴다.

- [ ] **Step 2: 실패하는 테스트 작성**

```js
const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.valid.json`, import.meta.url)));
const hasErr = (r, s) => !r.ok && r.errors.some((e) => e.includes(s));

test("parseJsonLoose reads fenced and wrapped JSON", () => {
  for (const t of ['{"a":1}', '```json\n{"a":1}\n```', '결과예요:\n{"a":1}\n끝'])
    assert.deepEqual(parseJsonLoose(t), { a: 1 });
  for (const bad of ["없음", "[1,2]", '{"a":'])
    assert.throws(() => parseJsonLoose(bad), (e) => e.code === "invalid_json");
});
test("findBannedTerms scans nested strings in list order", () => {
  assert.deepEqual(findBannedTerms({ a: ["좋아요", { b: "성형 없이" }], c: "단점이 없어요" }), ["단점", "성형"]);
});
test("valid analysis passes", () => {
  const r = validateAnalysis(fx("analysis"));
  assert.equal(r.ok, true);
  assert.ok(Object.values(r.value.keywordScores).every(Number.isInteger));
});
test("numeric strings and decimals are normalized", () => {
  const a = fx("analysis"); a.keywordScores.지적인 = "85"; a.keywordScores.댄디한 = 72.6;
  const r = validateAnalysis(a);
  assert.deepEqual([r.value.keywordScores.지적인, r.value.keywordScores.댄디한], [85, 73]);
});
test("out-of-range and missing scores fail", () => {
  const a = fx("analysis"); a.keywordScores.지적인 = 120; assert.ok(hasErr(validateAnalysis(a), "지적인"));
  const b = fx("analysis"); b.keywordScores.시크한 = -1; assert.ok(hasErr(validateAnalysis(b), "시크한"));
  const c = fx("analysis"); delete c.keywordScores.섹시한; assert.ok(hasErr(validateAnalysis(c), "섹시한"));
});
test("extra keyword keys are dropped", () => {
  const a = fx("analysis"); a.keywordScores.귀여운 = 50;
  assert.deepEqual(Object.keys(validateAnalysis(a).value.keywordScores), KEYWORDS);
});
test("face shape accepts missing 형 and rejects unknown", () => {
  const a = fx("analysis"); a.faceShape = "계란"; assert.equal(validateAnalysis(a).value.faceShape, "계란형");
  const b = fx("analysis"); b.faceShape = "하트형"; assert.ok(hasErr(validateAnalysis(b), "faceShape"));
});
test("charms: fewer than 3 fail, more than 3 are trimmed", () => {
  const a = fx("analysis"); a.charms = a.charms.slice(0, 2); assert.ok(hasErr(validateAnalysis(a), "charms"));
  const b = fx("analysis"); b.charms.push({ title: "넷", body: "넷째" });
  assert.equal(validateAnalysis(b).value.charms.length, 3);
});
test("banned terms fail validation", () => {
  const a = fx("analysis"); a.firstImpression = "단점이 안 보이는 얼굴이에요";
  assert.ok(hasErr(validateAnalysis(a), "단점"));
});
test("photoIssues defaults to empty list", () => {
  const a = fx("analysis"); delete a.photoIssues; assert.deepEqual(validateAnalysis(a).value.photoIssues, []);
});
test("guide requires glasses only when worn", () => {
  assert.equal(validateGuide(fx("guide"), { wearsGlasses: true }).ok, true);
  const g = fx("guide"); delete g.glasses; assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "glasses"));
  assert.equal(validateGuide(fx("guide"), { wearsGlasses: false }).value.glasses, null);
});
test("guide skin list is 2 to 3 items", () => {
  const g = fx("guide"); g.skin = ["하나"]; assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "skin"));
  const h = fx("guide"); h.skin = ["1", "2", "3", "4"]; assert.equal(validateGuide(h, { wearsGlasses: true }).value.skin.length, 3);
});
test("guide reports the missing field path", () => {
  const g = fx("guide"); delete g.hairForGoal.barberScript;
  assert.ok(hasErr(validateGuide(g, { wearsGlasses: true }), "hairForGoal.barberScript"));
});
test("muse needs 2 to 3 people", () => {
  assert.equal(validateMuse(fx("muse")).ok, true);
  assert.ok(hasErr(validateMuse({ people: [{ name: "가", reason: "이유" }] }), "people"));
});
test("profile notes need a profile sentence", () => {
  assert.equal(validateProfileNotes({ profile: "옆선이 곧아요" }).value.photoIssues.length, 0);
  assert.equal(validateProfileNotes({ profile: " " }).ok, false);
});
```

- [ ] **Step 3: 실패 확인**

Run: `npm test`
Expected: validate 테스트가 FAIL(모듈 없음)

- [ ] **Step 4: `js/validate.js` 구현**
  - `parseJsonLoose`는 순서대로 시도한다: 그대로 파싱 → 코드펜스 안쪽 → 처음 `{`부터 마지막 `}`까지.

- [ ] **Step 5: 통과 확인**

Run: `npm test`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add face-report/js/validate.js face-report/tests
git commit -m "얼굴 리포트: AI 답 읽기와 검증"
```

---

### Task 4: 타입 이름, 레이더 차트, 리포트 화면 모델

**Files:**
- Create: `face-report/js/type-name.js`, `face-report/js/radar.js`, `face-report/js/report-model.js`, `face-report/tests/helpers/sample-report.js`, `face-report/tests/report.test.js`

**Interfaces:**
- Consumes: Task 2 `KEYWORDS`, `TYPE_STEMS`, `COPY`, `displayRatios` / Task 3 데이터 모양
- Produces:
  - `topKeywords(scores, n = 2) -> string[]`: 점수 내림차순, 같으면 `KEYWORDS` 순서.
  - `typeNameFromScores(scores) -> string`: `` `${TYPE_STEMS[a]}·${TYPE_STEMS[b]}형` ``
  - `guideTwoMode(wanted: string[], top2: string[]) -> "boost" | "toward"`: wanted가 비었거나 전부 top2 안에 있으면 `"boost"`.
  - `radarGeometry(scores, size = 320) -> {cx, cy, r, axes: [{keyword, x, y, lx, ly, anchor}], points: [x, y][], rings: [x, y][][]}`
    - 중심은 `(size/2, size/2)`, `r = size * 0.3125`(320이면 100), 라벨 반지름은 `r + 18`.
    - 축 0은 위쪽(-90°)이고 시계 방향으로 45°씩 돈다. 순서는 `KEYWORDS`.
    - 링은 25/50/75/100%.
    - 값은 [0,100]으로 자르고, 숫자가 아니거나 키가 없으면 0.
    - `anchor`: `lx < cx-1`이면 `"end"`, `lx > cx+1`이면 `"start"`, 아니면 `"middle"`.
  - `radarSvg(scores, {size = 320} = {}) -> string`: `<svg xmlns viewBox="0 0 320 320" role="img" aria-label="인상 키워드 차트">`. 격자 다각형, 축 선, 데이터 다각형, 키워드 라벨 `<text>` 8개를 넣는다. 숫자는 넣지 않는다.
  - `localDateString(date: Date) -> "YYYY-MM-DD"`: 현지 시간(`getFullYear/getMonth/getDate`)을 쓴다.
  - `reportFilename(name: string, date: Date) -> string`: 이름을 trim하고 `/[\\/:*?"<>|\s]+/g`를 `_`로 바꾼다. 비면 `가족`.
  - `buildReportModel({person, report}) -> ReportModel`. 분석(A)이 없으면 throw한다(리포트는 A 성공 뒤에만 저장되기 때문). person이 없으면 이름은 `가족`, 나이는 `report.input.age`를 쓴다.
    ```
    ReportModel = {
      title: {name, age, date, typeName, firstImpression, typeDescription, scores, top2},
      charms: [{title, body}],
      face: {shape, shapeReason, measured, ratios: displayRatios(m) | null,
             measureNote: null | "측정 없음(사진 판단만)" + (사유 ? " · " + 사유 : ""),
             ratioNotes, features, photoIssues},   // photoIssues = analysis.photoIssues + report.quality, 중복 제거
      hair: {forFace, forGoal, goalMode, goalLabel} | null,
      // goalLabel = boost면 COPY.boostGoal, toward면 `${wanted.join("·")} 이미지로 가는 스타일`
      care: {brows, glasses | null, beard, skin} | null,   // input.glasses가 false면 glasses는 null
      muse: {people, note: COPY.museNote} | null,
      footer: {disclaimer: COPY.disclaimer, tiers: "답한 모델: 분석 {a} · 가이드 {b} · 연예인 {c}"},  // 없는 것은 "-"
      status: "complete" | "partial", missing: ("guide" | "muse")[]
    }
    ```
  - 테스트 도우미(`tests/helpers/sample-report.js`, 브라우저에서도 쓰므로 Node API 금지):
    - `SAMPLE_PERSON = {name: "테스트", age: 52, glasses: true, hairTexture: "직모", hairDensity: "보통", hairConcern: "정수리", wanted: ["지적인"], memo: "회사에서 인상이 세 보인다는 말을 들음", createdAt: 0, updatedAt: 0}`
    - `SAMPLE_MEASUREMENTS`: Task 2의 BASE와 같은 값
    - `makeSampleReport({analysis, guide, muse}, overrides = {}) -> Report`. 필드: `personId: "p1"`, `createdAt: Date.parse("2026-12-12T10:00:00+09:00")`, `input`(SAMPLE_PERSON에서 name·createdAt·updatedAt 제외), `measurements: SAMPLE_MEASUREMENTS`, `measureFailReason: null`, `quality: []`, `typeName: "지적·댄디형"`, `tiers: {analysis: "complex", guide: "complex", muse: "default"}`, `status: "complete"`.

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/report.test.js`)**

```js
test("type name from top two scores", () => {
  const s = fx("analysis").keywordScores;
  assert.deepEqual(topKeywords(s), ["지적인", "댄디한"]);
  assert.equal(typeNameFromScores(s), "지적·댄디형");
  assert.equal(typeNameFromScores(Object.fromEntries(KEYWORDS.map((k) => [k, 50]))), "부드러운·시크형");
});
test("guideTwoMode", () => {
  assert.equal(guideTwoMode([], ["지적인", "댄디한"]), "boost");
  assert.equal(guideTwoMode(["지적인"], ["지적인", "댄디한"]), "boost");
  assert.equal(guideTwoMode(["청량한"], ["지적인", "댄디한"]), "toward");
  assert.equal(guideTwoMode(["지적인", "청량한"], ["지적인", "댄디한"]), "toward");
});
test("radar geometry", () => {
  const all = (v) => Object.fromEntries(KEYWORDS.map((k) => [k, v]));
  assert.deepEqual(radarGeometry(all(100)).points[0].map(Math.round), [160, 60]);
  assert.deepEqual(radarGeometry({ ...all(0), 지적인: 50 }).points[2].map(Math.round), [210, 160]);
  const g = radarGeometry({ 부드러운: 150, 시크한: -5, 지적인: NaN });
  assert.deepEqual(g.points[0].map(Math.round), [160, 60]);
  assert.deepEqual(g.points[1].map(Math.round), [160, 160]);
  assert.deepEqual(g.points[3].map(Math.round), [160, 160]);
});
test("radar svg has the 8 labels and no numbers", () => {
  const svg = radarSvg(fx("analysis").keywordScores);
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(texts, KEYWORDS);
  assert.ok(svg.includes('viewBox="0 0 320 320"'));
});
test("localDateString uses local time", () => {   // npm test가 TZ=Asia/Seoul로 실행
  assert.equal(localDateString(new Date("2026-12-12T23:30:00Z")), "2026-12-13");
  assert.equal(localDateString(new Date("2026-12-12T00:30:00+09:00")), "2026-12-12");
});
test("reportFilename sanitizes the name", () => {
  const d = new Date("2026-12-12T10:00:00+09:00");
  assert.equal(reportFilename("홍 길/동", d), "리포트_홍_길_동_2026-12-12.png");
  assert.equal(reportFilename("  ", d), "리포트_가족_2026-12-12.png");
});
test("complete report model", () => {
  const m = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport(parts) });
  assert.equal(m.title.typeName, "지적·댄디형"); assert.equal(m.title.date, "2026-12-12");
  assert.equal(m.face.ratios.length, 4); assert.equal(m.face.measureNote, null);
  assert.equal(m.hair.goalMode, "boost"); assert.equal(m.hair.goalLabel, "지금 인상을 한 단계 더 살리는 스타일");
  assert.equal(m.status, "complete"); assert.ok(m.footer.tiers.includes("complex"));
});
test("toward goal label", () => {
  const r = makeSampleReport(parts, { input: { ...makeSampleReport(parts).input, wanted: ["청량한"] } });
  assert.equal(buildReportModel({ person: SAMPLE_PERSON, report: r }).hair.goalLabel, "청량한 이미지로 가는 스타일");
});
test("no measurement shows the fixed note with the reason", () => {
  const r = makeSampleReport(parts, { measurements: null, measureFailReason: "얼굴을 찾지 못했어요" });
  const m = buildReportModel({ person: SAMPLE_PERSON, report: r });
  assert.equal(m.face.ratios, null);
  assert.equal(m.face.measureNote, "측정 없음(사진 판단만) · 얼굴을 찾지 못했어요");
});
test("partial report and glasses rule", () => {
  const p = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport({ ...parts, guide: null }, { status: "partial" }) });
  assert.deepEqual([p.hair, p.care, p.status, p.missing], [null, null, "partial", ["guide"]]);
  const r = makeSampleReport(parts, { input: { ...makeSampleReport(parts).input, glasses: false } });
  assert.equal(buildReportModel({ person: SAMPLE_PERSON, report: r }).care.glasses, null);
});
test("photo issues are merged without duplicates", () => {
  const a = { ...parts.analysis, photoIssues: ["사진이 기울어져 있어요"] };
  const r = makeSampleReport({ ...parts, analysis: a }, { quality: ["사진이 기울어져 있어요"] });
  assert.deepEqual(buildReportModel({ person: SAMPLE_PERSON, report: r }).face.photoIssues, ["사진이 기울어져 있어요"]);
});
```

(`parts = {analysis: fx("analysis"), guide: fx("guide"), muse: fx("muse")}`. `fx`는 Task 3과 같다.)

- [ ] **Step 2: 실패 확인**

Run: `npm test`
Expected: FAIL(모듈 없음)

- [ ] **Step 3: 세 모듈과 도우미 구현**

- [ ] **Step 4: 통과 확인**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add face-report/js/type-name.js face-report/js/radar.js face-report/js/report-model.js face-report/tests
git commit -m "얼굴 리포트: 타입 이름, 레이더 차트, 리포트 화면 모델"
```

---

### Task 5: AI 지시문

**Files:**
- Create: `face-report/js/prompts.js`, `face-report/tests/prompts.test.js`

**Interfaces:**
- Consumes: Task 2 상수 / Task 3 `validate*` / Task 4 `topKeywords`, `typeNameFromScores`, `guideTwoMode`
- Produces:
  - `PROMPT_TAGS = {analysis: "[A:분석]", profile: "[A2:옆모습]", guide: "[B:가이드]", muse: "[C:연예인]"}`: 각 지시문의 첫 줄
  - `ANALYSIS_EXAMPLE`, `PROFILE_EXAMPLE`, `GUIDE_EXAMPLE`, `MUSE_EXAMPLE`: 지시문에 넣는 JSON 형식 예시. 문자열 값은 설명문으로 쓰고(예: `"얼굴형을 고른 이유 1~2문장"`), 점수는 0으로 둔다. 예시 자체가 검증을 통과해야 한다.
  - `pickAiInput(src) -> {age, glasses, hairTexture, hairDensity, hairConcern, wanted, memo}`: 이 7개 필드만 남긴다.
  - `buildAnalysisPrompt({input, measurements, measureFailReason, quality, photoLabels}) -> string`
  - `buildProfilePrompt({input, photoLabels}) -> string`
  - `buildGuidePrompt({input, analysis}) -> string`: 타입 이름·top2·② 방향은 안에서 계산한다.
  - `buildMusePrompt({age, analysis}) -> string`
- 지시문에 꼭 들어갈 내용(문장 표현은 구현자가 정함):
  - 공통(A·A2·B):
    - "가족에게 줄 헤어·스타일링 참고용 인상 리포트이며 외모 평가가 아님"(거절 예방, §7.4)
    - 해요체, 구체적으로
    - 금지어 목록(`BANNED_TERMS` 전부)과 "연예인·실존 인물 언급 금지"
    - 보완점은 "~하면 더 살아나요" 식으로만
    - "예시 형식의 JSON만 출력, 예시 값은 복사하지 말 것"
  - A:
    - `photoLabels`를 `1번 사진: 정면, 2번 사진: 왼쪽 옆, 3번 사진: 오른쪽 옆` 형식으로
    - 측정값 블록: 한국어 이름과 소수 3자리 값. 측정이 없으면 `측정값 없음(이유: …)`과 "비율·부위 설명은 사진을 보고 '사진상 추정'이라고 밝혀서 써요"
    - "얼굴 점의 맨 위는 헤어라인이 아니므로 이마 길이는 사진으로 추정"
    - `FACE_SHAPE_HINTS` 7줄과 "이 중 정확히 하나"
    - `KEYWORD_CRITERIA` 8줄과 "키워드마다 0~100, 서로 독립, 합이 100일 필요 없음"
    - 사진 품질 경고(`quality`)
  - A2: 옆모습 사진만 보고 `{profile, photoIssues}`
  - B:
    - 입력: analysis 요약(얼굴형, features, hairObservation, 타입 이름, top2)과 `pickAiInput`
    - 줄 `① 방향: 내 얼굴에 맞는 스타일`
    - 줄 `② 방향: ` 뒤에 boost면 `COPY.boostGoal`, toward면 `원하는 이미지(청량한)로 가는 스타일`
    - `needsCare = age >= 50 || ["앞머리선","정수리"].includes(hairConcern)`이면 "숱·헤어라인 고민을 고려한 스타일"
    - barberScript는 미용실에서 그대로 읽을 2~3문장("~해 주세요")
    - 안경을 쓰면 "안경테 모양·두께·색"을, 안 쓰면 `"glasses": null`로 답하라는 지시
  - C:
    - `한국 남자 연예인 2~3명, 나이 ${age-10}~${age+10}세 위주`
    - 타입 이름과 상위 키워드 기준, "얼굴 닮음이 아니라 분위기 기준", 이유는 한 줄
    - 사진 관련 단어를 쓰지 않는다

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/prompts.test.js`)**

```js
const INPUT = { name: "홍길동", age: 52, glasses: true, hairTexture: "직모", hairDensity: "보통",
  hairConcern: "정수리", wanted: ["지적인"], memo: "인상이 세 보인다는 말을 들음", extra: 1 };
const LABELS = ["정면", "왼쪽 옆", "오른쪽 옆"];

test("pickAiInput keeps only the 7 allowed fields", () => {
  assert.deepEqual(Object.keys(pickAiInput(INPUT)).sort(),
    ["age", "glasses", "hairConcern", "hairDensity", "hairTexture", "memo", "wanted"]);
});
test("analysis prompt has tag, labels, keywords, shapes, banned list and no name", () => {
  const p = buildAnalysisPrompt({ input: INPUT, measurements: SAMPLE_MEASUREMENTS, measureFailReason: null, quality: [], photoLabels: LABELS });
  assert.ok(p.startsWith("[A:분석]"));
  assert.ok(p.includes("1번 사진: 정면") && p.includes("3번 사진: 오른쪽 옆"));
  for (const w of [...KEYWORDS, ...FACE_SHAPES, ...BANNED_TERMS, "1.500"]) assert.ok(p.includes(w), w);
  assert.ok(!p.includes("홍길동"));
});
test("analysis prompt without measurement asks for 사진상 추정", () => {
  const p = buildAnalysisPrompt({ input: INPUT, measurements: null, measureFailReason: "얼굴을 찾지 못했어요", quality: [], photoLabels: LABELS });
  assert.ok(p.includes("측정값 없음") && p.includes("사진상 추정") && p.includes("얼굴을 찾지 못했어요"));
});
test("guide prompt picks the ② direction", () => {
  const a = fx("analysis");
  const line = (p) => p.split("\n").find((l) => l.startsWith("② 방향:"));
  assert.ok(line(buildGuidePrompt({ input: { ...INPUT, wanted: [] }, analysis: a })).includes("지금 인상을 한 단계 더 살리는 스타일"));
  assert.ok(line(buildGuidePrompt({ input: { ...INPUT, wanted: ["청량한"] }, analysis: a })).includes("청량한"));
});
test("guide prompt glasses and care rules", () => {
  const a = fx("analysis");
  assert.ok(buildGuidePrompt({ input: INPUT, analysis: a }).includes("안경테"));
  assert.ok(buildGuidePrompt({ input: { ...INPUT, glasses: false }, analysis: a }).includes('"glasses": null'));
  assert.ok(buildGuidePrompt({ input: INPUT, analysis: a }).includes("숱·헤어라인"));
  assert.ok(!buildGuidePrompt({ input: { ...INPUT, age: 30, hairConcern: "없음" }, analysis: a }).includes("숱·헤어라인"));
  assert.ok(!buildGuidePrompt({ input: INPUT, analysis: a }).includes("홍길동"));
});
test("muse prompt uses age range and type, no photo words", () => {
  const p = buildMusePrompt({ age: 52, analysis: fx("analysis") });
  assert.ok(p.startsWith("[C:연예인]") && p.includes("42~62세") && p.includes("지적·댄디형"));
  assert.ok(!p.includes("사진"));
});
test("format examples pass validation", () => {
  assert.equal(validateAnalysis(ANALYSIS_EXAMPLE).ok, true);
  assert.equal(validateGuide(GUIDE_EXAMPLE, { wearsGlasses: true }).ok, true);
  assert.equal(validateMuse(MUSE_EXAMPLE).ok, true);
  assert.equal(validateProfileNotes(PROFILE_EXAMPLE).ok, true);
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm test`
Expected: FAIL

- [ ] **Step 3: `js/prompts.js` 구현**
  - 측정값 블록의 한국어 이름:

  | 키 | 이름 |
  |---|---|
  | faceHW | 얼굴 세로/가로 |
  | midLower | 중안부/하안부 |
  | jawCheek | 턱 너비/광대 너비 |
  | eyeGap | 눈 가로/눈 사이 |
  | eyeOpen | 눈 세로/가로 |
  | eyeTiltDeg | 눈꼬리 기울기(도, +는 올라감) |
  | noseGap | 코 너비/눈 사이 |
  | mouthNose | 입 너비/코 너비 |
  | asymmetry | 좌우 차이(0이면 대칭) |

- [ ] **Step 4: 통과 확인**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add face-report/js/prompts.js face-report/tests/prompts.test.js
git commit -m "얼굴 리포트: AI 지시문"
```

---

### Task 6: AI 호출

**Files:**
- Create: `face-report/js/ai.js`, `face-report/tests/ai.test.js`

**Interfaces:**
- Consumes: Task 3 `parseJsonLoose`, `validate*` / Task 5 `build*Prompt`, `pickAiInput`
- Produces:
  - `TIERS = {analysis: "complex", guide: "complex", muse: "default"}`
  - `class AiStepError extends Error { code: string; detail?: string[] }`
  - `callJson(sample, prompt, {images, modelTier, signal, onText, validate}) -> Promise<{value, tier}>`
    - 호출 형태: `sample(prompt, {images, modelTier, cache: false, signal, onText})`. images가 없으면 넘기지 않는다.
    - 오류 처리:
      - `truncated`면 code `truncated`
      - 파싱 실패면 `invalid_json`
      - 검증 실패면 `invalid_output`(detail에 errors)
      - 플랫폼 오류는 그 code를 유지하고, code가 없으면 `unavailable`
    - `tier`는 `res.modelTierApplied ?? modelTier`.
  - `runAnalysis(sample, {input, measurements, measureFailReason, quality, photos: [front, left, right], maxImages, signal, onText}) -> Promise<{value: Analysis, tier}>`
    - `maxImages <= 0`이면 `images_unavailable`.
    - `maxImages >= 3`이면 한 번에 보낸다.
    - 그 외에는 정면 1장으로 A를 보내고, 옆모습을 `maxImages`장씩 A2로 보낸다. 결과는 `features.profile = 메모들.join(" ")`, `photoIssues`는 합친 뒤 중복을 빼고 최대 5개.
  - `runGuide(sample, {input, analysis, signal, onText}) -> Promise<{value: Guide, tier}>`: `wearsGlasses = input.glasses`
  - `runMuse(sample, {age, analysis, signal}) -> Promise<{value: Muse, tier}>`
  - `errorCopy(err) -> string`:
    - `cancelled`: "중단했어요."
    - `not_granted`: "AI 사용을 허용해야 리포트를 만들 수 있어요. 다시 시도를 누르고 허용해 주세요."
    - `sampling_disabled`, `capability_disabled`, `capability_removed`, `not_declared`: "이 화면에서는 AI 기능을 쓸 수 없어요. claude.ai에서 페이지를 열어 주세요."
    - `rate_limited`: "Claude 사용량 한도에 걸렸어요. 한도가 풀린 뒤 다시 시도해 주세요."
    - `session_expired`: "로그인이 만료됐어요. 페이지를 새로 고친 뒤 다시 시도해 주세요."
    - `images_unavailable`: "이 환경에서는 사진을 AI에 보낼 수 없어요."
    - `image_rejected`: "사진 한 장을 AI가 받지 못했어요. 다른 사진(JPG)으로 바꿔 주세요."
    - `refused`: "AI가 이 요청에 답하지 않았어요. 사진을 바꾸거나 다시 시도해 주세요."
    - `prompt_too_large`: "보낼 내용이 너무 커요. 사진을 다시 골라 주세요."
    - `truncated`: "답이 중간에 잘렸어요. 다시 시도해 주세요."
    - `invalid_json`, `invalid_output`, `empty_completion`: "AI 답을 읽지 못했어요. 다시 시도해 주세요."
    - 그 밖의 모든 코드: "일시적인 문제가 생겼어요. 다시 시도해 주세요."

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/ai.test.js`)**

```js
function fakeSample(replies) {   // reply: 객체(JSON 답) | {raw} | {error} | {truncated, value}
  const calls = [];
  const fn = async (prompt, opts) => {
    calls.push({ prompt, opts }); const r = replies.shift();
    if (r.error) throw r.error;
    return { text: r.raw ?? JSON.stringify(r.value ?? r), truncated: !!r.truncated, modelTierApplied: opts.modelTier };
  };
  fn.calls = calls; return fn;
}
const P = [new Blob(["f"]), new Blob(["l"]), new Blob(["r"])];
const base = { input: pickAiInput(SAMPLE_PERSON), measurements: SAMPLE_MEASUREMENTS, measureFailReason: null, quality: [], photos: P };

test("analysis sends 3 photos in one complex call", async () => {
  const s = fakeSample([fx("analysis")]);
  const r = await runAnalysis(s, { ...base, maxImages: 3 });
  assert.equal(s.calls.length, 1);
  assert.deepEqual(s.calls[0].opts.images, P);
  assert.deepEqual([s.calls[0].opts.modelTier, s.calls[0].opts.cache], ["complex", false]);
  assert.deepEqual([r.value.faceShape, r.tier], [fx("analysis").faceShape, "complex"]);
});
test("splits photos when maxImages is 2", async () => {
  const s = fakeSample([fx("analysis"), { profile: "옆에서 본 턱선이 곧아요", photoIssues: [] }]);
  const r = await runAnalysis(s, { ...base, maxImages: 2 });
  assert.deepEqual(s.calls.map((c) => c.opts.images.length), [1, 2]);
  assert.ok(s.calls[1].prompt.startsWith("[A2:옆모습]"));
  assert.equal(r.value.features.profile, "옆에서 본 턱선이 곧아요");
});
test("splits photos when maxImages is 1", async () => {
  const s = fakeSample([fx("analysis"), { profile: "왼쪽 메모" }, { profile: "오른쪽 메모" }]);
  const r = await runAnalysis(s, { ...base, maxImages: 1 });
  assert.equal(s.calls.length, 3); assert.equal(r.value.features.profile, "왼쪽 메모 오른쪽 메모");
});
test("fails without image support", async () => {
  const s = fakeSample([]);
  await assert.rejects(runAnalysis(s, { ...base, maxImages: 0 }), { code: "images_unavailable" });
  assert.equal(s.calls.length, 0);
});
test("truncated, invalid json and invalid output", async () => {
  await assert.rejects(runAnalysis(fakeSample([{ value: fx("analysis"), truncated: true }]), { ...base, maxImages: 3 }), { code: "truncated" });
  await assert.rejects(runAnalysis(fakeSample([{ raw: "없음" }]), { ...base, maxImages: 3 }), { code: "invalid_json" });
  await assert.rejects(runAnalysis(fakeSample([{ ...fx("analysis"), charms: [] }]), { ...base, maxImages: 3 }), { code: "invalid_output" });
});
test("platform errors keep their code", async () => {
  await assert.rejects(runAnalysis(fakeSample([{ error: { code: "refused" } }]), { ...base, maxImages: 3 }), { code: "refused" });
});
test("does not retry", async () => {
  const s = fakeSample([{ error: { code: "upstream_error" } }, fx("analysis")]);
  await assert.rejects(runAnalysis(s, { ...base, maxImages: 3 }));
  assert.equal(s.calls.length, 1);
});
test("forwards abort signal and onText", async () => {
  const s = fakeSample([fx("analysis")]); const c = new AbortController(); const onText = () => {};
  await runAnalysis(s, { ...base, maxImages: 3, signal: c.signal, onText });
  assert.equal(s.calls[0].opts.signal, c.signal); assert.equal(s.calls[0].opts.onText, onText);
});
test("guide is a text-only complex call that checks glasses", async () => {
  const s = fakeSample([fx("guide")]);
  await runGuide(s, { input: base.input, analysis: fx("analysis") });
  assert.deepEqual([s.calls[0].opts.images, s.calls[0].opts.modelTier], [undefined, "complex"]);
  const g = fx("guide"); delete g.glasses;
  await assert.rejects(runGuide(fakeSample([g]), { input: base.input, analysis: fx("analysis") }), { code: "invalid_output" });
});
test("muse uses the default tier without images", async () => {
  const s = fakeSample([fx("muse")]);
  await runMuse(s, { age: 52, analysis: fx("analysis") });
  assert.deepEqual([s.calls[0].opts.images, s.calls[0].opts.modelTier], [undefined, "default"]);
});
test("errorCopy maps codes", () => {
  assert.ok(errorCopy({ code: "rate_limited" }).includes("사용량"));
  assert.equal(errorCopy({ code: "cancelled" }), "중단했어요.");
  assert.equal(errorCopy({ code: "???" }), "일시적인 문제가 생겼어요. 다시 시도해 주세요.");
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm test`
Expected: FAIL

- [ ] **Step 3: `js/ai.js` 구현**

- [ ] **Step 4: 통과 확인**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add face-report/js/ai.js face-report/tests/ai.test.js
git commit -m "얼굴 리포트: AI 호출과 오류 문구"
```

---

### Task 7: 저장소 (가족·리포트)

**Files:**
- Create: `face-report/js/store.js`, `face-report/tests/helpers/fake-db.js`, `face-report/tests/store.test.js`

**Interfaces:**
- Consumes: Task 2 상수 / Task 3 `findBannedTerms`
- Produces:
  - `peoplePath(uid) -> "data/users/<uid>/lists/people"`, `reportsPath(uid) -> "data/users/<uid>/lists/reports"`
  - `normalizePerson(data) -> Person`. 실패하면 `{code: "invalid_person", errors: string[]}`을 throw한다.
    - 이름: trim 후 1~20자
    - 나이: 10~99 정수
    - `glasses`: boolean
    - 모질·숱·머리숱 고민: 정해진 목록 값
    - `wanted`: `KEYWORDS`의 부분집합, 중복 없이 최대 2개
    - 메모: 0~100자
    - `createdAt`, `updatedAt`: ms
  - `containsPhotoData(value) -> boolean`: 다음 중 하나라도 있으면 true. Blob, ArrayBuffer(또는 그 view), `data:`나 `blob:`로 시작하는 문자열.
  - `auditReports(reports) -> {count, photoLike: number, bannedTerms: string[]}`
  - `createStore(db, uid, {timeoutMs = 10000} = {}) -> Store | null`. db나 uid가 없으면 null.
    ```
    Store = {
      listPeople(): Promise<(Person & {id})[]>              // 이름 가나다순(localeCompare "ko")
      savePerson(data, id?): Promise<string>                // normalizePerson 후 set
      deletePerson(id): Promise<void>                       // 그 사람 리포트를 하나씩 지운 뒤 본인 삭제
      listReports(personId): Promise<(Report & {id})[]>     // where personId == → createdAt 내림차순
      latestReportByPerson(): Promise<Record<string, {createdAt, typeName}>>
      getReport(id): Promise<(Report & {id}) | null>
      saveReport(data, id?): Promise<string>                // containsPhotoData면 {code: "photo_in_report"}
      deleteReport(id): Promise<void>
    }
    ```
    - 읽기는 모두 `timeoutMs`로 감싼다. 시간이 지나면 `{code: "timeout"}`.
    - 쓰기는 한 문서에 한 번씩 await한다.
  - `Report` 필드: `{personId, createdAt, input, measurements, measureFailReason, quality, analysis, guide, muse, typeName, tiers, status}`
  - `createFakeDb({hangReads = false} = {}) -> {db, dump(): Record<path, data>}`
    - `doc`은 짝수 세그먼트, `collection`은 홀수 세그먼트만 받는다. 아니면 TypeError.
    - 지원 범위: `where("==")`, `orderBy`, `limit`, `get`, `set`, `delete`, `add`, `doc().collection()`
    - 스냅숏 모양은 실제와 같다: `exists`, `data()`, `docs`, `size`, `empty`
    - 브라우저에서도 쓰므로 Node API를 쓰지 않는다.

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/store.test.js`)**

```js
const P = (o = {}) => ({ name: "나영", age: 30, glasses: false, hairTexture: "직모", hairDensity: "보통",
  hairConcern: "없음", wanted: [], memo: "", ...o });

test("paths have collection parity", () => {
  const { db } = createFakeDb();
  assert.equal(peoplePath("u1"), "data/users/u1/lists/people");
  assert.doesNotThrow(() => db.collection(peoplePath("u1")).doc("p1"));
  assert.throws(() => db.collection("data/users/u1/people"), TypeError);
});
test("store needs db and uid", () => {
  assert.equal(createStore(null, "u1"), null); assert.equal(createStore(createFakeDb().db, null), null);
});
test("people are saved, normalized and sorted", async () => {
  const s = createStore(createFakeDb().db, "u1");
  await s.savePerson(P({ name: " 나영 " })); await s.savePerson(P({ name: "가람" }));
  assert.deepEqual((await s.listPeople()).map((p) => p.name), ["가람", "나영"]);
});
test("normalizePerson rejects bad input", () => {
  for (const bad of [P({ name: "" }), P({ age: 5 }), P({ wanted: ["지적인", "시크한", "댄디한"] }), P({ wanted: ["귀여운"] })])
    assert.throws(() => normalizePerson(bad), { code: "invalid_person" });
});
test("reports list per person, newest first; deletePerson cascades", async () => {
  const { db, dump } = createFakeDb(); const s = createStore(db, "u1");
  const a = await s.savePerson(P({ name: "가" })); const b = await s.savePerson(P({ name: "나" }));
  await s.saveReport({ personId: a, createdAt: 1, typeName: "지적·댄디형" });
  await s.saveReport({ personId: a, createdAt: 2, typeName: "시크·댄디형" });
  await s.saveReport({ personId: b, createdAt: 3, typeName: "청량·소년미형" });
  assert.deepEqual((await s.listReports(a)).map((r) => r.createdAt), [2, 1]);
  assert.equal((await s.latestReportByPerson())[a].typeName, "시크·댄디형");
  await s.deletePerson(a);
  assert.equal(Object.keys(dump()).filter((k) => k.includes("/reports/")).length, 1);
  assert.equal((await s.listPeople()).length, 1);
});
test("photos never enter the store", async () => {
  const s = createStore(createFakeDb().db, "u1");
  await assert.rejects(s.saveReport({ personId: "p", analysis: { x: "data:image/jpeg;base64,AAAA" } }), { code: "photo_in_report" });
  await assert.rejects(s.saveReport({ personId: "p", photo: new Blob(["x"]) }), { code: "photo_in_report" });
});
test("auditReports counts photo-like values and banned terms", () => {
  assert.deepEqual(auditReports([{ a: "좋아요" }, { b: "blob:xyz", c: "단점" }]), { count: 2, photoLike: 1, bannedTerms: ["단점"] });
});
test("reads time out", async () => {
  const s = createStore(createFakeDb({ hangReads: true }).db, "u1", { timeoutMs: 20 });
  await assert.rejects(s.listPeople(), { code: "timeout" });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm test`
Expected: FAIL

- [ ] **Step 3: `fake-db.js`와 `store.js` 구현**

- [ ] **Step 4: 통과 확인**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add face-report/js/store.js face-report/tests
git commit -m "얼굴 리포트: 가족·리포트 저장소"
```

---

### Task 8: 화면 HTML 만들기

**Files:**
- Create: `face-report/js/views.js`, `face-report/tests/views.test.js`

**Interfaces:**
- Consumes: Task 2 상수 / Task 4 `ReportModel`, `radarSvg` / Task 6 `errorCopy`
- Produces: 모두 HTML 문자열을 반환한다. 버튼은 `data-action`을 달고, main.js가 위임 방식으로 처리한다.
  - `esc(v) -> string`: `& < > " '`를 `&amp; &lt; &gt; &quot; &#39;`로 바꾼다. null과 undefined는 `""`.
  - `formatElapsed(sec) -> string`: 60초 미만은 `45초`, 그 이상은 `1분 05초`.
  - `homeView({people, latest, storeAvailable})`
    - 가족마다 이름, 나이, 최근 날짜·타입 또는 `리포트 없음`을 보여 준다(`data-action="open-person" data-id`).
    - `data-action="new"` 버튼이 있다.
    - 저장소를 못 쓰면 `COPY.noStore`를 보여 준다.
  - `inputView({people, personId, person, errors, slots, canStart})`
    - 가족 선택 `<select name="personId">`(+ `새 가족`)
    - 입력: 이름, 나이, 안경 예/아니오, 모질, 숱, 머리숱 고민, 원하는 이미지 체크박스 8개(이름 `wanted`), 메모
    - 사진 칸 3개: `PHOTO_SLOTS`의 label과 hint, `<input type="file" accept="image/*" data-slot>`. 상태는 `빈칸 | 확인 중 | 준비됨 | 오류문구`로 `slots[key].status/error`에 따른다.
    - 버튼: `data-action="copy-guide"`(촬영 안내 복사), `data-action="start"`(canStart가 아니면 disabled)
    - `COPY.firstConsent`를 보여 준다.
  - `progressView({steps: [{label, status: "wait" | "run" | "done" | "error"}], elapsedSec, error: {message} | null, running})`
    - 현재 단계에 `aria-current="step"`을 단다. 상태 글자는 대기/진행 중/완료/오류.
    - 경과 시간은 `<span data-role="elapsed">`에 넣는다.
    - running이면 `data-action="abort"`(중단).
    - error면 메시지와 `data-action="retry"`(다시 시도), `data-action="home"`(처음으로).
  - `reportView(model)`: 아래 순서의 `<article class="report" data-role="report">`
    1. `첫인상 요약`: 이름 · N세 · 날짜, 타입 이름, 첫인상, `radarSvg`, 타입 설명
    2. `매력 포인트`
    3. `얼굴 분석`: 얼굴형과 이유, 비율 표와 `COPY.ratioNote` 또는 measureNote, ratioNotes, 부위 설명, 사진 참고
       - 부위 이름: 눈, 눈썹, 코, 입, 턱선, 이마·헤어라인, 옆모습
    4. `헤어 가이드`: `① 내 얼굴에 맞는 스타일`과 `② {goalLabel}`
       - 각 스타일에 들어갈 줄: 스타일, 기장(윗머리/옆머리/뒷머리), 가르마, 앞머리, 펌, 손질법, 피할 스타일(이유)
       - `미용실에서 이렇게 말해요`와 `data-action="copy-barber" data-which="forFace|forGoal"`
    5. `눈썹 · 안경 · 수염 · 피부`: 안경 줄의 이름은 `안경테 모양`, `테 두께`, `테 색`, `이유`이다. 안경이 null이면 이 줄들이 빠진다.
    6. `비슷한 분위기 연예인`과 `COPY.museNote`
    - 꼬리말: disclaimer, tiers
    - 빠진 부분(`model.missing`) 자리에는 `가이드가 아직 없어요`와 `data-action="resume"`(남은 단계 다시 만들기)
    - 동작 버튼 줄(`data-action="save-png"` 이미지로 저장, `data-action="delete-report"` 삭제)은 `data-export="hide"` 안에 둔다.
  - `historyView({person, reports, audit})`
    - 리포트 목록: 날짜 · 타입 · `완료` 또는 `미완성`, 버튼 `open-report`/`delete-report`(`data-id`)
    - 버튼: `data-action="new" data-person`, `data-action="delete-person"`
    - 점검 줄: `점검: 리포트 N개 · 사진 데이터 {없음|N개} · 금지 표현 {없음|단어들}`
  - `confirmView({message})`: 페이지 안 대화창. 버튼은 `data-action="confirm-yes"`(삭제), `data-action="confirm-no"`(취소).
  - `copyFallbackView(text)`: `<textarea readonly>`와 `길게 눌러 복사하세요`

- [ ] **Step 1: 실패하는 테스트 작성 (`tests/views.test.js`)**

```js
const model = (o = {}) => buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport(parts, o) });
const XSS = '<img src=x onerror="a">';

test("esc escapes the five characters", () => {
  assert.equal(esc(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
  assert.equal(esc(undefined), "");
});
test("formatElapsed", () => { assert.equal(formatElapsed(45), "45초"); assert.equal(formatElapsed(65), "1분 05초"); });
test("user and AI text are escaped everywhere", () => {
  const home = homeView({ people: [{ ...SAMPLE_PERSON, id: "p1", name: XSS }], latest: {}, storeAvailable: true });
  const m = model(); m.title.name = XSS; m.charms[0].body = "<script>x</script>";
  for (const html of [home, reportView(m)]) { assert.ok(!html.includes("<img src=x")); assert.ok(!html.includes("<script>")); }
});
test("report shows fixed copy, ratios and radar", () => {
  const html = reportView(model());
  for (const s of ["지적·댄디형", "중안부 : 하안부", "눈 가로 : 눈 사이", "턱 너비 / 광대 너비", "얼굴 세로 / 가로",
    "미용에서 흔히 쓰는 기준이며 정답이 아니에요", "얼굴 비교가 아니라 이미지 타입 기준", "AI 분석 결과이며 전문가 상담을 대신하지 않아요", "<svg"])
    assert.ok(html.includes(s), s);
});
test("report without measurement shows the note and no ratio table", () => {
  const html = reportView(model({ measurements: null, measureFailReason: "얼굴을 찾지 못했어요" }));
  assert.ok(html.includes("측정 없음(사진 판단만)")); assert.ok(!html.includes("중안부 : 하안부"));
});
test("glasses section only when worn; partial report offers resume", () => {
  const noGlasses = model({ input: { ...makeSampleReport(parts).input, glasses: false } });
  assert.ok(!reportView(noGlasses).includes("안경테"));
  const partial = buildReportModel({ person: SAMPLE_PERSON, report: makeSampleReport({ ...parts, guide: null }, { status: "partial" }) });
  const html = reportView(partial);
  assert.ok(html.includes('data-action="resume"')); assert.ok(!html.includes("미용실에서 이렇게 말해요"));
});
test("screens use no banned terms", () => {
  const htmls = [homeView({ people: [], latest: {}, storeAvailable: false }),
    inputView({ people: [], personId: null, person: null, errors: [], slots: {}, canStart: false }),
    progressView({ steps: STEPS.map((label) => ({ label, status: "wait" })), elapsedSec: 0, error: null, running: true }),
    historyView({ person: { ...SAMPLE_PERSON, id: "p1" }, reports: [], audit: { count: 0, photoLike: 0, bannedTerms: [] } }),
    reportView(model())];
  for (const h of htmls) assert.deepEqual(findBannedTerms(h), []);
});
test("progress marks the current step and offers retry on error", () => {
  const steps = STEPS.map((label, i) => ({ label, status: i < 2 ? "done" : i === 2 ? "error" : "wait" }));
  const html = progressView({ steps, elapsedSec: 65, error: { message: "중단했어요." }, running: false });
  assert.ok(html.includes('aria-current="step"') && html.includes("1분 05초") && html.includes('data-action="retry"'));
});
test("input view has 8 wanted checkboxes and the guide copy button", () => {
  const html = inputView({ people: [], personId: null, person: null, errors: [], slots: {}, canStart: false });
  assert.equal((html.match(/name="wanted"/g) || []).length, 8);
  assert.ok(html.includes('data-action="copy-guide"'));
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm test`
Expected: FAIL

- [ ] **Step 3: `js/views.js` 구현**

- [ ] **Step 4: 통과 확인**

Run: `npm test`
Expected: PASS(Task 2~8 테스트 전체)

- [ ] **Step 5: 커밋**

```bash
git add face-report/js/views.js face-report/tests/views.test.js
git commit -m "얼굴 리포트: 화면 HTML"
```

---

### Task 9: 브라우저 연결부 (사진 열기, 얼굴 측정, PNG 내보내기)

**시작 조건:** Task 1 Step 11의 프로브 결과를 읽고 결정 표를 적용한 뒤 시작한다.

**Files:**
- Create: `face-report/js/photos.js`, `face-report/js/landmarker.js`, `face-report/js/export.js`, `face-report/tests/e2e/harness.html`, `face-report/tests/e2e/exif.js`, `face-report/tests/e2e/adapters.e2e.cjs`

**Interfaces:**
- Consumes: Task 2 `LIMITS`, `COPY`, `computeMeasurements` / Task 4·8(내보내기 확인용)
- Produces:
  - `loadPhoto(file: File | Blob, {maxPixels = LIMITS.maxPixels, quality = 0.9} = {}) -> Promise<{canvas, blob: Blob /* image/jpeg */, width, height}>`
    - 먼저 `createImageBitmap(file, {imageOrientation: "from-image"})`를 쓴다. 실패하면 blob URL의 `<img>`를 `decode()`한다. 그것도 실패하면 `{code: "decode_failed"}`를 throw한다.
    - 면적이 `maxPixels`를 넘으면 비율을 유지하며 줄인다.
  - `loadLandmarker({timeoutMs = 30000} = {}) -> Promise<FaceLandmarker>`
    - 한 번 만든 것을 다시 쓴다. 실패하면 다음 호출에서 다시 시도할 수 있게 초기화한다.
    - vendor는 `new URL("../vendor/mediapipe/...", import.meta.url)`로 찾는다.
    - 옵션: `delegate: "CPU"`, `runningMode: "IMAGE"`, `numFaces: 1`.
  - `detectFront(canvas) -> Promise<{landmarks: {x,y,z}[] | null, width, height} | {error: string}>`
  - `renderReportPng(el: HTMLElement, {width = 420, maxScale = 2, maxHeightPx = 16000} = {}) -> Promise<Blob>`
    1. el을 복제하고 `[data-export="hide"]`를 지운다.
    2. 복제본을 화면 밖 고정 컨테이너(폭 `width`px, 클래스 `report export-light`)에 붙인다.
    3. `document.fonts.ready`를 기다린다.
    4. `scale = min(maxScale, maxHeightPx / 높이)`로 html2canvas를 실행한다(`backgroundColor: "#ffffff"`, `logging: false`).
    5. 컨테이너를 지운다.
    6. PNG Blob을 반환한다. html2canvas는 `../vendor/html2canvas.esm.js`를 동적 import로 부른다.
  - `saveReportPng(downloads, blob, filename) -> Promise<"saved" | "declined" | "rate_limited" | "unavailable" | "error">`
    - downloads가 null이면 `unavailable`.
    - 오류 코드별 결과:
      - `declined`이면 declined
      - `rate_limited`이면 rate_limited
      - `rejected_extension`, `extension_not_enabled`, `host_unavailable`, `unavailable`, `not_granted`, `capability_*`이면 unavailable
      - 그 밖은 error
  - `withExifOrientation(jpegBytes: Uint8Array, orientation: number) -> Uint8Array`(테스트 전용, `tests/e2e/exif.js`)
    - SOI 바로 뒤에 APP1을 넣는다: `FFE1 + 길이 + "Exif\0\0" + "MM\0*" + 오프셋 8 + IFD0(항목 1개: 0x0112, SHORT, 1, 값) + 다음 IFD 0`.

- [ ] **Step 1: 실패하는 브라우저 테스트 작성 (`tests/e2e/adapters.e2e.cjs` + `harness.html`)**
  - `harness.html`은 `js/photos.js`, `js/landmarker.js`, `js/export.js`, `js/measure.js`, `js/views.js`, `js/report-model.js`, `tests/e2e/exif.js`, `tests/helpers/sample-report.js`를 import해서 `window.T`에 올린다.
  - 스크립트 실행 방법: `startServer({port: 8765})`로 서버를 띄우고, Chromium(viewport 390×844, deviceScaleFactor 1)으로 `/tests/e2e/harness.html`을 연다. 각 테스트는 `page.evaluate`로 돌리고, 실패하면 exit code 1.
  - 테스트:
    - `exif-rotated portrait is upright`
      - 준비: `portrait.jpg`(820×1024)를 canvas에 -90° 돌려 그린 JPEG를 만들고 `withExifOrientation(…, 6)`을 적용한다.
      - 기대: `loadPhoto` 결과의 `height > width`, `detectFront`의 landmarks 길이 478, `computeMeasurements`의 `ok`가 true이고 `|rollDeg| < 5`.
    - `portrait measures within plausible ranges`
      - 준비: `portrait.jpg`를 그대로 넣는다.
      - 기대: `ok`가 true이고 `faceHW∈[1.1,1.5]`, `jawCheek∈[0.7,0.9]`, `eyeGap∈[0.6,0.9]`(실측 1.30, 0.80, 0.75).
    - `gray image has no landmarks`
      - 준비: 800×800 회색 JPEG.
      - 기대: landmarks가 null.
    - `undecodable file rejects decode_failed`
      - 준비: `new File([new TextEncoder().encode("not an image")], "x.jpg", {type: "image/jpeg"})`.
      - 기대: code `decode_failed`로 실패.
    - `large photo is downscaled`
      - 준비: 4000×3000 JPEG.
      - 기대: `w*h ≤ 1200000`, `|w/h - 4/3| < 0.01`, blob.type `image/jpeg`.
    - `report exports to png`
      - 준비: fixture로 `reportView(buildReportModel(...))`를 그린 뒤 `renderReportPng`를 실행한다.
      - 기대: `image/png`, 크기 30,000바이트 이상, 너비 840px, 높이 1000px 이상.
      - PNG는 `process.env.EXPORT_OUT`에 저장한다(기본값: scratchpad `export-check.png`).

- [ ] **Step 2: 실패 확인**

Run: `cd face-report && node tests/e2e/adapters.e2e.cjs`
Expected: FAIL(`js/photos.js` 404 또는 import 오류)

- [ ] **Step 3: `photos.js`, `landmarker.js`, `export.js` 구현**

- [ ] **Step 4: 통과 확인**

Run: `node tests/e2e/adapters.e2e.cjs`
Expected: `6 passed`

- [ ] **Step 5: 내보낸 PNG를 직접 보고 확인**
  - Read 도구로 `export-check.png`를 연다.
  - 확인할 것: 한글이 깨지지 않는지, 레이더 라벨 8개가 보이는지, 섹션 순서, 버튼이 빠졌는지.

- [ ] **Step 6: 커밋**

```bash
git add face-report/js/photos.js face-report/js/landmarker.js face-report/js/export.js face-report/tests/e2e
git commit -m "얼굴 리포트: 사진 열기, 얼굴 측정, PNG 내보내기"
```

- [ ] **Step 7 (조건부): canvas 레이더.** Step 5 또는 프로브에서 레이더가 깨졌을 때만 한다.
  - `radar.js`에 `radarDataUrl(scores, {size = 320, scale = 2}) -> string`을 추가한다. `radarGeometry`로 canvas에 그려 PNG data URL을 만든다.
  - `reportView`는 `<img src="data:…" alt="인상 키워드 차트">`를 쓴다.
  - 테스트 `report exports to png`를 다시 돌리고 PNG를 다시 본다.
  - 커밋한다.

---

### Task 10: 앱 화면과 전체 흐름

**Files:**
- Create: `face-report/index.html`, `face-report/style.css`, `face-report/js/main.js`, `face-report/tests/helpers/fake-claude.js`, `face-report/tests/e2e/init-claude.js`, `face-report/tests/e2e/app.e2e.cjs`

**Interfaces:**
- Consumes: Task 2~9 전부
- Produces: 동작하는 앱(entry `index.html`). 테스트용 가짜 claude:
  - `tests/e2e/init-claude.js`(일반 스크립트): `window.claude = {use: (n) => import("/tests/helpers/fake-claude.js").then((m) => m.use(n))}`
  - `fake-claude.js`(ESM)는 `window.__fake = {maxCount = 3, delayMs = 0, failGuideOnce: code | null, noDb = false}`를 읽는다.
    - 호출 기록: `window.__calls` 항목은 `{tag(지시문 첫 줄), images: n, modelTier, prompt}`
    - 저장 기록: `window.__saved = {filename, size}`
    - db는 `createFakeDb()`, 저장된 데이터는 `window.__dbDump()`로 본다.
    - `sample`:
      - `limits()`는 `{maxPromptBytes: 262144, images: {maxCount, maxInputBytes: 5e6, mediaTypes: ["image/jpeg", "image/png"]}}`
      - 호출하면 태그에 맞는 fixture JSON(A2는 `{profile: "옆선이 곧아요"}`)을 `{text, truncated: false, modelTierApplied: opts.modelTier}`로 돌려준다.
      - `delayMs` 동안 기다리며, `signal`이 abort되면 `{code: "cancelled"}`로 실패한다.
    - `user.id()`는 `"u1"`, `downloads.save`는 기록하고 `{status: "saved"}`.

main.js 동작(고정):
1. **시작**
   - 홈을 바로 그린다("불러오는 중").
   - `["db", "user", "sample", "downloads"]`를 `claude.use`로 병렬로 받는다. 하나가 실패해도 null로 처리하고, 화면은 막지 않는다.
   - `store = createStore(db, await user?.id())`.
   - 목록 읽기가 실패하거나 시간이 넘으면 "저장된 기록을 불러오지 못했어요"와 다시 읽기 버튼을 보여 준다.
2. **화면 그리기**
   - 화면이 바뀔 때만 `#app.innerHTML`을 다시 그린다.
   - 한 화면 안에서는 특정 노드만 고친다: 경과 시간, 단계 상태, 사진 칸 상태, 오류 영역. 입력 중인 칸은 다시 그리지 않는다.
   - 가족 선택을 바꾸면 입력 화면을 다시 그리고, 고른 사진은 유지한다.
3. **사진**
   - 고르는 즉시 `loadPhoto`를 실행한다. 실패하면 칸에 `COPY.decodeFailed`를 보여 준다.
   - 미리보기는 canvas를 CSS로 줄여서 보여 준다.
   - "원하는 이미지"가 2개를 넘으면 마지막 체크를 취소한다.
4. **분석 시작**
   - `normalizePerson` 오류는 화면에 표시한다.
   - `running` 플래그로 두 번 시작하는 것을 막는다.
   - `savePerson`을 실행한다(store가 없으면 `personId = "local"`).
   - 실행 하나마다 AbortController와 경과 시간 타이머를 하나씩 둔다. 끝나거나, 오류가 나거나, 중단하면 둘 다 정리한다.
5. **단계**(`STEPS`)
   - 사진 준비: 3장이 모두 준비됐는지 확인한다.
   - 얼굴 측정: `detectFront` → `computeMeasurements`. 실패해도 진행하고, 사유와 경고를 보관한다.
   - 분석:
     - `maxImages = (await sample.limits()).images?.maxCount ?? 0`, 그다음 `runAnalysis`
     - 성공하면 리포트를 `status: "partial"`로 저장하고 reportId를 보관한다. 이후 저장은 같은 id로 set한다.
   - 가이드 작성:
     - guide가 없으면 `runGuide`, muse가 없으면 `runMuse`를 실행한다.
     - 단계마다 결과를 저장한다. 둘 다 있으면 `status: "complete"`.
   - 완료: 리포트를 보여 주고, 사진 메모리를 버린다(canvas `width = 0`, 참조 null).
6. **오류와 중단**
   - 실패한 단계에 `errorCopy`와 "다시 시도"를 보여 준다. "다시 시도"는 그 단계부터 다시 실행한다.
   - 분석 단계를 다시 하는데 사진이 이미 없으면 "사진을 다시 골라 주세요"를 보여 주고 입력 화면으로 간다.
   - "중단"을 누르면 `abort()`한다.
7. **리포트 동작**
   - `resume`: 저장된 리포트에서 가이드 작성 단계만 다시 실행한다.
   - `copy-barber`, `copy-guide`: `navigator.clipboard.writeText`를 쓰고, 실패하면 `copyFallbackView`를 보여 준다.
   - `save-png`: `renderReportPng` → `saveReportPng`. 결과에 따라 "저장했어요", "저장을 취소했어요", `COPY.screenshotHint` 중 하나를 보여 준다. 파일명은 `reportFilename(name, new Date(report.createdAt))`.
   - 삭제는 `confirmView`를 거친 뒤 `deleteReport` 또는 `deletePerson`을 실행한다.
8. **기록 화면**: `auditReports`로 점검 줄을 만든다.

`index.html`과 `style.css`:
- `<html lang="ko">`, `<title>남자 얼굴 리포트</title>`. 가이드의 `<head>` 요구를 따른다(Task 1 Step 7).
- `<main id="app">`, `<div id="modal-root">`, `<script type="module" src="js/main.js">`.
- CSS:
  - 밝은 테마와 어두운 테마 토큰을 둔다(아티팩트 `data-theme` 규칙).
  - `.report` 최대 폭 420px, 터치 영역 44px, 입력 16px.
  - `.export-light`는 어두운 테마에서도 흰 바탕과 검은 글자.
  - 글꼴: `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif`.
  - 이모지 아이콘은 쓰지 않는다.

- [ ] **Step 1: 실패하는 전체 흐름 테스트 작성 (`tests/e2e/app.e2e.cjs`)**
  - 공통: `startServer({port: 8765})`, Chromium context `{viewport: 390×844, timezoneId: "Asia/Seoul"}`, `addInitScript({path: "tests/e2e/init-claude.js"})`, 사진 3장은 모두 `vendor/test/portrait.jpg`.
  - `fill()` 도우미가 입력하는 값: 이름 `테스트`, 52, 안경 예, 직모, 보통, 정수리, 원하는 이미지 지적인.
  - 테스트:
    - `happy path report`
      - 리포트가 30초 안에 보인다.
      - 화면: 텍스트 `지적·댄디형`, 비율 줄 4개, `<svg`, `안경테 모양`, `비슷한 분위기 연예인`, `complex`.
      - 호출: `__calls.map(c => [c.tag, c.images, c.modelTier])`가 `[["[A:분석]",3,"complex"],["[B:가이드]",0,"complex"],["[C:연예인]",0,"default"]]`이다.
      - 어느 지시문에도 `테스트`(이름)가 없다.
      - db: 가족 1명, 리포트 1개(`status: "complete"`). `JSON.stringify(__dbDump())`에 `data:`와 `blob:`이 없다.
    - `save png`
      - `이미지로 저장`을 누르면 `__saved.filename === "리포트_테스트_" + 오늘(페이지 기준 현지) + ".png"`이고 `size > 50000`이다.
    - `copy falls back to textarea`
      - init script로 `navigator.clipboard.writeText`가 항상 reject되게 한다.
      - 미용실 문장 복사를 누르면 textarea가 보이고 그 값이 fixture의 `hairForFace.barberScript`와 같다.
    - `no-face front shows 측정 없음`
      - 정면 사진으로 회색 JPEG(페이지 canvas로 만든 buffer)를 넣는다.
      - 리포트에 `측정 없음(사진 판단만)`이 보이고, A 지시문에 `측정값 없음`이 있다.
    - `guide failure then retry keeps one report`
      - 설정: `failGuideOnce: "upstream_error"`.
      - 실패 후: `일시적인 문제가 생겼어요`와 `다시 시도`가 보인다. db의 리포트는 1개이고 `partial`이다.
      - 다시 시도 후: 리포트가 보인다. db의 리포트는 여전히 1개이고 `complete`이다. A 호출은 1번뿐이다.
    - `double start runs once`
      - `분석 시작`을 dblclick한다.
      - 끝난 뒤 A 호출은 1번, db의 리포트는 1개.
    - `abort shows retry`
      - 설정: `delayMs: 5000`.
      - 분석 단계에서 `중단`을 누르면 `중단했어요.`와 `다시 시도`가 보인다.
      - 경과 시간 글자를 1.5초 간격으로 두 번 읽으면 같다.
    - `escapes names`
      - 이름에 `<img src=x onerror="window.__xss=1">`를 넣고 리포트까지 만든다.
      - `window.__xss`가 undefined이고 이름은 글자 그대로 보인다.
    - `history audit and delete person`
      - 기록 화면에 `사진 데이터 없음`과 `금지 표현 없음`이 보인다.
      - `가족 정보 삭제`를 누르고 확인하면 db의 가족과 리포트가 0개다.
    - `store unavailable banner`
      - 설정: `noDb: true`.
      - 홈에 `COPY.noStore`가 보인다.
  - 마지막에 완성된 리포트 화면을 scratchpad `app-report.png`로 스크린샷한다.

- [ ] **Step 2: 실패 확인**

Run: `node tests/e2e/app.e2e.cjs`
Expected: FAIL(`js/main.js` 404 등)

- [ ] **Step 3: `index.html`, `style.css`, `js/main.js`, 가짜 claude 구현**

- [ ] **Step 4: 통과 확인**

Run: `npm test && npm run e2e`
Expected: 단위 테스트 전부 PASS, `adapters 6 passed`, `app 10 passed`

- [ ] **Step 5: 화면을 직접 보고 확인**
  - `app-report.png`를 연다.
  - 확인할 것: 폰 폭에서 넘침이 없는지, 섹션 순서, 버튼 크기, 어두운 테마가 아닐 때의 대비.

- [ ] **Step 6: 커밋**

```bash
git add face-report/index.html face-report/style.css face-report/js/main.js face-report/tests
git commit -m "얼굴 리포트: 앱 화면과 전체 흐름"
```

---

### Task 11: 배포, 사용자 확인, 안내문

**Files:**
- Create: `face-report/README.md`
- Modify: 이 계획의 "작업 기록"

**Interfaces:**
- Consumes: Task 1의 아티팩트 slug, Task 10의 앱

- [ ] **Step 1: 전체 테스트**

Run: `cd face-report && npm run vendor && npm test && npm run e2e`
Expected: 모두 PASS

- [ ] **Step 2: 다시 배포**
  - `list_files`로 현재 파일 목록과 version을 확인한다.
  - `publish_files`를 `mode: "replace"`로 실행한다(`base_version` 포함).
    - 올리는 파일: `index.html`, `style.css`, `js/*.js` 전부, vendor 5개(`vendor/test/` 제외)
    - 올리지 않는 것: `tests/`, `scripts/`, `probe/`
  - `read_declaration`으로 Task 1의 기능 선언이 그대로인지 확인한다.

- [ ] **Step 3: 사용자 확인 (설계 §8)**
  - 링크와 확인 목록을 보낸다.
  - 사용자가 직접 확인할 것:
    1. 본인 사진 3장으로 6개 섹션이 모두 채워진다.
    2. 같은 사진으로 2번 돌리면 얼굴형이 같고, 상위 2개 키워드 중 1개 이상이 겹친다.
    3. 비율 숫자가 나오거나 `측정 없음`이 나온다.
    4. 폰에서 PNG를 저장해 **카톡으로 보내고, 받는 쪽에서 글자가 읽히는지** 확인한다. 긴 이미지는 카톡이 줄여서 보낼 수 있다(확인 안 됨). 안 읽히면 "섹션별 여러 장 저장"을 추가할지 사용자와 정한다.
    5. 가족 2명을 등록하고 기록을 열고 지울 수 있다.
  - 기록 화면 점검 줄로 확인할 것:
    6. `사진 데이터 없음`
    7. 3번 실행한 뒤 `금지 표현 없음`
  - 단계별 경과 시간을 기록한다. `complex` 호출이 3분을 넘으면 `default`로 바꿀지 사용자와 정한다(§7.3).

- [ ] **Step 4: `face-report/README.md` 작성**
  - 사용법(가족 등록 → 사진 → 분석 → 저장·카톡)
  - 개발: `npm run vendor`, `npm test`, `npm run e2e`
  - 배포 파일 목록
  - 알려진 한계: 정확도는 확인 안 됨, 사진이 Anthropic으로 전송됨, 카톡 이미지 축소

- [ ] **Step 5: 커밋과 푸시**

```bash
git add face-report/README.md docs/superpowers/plans/2026-12-12-mens-face-report.md
git commit -m "얼굴 리포트: 배포 안내와 작업 기록"
git push -u origin ccr-a4fd8d33-ovq1b5
```

---

## 작업 기록

- **아티팩트:** slug `80de2154-7852-4184-81cd-a35ad454eef7`, 나만 볼 수 있음(read: owner).
  - Task 1 프로브: 버전 `1797071565-7c45`(index.html, probe/probe.js)
  - Task 11 앱: 버전 `1797075376-3d5b`(index.html, style.css, js 15개. `mode: "replace"`라 프로브 파일은 빠짐)
  - 기능 선언(읽어서 확인): `sample {images: true}`, `db`, `user`, `downloads`, `ui {claims: "all"}`
- **프로브 결과와 결정:**
  - 폰 실행 기록 없음: 2026-12-12에 db의 `probe` 컬렉션이 비어 있었어요.
  - 결정 1(Task 1): 바이너리 2개(wasm 14.6MB, 모델 3.7MB)는 아티팩트 파일로 올릴 수 없어요. 그래서 사용자가 공식 주소에서 한 번 받아 고르고, SHA-256으로 확인해 IndexedDB에 둬요. JS는 jsdelivr에서 버전을 고정해 불러와요.
  - 결정 2(Task 9 전): 프로브 확인 없이 계획의 기본값으로 진행했어요. 위험마다 앱 안에 대체 경로가 있어요.
  - 아티팩트 화면 확인(이 세션, 실제 보안 규칙 적용): 페이지 시작, 스타일 적용, 오류 0개. 어두운 테마 정상. 측정(WebGL)은 이 확인 환경에서 볼 수 없었어요.
- **사용자 확인 결과(Task 11 Step 3):** 대기 중. 링크와 확인 목록(§8)을 보냈어요. 결과를 받으면 여기에 기록해요.
