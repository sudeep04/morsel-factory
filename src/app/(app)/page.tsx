import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  getDayEntries,
  getDayTargets,
  getDayTotals,
  getDayType,
  getProfile,
  getStreak,
  getSupplementsWithStatus,
  getWaterGlasses,
  getWeightHistory,
} from "@/lib/db/queries";
import { DAY_TYPES, defaultDayTargets, effectiveTargets, targetsForDay } from "@/lib/nutrition";
import { friendlyToday, todayIn } from "@/lib/dates";
import { inferMealSlot } from "@/lib/slots";
import { IntakeHero } from "@/components/home/CalorieRing";
import { MacroBars } from "@/components/home/MacroBars";
import { EntryList } from "@/components/home/EntryList";
import { WaterTracker } from "@/components/home/WaterTracker";
import { SupplementsCard } from "@/components/home/SupplementsCard";
import { DayTypeSelector } from "@/components/home/TrainingChip";
import { DayNav } from "@/components/home/DayNav";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const tz = profile.timezone;
  const today = todayIn(tz);
  // Browse past days via ?d= — clamped to today and back
  const { d } = await searchParams;
  const viewing = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today ? d : today;
  const isToday = viewing === today;
  const currentSlot = isToday ? inferMealSlot(new Date(), tz) : undefined;
  const [totals, entries, streak, water, weights, supplementList, dayType, customTargets] =
    await Promise.all([
      getDayTotals(userId, viewing),
      getDayEntries(userId, viewing),
      getStreak(userId, today),
      getWaterGlasses(userId, viewing),
      getWeightHistory(userId, 2),
      getSupplementsWithStatus(userId, viewing),
      getDayType(userId, viewing),
      getDayTargets(userId),
    ]);
  // With Heavy disabled, a leftover 'heavy' marker counts as a training day
  const enabledDayTypes = profile.heavyDayEnabled
    ? DAY_TYPES
    : DAY_TYPES.filter((t) => t !== "heavy");
  const effectiveDayType = dayType === "heavy" && !profile.heavyDayEnabled ? "training" : dayType;
  const targets = targetsForDay(profile, effectiveDayType, customTargets);
  const dayCalories = (() => {
    const defaults = defaultDayTargets(effectiveTargets(profile));
    return Object.fromEntries(
      DAY_TYPES.map((t) => [t, customTargets[t]?.calories ?? defaults[t].calories]),
    ) as Record<(typeof DAY_TYPES)[number], number>;
  })();

  const dinnerLogged = entries.some(
    (e) => (e.mealSlot ?? inferMealSlot(new Date(e.loggedAt), tz)) === "dinner",
  );
  const dayClosedWell = isToday && dinnerLogged && totals.calories <= targets.calories;

  const viewingFriendly = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(`${viewing}T00:00:00Z`));

  const latestWeight = weights.at(-1)?.weightKg ?? profile.weightKg;
  const prevWeight = weights.length >= 2 ? weights[0].weightKg : null;
  const weightDelta =
    latestWeight != null && prevWeight != null
      ? Math.round((latestWeight - prevWeight) * 10) / 10
      : null;

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 flex items-end justify-between pt-7 pb-4 px-1">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            {isToday ? friendlyToday(tz) : viewingFriendly}
          </p>
          <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">
            {isToday ? "Today" : viewingFriendly.split(",")[0]}
          </h1>
        </div>
        {streak >= 2 ? (
          <div className="mb-1 flex items-center gap-1.5 rounded-full border border-apricot/30 bg-apricot/10 px-3 py-1.5">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M12 3c1 3-1.8 4.6-1.8 7A4.6 4.6 0 0 0 12 13.6c3.4-1.8 1.4-5 1.4-5 2.6 1.5 4.6 4.3 4.6 7.2A6 6 0 0 1 6 15.8C6 10 10.8 8.4 12 3Z"
                fill="var(--color-apricot)"
              />
            </svg>
            <span className="tnum text-xs font-semibold text-apricot">{streak}-day streak</span>
          </div>
        ) : (
          <svg width="34" height="34" viewBox="0 0 56 56" aria-hidden className="mb-1 opacity-90">
            <path
              d="M 39.9 17.9 A 15.4 15.4 0 1 1 33.5 14.2"
              fill="none"
              stroke="var(--color-cream)"
              strokeWidth="4.6"
              strokeLinecap="round"
            />
            <circle cx="40.1" cy="18.5" r="3.1" fill="var(--color-apricot)" />
          </svg>
        )}
      </header>

      <div className="reveal-1 mb-4">
        <DayNav date={viewing} today={today} />
      </div>

      {profile.trainingMode && isToday && (
        <div className="reveal-1 mb-4">
          <DayTypeSelector
            dayType={effectiveDayType}
            calories={dayCalories}
            types={enabledDayTypes}
          />
        </div>
      )}

      <section className="reveal-1">
        <IntakeHero consumed={totals.calories} target={targets.calories} />
        {dayClosedWell && (
          <p className="mt-3 text-center text-xs font-medium tracking-wide text-fat">
            ✦ Kitchen closed — right on budget
          </p>
        )}
      </section>

      <section className="reveal-2 mt-6">
        <h2 className="font-display mb-3 px-1 text-xl font-medium tracking-tight">Meals</h2>
        <EntryList entries={entries} timezone={tz} currentSlot={currentSlot} showAdd={isToday} />
      </section>

      <section className="reveal-3 mt-6">
        <MacroBars
          values={{
            protein: { consumed: totals.proteinG, target: targets.proteinG },
            carbs: { consumed: totals.carbsG, target: targets.carbsG },
            fat: { consumed: totals.fatG, target: targets.fatG },
            fiber: { consumed: totals.fiberG, target: targets.fiberG },
          }}
        />
      </section>

      <section className="reveal-4 mt-4 grid grid-cols-1 gap-4">
        {isToday && <SupplementsCard items={supplementList} />}
        {isToday && profile.showWater && <WaterTracker glasses={water} />}
        {isToday && profile.showWeight && latestWeight != null && (
          <Link href="/analytics" className="card press flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="text-apricot" aria-hidden>
                  <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M8.5 9.5A4.5 4.5 0 0 1 15.5 9.5l-1.8 2A2.5 2.5 0 0 0 10.3 11.5l-1.8-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <p className="text-xs tracking-wide text-ink-dim">Weight</p>
                <p className="tnum font-display text-xl font-medium">
                  {Math.round(latestWeight * 10) / 10}
                  <span className="ml-1 text-xs font-normal text-ink-faint">kg</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {weightDelta != null && weightDelta !== 0 && (
                <span
                  className={`tnum rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    weightDelta > 0 ? "bg-carbs/15 text-carbs" : "bg-fat/15 text-fat"
                  }`}
                >
                  {weightDelta > 0 ? "+" : ""}
                  {weightDelta} kg
                </span>
              )}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-ink-faint" aria-hidden>
                <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </Link>
        )}
      </section>

    </main>
  );
}
