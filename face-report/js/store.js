// 가족과 리포트 저장소. 모두 사용자 개인 영역(data/users/<uid>/lists/...) 아래에 둔다.
// 사진은 어떤 형태로도 저장하지 않는다(설계 §6.7).
import { KEYWORDS, HAIR_TEXTURES, HAIR_DENSITIES, HAIR_CONCERNS, LIMITS } from "./constants.js";
import { findBannedTerms } from "./validate.js";

export const peoplePath = (uid) => `data/users/${uid}/lists/people`;
export const reportsPath = (uid) => `data/users/${uid}/lists/reports`;

const storeError = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const charCount = (s) => [...s].length;

// 화면에 그대로 보여 줄 오류 문구를 모은다. createdAt은 기존 값을 넘기면 유지한다(수정할 때).
export function normalizePerson(data, now = Date.now()) {
  const d = data && typeof data === "object" ? data : {};
  const errors = [];

  const name = typeof d.name === "string" ? d.name.trim() : "";
  if (!name || charCount(name) > LIMITS.nameMax) errors.push(`이름은 1~${LIMITS.nameMax}자로 적어 주세요.`);

  const age = typeof d.age === "string" && d.age.trim() !== "" ? Number(d.age) : d.age;
  if (!Number.isInteger(age) || age < LIMITS.ageMin || age > LIMITS.ageMax) {
    errors.push(`나이는 ${LIMITS.ageMin}~${LIMITS.ageMax} 사이 숫자로 적어 주세요.`);
  }

  if (typeof d.glasses !== "boolean") errors.push("안경 착용 여부를 골라 주세요.");
  if (!HAIR_TEXTURES.includes(d.hairTexture)) errors.push("모질을 골라 주세요.");
  if (!HAIR_DENSITIES.includes(d.hairDensity)) errors.push("숱을 골라 주세요.");
  if (!HAIR_CONCERNS.includes(d.hairConcern)) errors.push("머리숱 고민을 골라 주세요.");

  let wanted = [];
  if (d.wanted != null && !Array.isArray(d.wanted)) errors.push("원하는 이미지 값이 올바르지 않아요.");
  else {
    wanted = [...new Set(d.wanted ?? [])];
    if (!wanted.every((w) => KEYWORDS.includes(w))) errors.push("원하는 이미지에 목록에 없는 값이 있어요.");
    else if (wanted.length > LIMITS.wantedMax) errors.push(`원하는 이미지는 ${LIMITS.wantedMax}개까지 고를 수 있어요.`);
  }

  let memo = "";
  if (typeof d.memo === "string") memo = d.memo.trim();
  else if (d.memo != null) errors.push("메모 값이 올바르지 않아요.");
  if (charCount(memo) > LIMITS.memoMax) errors.push(`메모는 ${LIMITS.memoMax}자 이내로 적어 주세요.`);

  if (errors.length) throw storeError("invalid_person", { errors });
  return {
    name, age, glasses: d.glasses, hairTexture: d.hairTexture, hairDensity: d.hairDensity, hairConcern: d.hairConcern,
    wanted, memo, createdAt: Number.isFinite(d.createdAt) ? d.createdAt : now, updatedAt: now,
  };
}

export function containsPhotoData(value, seen = new WeakSet()) {
  if (typeof value === "string") return /^\s*(data|blob):/i.test(value);
  if (!value || typeof value !== "object") return false;
  if (typeof Blob !== "undefined" && value instanceof Blob) return true;
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return true;
  if (seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some((v) => containsPhotoData(v, seen));
}

// 기록 화면의 점검 줄. 금지 표현은 AI가 만든 부분만 본다: 사용자가 직접 쓴 입력(메모)은 AI 출력이 아니다.
export function auditReports(reports) {
  const list = Array.isArray(reports) ? reports : [];
  const withoutInput = (r) => {
    if (!r || typeof r !== "object") return r;
    const { input, ...rest } = r;
    return rest;
  };
  return {
    count: list.length,
    photoLike: list.filter((r) => containsPhotoData(r)).length,
    bannedTerms: findBannedTerms(list.map(withoutInput)),
  };
}

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(storeError("timeout")), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

export function createStore(db, uid, { timeoutMs = 10000 } = {}) {
  if (!db || !uid) return null;
  const people = db.collection(peoplePath(uid));
  const reports = db.collection(reportsPath(uid));
  const read = (promise) => withTimeout(promise, timeoutMs);
  // 문서 id가 본문 속 같은 이름의 값보다 우선한다.
  const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

  return {
    async listPeople() {
      const list = rows(await read(people.get()));
      return list.sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "ko"));
    },
    async savePerson(data, id) {
      const person = normalizePerson(data);
      const ref = id ? people.doc(id) : people.doc();
      await ref.set(person);
      return ref.id;
    },
    // 리포트를 하나씩 지운 뒤 본인을 지운다. 중간에 실패하면 다시 실행해도 된다.
    async deletePerson(id) {
      const snap = await read(reports.where("personId", "==", id).get());
      for (const d of snap.docs) await reports.doc(d.id).delete();
      await people.doc(id).delete();
    },
    async listReports(personId) {
      return rows(await read(reports.where("personId", "==", personId).orderBy("createdAt", "desc").get()));
    },
    async latestReportByPerson() {
      const latest = new Map();
      for (const d of (await read(reports.get())).docs) {
        const r = d.data();
        if (typeof r.personId !== "string") continue;
        const createdAt = Number.isFinite(r.createdAt) ? r.createdAt : 0;
        const seen = latest.get(r.personId);
        if (!seen || createdAt > seen.createdAt) latest.set(r.personId, { createdAt, typeName: r.typeName ?? "" });
      }
      return Object.fromEntries(latest);
    },
    async getReport(id) {
      const snap = await read(reports.doc(id).get());
      return snap.exists ? { ...snap.data(), id: snap.id } : null;
    },
    // 본문은 순수 JSON으로 정리해서 보낸다(undefined 필드는 빠진다).
    async saveReport(data, id) {
      if (containsPhotoData(data)) throw storeError("photo_in_report");
      const ref = id ? reports.doc(id) : reports.doc();
      await ref.set(JSON.parse(JSON.stringify(data)));
      return ref.id;
    },
    async deleteReport(id) {
      await reports.doc(id).delete();
    },
  };
}
