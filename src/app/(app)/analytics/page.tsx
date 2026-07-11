import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getProfile, getRangeAggregates } from "@/lib/db/queries";
import { effectiveTargets } from "@/lib/nutrition";
import { shortDate, todayIn, weekRange } from "@/lib/dates";
import { WeekChart, type ChartDay } from "@/components/analytics/WeekChart";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ w?: string }>;
}) {
  const session = await auth();
  const userId = session!.user!.id!;

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const { w } = await searchParams;
  const offset = Math.min(0, Math.max(-52, Number(w) || 0));

  const tz = profile.timezone;
  const today = todayIn(tz);
  const week = weekRange(tz, offset);
  const targets = effectiveTargets(profile);

  const aggregates = await getRangeAggregates(userId, week.start, week.end);
  const byDate = new Map(aggregates.map((a) => [a.date, a]));
  const days: ChartDay[] = week.days.map((date) => {
    const a = byDate.get(date);
    return {
      date,
      calories: a?.calories ?? 0,
      proteinG: a?.proteinG ?? 0,
      carbsG: a?.carbsG ?? 0,
      fatG: a?.fatG ?? 0,
      entryCount: a?.entryCount ?? 0,
    };
  });

  const logged = days.filter((d) => d.entryCount > 0);
  const avg = (fn: (d: ChartDay) => number) =>
    logged.length ? Math.round(logged.reduce((s, d) => s + fn(d), 0) / logged.length) : 0;
  const avgCalories = avg((d) => d.calories);
  const delta = avgCalories - targets.calories;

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
        <WeekChart days={days} target={targets.calories} today={today} targets={targets} />
      </div>

      <section className="reveal-3 mt-4">
        <div className="card p-5">
          {logged.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-dim">
              Nothing logged this week{offset === 0 ? " yet" : ""}.
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-xs text-ink-dim">Daily average · {logged.length} day{logged.length > 1 ? "s" : ""} logged</p>
                  <p className="font-display tnum mt-1 text-3xl font-medium text-cream">
                    {avgCalories.toLocaleString()}
                    <span className="ml-1 text-sm font-normal text-ink-faint">kcal</span>
                  </p>
                </div>
                <span
                  className={`tnum rounded-full px-3 py-1.5 text-xs font-semibold ${
                    delta > 0 ? "bg-danger/15 text-danger" : "bg-fat/15 text-fat"
                  }`}
                >
                  {delta > 0 ? "+" : ""}
                  {delta.toLocaleString()} vs goal
                </span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
                {(
                  [
                    ["Protein", avg((d) => d.proteinG), targets.proteinG, "var(--color-protein)"],
                    ["Carbs", avg((d) => d.carbsG), targets.carbsG, "var(--color-carbs)"],
                    ["Fat", avg((d) => d.fatG), targets.fatG, "var(--color-fat)"],
                  ] as const
                ).map(([label2, val, tgt, color]) => (
                  <div key={label2}>
                    <p className="text-[10px] tracking-wide text-ink-faint">{label2} avg</p>
                    <p className="tnum mt-0.5 text-lg font-medium" style={{ color }}>
                      {val}
                      <span className="text-xs text-ink-faint">/{tgt}g</span>
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
