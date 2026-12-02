import { describe, expect, it } from "vitest";
import { pagedKeyboard, parseBotAmount, parseBotDate, todayInTz } from "./parse";

describe("telegram bot input", () => {
  it("accepts comma, dot and digit-group spaces", () => {
    expect(parseBotAmount("24 500,50")).toBe(2_450_050);
    expect(parseBotAmount("1500.5")).toBe(150_050);
  });
  it("rejects zero, negative and more than two decimals", () => {
    expect(parseBotAmount("0")).toBeNull();
    expect(parseBotAmount("-5")).toBeNull();
    expect(parseBotAmount("10,555")).toBeNull();
  });
  it("parses DD.MM.YYYY and rejects impossible dates", () => {
    expect(parseBotDate("05.03.2025")).toBe("2025-03-05");
    expect(parseBotDate("29.02.2024")).toBe("2024-02-29");
    expect(parseBotDate("29.02.2025")).toBeNull();
    expect(parseBotDate("2025-03-05")).toBeNull();
  });
  it("uses Asia/Novosibirsk for today", () => {
    // 20:00 UTC = 03:00 next day in Novosibirsk (UTC+7)
    expect(todayInTz(new Date("2026-01-31T20:00:00Z"))).toBe("2026-02-01");
  });
  it("pages long lists", () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: `Объект ${i}` }));
    const first = pagedKeyboard(items, 0, "p", "pp");
    expect(first).toHaveLength(7);
    expect(first[6]?.map((b) => b.callback_data)).toEqual(["noop", "pp:1"]);
    expect(pagedKeyboard(items, 1, "p", "pp")).toHaveLength(3);
  });
});
