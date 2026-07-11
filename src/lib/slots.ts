/** Meal-slot helpers, safe for both server and client bundles. */

export const MEAL_SLOTS = ["breakfast", "lunch", "snacks", "dinner"] as const;
export type MealSlotName = (typeof MEAL_SLOTS)[number];

export const slotLabels: Record<MealSlotName, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snacks",
  dinner: "Dinner",
};

export function inferSlotFromHour(hour: number): MealSlotName {
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 19) return "snacks";
  return "dinner";
}

/** Server: slot for a timestamp in the user's timezone. */
export function inferMealSlot(at: Date, tz: string): MealSlotName {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hourCycle: "h23",
    }).format(at),
  );
  return inferSlotFromHour(hour);
}

/** Client: slot for "now" using device time (matches the user's tz in practice). */
export function inferSlotNow(): MealSlotName {
  return inferSlotFromHour(new Date().getHours());
}

export function isMealSlot(v: unknown): v is MealSlotName {
  return typeof v === "string" && (MEAL_SLOTS as readonly string[]).includes(v);
}
