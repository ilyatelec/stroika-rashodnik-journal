import { useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDeleteStage, useSaveStage, type Stage } from "@/lib/data";

export function StagesDialog({
  open,
  onOpenChange,
  projectId,
  stages,
  counts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projectId: string;
  stages: Stage[];
  counts: Map<string, number>;
}) {
  const [newName, setNewName] = useState("");
  const save = useSaveStage(projectId);

  async function add() {
    const name = newName.trim();
    if (!name) return;
    try {
      const maxPos = stages.reduce((m, s) => Math.max(m, s.position), 0);
      await save.mutateAsync({ name, position: maxPos + 1 });
      setNewName("");
    } catch (err) {
      toast.error("Не удалось добавить этап", {
        description: err instanceof Error ? err.message : String(err),
        action: { label: "Повторить", onClick: () => void add() },
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg sm:rounded-xl">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl text-graphite">Этапы объекта</DialogTitle>
          <DialogDescription>Удалить можно только этап без записей.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {stages.map((s) => (
            <StageRow key={s.id} stage={s} projectId={projectId} count={counts.get(s.id) ?? 0} />
          ))}
        </ul>
        <form
          className="flex gap-2 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Новый этап"
            className="h-11 bg-card"
          />
          <Button type="submit" variant="hero" className="h-11" disabled={!newName.trim() || save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Добавить
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StageRow({ stage, projectId, count }: { stage: Stage; projectId: string; count: number }) {
  const [name, setName] = useState(stage.name);
  const save = useSaveStage(projectId);
  const del = useDeleteStage(projectId);
  const dirty = name.trim() !== stage.name && name.trim().length > 0;

  async function rename() {
    try {
      await save.mutateAsync({ id: stage.id, name: name.trim() });
      toast.success("Этап переименован");
    } catch (err) {
      toast.error("Не удалось переименовать", {
        description: err instanceof Error ? err.message : String(err),
        action: { label: "Повторить", onClick: () => void rename() },
      });
    }
  }

  async function remove() {
    try {
      await del.mutateAsync(stage.id);
      toast.success(`Этап «${stage.name}» удалён`);
    } catch (err) {
      toast.error("Не удалось удалить этап", { description: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <li className="flex items-center gap-2">
      <form
        className="flex flex-1 items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) void rename();
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-10 bg-card" aria-label="Название этапа" />
        {dirty && (
          <Button type="submit" size="icon" variant="hero" className="size-10 shrink-0" aria-label="Сохранить название">
            {save.isPending ? <Loader2 className="animate-spin" /> : <Check />}
          </Button>
        )}
      </form>
      {count > 0 ? (
        <span className="num w-16 shrink-0 text-right text-xs text-muted-foreground">{count} зап.</span>
      ) : (
        <Button
          size="icon"
          variant="ghost"
          className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          onClick={() => void remove()}
          aria-label={`Удалить этап ${stage.name}`}
        >
          {del.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
        </Button>
      )}
    </li>
  );
}
