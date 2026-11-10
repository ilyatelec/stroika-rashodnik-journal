import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DEFAULT_STAGES, useCreateProject, useRenameProject } from "@/lib/data";

export function NewProjectForm({ onCreated, autoFocus }: { onCreated: (id: string) => void; autoFocus?: boolean }) {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>(DEFAULT_STAGES);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateProject();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Укажите название объекта");
      return;
    }
    setError(null);
    try {
      const id = await create.mutateAsync({
        name: name.trim(),
        stages: DEFAULT_STAGES.filter((s) => selected.includes(s)),
      });
      toast.success("Объект создан");
      onCreated(id);
    } catch (err) {
      setError(`Не удалось создать объект: ${err instanceof Error ? err.message : String(err)}. Повторите попытку.`);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="project-name">Название объекта</Label>
        <Input
          id="project-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Например, Склад на Промышленной"
          className="h-11 bg-card"
          autoFocus={autoFocus}
        />
      </div>
      <div className="space-y-2">
        <p className="label-caps">Начальные этапы</p>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {DEFAULT_STAGES.map((s) => {
            const checked = selected.includes(s);
            return (
              <label
                key={s}
                className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2.5 text-sm hover:border-border-strong"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(v) =>
                    setSelected((prev) => (v ? [...prev, s] : prev.filter((x) => x !== s)))
                  }
                />
                {s}
              </label>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">Этапы можно будет добавить и переименовать позже.</p>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" variant="hero" size="xl" className="w-full" disabled={create.isPending}>
        {create.isPending && <Loader2 className="animate-spin" />}
        Создать объект
      </Button>
    </form>
  );
}

export function NewProjectDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg sm:rounded-xl">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl text-graphite">Новый объект</DialogTitle>
          <DialogDescription>У каждого объекта свои этапы, журнал и итоги.</DialogDescription>
        </DialogHeader>
        {open && (
          <NewProjectForm
            autoFocus
            onCreated={(id) => {
              onOpenChange(false);
              onCreated(id);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RenameProjectDialog({
  open,
  onOpenChange,
  project,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: { id: string; name: string };
}) {
  const [name, setName] = useState(project.name);
  const [error, setError] = useState<string | null>(null);
  const rename = useRenameProject();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Укажите название");
    setError(null);
    try {
      await rename.mutateAsync({ id: project.id, name: name.trim() });
      toast.success("Объект переименован");
      onOpenChange(false);
    } catch (err) {
      setError(`Не удалось сохранить: ${err instanceof Error ? err.message : String(err)}. Повторите попытку.`);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card sm:max-w-md sm:rounded-xl">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl text-graphite">Переименовать объект</DialogTitle>
          <DialogDescription className="sr-only">Новое название объекта</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-11 bg-card" autoFocus />
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button type="submit" variant="hero" disabled={rename.isPending}>
              {rename.isPending && <Loader2 className="animate-spin" />}
              Сохранить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
