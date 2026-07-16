import type { ActivityLevel, Profile } from "@/lib/db/schema";

export const activityMultipliers: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const activityLabels: Record<ActivityLevel, string> = {
  sedentary: "Sedentary",
  light: "Lightly active",
  moderate: "Moderately active",
  active: "Active",
  very_active: "Very active",
};

export interface Targets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

/** Dietary fiber guideline: 14 g per 1,000 kcal. */
export function fiberTarget(calories: number): number {
  return Math.round((calories / 1000) * 14);
}

/** Mifflin-St Jeor BMR. Returns null when the profile is incomplete. */
export function bmr(p: {
  weightKg?: number | null;
  heightCm?: number | null;
  age?: number | null;
  sex?: "male" | "female" | null;
}): number | null {
  const { weightKg, heightCm, age, sex } = p;
  if (!weightKg || !heightCm || !age || !sex) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "male" ? base + 5 : base - 161;
}

/** TDEE = BMR x activity multiplier, rounded to the nearest 10 kcal. */
export function suggestedCalories(p: {
  weightKg?: number | null;
  heightCm?: number | null;
  age?: number | null;
  sex?: "male" | "female" | null;
  activityLevel: ActivityLevel;
}): number | null {
  const b = bmr(p);
  if (b === null) return null;
  return Math.round((b * activityMultipliers[p.activityLevel]) / 10) * 10;
}

/** 30% protein / 40% carbs / 30% fat, rounded to 5 g. */
export function macroSplit(calories: number): Omit<Targets, "calories" | "fiberG"> {
  const round5 = (n: number) => Math.round(n / 5) * 5;
  return {
    proteinG: round5((calories * 0.3) / 4),
    carbsG: round5((calories * 0.4) / 4),
    fatG: round5((calories * 0.3) / 9),
  };
}

export function suggestedTargets(p: Parameters<typeof suggestedCalories>[0]): Targets | null {
  const calories = suggestedCalories(p);
  if (calories === null) return null;
  return { calories, ...macroSplit(calories), fiberG: fiberTarget(calories) };
}

const FALLBACK: Targets = { calories: 2000, proteinG: 150, carbsG: 200, fatG: 65, fiberG: 28 };

export type DayType = "rest" | "training" | "heavy";
export const DAY_TYPES: DayType[] = ["rest", "training", "heavy"];
export const dayTypeLabels: Record<DayType, string> = {
  rest: "Rest",
  training: "Training",
  heavy: "Heavy",
};

export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday-first weekday index (0-6) for a yyyy-mm-dd date string. */
export function weekdayIndex(dateStr: string): number {
  return (new Date(`${dateStr}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function parseWeeklySchedule(raw: string | null | undefined): DayType[] | null {
  if (!raw) return null;
  const parts = raw.split(",");
  if (parts.length !== 7) return null;
  const types = parts.map((p) => p.trim());
  return types.every((t): t is DayType => (DAY_TYPES as string[]).includes(t))
    ? (types as DayType[])
    : null;
}

/**
 * Day type for a date: an explicit per-day marker wins, then the weekly
 * schedule, then rest. Heavy demotes to training when the heavy type is off.
 */
export function resolveDayType(
  explicit: DayType | null,
  scheduleRaw: string | null | undefined,
  date: string,
  heavyEnabled: boolean,
): DayType {
  const schedule = parseWeeklySchedule(scheduleRaw);
  const t = explicit ?? schedule?.[weekdayIndex(date)] ?? "rest";
  return t === "heavy" && !heavyEnabled ? "training" : t;
}

export interface DayTargetSet {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** Suggested per-day-type targets derived from the base: rest −200, training +300, heavy +500. */
export function defaultDayTargets(base: Targets): Record<DayType, DayTargetSet> {
  const mk = (calories: number): DayTargetSet => ({
    calories: Math.max(1000, calories),
    ...macroSplit(Math.max(1000, calories)),
  });
  return {
    rest: mk(base.calories - 200),
    training: mk(base.calories + 300),
    heavy: mk(base.calories + 500),
  };
}

/**
 * Targets for a specific day. With training mode on, each day type (rest /
 * training / heavy) has its own fully-editable calorie + macro set; fiber
 * follows that day's calories.
 */
export function targetsForDay(
  profile: Profile | null | undefined,
  dayType: DayType,
  custom?: Partial<Record<DayType, DayTargetSet>>,
): Targets {
  const base = effectiveTargets(profile);
  if (!profile?.trainingMode) return base;
  const set = custom?.[dayType] ?? defaultDayTargets(base)[dayType];
  return { ...set, fiberG: fiberTarget(set.calories) };
}

/**
 * The targets the app actually tracks against: user overrides where set,
 * otherwise the TDEE suggestion, otherwise a sane fallback.
 * Single source of truth for Home and Analytics.
 */
export function effectiveTargets(profile: Profile | null | undefined): Targets {
  const suggested = profile ? suggestedTargets(profile) : null;
  const calories = profile?.calorieTarget ?? suggested?.calories ?? FALLBACK.calories;
  const split = macroSplit(calories);
  return {
    calories,
    proteinG: profile?.proteinTargetG ?? (profile?.calorieTarget ? split.proteinG : suggested?.proteinG ?? split.proteinG),
    carbsG: profile?.carbsTargetG ?? (profile?.calorieTarget ? split.carbsG : suggested?.carbsG ?? split.carbsG),
    fatG: profile?.fatTargetG ?? (profile?.calorieTarget ? split.fatG : suggested?.fatG ?? split.fatG),
    fiberG: fiberTarget(calories),
  };
}
