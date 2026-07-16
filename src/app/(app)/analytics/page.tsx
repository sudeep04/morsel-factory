import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  getDayTargets,
  getDayTypesInRange,
  getProfile,
  getRangeAggregates,
  getRangeEntries,
  getWeightHistory,
} from "@/lib/db/queries";
import { effectiveTargets, resolveDayType, targetsForDay, type DayType } from "@/lib/nutrition";
import { mondayOf, shortDate, timeIn, todayIn, weekRange } from "@/lib/dates";
import { AnalyticsClient, type ChartDay, type DayEntry } from "@/components/analytics/AnalyticsClient";
import { WeightCard } from "@/components/analytics/WeightCard";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ w?: string; d?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const { w, d } = await searchParams;
  const offset = Math.min(0, Math.max(-52, Number(w) || 0));

  const tz = profile.timezone;
  const today = todayIn(tz);
  const week = weekRange(tz, offset);
  const trendStart = weekRange(tz, offset - 3).start;
  const targets = effectiveTargets(profile);

  const [aggregates, weekEntries, trendAggregates, weightHistory, dayTypesMap, customTargets] =
    await Promise.all([
      getRangeAggregates(userId, week.start, week.end),
      getRangeEntries(userId, week.start, week.end),
      getRangeAggregates(userId, trendStart, week.end),
      getWeightHistory(userId, 120),
      getDayTypesInRange(userId, trendStart, week.end),
      getDayTargets(userId),
    ]);

  // Per-date targets: each day is judged against ITS OWN goal (rest/training/heavy)
  const variableTargets = profile.trainingMode;
  const typeFor = (date: string): DayType =>
    resolveDayType(
      dayTypesMap.get(date) ?? null,
      profile.weeklySchedule,
      date,
      profile.heavyDayEnabled,
    );
  const targetsFor = (date: string) => targetsForDay(profile, typeFor(date), customTargets);

  const byDate = new Map(aggregates.map((a) => [a.date, a]));
  const days: ChartDay[] = week.days.map((date) => {
    const a = byDate.get(date);
    const t = targetsFor(date);
    return {
      date,
      calories: a?.calories ?? 0,
      proteinG: a?.proteinG ?? 0,
      carbsG: a?.carbsG ?? 0,
      fatG: a?.fatG ?? 0,
      fiberG: a?.fiberG ?? 0,
      entryCount: a?.entryCount ?? 0,
      dayType: typeFor(date),
      targets: {
        calories: t.calories,
        proteinG: t.proteinG,
        carbsG: t.carbsG,
        fatG: t.fatG,
        fiberG: t.fiberG,
      },
    };
  });

  const entriesByDate: Record<string, DayEntry[]> = {};
  for (const e of weekEntries) {
    (entriesByDate[e.loggedDate] ??= []).push({
      id: e.id,
      name: e.name,
      quantity: e.quantity,
      calories: e.calories,
      time: timeIn(tz, new Date(e.loggedAt)),
    });
  }

  // Selected day: ?d= if valid, else today when viewing this week, else last logged day
  const validD = d && week.days.includes(d) && d <= today ? d : null;
  const lastLogged = [...days].reverse().find((day) => day.entryCount > 0)?.date ?? null;
  const initialSelected = validD ?? (offset === 0 ? today : lastLogged);

  // 4-week trend: avg kcal on logged days, per week ending at the viewed week
  const trendWeeks = new Map<string, { total: number; loggedDays: number }>();
  for (const a of trendAggregates) {
    const monday = mondayOf(a.date);
    const t = trendWeeks.get(monday) ?? { total: 0, loggedDays: 0 };
    t.total += a.calories;
    t.loggedDays += 1;
    trendWeeks.set(monday, t);
  }
  // avg target per trend week, over that week's LOGGED days
  const trendWeekDates = new Map<string, string[]>();
  for (const a of trendAggregates) {
    const monday = mondayOf(a.date);
    (trendWeekDates.get(monday) ?? trendWeekDates.set(monday, []).get(monday)!).push(a.date);
  }
  const trend = Array.from({ length: 4 }, (_, i) => {
    const monday = weekRange(tz, offset - 3 + i).start;
    const t = trendWeeks.get(monday);
    const dates = trendWeekDates.get(monday) ?? [];
    const avgTarget = dates.length
      ? Math.round(dates.reduce((s, d) => s + targetsFor(d).calories, 0) / dates.length)
      : effectiveTargets(profile).calories;
    return {
      label: shortDate(monday),
      avg: t ? t.total / t.loggedDays : 0,
      avgTarget,
      current: i === 3,
    };
  });

  // Fuel mix: average grams per logged day this week
  const logged = days.filter((day) => day.entryCount > 0);
  const avg = (fn: (d: ChartDay) => number) =>
    logged.length ? Math.round(logged.reduce((s, day) => s + fn(day), 0) / logged.length) : 0;
  const fuel = logged.length
    ? { p: avg((x) => x.proteinG), c: avg((x) => x.carbsG), f: avg((x) => x.fatG) }
    : null;
  const avgCalories = avg((x) => x.calories);

  // Week in review — every day judged against its OWN target
  const adherencePct = logged.length
    ? Math.round(
        (logged.reduce((s, d) => s + d.calories / d.targets.calories, 0) / logged.length) * 100,
      )
    : 0;
  const sumDelta = Math.round(
    logged.reduce((s, d) => s + d.calories, 0) - logged.reduce((s, d) => s + d.targets.calories, 0),
  );
  const onTargetDays = logged.filter(
    (d) => Math.abs(d.calories / d.targets.calories - 1) <= 0.1,
  ).length;
  const bestDay = logged.length
    ? logged.reduce((best, day) =>
        Math.abs(day.calories - day.targets.calories) <
        Math.abs(best.calories - best.targets.calories)
          ? day
          : best,
      )
    : null;
  const proteinHits = logged.filter((day) => day.proteinG >= day.targets.proteinG * 0.9).length;

  const label =
    offset === 0 ? "This week" : offset === -1 ? "Last week" : `${shortDate(week.start)} – ${shortDate(week.end)}`;

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Your weeks
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Rhythm</h1>
      </header>

      <div className="reveal-1 mb-4 flex items-center justify-between px-1">
        <Link
          href={`/analytics?w=${offset - 1}`}
          aria-label="Previous week"
          className="press flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink-dim"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M14.5 6 9 12l5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <div className="text-center">
          <p className="font-medium">{label}</p>
          <p className="tnum text-xs text-ink-faint">
            {shortDate(week.start)} – {shortDate(week.end)}
          </p>
        </div>
        {offset < 0 ? (
          <Link
            href={`/analytics?w=${offset + 1}`}
            aria-label="Next week"
            className="press flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink-dim"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        ) : (
          <span className="h-10 w-10" />
        )}
      </div>

      <div className="reveal-2">
        <AnalyticsClient
          key={`${offset}-${initialSelected}`}
          days={days}
          entriesByDate={entriesByDate}
          variable={variableTargets}
          today={today}
          offset={offset}
          currentMonday={mondayOf(today)}
          initialSelected={initialSelected}
          trend={trend}
          fuel={fuel}
          fuelTargets={{ p: targets.proteinG, c: targets.carbsG, f: targets.fatG }}
        />
      </div>

      <section className="reveal-3 mt-4">
        <div className="card p-5">
          <p className="mb-3 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            Week in review
          </p>
          {logged.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-dim">
              Nothing logged this week{offset === 0 ? " yet" : ""}.
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-xs text-ink-dim">
                    Daily average · {logged.length} day{logged.length > 1 ? "s" : ""} logged
                    {variableTargets ? " · vs each day's own goal" : ""}
                  </p>
                  <p className="font-display tnum mt-1 text-3xl font-medium text-cream">
                    {avgCalories.toLocaleString()}
                    <span className="ml-1 text-sm font-normal text-ink-faint">kcal</span>
                  </p>
                </div>
                <span
                  className={`tnum rounded-full px-3 py-1.5 text-xs font-semibold ${
                    adherencePct > 110
                      ? "bg-danger/15 text-danger"
                      : adherencePct > 105
                        ? "bg-carbs/15 text-carbs"
                        : "bg-fat/15 text-fat"
                  }`}
                >
                  {adherencePct}% of goal · {sumDelta > 0 ? "+" : ""}
                  {sumDelta.toLocaleString()}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2.5 border-t border-line pt-4">
                <div>
                  <p className="text-[10px] tracking-wide text-ink-faint">Logged</p>
                  <p className="tnum mt-0.5 text-lg font-medium text-cream">
                    {logged.length}
                    <span className="text-xs text-ink-faint">/7</span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-ink-faint">On target</p>
                  <p className="tnum mt-0.5 text-lg font-medium text-fat">
                    {onTargetDays}
                    <span className="text-xs text-ink-faint">/{logged.length}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-ink-faint">Protein hit</p>
                  <p className="tnum mt-0.5 text-lg font-medium text-protein">
                    {Math.round((proteinHits / logged.length) * 100)}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-ink-faint">Best day</p>
                  <p className="tnum mt-0.5 text-lg font-medium text-apricot">
                    {bestDay ? shortDate(bestDay.date) : "—"}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="reveal-4 mt-4">
        <WeightCard
          history={weightHistory.map((w) => ({ date: w.loggedDate, kg: Math.round(w.weightKg * 10) / 10 }))}
          currentKg={profile.weightKg ?? null}
        />
      </section>
    </main>
  );
}
