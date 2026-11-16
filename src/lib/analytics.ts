import type { Expense, Stage } from "@/lib/data";

export type StageSlice = { id: string; name: string; total: number; share: number };

/** Stages with positive spend, sorted desc, with percent share of total. */
export function stageSlices(stages: Stage[], expenses: Expense[]): StageSlice[] {
  const sums = new Map<string, number>();
  for (const e of expenses) sums.set(e.stage_id, (sums.get(e.stage_id) ?? 0) + e.amount_kopecks);
  const total = [...sums.values()].reduce((a, b) => a + b, 0);
  return stages
    .map((s) => ({ id: s.id, name: s.name, total: sums.get(s.id) ?? 0 }))
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((s) => ({ ...s, share: total > 0 ? (s.total / total) * 100 : 0 }));
}

export function expenseYears(expenses: Expense[]): number[] {
  return [...new Set(expenses.map((e) => Number(e.spent_on.slice(0, 4))))].sort((a, b) => a - b);
}

export const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
export const MONTHS_FULL = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

export function monthlyTotals(expenses: Expense[], year: number) {
  const arr = MONTHS.map((label, i) => ({ label, period: `${MONTHS_FULL[i]} ${year}`, total: 0 }));
  for (const e of expenses) {
    if (Number(e.spent_on.slice(0, 4)) !== year) continue;
    arr[Number(e.spent_on.slice(5, 7)) - 1]!.total += e.amount_kopecks;
  }
  return arr;
}

export function yearlyTotals(expenses: Expense[]) {
  const sums = new Map<number, number>();
  for (const e of expenses) {
    const y = Number(e.spent_on.slice(0, 4));
    sums.set(y, (sums.get(y) ?? 0) + e.amount_kopecks);
  }
  return [...sums.entries()].sort((a, b) => a[0] - b[0]).map(([y, total]) => ({ label: String(y), period: `${y} год`, total }));
}
