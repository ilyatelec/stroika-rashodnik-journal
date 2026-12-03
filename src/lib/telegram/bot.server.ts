import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { formatRub } from "@/lib/money";
import { formatDate } from "@/lib/data";
import { pagedKeyboard, parseBotAmount, parseBotDate, todayInTz, type Btn } from "./parse";

const GATEWAY = "https://connector-gateway.lovable.dev/telegram";
export const APP_URL = "https://stroika-rashodnik-journal.lovable.app";

type Draft = {
  projectId?: string | undefined; projectName?: string | undefined;
  stageId?: string | undefined; stageName?: string | undefined;
  title?: string | undefined; amount?: number | undefined; date?: string | undefined;
};
type Session = { step: string; data: Draft; draft_id: string | null; user_id: string };

async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`${GATEWAY}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
      "X-Connection-Api-Key": process.env["TELEGRAM_API_KEY"] ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error(`Telegram ${method} failed [${res.status}]: ${await res.text()}`);
}

const send = (chat: number, text: string, rows?: Btn[][]) =>
  tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...(rows ? { reply_markup: { inline_keyboard: rows } } : {}) });

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const NAV: Btn[] = [{ text: "← Назад", callback_data: "back" }, { text: "Отмена", callback_data: "cancel" }];
const ADD: Btn[][] = [[{ text: "➕ Добавить расход", callback_data: "add" }]];
const OPEN_APP: Btn[][] = [[{ text: "Открыть приложение", url: APP_URL } as unknown as Btn]];

async function getLink(tgUser: number) {
  const { data } = await supabaseAdmin.from("telegram_links").select("user_id").eq("telegram_user_id", tgUser).maybeSingle();
  return data?.user_id ?? null;
}

async function loadSession(tgUser: number, userId: string): Promise<Session> {
  const { data } = await supabaseAdmin.from("telegram_sessions").select("*").eq("telegram_user_id", tgUser).maybeSingle();
  if (!data || data.user_id !== userId) return { step: "idle", data: {}, draft_id: null, user_id: userId };
  return { step: data.step, data: (data.data ?? {}) as Draft, draft_id: data.draft_id, user_id: userId };
}

async function saveSession(tgUser: number, s: Session) {
  await supabaseAdmin.from("telegram_sessions").upsert({
    telegram_user_id: tgUser, user_id: s.user_id, step: s.step, data: s.data as never, draft_id: s.draft_id, updated_at: new Date().toISOString(),
  });
}

function draftCard(d: Draft) {
  return [
    `<b>Объект:</b> ${esc(d.projectName ?? "—")}`,
    `<b>Этап:</b> ${esc(d.stageName ?? "—")}`,
    `<b>Наименование:</b> ${esc(d.title ?? "—")}`,
    `<b>Сумма:</b> ${d.amount ? formatRub(d.amount) : "—"}`,
    `<b>Дата:</b> ${d.date ? formatDate(d.date) : "—"}`,
  ].join("\n");
}

/** Render the prompt for the session's current step. */
async function prompt(chat: number, s: Session, page = 0) {
  switch (s.step) {
    case "project": {
      const { data } = await supabaseAdmin.from("projects").select("id, name").eq("user_id", s.user_id).order("created_at");
      if (!data?.length) return send(chat, "У вас пока нет объектов. Создайте объект в веб-приложении и вернитесь сюда.", [...OPEN_APP, [NAV[1]!]]);
      return send(chat, "Выберите объект:", [...pagedKeyboard(data, page, "p", "pp"), [NAV[1]!]]);
    }
    case "stage": {
      const { data } = await supabaseAdmin.from("stages").select("id, name").eq("project_id", s.data.projectId ?? "").eq("user_id", s.user_id).order("position").order("created_at");
      if (!data?.length) return send(chat, `У объекта «${esc(s.data.projectName ?? "")}» нет этапов. Добавьте их в веб-приложении.`, [...OPEN_APP, NAV]);
      return send(chat, `Объект: <b>${esc(s.data.projectName ?? "")}</b>\nВыберите этап:`, [...pagedKeyboard(data, page, "s", "sp"), NAV]);
    }
    case "title":
      return send(chat, "Введите наименование расхода (например, «Цемент М500, 10 мешков»):" + (s.data.title ? `\nСейчас: <i>${esc(s.data.title)}</i>` : ""), [NAV]);
    case "amount":
      return send(chat, "Введите общую сумму в рублях (например, 24 500 или 1250,50):" + (s.data.amount ? `\nСейчас: ${formatRub(s.data.amount)}` : ""), [NAV]);
    case "date":
      return send(chat, "Дата расхода:", [[{ text: "Сегодня", callback_data: "today" }, { text: "Указать дату", callback_data: "manual" }], NAV]);
    case "date_manual":
      return send(chat, "Введите дату в формате ДД.ММ.ГГГГ (например, 05.03.2026):", [NAV]);
    case "confirm":
      return send(chat, `Проверьте расход:\n\n${draftCard(s.data)}`, [[{ text: "✅ Сохранить", callback_data: "save" }], NAV]);
    default:
      return send(chat, "Готово к вводу расходов.", ADD);
  }
}

const BACK: Record<string, string> = { stage: "project", title: "stage", amount: "title", date: "amount", date_manual: "date", confirm: "date" };

/** After project+stage are chosen, skip already-filled steps (e.g. after a deleted stage). */
function nextAfterStage(d: Draft) {
  if (!d.title) return "title";
  if (!d.amount) return "amount";
  if (!d.date) return "date";
  return "confirm";
}

async function handleStart(chat: number, tgUser: number, code: string | undefined) {
  const linked = await getLink(tgUser);
  if (!code) {
    if (linked) return send(chat, "Telegram-бот подключён к вашему аккаунту.", ADD);
    return notLinked(chat);
  }
  const { data, error } = await supabaseAdmin.rpc("tg_redeem_code", { _code: code, _tg_user: tgUser, _chat: chat });
  if (error) { console.error(error); return send(chat, "Не удалось подключить бота. Попробуйте ещё раз."); }
  const msg: Record<string, string> = {
    ok: "✅ Telegram-бот подключён к вашему аккаунту «Стоимость строительства».",
    invalid: "Ссылка недействительна. Откройте Настройки → Telegram в веб-приложении и получите новую.",
    used: "Эта ссылка уже использована. Получите новую в настройках веб-приложения.",
    expired: "Срок действия ссылки истёк. Нажмите «Обновить QR-код и ссылку» в веб-приложении.",
    account_linked: "К этому аккаунту приложения уже подключён другой Telegram. Сначала отключите его в настройках веб-приложения.",
    telegram_linked: "Этот Telegram уже подключён к другому аккаунту приложения. Сначала отключите его в настройках того аккаунта.",
  };
  return send(chat, msg[data as string] ?? msg["invalid"]!, data === "ok" ? ADD : undefined);
}

const notLinked = (chat: number) =>
  send(chat, "Бот не подключён к аккаунту. Откройте веб-приложение → Настройки → «Подключить Telegram» и перейдите по ссылке или отсканируйте QR-код.", OPEN_APP);

async function handleText(chat: number, tgUser: number, text: string) {
  if (text.startsWith("/start")) return handleStart(chat, tgUser, text.split(/\s+/)[1]);
  const userId = await getLink(tgUser);
  if (!userId) return notLinked(chat);
  const s = await loadSession(tgUser, userId);
  if (s.step === "title") {
    const t = text.trim();
    if (!t || t.length > 200) return send(chat, "Наименование должно быть от 1 до 200 символов. Введите ещё раз:", [NAV]);
    s.data.title = t; s.step = s.data.amount && s.data.date ? "confirm" : "amount";
  } else if (s.step === "amount") {
    const k = parseBotAmount(text);
    if (k === null) return send(chat, "Не получилось распознать сумму. Укажите положительное число, не больше двух знаков после запятой, например 24 500 или 1250,50:", [NAV]);
    s.data.amount = k; s.step = s.data.date ? "confirm" : "date";
  } else if (s.step === "date_manual") {
    const d = parseBotDate(text);
    if (!d) return send(chat, "Такой даты нет или формат неверный. Введите дату как ДД.ММ.ГГГГ, например 05.03.2026:", [NAV]);
    s.data.date = d; s.step = "confirm";
  } else {
    return prompt(chat, s);
  }
  await saveSession(tgUser, s);
  return prompt(chat, s);
}

async function handleCallback(chat: number, tgUser: number, cbData: string) {
  const userId = await getLink(tgUser);
  if (!userId) return notLinked(chat);
  const s = await loadSession(tgUser, userId);
  const [cmd, arg] = cbData.split(":");

  if (cmd === "noop") return;
  if (cmd === "add") {
    Object.assign(s, { step: "project", data: {}, draft_id: crypto.randomUUID() });
  } else if (cmd === "cancel") {
    Object.assign(s, { step: "idle", data: {}, draft_id: null });
    await saveSession(tgUser, s);
    return send(chat, "Ввод отменён.", ADD);
  } else if (s.step === "idle") {
    return send(chat, "Этот ввод уже завершён или отменён.", ADD);
  } else if (cmd === "back") {
    s.step = BACK[s.step] ?? "project";
  } else if (cmd === "pp" && s.step === "project") {
    return prompt(chat, s, Number(arg));
  } else if (cmd === "sp" && s.step === "stage") {
    return prompt(chat, s, Number(arg));
  } else if (cmd === "p" && s.step === "project") {
    const { data } = await supabaseAdmin.from("projects").select("id, name").eq("id", arg ?? "").eq("user_id", userId).maybeSingle();
    if (!data) { await send(chat, "Объект не найден — выберите из актуального списка."); return prompt(chat, s); }
    s.data = { ...s.data, projectId: data.id, projectName: data.name, stageId: undefined, stageName: undefined };
    s.step = "stage";
  } else if (cmd === "s" && s.step === "stage") {
    const { data } = await supabaseAdmin.from("stages").select("id, name").eq("id", arg ?? "").eq("project_id", s.data.projectId ?? "").eq("user_id", userId).maybeSingle();
    if (!data) { await send(chat, "Этап не найден — выберите из актуального списка."); return prompt(chat, s); }
    s.data = { ...s.data, stageId: data.id, stageName: data.name };
    s.step = nextAfterStage(s.data);
  } else if (cmd === "today" && s.step === "date") {
    s.data.date = todayInTz(); s.step = "confirm";
  } else if (cmd === "manual" && s.step === "date") {
    s.step = "date_manual";
  } else if (cmd === "save" && s.step === "confirm") {
    return save(chat, tgUser, s);
  } else {
    return prompt(chat, s); // stale button from an old message
  }
  await saveSession(tgUser, s);
  return prompt(chat, s);
}

async function save(chat: number, tgUser: number, s: Session) {
  const d = s.data;
  if (!s.draft_id || !d.projectId || !d.stageId || !d.title || !d.amount || !d.date) {
    s.step = "project"; await saveSession(tgUser, s); return prompt(chat, s);
  }
  const { data, error } = await supabaseAdmin.rpc("tg_save_expense", {
    _tg_user: tgUser, _draft_id: s.draft_id, _project: d.projectId, _stage: d.stageId, _title: d.title, _amount: d.amount, _spent_on: d.date,
  });
  if (error) { console.error(error); return send(chat, "Не удалось сохранить расход. Данные сохранены — нажмите «Сохранить» ещё раз.", [[{ text: "✅ Сохранить", callback_data: "save" }], NAV]); }
  if (data === "unlinked") return notLinked(chat);
  if (data === "project_missing" || data === "stage_missing") {
    s.data = { title: d.title, amount: d.amount, date: d.date, ...(data === "stage_missing" ? { projectId: d.projectId, projectName: d.projectName } : {}) };
    s.step = data === "stage_missing" ? "stage" : "project";
    await saveSession(tgUser, s);
    await send(chat, data === "stage_missing" ? "Этап был удалён. Наименование, сумма и дата сохранены — выберите этап заново." : "Объект был удалён. Наименование, сумма и дата сохранены — выберите объект заново.");
    return prompt(chat, s);
  }
  Object.assign(s, { step: "idle", data: {}, draft_id: null });
  await saveSession(tgUser, s);
  return send(chat, `✅ Расход сохранён в журнал:\n\n${draftCard(d)}`, [[{ text: "➕ Добавить ещё расход", callback_data: "add" }]]);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function handleUpdate(update: any) {
  const msg = update.message;
  const cb = update.callback_query;
  if (cb?.from?.id && cb.message?.chat?.id) {
    await tg("answerCallbackQuery", { callback_query_id: cb.id });
    if (cb.message.chat.type !== "private") return;
    return handleCallback(cb.message.chat.id, cb.from.id, String(cb.data ?? ""));
  }
  if (msg?.from?.id && msg.chat?.type === "private" && typeof msg.text === "string") {
    return handleText(msg.chat.id, msg.from.id, msg.text);
  }
}
