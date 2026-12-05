import { describe, expect, it } from "vitest";
import { rankPages, rankWorkers, scoreWorker, type SearchWorker } from "../search";

const w = (firstName: string, lastName: string, extra: Partial<SearchWorker> = {}): SearchWorker => ({
  id: `${firstName}-${lastName}`,
  firstName,
  lastName,
  type: "permanent",
  active: true,
  ...extra,
});
const people = [
  w("John", "Banda"),
  w("Joseph", "Mwale", { type: "casual" }),
  w("Mary", "Johnson"),
  w("Jane", "Phiri", { department: "Workshop" }),
  w("Chanda", "Mulenga", { phone: "0971234567", nrc: "123456/10/1" }),
  w("Josephine", "Tembo", { active: false }),
];
const names = (q: string) => rankWorkers(people, q).map((h) => h.title);

describe("worker search", () => {
  it("J brings every name starting with J, first names first", () => {
    expect(names("J")).toEqual(["Jane Phiri", "John Banda", "Joseph Mwale", "Josephine Tembo", "Mary Johnson"]);
  });
  it("narrows as you type", () => {
    expect(names("jo")).toEqual(["John Banda", "Joseph Mwale", "Josephine Tembo", "Mary Johnson"]);
    expect(names("jos")).toEqual(["Joseph Mwale", "Josephine Tembo"]);
    expect(names("john")[0]).toBe("John Banda");
  });
  it("finds surnames and first + surname starts", () => {
    expect(names("banda")).toEqual(["John Banda"]);
    expect(names("jo ba")).toEqual(["John Banda"]);
    expect(names("mulenga chanda")).toEqual(["Chanda Mulenga"]);
  });
  it("finds by department, phone or NRC", () => {
    expect(names("works")).toEqual(["Jane Phiri"]);
    expect(names("0971 234")).toEqual(["Chanda Mulenga"]);
    expect(names("123456")).toEqual(["Chanda Mulenga"]);
  });
  it("puts former workers after current ones and marks them", () => {
    const hits = rankWorkers(people, "jose");
    expect(hits.map((h) => h.title)).toEqual(["Joseph Mwale", "Josephine Tembo"]);
    expect(hits[1].sub).toContain("Former worker");
  });
  it("highlights what was typed", () => {
    expect(rankWorkers(people, "ban")[0].match).toEqual([5, 8]);
    expect(scoreWorker(people[0], "")).toBe(0);
  });
});

describe("page search", () => {
  it("finds pages by what people call them", () => {
    expect(rankPages("zra")[0].href).toBe("/app/returns");
    expect(rankPages("attendance")[0].href).toBe("/app/register");
    expect(rankPages("run")[0].title).toBe("Run payroll");
  });
  it("hides owner-only and writing actions from view-only users", () => {
    expect(rankPages("team", { role: "admin" }).some((h) => h.title === "Team and logins")).toBe(false);
    expect(rankPages("team", { role: "owner" }).some((h) => h.title === "Team and logins")).toBe(true);
    expect(rankPages("add", { role: "viewer" }).some((h) => h.title.startsWith("Add"))).toBe(false);
  });
});
