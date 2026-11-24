import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Новый пароль — Стоимость строительства" },
      { name: "description", content: "Задайте новый пароль для входа в учёт расходов на строительство." },
      { property: "og:title", content: "Новый пароль — Стоимость строительства" },
      { property: "og:description", content: "Задайте новый пароль для входа в учёт расходов на строительство." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    const t = setTimeout(() => setReady((r) => { if (!r) setError("Ссылка недействительна или устарела. Запросите сброс пароля ещё раз."); return r; }), 4000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) { setError("Пароли не совпадают."); return; }
    setBusy(true); setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      setError(m.includes("different") ? "Новый пароль должен отличаться от старого." : m.includes("weak") || m.includes("password should") ? "Пароль слишком простой. Используйте не менее 8 символов." : error.message);
      return;
    }
    navigate({ to: "/", replace: true });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="glass-panel overflow-hidden rounded-xl">
          <div className="hazard-stripe h-1.5" />
          <div className="space-y-4 p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <KeyRound className="size-7 text-primary" />
              <h1 className="text-xl font-semibold">Новый пароль</h1>
            </div>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="np">Новый пароль</Label>
                <Input id="np" type="password" autoComplete="new-password" required minLength={8}
                  value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 bg-card" />
                <p className="text-xs text-muted-foreground">Не менее 8 символов.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="np2">Повторите пароль</Label>
                <Input id="np2" type="password" autoComplete="new-password" required minLength={8}
                  value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-11 bg-card" />
              </div>
              {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
              <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy || !ready}>
                {busy && <Loader2 className="animate-spin" />}
                Сохранить пароль
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => navigate({ to: "/auth" })}>
                Ко входу
              </Button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
