import { describe, expect, it } from "vitest";
import { monthlyTotals, stageSlices, yearlyTotals } from "./analytics";

const st = (id: string) => ({ id, name: id }) as any;
const ex = (stage_id: string, spent_on: string, amount_kopecks: number) => ({ stage_id, spent_on, amount_kopecks }) as any;

describe("analytics", () => {
  it("only positive stages, sorted desc", () => {
    const r = stageSlices([st("Фундамент"), st("Стены"), st("Металлокаркас")], [ex("Фундамент", "2025-01-01", 100), ex("Металлокаркас", "2025-01-01", 300)]);
    expect(r.map((s) => s.id)).toEqual(["Металлокаркас", "Фундамент"]);
    expect(r[0]!.share).toBe(75);
  });
  it("single stage is 100%", () => {
    expect(stageSlices([st("a")], [ex("a", "2025-01-01", 5)])[0]!.share).toBe(100);
  });
  it("12 months incl. zeros, by spent_on", () => {
    const m = monthlyTotals([ex("a", "2025-03-10", 500), ex("a", "2024-03-10", 9)], 2025);
    expect(m).toHaveLength(12);
    expect(m[2]!.total).toBe(500);
    expect(m[0]!.total).toBe(0);
  });
  it("years chronological, only with spend", () => {
    expect(yearlyTotals([ex("a", "2026-01-01", 1), ex("a", "2024-05-01", 2)]).map((y) => y.label)).toEqual(["2024", "2026"]);
  });
});
