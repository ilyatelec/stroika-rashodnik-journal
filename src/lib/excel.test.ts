import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildExpensesWorkbook } from "./excel";
import type { Expense, Stage } from "./data";

const stage = (id: string, name: string): Stage =>
  ({ id, name, project_id: "p", user_id: "u", position: 0, created_at: "" }) as Stage;
const expense = (over: Partial<Expense>): Expense =>
  ({
    id: Math.random().toString(),
    project_id: "p",
    user_id: "u",
    stage_id: "s1",
    spent_on: "2026-11-10",
    title: "Арматура",
    note: null,
    amount_kopecks: 2_450_000,
    quantity: null,
    unit: null,
    unit_price_kopecks: null,
    created_at: "",
    updated_at: "",
    ...over,
  }) as Expense;

describe("Excel export", () => {
  const stages = [stage("s1", "Фундамент"), stage("s2", "Электрика")];
  const expenses = [
    expense({}),
    expense({ stage_id: "s2", title: "Электрик", quantity: 3, unit: "ч", unit_price_kopecks: 250_000, amount_kopecks: 750_000 }),
  ];
  const wb = buildExpensesWorkbook(XLSX, stages, expenses);

  it("has sheets «Расходы» and «Итоги по этапам»", () => {
    expect(wb.SheetNames).toEqual(["Расходы", "Итоги по этапам"]);
  });

  it("writes amounts as numbers and leaves missing detail cells empty", () => {
    const ws = wb.Sheets["Расходы"]!;
    expect(ws["H2"]).toMatchObject({ t: "n", v: 24500 });
    expect(ws["E2"]).toBeUndefined();
    expect(ws["G2"]).toBeUndefined();
    expect(ws["E3"]).toMatchObject({ t: "n", v: 3 });
    expect(ws["G3"]).toMatchObject({ t: "n", v: 2500 });
    expect(ws["H3"]).toMatchObject({ t: "n", v: 7500 });
  });

  it("summarises by stage with a grand total", () => {
    const ws = wb.Sheets["Итоги по этапам"]!;
    expect(XLSX.utils.sheet_to_json(ws, { header: 1 })).toEqual([
      ["Этап", "Сумма"],
      ["Фундамент", 24500],
      ["Электрика", 7500],
      ["Итого", 32000],
    ]);
  });
});
