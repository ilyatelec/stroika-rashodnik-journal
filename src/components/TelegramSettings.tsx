import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { CheckCircle2, Copy, ExternalLink, RefreshCw, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const BOT = "stroikarashodnik_bot";

function useTelegramStatus(poll: boolean) {
  return useQuery({
    queryKey: ["telegram-link"],
    queryFn: async () => {
      const { data, error } = await supabase.from("telegram_links").select("created_at").maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
    refetchInterval: poll ? 2000 : false,
  });
}

export function TelegramSettings({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [link, setLink] = useState<{ url: string; qr: string; expires: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [confirmOff, setConfirmOff] = useState(false);
  const status = useTelegramStatus(open && !!link);
  const linked = !!status.data;

  useEffect(() => {
    if (!link) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [link]);

  useEffect(() => { if (!open) setLink(null); }, [open]);

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_telegram_link_code");
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("Не удалось создать ссылку");
      const url = `https://t.me/${BOT}?start=${row.code}`;
      const qr = await QRCode.toDataURL(url, { width: 480, margin: 1 });
      setLink({ url, qr, expires: new Date(row.expires_at).getTime() });
      setNow(Date.now());
    },
  });

  const unlink = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("unlink_telegram");
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setLink(null); void qc.invalidateQueries({ queryKey: ["telegram-link"] }); },
  });

  const left = link ? Math.max(0, Math.floor((link.expires - now) / 1000)) : 0;
  const expired = !!link && left === 0;
  const [copied, setCopied] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-md sm:rounded-xl">
        <DialogHeader>
          <DialogTitle>Настройки · Telegram</DialogTitle>
          <DialogDescription>Вносите расходы через бота @{BOT}.</DialogDescription>
        </DialogHeader>

        {status.isLoading ? null : linked ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-3 font-medium">
              <CheckCircle2 className="size-5 text-primary" /> Telegram-бот подключён
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline"><a href={`https://t.me/${BOT}`} target="_blank" rel="noreferrer"><ExternalLink /> Открыть бота</a></Button>
              <Button variant="destructive" onClick={() => setConfirmOff(true)}>Отключить Telegram бота</Button>
            </div>
          </div>
        ) : !link ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Telegram-бот отключён</p>
            <Button onClick={() => create.mutate()} disabled={create.isPending}><Send /> Подключить Telegram</Button>
            {create.error && <p className="text-sm text-destructive">{create.error.message}</p>}
          </div>
        ) : (
          <div className="space-y-4 text-center">
            <img src={link.qr} alt="QR-код ссылки на бота" className={`mx-auto aspect-square w-56 rounded-md border border-border bg-background p-2 ${expired ? "opacity-25" : ""}`} />
            <p className="text-sm text-muted-foreground">Отсканируйте камерой телефона, откройте бота в Telegram и нажмите «Запустить».</p>
            {expired ? (
              <>
                <p className="text-sm font-medium text-destructive">Срок действия ссылки истёк</p>
                <Button onClick={() => create.mutate()} disabled={create.isPending}><RefreshCw /> Обновить QR-код и ссылку</Button>
              </>
            ) : (
              <>
                <p className="text-sm tabular-nums">Ссылка действует ещё {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button asChild><a href={link.url} target="_blank" rel="noreferrer"><ExternalLink /> Открыть в Telegram</a></Button>
                  <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(link.url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                    <Copy /> {copied ? "Скопировано" : "Скопировать ссылку"}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>

      <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Отключить Telegram-бота от вашего аккаунта?</AlertDialogTitle></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={() => unlink.mutate()}>Отключить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
