import { describe, expect, it } from "vitest";
import { computeObjectiveProgress, isLeapYear } from "./calc";

const NOW = new Date(2026, 5, 30, 12, 0, 0); // 30 iunie 2026

describe("computeObjectiveProgress", () => {
  it("calculează procentele din suma și susținătorii realizati", () => {
    const p = computeObjectiveProgress({
      year: 2026,
      targetAmount: 10_000,
      targetSupporters: 10,
      raisedAmount: 7_500,
      supporterCount: 4,
      now: NOW,
    });
    expect(p.amountPct).toBe(75);
    expect(p.supportersPct).toBe(40);
    // progresul general e minimul dintre componentele configurate
    expect(p.overallPct).toBe(40);
    expect(p.halfReached).toBe(false);
    expect(p.reached).toBe(false);
    expect(p.remainingAmount).toBe(2_500);
    expect(p.remainingSupporters).toBe(6);
  });

  it("ignoră ținta necompletată (doar bani sau doar susținători)", () => {
    const onlyAmount = computeObjectiveProgress({
      year: 2026,
      targetAmount: 10_000,
      targetSupporters: 0,
      raisedAmount: 5_000,
      supporterCount: 3,
      now: NOW,
    });
    expect(onlyAmount.amountPct).toBe(50);
    expect(onlyAmount.supportersPct).toBe(0);
    expect(onlyAmount.halfReached).toBe(true);

    const onlySupporters = computeObjectiveProgress({
      year: 2026,
      targetAmount: 0,
      targetSupporters: 4,
      raisedAmount: 0,
      supporterCount: 4,
      now: NOW,
    });
    expect(onlySupporters.reached).toBe(true);
    expect(onlySupporters.halfReached).toBe(true);
  });

  it("marchează jumătatea la 50% și ținta la 100%", () => {
    const half = computeObjectiveProgress({
      year: 2026,
      targetAmount: 1_000,
      targetSupporters: 0,
      raisedAmount: 500,
      supporterCount: 0,
      now: NOW,
    });
    expect(half.halfReached).toBe(true);
    expect(half.reached).toBe(false);

    const reached = computeObjectiveProgress({
      year: 2026,
      targetAmount: 1_000,
      targetSupporters: 2,
      raisedAmount: 1_200,
      supporterCount: 2,
      now: NOW,
    });
    expect(reached.reached).toBe(true);
    expect(reached.halfReached).toBe(true);
    expect(reached.amountPct).toBe(100);
    expect(reached.remainingAmount).toBe(0);
    // ținta e atinsă doar când AMBELE componente configurate sunt atinse
    const partial = computeObjectiveProgress({
      year: 2026,
      targetAmount: 1_000,
      targetSupporters: 5,
      raisedAmount: 1_200,
      supporterCount: 2,
      now: NOW,
    });
    expect(partial.reached).toBe(false);
  });

  it("prognozează liniar la ritmul actual pentru anul curent", () => {
    const p = computeObjectiveProgress({
      year: 2026,
      targetAmount: 20_000,
      targetSupporters: 0,
      raisedAmount: 10_000,
      supporterCount: 0,
      now: NOW,
    });
    // la jumătatea anului: 10.000 / 0.5 = 20.000 prognoză
    expect(p.elapsedFraction).toBeGreaterThan(0.49);
    expect(p.elapsedFraction).toBeLessThan(0.51);
    expect(p.forecastAmount).toBeGreaterThan(19_600);
    expect(p.forecastAmount).toBeLessThan(20_400);
    expect(p.reachesTarget).toBe(true);
    // 10.000 rămași împărțiți la lunile rămase (iunie e inclusă în calcul: 7 luni)
    expect(p.monthsLeft).toBe(7);
    expect(p.requiredAmountPerMonth).toBeGreaterThan(1_400);
    expect(p.requiredAmountPerMonth).toBeLessThan(1_450);
  });

  it("semnalizează când ritmul actual nu ajunge la țintă", () => {
    const p = computeObjectiveProgress({
      year: 2026,
      targetAmount: 100_000,
      targetSupporters: 0,
      raisedAmount: 10_000,
      supporterCount: 0,
      now: NOW,
    });
    expect(p.reachesTarget).toBe(false);
    expect(p.forecastAmount).toBeLessThan(25_000);
  });

  it("tratează anii încheiați și anii viitori", () => {
    const past = computeObjectiveProgress({
      year: 2025,
      targetAmount: 1_000,
      targetSupporters: 0,
      raisedAmount: 600,
      supporterCount: 0,
      now: NOW,
    });
    expect(past.isPastYear).toBe(true);
    expect(past.elapsedFraction).toBe(1);
    expect(past.forecastAmount).toBe(600);
    expect(past.monthsLeft).toBe(0);
    expect(past.reachesTarget).toBe(false);

    const future = computeObjectiveProgress({
      year: 2027,
      targetAmount: 1_000,
      targetSupporters: 0,
      raisedAmount: 0,
      supporterCount: 0,
      now: NOW,
    });
    expect(future.isFutureYear).toBe(true);
    expect(future.elapsedFraction).toBe(0);
    expect(future.monthsLeft).toBe(12);
    expect(future.forecastAmount).toBe(0);
    expect(future.currentAmountPerMonth).toBe(0);
    expect(future.reachesTarget).toBe(false);
  });

  it("nu împarte la zero și limitează procentele la 100", () => {
    const p = computeObjectiveProgress({
      year: 2026,
      targetAmount: 0,
      targetSupporters: 0,
      raisedAmount: 500,
      supporterCount: 2,
      now: NOW,
    });
    expect(p.overallPct).toBe(0);
    expect(p.reached).toBe(false);
    expect(p.halfReached).toBe(false);

    const over = computeObjectiveProgress({
      year: 2026,
      targetAmount: 100,
      targetSupporters: 0,
      raisedAmount: 500,
      supporterCount: 0,
      now: NOW,
    });
    expect(over.amountPct).toBe(100);
    expect(over.remainingAmount).toBe(0);
  });

  it("cunoaște anii bisecți", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });
});
