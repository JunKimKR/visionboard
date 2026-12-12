// Reads the AI's JSON answers and checks them against the report's data shapes.
// Every validator returns {ok: true, value} or {ok: false, errors}; each error names its field path.
import { KEYWORDS, FACE_SHAPES, BANNED_TERMS } from "./constants.js";

export function parseJsonLoose(text) {
  const s = String(text ?? "");
  const tries = [s];
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) tries.push(fence[1]);
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) tries.push(s.slice(a, b + 1));
  for (const t of tries) {
    try {
      const v = JSON.parse(t);
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch {
      // try the next reading
    }
  }
  throw Object.assign(new Error("invalid_json"), { code: "invalid_json" });
}

function strings(v, out = []) {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === "object") for (const x of Object.values(v)) strings(x, out);
  return out;
}

export function findBannedTerms(value) {
  const all = strings(value).join("\n");
  return BANNED_TERMS.filter((t) => all.includes(t));
}

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

function checker() {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  const str = (v, path) => {
    if (typeof v !== "string" || !v.trim()) {
      err(path, "비어 있거나 글이 아니에요");
      return "";
    }
    return v.trim();
  };
  const fields = (v, path, keys) => {
    if (!isObj(v)) {
      err(path, "항목이 없어요");
      return null;
    }
    return Object.fromEntries(keys.map((k) => [k, str(v[k], `${path}.${k}`)]));
  };
  const list = (v, path, min, max, item) => {
    if (!Array.isArray(v)) {
      err(path, "목록이 아니에요");
      return [];
    }
    if (v.length < min) {
      err(path, `${min}개 이상이어야 해요`);
      return [];
    }
    return v.slice(0, max).map((x, i) => item(x, `${path}.${i}`));
  };
  const finish = (value) => {
    if (!errors.length) {
      const banned = findBannedTerms(value);
      if (banned.length) err("(전체)", `금지 표현: ${banned.join(", ")}`);
    }
    return errors.length ? { ok: false, errors } : { ok: true, value };
  };
  return { err, str, fields, list, finish };
}

function scores(c, v) {
  const out = {};
  if (!isObj(v)) {
    c.err("keywordScores", "항목이 없어요");
    return out;
  }
  for (const k of KEYWORDS) {
    const raw = v[k];
    const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
    if (typeof n !== "number" || !Number.isFinite(n)) c.err(`keywordScores.${k}`, "숫자가 없어요");
    else if (n < 0 || n > 100) c.err(`keywordScores.${k}`, "0~100 밖이에요");
    else out[k] = Math.round(n);
  }
  return out;
}

function faceShape(c, v) {
  const s = typeof v === "string" ? v.trim() : "";
  const shape = FACE_SHAPES.includes(s) ? s : FACE_SHAPES.includes(s + "형") ? s + "형" : null;
  if (!shape) c.err("faceShape", "목록에 없는 얼굴형이에요");
  return shape;
}

export function validateAnalysis(obj) {
  const c = checker();
  if (!isObj(obj)) return { ok: false, errors: ["(전체): 객체가 아니에요"] };
  return c.finish({
    photoIssues: c.list(obj.photoIssues ?? [], "photoIssues", 0, 5, c.str),
    faceShape: faceShape(c, obj.faceShape),
    faceShapeReason: c.str(obj.faceShapeReason, "faceShapeReason"),
    ratioNotes: c.fields(obj.ratioNotes, "ratioNotes", ["midLower", "eyeGap", "jawCheek", "faceHW"]),
    features: c.fields(obj.features, "features", ["eyes", "brows", "nose", "lips", "jaw", "forehead", "profile"]),
    keywordScores: scores(c, obj.keywordScores),
    firstImpression: c.str(obj.firstImpression, "firstImpression"),
    typeDescription: c.str(obj.typeDescription, "typeDescription"),
    charms: c.list(obj.charms, "charms", 3, 3, (x, p) => c.fields(x, p, ["title", "body"])),
    hairObservation: c.str(obj.hairObservation, "hairObservation"),
  });
}

function hairPlan(c, v, path) {
  if (!isObj(v)) {
    c.err(path, "항목이 없어요");
    return null;
  }
  const s = (k) => c.str(v[k], `${path}.${k}`);
  return {
    name: s("name"),
    length: c.fields(v.length, `${path}.length`, ["top", "sides", "back"]),
    parting: s("parting"),
    fringe: s("fringe"),
    perm: s("perm"),
    styling: s("styling"),
    avoid: s("avoid"),
    avoidReason: s("avoidReason"),
    barberScript: s("barberScript"),
  };
}

export function validateGuide(obj, { wearsGlasses } = {}) {
  const c = checker();
  if (!isObj(obj)) return { ok: false, errors: ["(전체): 객체가 아니에요"] };
  return c.finish({
    hairForFace: hairPlan(c, obj.hairForFace, "hairForFace"),
    hairForGoal: hairPlan(c, obj.hairForGoal, "hairForGoal"),
    brows: c.fields(obj.brows, "brows", ["shape", "thickness", "trim"]),
    glasses: wearsGlasses ? c.fields(obj.glasses, "glasses", ["frameShape", "thickness", "color", "why"]) : null,
    beard: c.str(obj.beard, "beard"),
    skin: c.list(obj.skin, "skin", 2, 3, c.str),
  });
}

export function validateMuse(obj) {
  const c = checker();
  if (!isObj(obj)) return { ok: false, errors: ["(전체): 객체가 아니에요"] };
  return c.finish({ people: c.list(obj.people, "people", 2, 3, (x, p) => c.fields(x, p, ["name", "reason"])) });
}

export function validateProfileNotes(obj) {
  const c = checker();
  if (!isObj(obj)) return { ok: false, errors: ["(전체): 객체가 아니에요"] };
  return c.finish({
    profile: c.str(obj.profile, "profile"),
    photoIssues: c.list(obj.photoIssues ?? [], "photoIssues", 0, 5, c.str),
  });
}
