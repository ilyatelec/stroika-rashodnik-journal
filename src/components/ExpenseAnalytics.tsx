import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { allTimeMonthlyTotals, expenseYears, monthlyTotals, stageSlices, yearlyTotals } from "@/lib/analytics";
import type { Expense, Stage } from "@/lib/data";
import { formatRub } from "@/lib/money";
import { cn } from "@/lib/utils";

const COLORS = Array.from({ length: 8 }, (_, i) => `var(--chart-${i + 1})`);
const pct = (n: number) => `${n.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
const compact = (k: number) =>
  new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(k / 100);

export function ExpenseAnalytics({ stages, expenses }: { stages: Stage[]; expenses: Expense[] }) {
  const slices = useMemo(() => stageSlices(stages, expenses), [stages, expenses]);
  const total = useMemo(() => slices.reduce((s, x) => s + x.total, 0), [slices]);
  const years = useMemo(() => expenseYears(expenses), [expenses]);
  const lastYear = years[years.length - 1];
  const [mode, setMode] = useState<"month" | "year" | "allMonths">("month");
  const [year, setYear] = useState<number | undefined>(lastYear);
  useEffect(() => {
    if (year === undefined || !years.includes(year)) setYear(lastYear);
  }, [years, year, lastYear]);

  const allMonths = useMemo(() => allTimeMonthlyTotals(expenses), [expenses]);
  const bars = useMemo(
    () => mode === "allMonths" ? allMonths : mode === "year" ? yearlyTotals(expenses) : monthlyTotals(expenses, year ?? lastYear ?? 0),
    [mode, expenses, year, lastYear, allMonths],
  );

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Аналитика расходов</h2>
      {expenses.length === 0 ? (
        <div className="glass-panel rounded-xl p-6 text-center text-sm text-muted-foreground">
          Добавьте расход, чтобы увидеть графики
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="glass-panel min-w-0 rounded-xl p-4 sm:p-5">
            <p className="label-caps mb-3">Расходы по этапам</p>
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
              <div className="relative size-48 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={slices} dataKey="total" nameKey="name" innerRadius="64%" outerRadius="100%"
                      paddingAngle={slices.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                      {slices.map((s, i) => <Cell key={s.id} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Итого</span>
                  <span className="num font-display text-base font-bold leading-tight break-all">{formatRub(total)}</span>
                </div>
              </div>
              <ul className="w-full min-w-0 space-y-2">
                {slices.map((s, i) => (
                  <li key={s.id} className="flex items-start gap-2 text-sm">
                    <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="min-w-0 flex-1 break-words">{s.name}</span>
                    <span className="num shrink-0 text-right">
                      <span className="font-semibold">{formatRub(s.total)}</span>
                      <span className="ml-1.5 text-muted-foreground">{pct(s.share)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="glass-panel min-w-0 rounded-xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <p className="label-caps mr-auto">Расходы по времени</p>
              <div className="flex flex-wrap gap-0.5 rounded-md border border-border p-0.5 text-sm" role="group" aria-label="Период расходов">
                {(["month", "year", "allMonths"] as const).map((m) => (
                  <Button key={m} type="button" variant={mode === m ? "default" : "ghost"} size="sm"
                    aria-pressed={mode === m} onClick={() => setMode(m)}
                    className={cn("px-2.5", mode !== m && "text-muted-foreground")}>
                    {m === "month" ? "По месяцам" : m === "year" ? "По годам" : "По месяцам за всё время"}
                  </Button>
                ))}
              </div>
              {mode === "month" && year !== undefined && (
                <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                  <SelectTrigger className="h-8 w-24" aria-label="Год"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className={cn("min-w-0", mode === "allMonths" && "overflow-x-auto overscroll-x-contain")}
              role={mode === "allMonths" ? "region" : undefined}
              aria-label={mode === "allMonths" ? "Расходы по месяцам за всё время" : undefined}
              tabIndex={mode === "allMonths" ? 0 : undefined}>
              <div className="h-56" style={mode === "allMonths" ? { minWidth: allMonths.length * 44 + 64 } : undefined}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  {mode === "allMonths" && (
                    <XAxis xAxisId="years" dataKey="year" orientation="top" height={24}
                      tickLine={false} axisLine={false} interval={0}
                      tick={({ x, y, index }) => (
                        <text x={x} y={y} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">
                          {allMonths[index]?.yearStart ? allMonths[index]?.year : ""}
                        </text>
                      )} />
                  )}
                  <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis width={60} tickLine={false} axisLine={false} tickFormatter={compact}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip cursor={{ fill: "var(--primary-soft)" }}
                    content={({ active, payload }) => {
                      const d = payload?.[0]?.payload as { period: string; total: number } | undefined;
                      if (!active || !d) return null;
                      return (
                        <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-md">
                          <p className="text-muted-foreground">{d.period}</p>
                          <p className="num font-semibold">{formatRub(d.total)}</p>
                        </div>
                      );
                    }} />
                  <Bar dataKey="total" fill="var(--chart-1)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
