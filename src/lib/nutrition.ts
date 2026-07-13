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
