import type { Expense, Stage } from "./data";
import { stageTotals } from "./data";

const MONEY_FMT = '#,##0.00 "₽"';

type XLSXModule = typeof import("xlsx");

/** Build and download an .xlsx with all expenses of a project. Loaded lazily in the browser. */
export async function downloadExpensesXlsx(projectName: string, stages: Stage[], expenses: Expense[]) {
  const XLSX = await import("xlsx");
  const wb = buildExpensesWorkbook(XLSX, stages, expenses);
  const safeName = projectName.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Объект";
  XLSX.writeFile(wb, `Расходы — ${safeName}.xlsx`);
}

export function buildExpensesWorkbook(XLSX: XLSXModule, stages: Stage[], expenses: Expense[]) {
  const stageName = new Map(stages.map((s) => [s.id, s.name]));

  const header = [
    "Дата",
    "Этап",
    "Наименование",
    "Уточнение",
    "Количество",
    "Единица измерения",
    "Цена за единицу",
    "Сумма",
  ];
  const rows = expenses.map((e) => {
    const [y = 1970, m = 1, d = 1] = e.spent_on.split("-").map(Number);
    return [
      // Excel date serial (days since 1899-12-30), timezone-independent.
      (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000,
      stageName.get(e.stage_id) ?? "",
      e.title,
      e.note ?? null,
      e.quantity ?? null,
      e.unit ?? null,
      e.unit_price_kopecks != null ? e.unit_price_kopecks / 100 : null,
      e.amount_kopecks / 100,
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  for (let r = 1; r <= rows.length; r++) {
    const dateCell = ws[XLSX.utils.encode_cell({ r, c: 0 })];
    if (dateCell) dateCell.z = "dd.mm.yyyy";
    for (const c of [6, 7]) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.t === "n") cell.z = MONEY_FMT;
    }
  }
  ws["!cols"] = [
    { wch: 12 },
    { wch: 18 },
    { wch: 32 },
    { wch: 22 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
  ];

  const totals = stageTotals(stages, expenses);
  const grand = expenses.reduce((s, e) => s + e.amount_kopecks, 0);
  const summary = XLSX.utils.aoa_to_sheet([
    ["Этап", "Сумма"],
    ...totals.map((t) => [t.stage.name, t.total / 100]),
    ["Итого", grand / 100],
  ]);
  for (let r = 1; r <= totals.length + 1; r++) {
    const cell = summary[XLSX.utils.encode_cell({ r, c: 1 })];
    if (cell) cell.z = MONEY_FMT;
  }
  summary["!cols"] = [{ wch: 24 }, { wch: 18 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Расходы");
  XLSX.utils.book_append_sheet(wb, summary, "Итоги по этапам");
  return wb;
}
