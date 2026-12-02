import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { Check, ChevronDown, HardHat, Layers, LogOut, Pencil, Plus, Settings } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpenseDialog } from "@/components/ExpenseDialog";
import { ExpenseAnalytics } from "@/components/ExpenseAnalytics";
import { Journal } from "@/components/Journal";
import { NewProjectDialog, NewProjectForm, RenameProjectDialog } from "@/components/ProjectDialogs";
import { StagesDialog } from "@/components/StagesDialog";
import { TelegramSettings } from "@/components/TelegramSettings";
import { expensesQuery, projectsQuery, stageTotals, stagesQuery, type Expense } from "@/lib/data";
import { downloadExpensesXlsx } from "@/lib/excel";
import { formatRub } from "@/lib/money";
import { cn } from "@/lib/utils";

const LAST_PROJECT_KEY = "construction-cost:last-project";

export const Route = createFileRoute("/_authenticated/")({
  validateSearch: z.object({ p: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Стоимость строительства — учёт расходов по объектам" },
      { name: "description", content: "Фактические расходы на строительство: этапы, журнал, итоги и выгрузка в Excel." },
      { property: "og:title", content: "Стоимость строительства — учёт расходов по объектам" },
      { property: "og:description", content: "Фактические расходы на строительство: этапы, журнал, итоги и выгрузка в Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery()),
  pendingComponent: () => (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-40 w-full" />
    </div>
  ),
  component: HomePage,
});

function HomePage() {
  const { user } = Route.useRouteContext();
  const { p } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const queryClient = useQueryClient();
  const { data: projects } = useSuspenseQuery(projectsQuery());
  const [stored, setStored] = useState<string | null>(null);

  useEffect(() => {
    setStored(localStorage.getItem(LAST_PROJECT_KEY));
  }, []);

  const project =
    projects.find((x) => x.id === p) ?? projects.find((x) => x.id === stored) ?? projects[0] ?? null;

  useEffect(() => {
    if (project) localStorage.setItem(LAST_PROJECT_KEY, project.id);
  }, [project]);

  const selectProject = (id: string) => navigate({ search: { p: id }, replace: true });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const [newOpen, setNewOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-4 sm:pt-6">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-graphite">
          <HardHat className="size-5 text-primary" />
        </div>
        <p className="label-caps mr-auto truncate">Стоимость строительства</p>
        <span className="hidden truncate text-xs text-muted-foreground sm:inline">{user.email}</span>
        <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} aria-label="Настройки">
          <Settings /> <span className="max-sm:hidden">Настройки</span>
        </Button>
        <TelegramSettings open={settingsOpen} onOpenChange={setSettingsOpen} />
        <Button variant="ghost" size="sm" onClick={() => void signOut()} aria-label="Выйти">
          <LogOut /> <span className="max-sm:hidden">Выйти</span>
        </Button>
      </header>

      {!project ? (
        <main className="mx-auto max-w-lg px-4 py-10">
          <div className="glass-panel overflow-hidden rounded-xl">
            <div className="hazard-stripe h-1.5" />
            <div className="p-6">
              <h1 className="text-2xl font-bold">Создайте первый объект</h1>
              <p className="mb-5 mt-1 text-sm text-muted-foreground">
                Укажите название — мы предложим стандартные этапы строительства.
              </p>
              <NewProjectForm onCreated={selectProject} />
            </div>
          </div>
        </main>
      ) : (
        <>
          <ProjectView
            key={project.id}
            project={project}
            switcher={
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="group flex min-w-0 max-w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <h1 className="truncate text-2xl font-bold sm:text-3xl">{project.name}</h1>
                    <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72 max-w-[calc(100vw-2rem)]">
                  <DropdownMenuLabel className="label-caps">Объекты</DropdownMenuLabel>
                  {projects.map((x) => (
                    <DropdownMenuItem key={x.id} onSelect={() => selectProject(x.id)} className="gap-2">
                      <Check className={cn("size-4", x.id === project.id ? "text-primary" : "opacity-0")} />
                      <span className="truncate">{x.name}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setRenameOpen(true)} className="gap-2">
                    <Pencil className="size-4" /> Переименовать объект
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setNewOpen(true)} className="gap-2">
                    <Plus className="size-4" /> Новый объект
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
          <NewProjectDialog open={newOpen} onOpenChange={setNewOpen} onCreated={selectProject} />
          {renameOpen && (
            <RenameProjectDialog open={renameOpen} onOpenChange={setRenameOpen} project={project} />
          )}
        </>
      )}
    </div>
  );
}

type FormState = { key: number; expense?: Expense } | null;

function ProjectView({ project, switcher }: { project: { id: string; name: string }; switcher: ReactNode }) {
  const stagesQ = useQuery(stagesQuery(project.id));
  const expensesQ = useQuery(expensesQuery(project.id));
  const stages = stagesQ.data ?? [];
  const expenses = expensesQ.data ?? [];
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState<FormState>(null);
  const [lastStage, setLastStage] = useState<string | undefined>();
  const [stagesOpen, setStagesOpen] = useState(false);

  const total = useMemo(() => expenses.reduce((s, e) => s + e.amount_kopecks, 0), [expenses]);
  const totals = useMemo(() => stageTotals(stages, expenses), [stages, expenses]);
  const counts = useMemo(() => new Map(totals.map((t) => [t.stage.id, t.count])), [totals]);
  const loading = stagesQ.isPending || expensesQ.isPending;
  const loadError = stagesQ.error ?? expensesQ.error;

  // Reset filter if the filtered stage disappears.
  useEffect(() => {
    if (filter !== "all" && stagesQ.data && !stagesQ.data.some((s) => s.id === filter)) setFilter("all");
  }, [filter, stagesQ.data]);

  const openNew = () => {
    if (stages.length === 0) {
      setStagesOpen(true);
      return;
    }
    setForm({ key: Date.now() });
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-3 sm:space-y-6">
      <div className="min-w-0">{switcher}</div>

      {loadError && (
        <div className="surface-panel flex flex-wrap items-center gap-3 rounded-lg px-4 py-3 text-sm">
          <span className="text-destructive">Не удалось загрузить данные.</span>
          <Button size="sm" variant="outline" onClick={() => { void stagesQ.refetch(); void expensesQ.refetch(); }}>
            Повторить
          </Button>
        </div>
      )}

      {/* Total */}
      <section className="glass-panel relative overflow-hidden rounded-xl p-5 sm:p-7">
        <div className="hazard-stripe absolute inset-y-0 left-0 w-1.5" />
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 pl-2">
            <p className="label-caps">Всего потрачено</p>
            {loading ? (
              <Skeleton className="mt-2 h-14 w-64" />
            ) : (
              <p className="num mt-1 break-words font-display text-5xl font-bold leading-none tracking-tight text-foreground sm:text-7xl">
                {formatRub(total)}
              </p>
            )}
            <p className="mt-3 text-sm text-muted-foreground">
              {expenses.length} {plural(expenses.length, "запись", "записи", "записей")} · {stages.length}{" "}
              {plural(stages.length, "этап", "этапа", "этапов")}
            </p>
          </div>
          <Button variant="hero" size="xl" className="h-14 px-7 text-base sm:shrink-0" onClick={openNew} disabled={loading}>
            <Plus className="size-5" /> Добавить расход
          </Button>
        </div>
      </section>

      {/* Stage totals */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Итоги по этапам</h2>
          <Button variant="ghost" size="sm" onClick={() => setStagesOpen(true)}>
            <Layers /> Этапы
          </Button>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {totals.map(({ stage, total: t, count }) => {
              const active = filter === stage.id;
              const share = total > 0 ? (t / total) * 100 : 0;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setFilter(active ? "all" : stage.id)}
                  aria-pressed={active}
                  className={cn(
                    "glass-panel min-w-0 rounded-lg p-3 text-left transition-colors sm:p-4",
                    active && "ring-2 ring-primary",
                    count === 0 && "opacity-75",
                  )}
                >
                  <p className="truncate text-sm font-medium text-graphite">{stage.name}</p>
                  <p className="num mt-1 truncate font-display text-lg font-bold sm:text-xl">{formatRub(t)}</p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-graphite/10">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                  </div>
                  <p className="num mt-1.5 text-xs text-muted-foreground">
                    {count} {plural(count, "запись", "записи", "записей")}
                  </p>
                </button>
              );
            })}
            {totals.length === 0 && (
              <p className="col-span-full text-sm text-muted-foreground">
                У объекта нет этапов. Добавьте их кнопкой «Этапы».
              </p>
            )}
          </div>
        )}
      </section>

      {!loading && <ExpenseAnalytics stages={stages} expenses={expenses} />}

      {/* Journal */}
      {loading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <Journal
          projectId={project.id}
          stages={stages}
          expenses={expenses}
          filter={filter}
          onFilterChange={setFilter}
          onEdit={(expense) => setForm({ key: Date.now(), expense })}
          onAdd={openNew}
          onExport={() => downloadExpensesXlsx(project.name, stages, expenses)}
        />
      )}

      {form && (
        <ExpenseDialog
          key={form.key}
          open
          onOpenChange={(v) => !v && setForm(null)}
          projectId={project.id}
          stages={stages}
          expense={form.expense}
          defaultStageId={filter !== "all" ? filter : lastStage}
          onSaved={setLastStage}
        />
      )}
      <StagesDialog
        open={stagesOpen}
        onOpenChange={setStagesOpen}
        projectId={project.id}
        stages={stages}
        counts={counts}
      />
    </main>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
