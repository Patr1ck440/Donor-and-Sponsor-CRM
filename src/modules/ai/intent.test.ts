import { describe, expect, it } from "vitest";
import { detectIntent } from "./intent";

describe("detectIntent (fallback determinist pentru întrebări)", () => {
  it("recunoaște întrebarea despre donatorii recurenți pierduți, în ro și en", () => {
    expect(detectIntent("Câți donatori recurenți am pierdut în 2026?", 2026)).toEqual({
      tool: "recurring_donors_lost",
      args: { year: 2026 },
    });
    expect(detectIntent("How many recurring donors did we lose in 2025?", 2026)).toEqual({
      tool: "recurring_donors_lost",
      args: { year: 2025 },
    });
  });

  it("distinge donatorii noi și pierduți", () => {
    expect(detectIntent("Câți donatori noi și pierduți am avut în 2026?", 2026).tool).toBe(
      "new_and_lost_donors",
    );
  });

  it("extrage limita pentru top donatori", () => {
    expect(detectIntent("Cei mai mari 5 donatori în 2026", 2026)).toEqual({
      tool: "top_donors",
      args: { year: 2026, limit: 5 },
    });
    expect(detectIntent("Top 3 donors in 2026", 2026)).toEqual({
      tool: "top_donors",
      args: { year: 2026, limit: 3 },
    });
    expect(detectIntent("Cei mai mari donatori", 2026)).toEqual({
      tool: "top_donors",
      args: { year: 2026, limit: 5 },
    });
  });

  it("alege progresul obiectivelor și donațiile pe categorii", () => {
    expect(detectIntent("Progresul obiectivelor pe 2026", 2026).tool).toBe("objective_progress");
    expect(detectIntent("Donații pe categorie și lună în 2026", 2026).tool).toBe(
      "donations_by_category_month",
    );
  });

  it("implicit: evoluția lunară a donațiilor, cu anul curent dacă nu e specificat", () => {
    expect(detectIntent("Cum au evoluat donațiile?", 2026)).toEqual({
      tool: "monthly_totals",
      args: { year: 2026 },
    });
  });

  it("nu confundă „pierduți” fără donatori cu recurenții", () => {
    expect(detectIntent("Ce am pierdut în 2025?", 2026).tool).toBe("monthly_totals");
  });
});
