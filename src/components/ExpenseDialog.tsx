import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Calculator, Loader2, PencilLine, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { todayISO, useDeleteExpense, useSaveExpense, type Expense, type Stage } from "@/lib/data";
import {
  calcAmountKopecks,
  formatQuantity,
  formatRub,
  kopecksToInput,
  parseQuantity,
  parseRublesToKopecks,
  quantityToInput,
} from "@/lib/money";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  stages: Stage[];
  expense?: Expense | undefined;
  defaultStageId?: string | undefined;
  onSaved?: ((stageId: string) => void) | undefined;
};

type ErrKey = "date" | "stage" | "title" | "qty" | "price" | "amount";

const UNIT_SUGGESTIONS = ["шт", "м", "м²", "м³", "кг", "т", "ч", "компл", "л", "уп"];

export function ExpenseDialog({ open, onOpenChange, projectId, stages, expense, defaultStageId, onSaved }: Props) {
  const today = todayISO();
  const [date, setDate] = useState(expense?.spent_on ?? today);
  const [stageId, setStageId] = useState(expense?.stage_id ?? defaultStageId ?? stages[0]?.id ?? "");
  const [title, setTitle] = useState(expense?.title ?? "");
  const [note, setNote] = useState(expense?.note ?? "");
  const [amountStr, setAmountStr] = useState(kopecksToInput(expense?.amount_kopecks));
  const [detailed, setDetailed] = useState(expense?.quantity != null && expense?.unit_price_kopecks != null);
  const [qtyStr, setQtyStr] = useState(quantityToInput(expense?.quantity));
  const [unit, setUnit] = useState(expense?.unit ?? "");
  const [priceStr, setPriceStr] = useState(kopecksToInput(expense?.unit_price_kopecks));
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = useSaveExpense(projectId);
  const del = useDeleteExpense(projectId);

  const qty = parseQuantity(qtyStr);
  const price = parseRublesToKopecks(priceStr);
  const manualAmount = parseRublesToKopecks(amountStr);
  const computed = qty != null && price != null ? calcAmountKopecks(qty, price) : null;
  const amount = detailed ? computed : manualAmount;

  const errors = useMemo(() => {
    const e: Partial<Record<ErrKey, string>> = {};
    if (!date) e.date = "Укажите дату";
    else if (date > today) e.date = "Дата не может быть в будущем";
    if (!stageId) e.stage = "Выберите этап";
    if (!title.trim()) e.title = "Укажите наименование";
    if (detailed) {
      if (qty == null) e.qty = "Введите количество больше нуля";
      if (price == null) e.price = "Введите цену";
    } else if (manualAmount == null) e.amount = "Введите сумму, например 24 500";
    else if (manualAmount === 0) e.amount = "Сумма должна быть больше нуля";
    return e;
  }, [date, today, stageId, title, detailed, qty, price, manualAmount]);

  function enableDetail() {
    if (!priceStr && manualAmount) {
      setQtyStr(qtyStr || "1");
      setPriceStr(amountStr);
    }
    setDetailed(true);
  }

  function disableDetail() {
    if (computed != null) setAmountStr(kopecksToInput(computed));
    setQtyStr("");
    setUnit("");
    setPriceStr("");
    setDetailed(false);
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length > 0 || amount == null) return;
    setSubmitError(null);
    try {
      await save.mutateAsync({
        id: expense?.id,
        stage_id: stageId,
        spent_on: date,
        title: title.trim(),
        note: note.trim() || null,
        amount_kopecks: amount,
        quantity: detailed ? qty : null,
        unit: detailed ? unit.trim() || null : null,
        unit_price_kopecks: detailed ? price : null,
      });
      toast.success(expense ? "Изменения сохранены" : "Расход добавлен", { description: `${title.trim()} — ${formatRub(amount)}` });
      onSaved?.(stageId);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSubmitError(
        msg.toLowerCase().includes("fetch")
          ? "Нет связи с сервером. Данные в форме сохранены — повторите попытку."
          : `Не удалось сохранить: ${msg}`,
      );
    }
  }

  async function doDelete() {
    if (!expense) return;
    try {
      await del.mutateAsync(expense.id);
      toast.success("Запись удалена");
      setConfirmDelete(false);
      onOpenChange(false);
    } catch (err) {
      toast.error("Не удалось удалить запись", {
        description: err instanceof Error ? err.message : String(err),
        action: { label: "Повторить", onClick: () => void doDelete() },
      });
    }
  }

  const err = (k: ErrKey) => (showErrors ? errors[k] : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden p-0 sm:max-h-[92dvh] sm:max-w-xl sm:rounded-xl max-sm:inset-0 max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 bg-card"
        onOpenAutoFocus={(e) => {
          if (expense) e.preventDefault();
        }}
      >
        <div className="hazard-stripe h-1 shrink-0" />
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4 text-left">
          <DialogTitle className="font-display text-xl text-graphite">
            {expense ? "Редактировать расход" : "Новый расход"}
          </DialogTitle>
          <DialogDescription className="sr-only">Дата, этап, наименование и сумма расхода</DialogDescription>
        </DialogHeader>

        <form id="expense-form" onSubmit={submit} className="flex-1 space-y-4 overflow-y-auto px-5 py-5" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Дата" htmlFor="ex-date" error={err("date")}>
              <Input
                id="ex-date"
                type="date"
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-11 bg-card"
              />
            </Field>
            <Field label="Этап" error={err("stage")}>
              <Select value={stageId} onValueChange={setStageId}>
                <SelectTrigger className="h-11 bg-card" aria-label="Этап">
                  <SelectValue placeholder="Выберите" />
                </SelectTrigger>
                <SelectContent>
                  {stages.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field label="Наименование" htmlFor="ex-title" error={err("title")}>
            <Input
              id="ex-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например, Арматура"
              className="h-11 bg-card"
              autoComplete="off"
              enterKeyHint="next"
            />
          </Field>

          <Field label="Уточнение" htmlFor="ex-note" hint="необязательно">
            <Input
              id="ex-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Например, Котлован"
              className="h-11 bg-card"
              autoComplete="off"
            />
          </Field>

          {!detailed ? (
            <div className="space-y-2">
              <Field label="Общая сумма, ₽" htmlFor="ex-amount" error={err("amount")}>
                <div className="relative">
                  <Input
                    id="ex-amount"
                    inputMode="decimal"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="24 500"
                    className="num h-14 bg-card pr-10 text-2xl font-semibold md:text-2xl"
                    autoComplete="off"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xl text-muted-foreground">₽</span>
                </div>
              </Field>
              <Button type="button" variant="outline" className="h-11 w-full border-dashed" onClick={enableDetail}>
                <Calculator /> Рассчитать по количеству
              </Button>
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-border-strong/50 bg-muted/60 p-3">
              <div className="flex items-center justify-between">
                <p className="label-caps">Расчёт по количеству</p>
                <Button type="button" variant="ghost" size="sm" onClick={disableDetail}>
                  <PencilLine /> Ввести сумму вручную
                </Button>
              </div>
              <div className="grid grid-cols-[1fr_6.5rem] gap-3">
                <Field label="Количество" htmlFor="ex-qty" error={err("qty")}>
                  <Input
                    id="ex-qty"
                    inputMode="decimal"
                    value={qtyStr}
                    onChange={(e) => setQtyStr(e.target.value)}
                    placeholder="3"
                    className="num h-11 bg-card"
                    autoComplete="off"
                  />
                </Field>
                <Field label="Ед. изм." htmlFor="ex-unit">
                  <Input
                    id="ex-unit"
                    list="unit-suggestions"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="ч"
                    className="h-11 bg-card"
                    autoComplete="off"
                  />
                  <datalist id="unit-suggestions">
                    {UNIT_SUGGESTIONS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </Field>
              </div>
              <Field label="Цена за единицу, ₽" htmlFor="ex-price" error={err("price")}>
                <Input
                  id="ex-price"
                  inputMode="decimal"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="2 500"
                  className="num h-11 bg-card"
                  autoComplete="off"
                />
              </Field>
              <div className="rounded-md border border-border bg-card px-3 py-3">
                <p className="label-caps">Сумма</p>
                {computed != null && qty != null && price != null ? (
                  <p className="num mt-1 flex flex-wrap items-baseline gap-x-2 text-muted-foreground">
                    <span>
                      {formatQuantity(qty)}
                      {unit.trim() ? ` ${unit.trim()}` : ""} × {formatRub(price)} =
                    </span>
                    <span className="font-display text-2xl font-bold text-foreground">{formatRub(computed)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">Введите количество и цену</p>
                )}
              </div>
            </div>
          )}

          {submitError && (
            <Alert variant="destructive" className="bg-card">
              <AlertDescription className="flex flex-col gap-2">
                <span>{submitError}</span>
                <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => void submit()}>
                  <RotateCcw /> Повторить
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </form>

        <div className="flex shrink-0 items-center gap-2 border-t border-border bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {expense && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-12 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
              aria-label="Удалить запись"
            >
              <Trash2 className="size-5" />
            </Button>
          )}
          <Button type="button" variant="outline" size="xl" className="max-sm:hidden" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" form="expense-form" variant="hero" size="xl" className="flex-1" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            Сохранить{amount != null && amount > 0 ? ` · ${formatRub(amount)}` : ""}
          </Button>
        </div>
      </DialogContent>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить запись?</AlertDialogTitle>
            <AlertDialogDescription>
              «{expense?.title}» на {expense ? formatRub(expense.amount_kopecks) : ""} будет удалена без возможности восстановления.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void doDelete();
              }}
            >
              {del.isPending && <Loader2 className="animate-spin" />}
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string | undefined;
  error?: string | undefined;
  hint?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-graphite">
        {label}
        {hint && <span className="ml-1 font-normal text-muted-foreground">· {hint}</span>}
      </Label>
      {children}
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
