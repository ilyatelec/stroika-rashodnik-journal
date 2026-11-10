import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Project = Tables<"projects">;
export type Stage = Tables<"stages">;
export type Expense = Tables<"expenses">;

export const DEFAULT_STAGES = [
  "Фундамент",
  "Металлокаркас",
  "Стены",
  "Сэндвич-панели",
  "Кровля",
  "Ворота",
  "Электрика",
  "Прочие расходы",
];

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

export const projectsQuery = () =>
  queryOptions({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: true });
      fail(error);
      return data ?? [];
    },
  });

export const stagesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["stages", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stages")
        .select("*")
        .eq("project_id", projectId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      fail(error);
      return data ?? [];
    },
  });

export const expensesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["expenses", projectId],
    queryFn: async () => {
      const all: Expense[] = [];
      const page = 1000;
      for (let from = 0; ; from += page) {
        const { data, error } = await supabase
          .from("expenses")
          .select("*")
          .eq("project_id", projectId)
          .order("spent_on", { ascending: false })
          .order("created_at", { ascending: false })
          .range(from, from + page - 1);
        fail(error);
        all.push(...(data ?? []));
        if (!data || data.length < page) break;
      }
      return all;
    },
  });

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; stages: string[] }) => {
      const { data, error } = await supabase.rpc("create_project", {
        _name: input.name,
        _stages: input.stages,
      });
      fail(error);
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useRenameProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; name: string }) => {
      const { error } = await supabase
        .from("projects")
        .update({ name: input.name })
        .eq("id", input.id);
      fail(error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useSaveStage(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string | undefined; name: string; position?: number | undefined }) => {
      if (input.id) {
        const { error } = await supabase
          .from("stages")
          .update({ name: input.name })
          .eq("id", input.id);
        fail(error);
      } else {
        const { error } = await supabase
          .from("stages")
          .insert({ project_id: projectId, name: input.name, position: input.position ?? 0 });
        fail(error);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stages", projectId] }),
  });
}

export function useDeleteStage(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stages").delete().eq("id", id);
      if (error?.code === "23503") throw new Error("У этапа есть записи — сначала перенесите или удалите их.");
      fail(error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stages", projectId] }),
  });
}

export type ExpenseInput = {
  id?: string | undefined;
  stage_id: string;
  spent_on: string;
  title: string;
  note: string | null;
  amount_kopecks: number;
  quantity: number | null;
  unit: string | null;
  unit_price_kopecks: number | null;
};

export function useSaveExpense(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: ExpenseInput) => {
      if (id) {
        const { error } = await supabase.from("expenses").update(values).eq("id", id);
        fail(error);
      } else {
        const { error } = await supabase
          .from("expenses")
          .insert({ ...values, project_id: projectId });
        fail(error);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expenses", projectId] }),
  });
}

export function useDeleteExpense(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      fail(error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expenses", projectId] }),
  });
}

/** Today's date in the user's local timezone as YYYY-MM-DD. */
export function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export function stageTotals(stages: Stage[], expenses: Expense[]) {
  const sums = new Map<string, { total: number; count: number }>();
  for (const e of expenses) {
    const s = sums.get(e.stage_id) ?? { total: 0, count: 0 };
    s.total += e.amount_kopecks;
    s.count += 1;
    sums.set(e.stage_id, s);
  }
  return stages.map((stage) => ({
    stage,
    total: sums.get(stage.id)?.total ?? 0,
    count: sums.get(stage.id)?.count ?? 0,
  }));
}
