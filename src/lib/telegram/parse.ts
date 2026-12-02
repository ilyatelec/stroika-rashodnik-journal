import { parseRublesToKopecks } from "@/lib/money";

export const DEFAULT_TZ = "Asia/Novosibirsk";
export const PAGE_SIZE = 6;

/** Amount for the bot: comma/dot, digit-group spaces, > 0, max 2 decimals. */
export function parseBotAmount(input: string): number | null {
  const k = parseRublesToKopecks(input);
  return k !== null && k > 0 ? k : null;
}

/** DD.MM.YYYY -> YYYY-MM-DD, null if not a real calendar date. */
export function parseBotDate(input: string): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Today's date (YYYY-MM-DD) in the given time zone. */
export function todayInTz(now: Date = new Date(), tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type Btn = { text: string; callback_data: string };

/** Keyboard rows for a paged list: one item per row, then ◀/▶ when needed. */
export function pagedKeyboard(items: { id: string; name: string }[], page: number, itemPrefix: string, pagePrefix: string): Btn[][] {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const rows: Btn[][] = items.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE).map((i) => [{ text: i.name.slice(0, 60), callback_data: `${itemPrefix}:${i.id}` }]);
  if (pages > 1) {
    const nav: Btn[] = [];
    if (p > 0) nav.push({ text: "◀️", callback_data: `${pagePrefix}:${p - 1}` });
    nav.push({ text: `${p + 1}/${pages}`, callback_data: "noop" });
    if (p < pages - 1) nav.push({ text: "▶️", callback_data: `${pagePrefix}:${p + 1}` });
    rows.push(nav);
  }
  return rows;
}
