// Turns a stored report (and its person) into what the report screen shows, section by section.
import { COPY } from "./constants.js";
import { displayRatios } from "./measure.js";
import { topKeywords, guideTwoMode } from "./type-name.js";

const pad = (v) => String(v).padStart(2, "0");

export function localDateString(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function reportFilename(name, date) {
  const safe = String(name ?? "").trim().replace(/[\\/:*?"<>|\s]+/g, "_") || "가족";
  return `리포트_${safe}_${localDateString(date)}.png`;
}

export function buildReportModel({ person, report }) {
  const a = report?.analysis;
  if (!a) throw new Error("report has no analysis");
  const input = report.input ?? {};
  const top2 = topKeywords(a.keywordScores);
  const wanted = input.wanted ?? [];
  const goalMode = guideTwoMode(wanted, top2);
  const g = report.guide ?? null;
  const missing = ["guide", "muse"].filter((k) => !report[k]);
  const tier = (k) => (report[k] && report.tiers?.[k]) || "-";
  const m = report.measurements ?? null;
  const reason = report.measureFailReason;

  return {
    title: {
      name: String(person?.name ?? "").trim() || "가족",
      age: input.age ?? person?.age ?? null,
      date: localDateString(new Date(report.createdAt)),
      typeName: report.typeName,
      firstImpression: a.firstImpression,
      typeDescription: a.typeDescription,
      scores: a.keywordScores,
      top2,
    },
    charms: a.charms,
    face: {
      shape: a.faceShape,
      shapeReason: a.faceShapeReason,
      measured: !!m,
      ratios: displayRatios(m),
      measureNote: m ? null : COPY.noMeasure + (reason ? " · " + reason : ""),
      ratioNotes: a.ratioNotes,
      features: a.features,
      photoIssues: [...new Set([...(a.photoIssues ?? []), ...(report.quality ?? [])])],
    },
    hair: g && {
      forFace: g.hairForFace,
      forGoal: g.hairForGoal,
      goalMode,
      goalLabel: goalMode === "boost" ? COPY.boostGoal : `${wanted.join("·")} 이미지로 가는 스타일`,
    },
    care: g && {
      brows: g.brows,
      glasses: input.glasses ? g.glasses ?? null : null,
      beard: g.beard,
      skin: g.skin,
    },
    muse: report.muse ? { people: report.muse.people, note: COPY.museNote } : null,
    footer: {
      disclaimer: COPY.disclaimer,
      tiers: `답한 모델: 분석 ${tier("analysis")} · 가이드 ${tier("guide")} · 연예인 ${tier("muse")}`,
    },
    status: missing.length ? "partial" : "complete",
    missing,
  };
}
