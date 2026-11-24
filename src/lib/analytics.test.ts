import { describe, expect, it } from "vitest";
import { allTimeMonthlyTotals, monthlyTotals, stageSlices, yearlyTotals } from "./analytics";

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
  it("shows only months that have expenses, in chronological order", () => {
    const months = allTimeMonthlyTotals([ex("a", "2026-02-12", 100), ex("a", "2025-08-23", 200)]);
    expect(months.map((m) => m.period)).toEqual(["Август 2025", "Февраль 2026"]);
  });
  it("skips months without expenses instead of drawing zero columns", () => {
    const months = allTimeMonthlyTotals([ex("a", "2025-08-01", 125), ex("a", "2025-11-01", 250)]);
    expect(months.map((m) => m.total)).toEqual([125, 250]);
    expect(months.map((m) => m.label)).toEqual(["авг", "ноя"]);
    expect(months.some((m) => m.total === 0)).toBe(false);
  });
  it("sums by expense date and keeps the same month in different years separate", () => {
    const months = allTimeMonthlyTotals([ex("a", "2025-08-01", 101), ex("b", "2025-08-31", 202), ex("a", "2026-08-01", 404)]);
    expect(months.map((m) => m.total)).toEqual([303, 404]);
    expect(months.map((m) => m.period)).toEqual(["Август 2025", "Август 2026"]);
  });
  it("marks the year above the first month of each year group", () => {
    const months = allTimeMonthlyTotals([ex("a", "2025-08-01", 1), ex("a", "2026-02-01", 2)]);
    expect(months.filter((m) => m.yearStart).map((m) => [m.label, m.year])).toEqual([["авг", 2025], ["фев", 2026]]);
  });
  it("marks January only when it has expenses", () => {
    const months = allTimeMonthlyTotals([ex("a", "2025-12-01", 1), ex("a", "2026-01-15", 2), ex("a", "2026-03-01", 3)]);
    expect(months.map((m) => [m.label, m.yearStart])).toEqual([["дек", true], ["янв", true], ["мар", false]]);
  });
  it("has no columns when empty and one column for a single month", () => {
    expect(allTimeMonthlyTotals([])).toEqual([]);
    expect(allTimeMonthlyTotals([ex("a", "2026-02-01", 123)])).toEqual([
      { label: "фев", period: "Февраль 2026", year: 2026, yearStart: true, total: 123 },
    ]);
  });
  it("recomputes the range and totals after adding, editing and deleting", () => {
    const original = [ex("a", "2025-08-01", 100)];
    expect(allTimeMonthlyTotals([...original, ex("a", "2025-10-01", 200)]).map((m) => m.total)).toEqual([100, 200]);
    expect(allTimeMonthlyTotals([ex("a", "2025-09-01", 300)]).map((m) => m.total)).toEqual([300]);
    expect(allTimeMonthlyTotals(original.slice(1))).toEqual([]);
  });
});
