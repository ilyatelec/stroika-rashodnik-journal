import { useState } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, Loader2, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDate, useDeleteExpense, type Expense, type Stage } from "@/lib/data";
import { formatQuantity, formatRub } from "@/lib/money";

type Props = {
  projectId: string;
  stages: Stage[];
  expenses: Expense[];
  filter: string;
  onFilterChange: (stageId: string) => void;
  onEdit: (e: Expense) => void;
  onAdd: () => void;
  onExport: () => Promise<void>;
};

export function Journal({ projectId, stages, expenses, filter, onFilterChange, onEdit, onAdd, onExport }: Props) {
  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const rows = filter === "all" ? expenses : expenses.filter((e) => e.stage_id === filter);
  const filteredTotal = rows.reduce((s, e) => s + e.amount_kopecks, 0);
  const [exporting, setExporting] = useState(false);
  const [toDelete, setToDelete] = useState<Expense | null>(null);
  const del = useDeleteExpense(projectId);

  async function exportXlsx() {
    setExporting(true);
    try {
      await onExport();
    } catch (err) {
      toast.error("Не удалось сформировать файл", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setExporting(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await del.mutateAsync(toDelete.id);
      toast.success("Запись удалена");
      setToDelete(null);
    } catch (err) {
      toast.error("Не удалось удалить запись", {
        description: err instanceof Error ? err.message : String(err),
        action: { label: "Повторить", onClick: () => void confirmDelete() },
      });
    }
  }

  const detail = (e: Expense) =>
    e.quantity != null && e.unit_price_kopecks != null
      ? `${formatQuantity(e.quantity)}${e.unit ? ` ${e.unit}` : ""} × ${formatRub(e.unit_price_kopecks)}`
      : null;

  return (
    <section className="surface-panel overflow-hidden rounded-xl">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="mr-auto flex items-baseline gap-2">
          <h2 className="text-lg font-semibold">Журнал расходов</h2>
          <span className="num text-sm text-muted-foreground">{expenses.length}</span>
        </div>
        <Button variant="outline" size="sm" className="h-9" onClick={() => void exportXlsx()} disabled={exporting || expenses.length === 0}>
          {exporting ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
          Скачать Excel
        </Button>
      </header>

      {expenses.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft">
            <ReceiptText className="size-7 text-primary" />
          </div>
          <p className="font-display text-lg font-semibold text-graphite">Расходов пока нет</p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">
            Записывайте покупки и работы — итоги по этапам посчитаются сами.
          </p>
          <Button variant="hero" size="xl" className="mt-5" onClick={onAdd}>
            <Plus /> Добавить первый расход
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/50 px-4 py-2.5 sm:px-5">
            <Select value={filter} onValueChange={onFilterChange}>
              <SelectTrigger className="h-9 w-full bg-card sm:w-60" aria-label="Фильтр по этапу">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все этапы</SelectItem>
                {stages.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {filter !== "all" && (
              <p className="num text-sm text-muted-foreground">
                {rows.length} зап. · <b className="text-foreground">{formatRub(filteredTotal)}</b>
              </p>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">По этому этапу записей нет.</p>
          ) : (
            <>
              {/* Desktop table */}
              <table className="hidden w-full text-sm md:table">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="label-caps px-5 py-2.5 font-semibold">Дата</th>
                    <th className="label-caps px-3 py-2.5 font-semibold">Наименование</th>
                    <th className="label-caps px-3 py-2.5 font-semibold">Этап</th>
                    <th className="label-caps px-3 py-2.5 text-right font-semibold">Сумма</th>
                    <th className="w-24 px-3" aria-label="Действия" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr
                      key={e.id}
                      className="group cursor-pointer border-b border-border/70 last:border-0 hover:bg-accent/60"
                      onClick={() => onEdit(e)}
                    >
                      <td className="num whitespace-nowrap px-5 py-3 text-muted-foreground">{formatDate(e.spent_on)}</td>
                      <td className="px-3 py-3">
                        <p className="font-medium">{e.title}</p>
                        {(e.note || detail(e)) && (
                          <p className="num text-xs text-muted-foreground">
                            {[e.note, detail(e)].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{stageName.get(e.stage_id)}</td>
                      <td className="num whitespace-nowrap px-3 py-3 text-right font-semibold">{formatRub(e.amount_kopecks)}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1 opacity-60 group-hover:opacity-100">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label="Редактировать"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              onEdit(e);
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 hover:bg-destructive/10 hover:text-destructive"
                            aria-label="Удалить"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setToDelete(e);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile cards */}
              <ul className="divide-y divide-border/70 md:hidden">
                {rows.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      className="w-full px-4 py-3 text-left active:bg-accent/60"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="min-w-0 truncate font-medium">{e.title}</p>
                        <p className="num shrink-0 font-semibold">{formatRub(e.amount_kopecks)}</p>
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                        <p className="min-w-0 truncate">
                          {stageName.get(e.stage_id)}
                          {e.note ? ` · ${e.note}` : ""}
                        </p>
                        <p className="num shrink-0">{formatDate(e.spent_on)}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить запись?</AlertDialogTitle>
            <AlertDialogDescription>
              «{toDelete?.title}» на {toDelete ? formatRub(toDelete.amount_kopecks) : ""} будет удалена без возможности
              восстановления.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(ev) => {
                ev.preventDefault();
                void confirmDelete();
              }}
            >
              {del.isPending && <Loader2 className="animate-spin" />}
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
