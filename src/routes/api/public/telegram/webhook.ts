import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "crypto";

function safeEqual(a: string, b: string) {
  const l = Buffer.from(a), r = Buffer.from(b);
  return l.length === r.length && timingSafeEqual(l, r);
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["TELEGRAM_API_KEY"];
        if (!key) return new Response("Not configured", { status: 500 });
        const expected = createHash("sha256").update(`telegram-webhook:${key}`).digest("base64url");
        if (!safeEqual(request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "", expected)) {
          return new Response("Unauthorized", { status: 401 });
        }
        const update = await request.json();
        if (typeof update?.update_id !== "number") return Response.json({ ok: true });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("telegram_updates").insert({ update_id: update.update_id });
        if (error) {
          if (error.code === "23505") return Response.json({ ok: true, duplicate: true });
          console.error(error);
          return new Response("DB error", { status: 500 });
        }
        const { handleUpdate } = await import("@/lib/telegram/bot.server");
        try {
          await handleUpdate(update);
        } catch (e) {
          console.error(e);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
