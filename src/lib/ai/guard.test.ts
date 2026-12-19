import { describe, expect, it } from "vitest";
import { checkFacts, checkNoNewFacts, extractNumbers, extractProperNames } from "./guard";

describe("extractNumbers", () => {
  it("extrage sume, date și procente", () => {
    expect(extractNumbers("Ion a donat 1.500,50 RON pe 12.03.2026 (75%).")).toEqual([
      "1.500,50",
      "12.03.2026",
      "75",
    ]);
  });

  it("nu include punctuația de la final", () => {
    expect(extractNumbers("Suma este 300.")).toEqual(["300"]);
  });
});

describe("extractProperNames", () => {
  it("ignoră cuvintele de la începutul propoziției și reține numele din interior", () => {
    const names = extractProperNames("Mulțumim Maria pentru sprijin. A donat și TechNova SRL.");
    expect(names).toContain("Maria");
    expect(names).toContain("TechNova");
    expect(names).toContain("SRL");
    expect(names).not.toContain("Mulțumim");
  });

  it("reține vocativul de la începutul propoziției", () => {
    expect(extractProperNames("Ion, îți mulțumim pentru dar.")).toContain("Ion");
  });
});

describe("checkFacts (regula de aur)", () => {
  const original = "Dragă Maria, donația ta de 500 RON din 12.03.2026 sprijină 3 copii.";

  it("acceptă textul care păstrează exact sumele, datele și numele", () => {
    expect(
      checkFacts(
        original,
        "Maria, mulțumim din suflet! Darul tău de 500 RON din 12.03.2026 ajută 3 copii.",
      ),
    ).toEqual({ ok: true });
  });

  it("respinge schimbarea unei sume", () => {
    const r = checkFacts(original, "Dragă Maria, donația ta de 600 RON din 12.03.2026 sprijină 3 copii.");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("numbers_changed");
  });

  it("respinge adăugarea unei sume noi", () => {
    const r = checkFacts(original, "Dragă Maria, donația ta de 500 RON din 12.03.2026 sprijină 3 copii, plus 100 RON.");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("numbers_changed");
  });

  it("respinge schimbarea sau omiterea unui nume", () => {
    expect(checkFacts(original, "Dragă Ioana, donația ta de 500 RON din 12.03.2026 sprijină 3 copii.").reason).toBe(
      "names_changed",
    );
    expect(checkFacts(original, "Donația ta de 500 RON din 12.03.2026 sprijină 3 copii.").reason).toBe(
      "names_changed",
    );
  });

  it("permite reformularea fără cifre (fallback-ul apelantului decide)", () => {
    expect(checkFacts("Mulțumim!", "Îți mulțumim din suflet!").ok).toBe(true);
  });
});

describe("checkNoNewFacts (rezumate și paragrafe)", () => {
  const source =
    "În 2026 au fost 53 donații, total 120.000 RON. Maria Popescu a donat 2.650 RON. TechNova Software SRL a donat 22.000 RON.";

  it("acceptă un rezumat care omite detalii dar nu inventează cifre sau nume", () => {
    const r = checkNoNewFacts(source, "În 2026 au fost 53 donații, în total 120.000 RON, iar Maria Popescu a sprijinit constant.");
    expect(r.ok).toBe(true);
  });

  it("respinge o cifră inventată", () => {
    const r = checkNoNewFacts(source, "În 2026 au fost 53 donații, total 150.000 RON.");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("numbers_changed");
  });

  it("respinge un nume inventat", () => {
    const r = checkNoNewFacts(source, "TechNova Software SRL și Fundația Necunoscută au donat cel mai mult.");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("names_changed");
  });

  it("acceptă reformularea aceleiași cifre fără diacritice", () => {
    const r = checkNoNewFacts(source, "53 donatii au insumat 120.000 RON.");
    expect(r.ok).toBe(true);
  });
});
