/**
 * Calcule pure pentru obiective: procente, ritm necesar, prognoză.
 * Progresul vine mereu din donații (amount_base, anul din received_on, categoria susținătorului).
 */
export interface ObjectiveProgressInput {
  year: number;
  targetAmount: number;
  targetSupporters: number;
  raisedAmount: number;
  supporterCount: number;
  now?: Date;
}

export interface ObjectiveProgress {
  amountPct: number;
  supportersPct: number;
  /** Procentul agregat: min(procent bani, procent susținători) pentru țintele configurate. */
  overallPct: number;
  remainingAmount: number;
  remainingSupporters: number;
  monthsLeft: number;
  requiredAmountPerMonth: number;
  currentAmountPerMonth: number;
  elapsedFraction: number;
  forecastAmount: number;
  forecastSupporters: number;
  reachesTarget: boolean;
  meetsAmountTarget: boolean;
  meetsSupportersTarget: boolean;
  halfReached: boolean;
  reached: boolean;
  hasAmountTarget: boolean;
  hasSupportersTarget: boolean;
  /** Anul e deja încheiat. */
  isPastYear: boolean;
  /** Anul nu a început încă. */
  isFutureYear: boolean;
}

const clampPct = (value: number) => Math.max(0, Math.min(100, value));

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function computeObjectiveProgress(input: ObjectiveProgressInput): ObjectiveProgress {
  const now = input.now ?? new Date();
  const currentYear = now.getFullYear();
  const targetAmount = Math.max(0, Number(input.targetAmount) || 0);
  const targetSupporters = Math.max(0, Math.trunc(Number(input.targetSupporters) || 0));
  const raisedAmount = Math.max(0, Number(input.raisedAmount) || 0);
  const supporterCount = Math.max(0, Math.trunc(Number(input.supporterCount) || 0));

  const hasAmountTarget = targetAmount > 0;
  const hasSupportersTarget = targetSupporters > 0;
  const amountRatio = hasAmountTarget ? raisedAmount / targetAmount : 1;
  const supportersRatio = hasSupportersTarget ? supporterCount / targetSupporters : 1;

  const amountPct = hasAmountTarget ? clampPct(amountRatio * 100) : 0;
  const supportersPct = hasSupportersTarget ? clampPct(supportersRatio * 100) : 0;
  const ratios: number[] = [];
  if (hasAmountTarget) ratios.push(amountRatio);
  if (hasSupportersTarget) ratios.push(supportersRatio);
  const overallRatio = ratios.length ? Math.min(...ratios) : 0;
  const overallPct = clampPct(overallRatio * 100);

  const meetsAmountTarget = !hasAmountTarget || raisedAmount >= targetAmount;
  const meetsSupportersTarget = !hasSupportersTarget || supporterCount >= targetSupporters;
  const reached = (hasAmountTarget || hasSupportersTarget) && meetsAmountTarget && meetsSupportersTarget;
  const halfReached = (hasAmountTarget || hasSupportersTarget) && overallRatio >= 0.5;

  let elapsedFraction: number;
  let monthsLeft: number;
  if (input.year < currentYear) {
    elapsedFraction = 1;
    monthsLeft = 0;
  } else if (input.year > currentYear) {
    elapsedFraction = 0;
    monthsLeft = 12;
  } else {
    const start = new Date(currentYear, 0, 1);
    const end = new Date(currentYear + 1, 0, 1);
    elapsedFraction = (now.getTime() - start.getTime()) / (end.getTime() - start.getTime());
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86_400_000) + 1;
    const daysInYear = isLeapYear(currentYear) ? 366 : 365;
    // Include luna curentă în lunile rămase (ex. în decembrie mai e o lună).
    monthsLeft = Math.max(1, 12 - Math.floor(((dayOfYear - 1) / daysInYear) * 12));
  }

  const elapsedMonths = elapsedFraction * 12;
  const currentAmountPerMonth = elapsedMonths > 0 ? raisedAmount / elapsedMonths : 0;
  const forecastAmount =
    input.year < currentYear
      ? raisedAmount
      : elapsedFraction > 0
        ? raisedAmount / elapsedFraction
        : 0;
  const forecastSupporters =
    input.year < currentYear
      ? supporterCount
      : elapsedFraction > 0
        ? supporterCount / elapsedFraction
        : 0;

  const remainingAmount = Math.max(0, round2(targetAmount - raisedAmount));
  const remainingSupporters = Math.max(0, targetSupporters - supporterCount);
  const requiredAmountPerMonth = monthsLeft > 0 ? remainingAmount / monthsLeft : remainingAmount;

  const forecastMeetsAmount = !hasAmountTarget || forecastAmount >= targetAmount;
  const forecastMeetsSupporters = !hasSupportersTarget || forecastSupporters >= targetSupporters;

  return {
    amountPct: round2(amountPct),
    supportersPct: round2(supportersPct),
    overallPct: round2(overallPct),
    remainingAmount: round2(remainingAmount),
    remainingSupporters,
    monthsLeft,
    requiredAmountPerMonth: round2(requiredAmountPerMonth),
    currentAmountPerMonth: round2(currentAmountPerMonth),
    elapsedFraction,
    forecastAmount: round2(forecastAmount),
    forecastSupporters: Math.round(forecastSupporters * 10) / 10,
    reachesTarget: forecastMeetsAmount && forecastMeetsSupporters,
    meetsAmountTarget,
    meetsSupportersTarget,
    halfReached,
    reached,
    hasAmountTarget,
    hasSupportersTarget,
    isPastYear: input.year < currentYear,
    isFutureYear: input.year > currentYear,
  };
}
