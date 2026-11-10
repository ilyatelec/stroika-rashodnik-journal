// Money is stored and computed in integer kopecks to keep values exact.

/** Parse user input like "24 500", "24500,5", "1 234.56 ₽" into kopecks. Returns null if invalid. */
export function parseRublesToKopecks(input: string): number | null {
  const cleaned = input.replace(/[\s\u00a0₽]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const kopecks = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return Number.isSafeInteger(kopecks) ? kopecks : null;
}

/** Parse a quantity like "1,5" or "3" (up to 3 decimals). Returns null if invalid or not positive. */
export function parseQuantity(input: string): number | null {
  const cleaned = input.replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,3})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value > 0 ? value : null;
}

/** Quantity × unit price, rounded to the nearest kopeck. */
export function calcAmountKopecks(quantity: number, unitPriceKopecks: number): number {
  // Work in thousandths of a unit to avoid floating-point drift.
  const qtyMilli = Math.round(quantity * 1000);
  return Math.round((qtyMilli * unitPriceKopecks) / 1000);
}

const rubFormatter = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 750000 -> "7 500 ₽", 12345 -> "123,45 ₽" */
export function formatRub(kopecks: number): string {
  const hasKopecks = kopecks % 100 !== 0;
  const value = kopecks / 100;
  const text = hasKopecks
    ? value.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : rubFormatter.format(value);
  return `${text.replace(/\u202f/g, "\u00a0")}\u00a0₽`;
}

/** Kopecks -> editable input string ("24500" or "24500,50"). */
export function kopecksToInput(kopecks: number | null | undefined): string {
  if (kopecks == null) return "";
  const whole = Math.trunc(kopecks / 100);
  const frac = kopecks % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0")}`;
}

export function formatQuantity(q: number): string {
  return q.toLocaleString("ru-RU", { maximumFractionDigits: 3 });
}

export function quantityToInput(q: number | null | undefined): string {
  if (q == null) return "";
  return String(q).replace(".", ",");
}
