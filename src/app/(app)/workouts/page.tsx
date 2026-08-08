import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  getLatestReadyStrategy,
  getLatestStrategy,
  getProfile,
  getRecentScores,
  getStrategyChat,
  getUpcomingWod,
  getWodByDate,
} from "@/lib/db/queries";
import { addDays, todayIn } from "@/lib/dates";
import { WodBody } from "@/components/workouts/WodBody";
import { ScoreLog } from "@/components/workouts/ScoreLog";
import { StrategyPanel } from "@/components/workouts/StrategyPanel";

// "2026-07-18" -> "Saturday, 18 July" (date strings are tz-less calendar days)
function friendlyWodDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateStr}T00:00:00Z`));
}

export default async function WorkoutsPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  if (!profile.workoutsEnabled) {
    return (
      <main className="px-5 pt-safe">
        <header className="reveal-0 px-1 pt-7 pb-6">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            Train
          </p>
          <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">
            The WOD.
          </h1>
        </header>
        <section className="card reveal-1 p-5">
          <p className="font-medium">Workout tracking is off</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-dim">
            Turn it on to see your gym&apos;s daily workout here, log your
            scores, and get a personal strategy each evening.
          </p>
          <Link
            href="/settings"
            className="press mt-4 block w-full rounded-full border border-apricot/40 py-2.5 text-center text-sm font-semibold text-apricot"
          >
            Enable in Settings
          </Link>
        </section>
      </main>
    );
  }

  const today = todayIn(profile.timezone);
  const [wod, scores] = await Promise.all([
    getUpcomingWod(today, profile.timezone),
    getRecentScores(userId),
  ]);
  // The workout the athlete DID is today's (or yesterday's, if they missed
  // logging before the next WOD landed) — never the upcoming preview.
  const yesterday = addDays(today, -1);
  const [todayWod, yesterdayWod] = await Promise.all([
    wod?.wodDate === today ? Promise.resolve(wod) : getWodByDate(today),
    getWodByDate(yesterday),
  ]);
  const logTargets = [
    ...(todayWod ? [{ id: todayWod.id, wodDate: todayWod.wodDate, label: "Today" }] : []),
    ...(yesterdayWod
      ? [{ id: yesterdayWod.id, wodDate: yesterdayWod.wodDate, label: "Yesterday" }]
      : []),
  ];
  // Prefer the latest READY brief — a failed rewrite (error row on top)
  // must not hide a working one. Error-only means it never generated.
  const [readyStrategy, anyStrategy, chat] = wod
    ? await Promise.all([
        getLatestReadyStrategy(userId, wod.id),
        getLatestStrategy(userId, wod.id),
        getStrategyChat(userId, wod.id),
      ])
    : [null, null, []];
  const strategy = readyStrategy ?? anyStrategy;
  const dayChip =
    wod?.wodDate === today
      ? "Today"
      : wod?.wodDate === addDays(today, 1)
        ? "Tomorrow"
        : null;

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 px-1 pt-7 pb-6">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Train
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">
          The WOD.
        </h1>
      </header>

      {wod ? (
        <section className="card reveal-1 overflow-hidden">
          <div className="flex items-baseline justify-between gap-3 border-b border-line bg-raised/60 px-5 py-3.5">
            {dayChip ? (
              <span className="rounded-full border border-apricot/50 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-apricot uppercase">
                {dayChip}
              </span>
            ) : (
              <span className="text-[10px] font-semibold tracking-[0.14em] text-ink-faint uppercase">
                Up next
              </span>
            )}
            <p className="font-display text-sm text-ink-dim italic">
              {friendlyWodDate(wod.wodDate)}
            </p>
          </div>
          <div className="px-5 py-4">
            <WodBody body={wod.body} />
          </div>
        </section>
      ) : null}

      {wod && <StrategyPanel wodId={wod.id} strategy={strategy} chat={chat} />}

      {!wod && (
        <section className="card reveal-1 p-5">
          <p className="font-medium">No workout posted yet</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-dim">
            The WOD usually lands around 8:45 PM. Check back after your coach
            posts it.
          </p>
        </section>
      )}

      <ScoreLog
        targets={logTargets}
        today={today}
        weightUnit={profile.weightUnit === "lb" ? "lb" : "kg"}
        scores={scores}
      />

      <Link
        href="/workouts/benchmarks"
        className="card press reveal-3 mt-6 flex items-center justify-between p-4"
      >
        <div>
          <p className="font-medium">Benchmarks &amp; 1RMs</p>
          <p className="mt-0.5 text-xs text-ink-faint">
            Your lifts, named WODs, and skills
          </p>
        </div>
        <span aria-hidden className="text-ink-faint">→</span>
      </Link>
      <div className="pb-4" />
    </main>
  );
}
