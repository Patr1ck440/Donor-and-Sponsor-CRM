import { describe, expect, it } from "vitest";
import { convert, crossRate } from "./currency";
import { parseBnrXml } from "./bnr";

const rates = { EUR: 5, USD: 4.5 };

describe("currency", () => {
  it("EUR → RON", () => expect(convert(100, "EUR", "RON", rates)).toBe(500));
  it("RON → EUR", () => expect(convert(500, "RON", "EUR", rates)).toBe(100));
  it("EUR → USD", () => expect(convert(9, "EUR", "USD", rates)).toBe(10));
  it("aceeași monedă", () => expect(convert(7, "EUR", "EUR", {})).toBe(7));
  it("lipsă curs", () => expect(() => convert(1, "JPY", "RON", rates)).toThrow());
  it("crossRate", () => expect(crossRate("EUR", "RON", rates)).toBe(5));
});

describe("parseBnrXml", () => {
  it("citește cursurile și multiplicatorul", () => {
    const xml = `<DataSet><Body><Cube date="2026-12-18">
      <Rate currency="EUR">4.9750</Rate>
      <Rate currency="HUF" multiplier="100">1.2500</Rate>
    </Cube></Body></DataSet>`;
    expect(parseBnrXml(xml)).toEqual({ day: "2026-12-18", rates: { EUR: 4.975, HUF: 0.0125 } });
  });
});
