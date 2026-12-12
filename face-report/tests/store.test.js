import { test } from "node:test";
import assert from "node:assert/strict";
import { peoplePath, reportsPath, createStore, normalizePerson, auditReports } from "../js/store.js";
import { createFakeDb } from "./helpers/fake-db.js";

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
test("audit ignores the person's own memo", () => {
  assert.deepEqual(auditReports([{ input: { memo: "단점을 보완하고 싶어요" }, analysis: { x: "좋아요" } }]).bannedTerms, []);
});
test("saved bodies are plain JSON", async () => {
  const { db, dump } = createFakeDb(); const s = createStore(db, "u1");
  const id = await s.saveReport({ personId: "p", createdAt: 1, guide: undefined, muse: null });
  const body = dump()[`${reportsPath("u1")}/${id}`];
  assert.ok(!("guide" in body)); assert.equal(body.muse, null);
});
test("reads time out", async () => {
  const s = createStore(createFakeDb({ hangReads: true }).db, "u1", { timeoutMs: 20 });
  await assert.rejects(s.listPeople(), { code: "timeout" });
});
