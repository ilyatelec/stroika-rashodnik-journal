import { describe, expect, it } from "vitest";
import { calcAmountKopecks, formatRub, parseQuantity, parseRublesToKopecks } from "./money";

describe("money", () => {
  it("parses a manually entered total with spaces: 24 500 ₽", () => {
    expect(parseRublesToKopecks("24 500")).toBe(2_450_000);
  });

  it("keeps kopeck precision", () => {
    expect(parseRublesToKopecks("1234,56")).toBe(123_456);
    expect(parseRublesToKopecks("0.1")).toBe(10);
    expect(parseRublesToKopecks("1,234")).toBeNull();
  });

  it("calculates 3 hours × 2 500 ₽ = 7 500 ₽", () => {
    expect(calcAmountKopecks(3, 250_000)).toBe(750_000);
    expect(formatRub(750_000)).toBe("7\u00a0500\u00a0₽");
  });

  it("supports fractional quantities rounded to the kopeck", () => {
    expect(parseQuantity("1,5")).toBe(1.5);
    expect(calcAmountKopecks(1.5, 33_333)).toBe(50_000); // 1.5 × 333,33 = 499,995 → 500,00
    expect(calcAmountKopecks(0.1, 30)).toBe(3);
  });
});
