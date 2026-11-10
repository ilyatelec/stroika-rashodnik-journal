import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { HardHat, Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Вход — Стоимость строительства" },
      { name: "description", content: "Войдите, чтобы вести учёт расходов на строительство." },
      { property: "og:title", content: "Вход — Стоимость строительства" },
      { property: "og:description", content: "Войдите, чтобы вести учёт расходов на строительство." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Неверная почта или пароль.";
  if (m.includes("email not confirmed")) return "Почта не подтверждена. Откройте письмо и перейдите по ссылке.";
  if (m.includes("already registered")) return "Пользователь с такой почтой уже зарегистрирован.";
  if (m.includes("password should be") || m.includes("weak")) return "Пароль слишком простой. Используйте не менее 8 символов.";
  if (m.includes("rate limit")) return "Слишком много попыток. Подождите немного и попробуйте снова.";
  if (m.includes("fetch")) return "Нет связи с сервером. Проверьте интернет и повторите.";
  return message;
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/", replace: true });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/", replace: true });
        else setSentTo(email);
      }
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-md bg-graphite text-primary-foreground">
            <HardHat className="size-6 text-primary" />
          </div>
          <div>
            <p className="label-caps">Учёт затрат</p>
            <h1 className="text-2xl font-bold">Стоимость строительства</h1>
          </div>
        </div>

        <div className="glass-panel overflow-hidden rounded-xl">
          <div className="hazard-stripe h-1.5" />
          <div className="p-6 sm:p-8">
            {sentTo ? (
              <div className="space-y-4 text-center">
                <MailCheck className="mx-auto size-10 text-primary" />
                <h2 className="text-xl font-semibold">Проверьте почту</h2>
                <p className="text-sm text-muted-foreground">
                  Мы отправили ссылку для подтверждения на <b className="text-foreground">{sentTo}</b>.
                  Перейдите по ней, чтобы завершить регистрацию.
                </p>
                <Button variant="outline" onClick={() => { setSentTo(null); setMode("signin"); }}>
                  Вернуться ко входу
                </Button>
              </div>
            ) : (
              <>
                <div className="mb-6 grid grid-cols-2 rounded-md border border-border-strong/40 bg-muted p-1">
                  {(["signin", "signup"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setMode(m); setError(null); }}
                      className={`h-9 rounded-sm text-sm font-medium transition-colors ${
                        mode === m ? "bg-card text-graphite shadow-sm" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {m === "signin" ? "Вход" : "Регистрация"}
                    </button>
                  ))}
                </div>
                <form onSubmit={onSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Электронная почта</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 bg-card"
                      placeholder="name@example.ru"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password">Пароль</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      required
                      minLength={mode === "signup" ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 bg-card"
                    />
                    {mode === "signup" && (
                      <p className="text-xs text-muted-foreground">Не менее 8 символов.</p>
                    )}
                  </div>
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>
                    {busy && <Loader2 className="animate-spin" />}
                    {mode === "signin" ? "Войти" : "Создать аккаунт"}
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Одна учётная запись — одни и те же объекты на телефоне и компьютере.
        </p>
      </div>
    </main>
  );
}
