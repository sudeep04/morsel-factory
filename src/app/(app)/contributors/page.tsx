import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDayEntries, getDayTargets, getDayType, getProfile } from "@/lib/db/queries";
import { resolveDayType, targetsForDay } from "@/lib/nutrition";
import { todayIn } from "@/lib/dates";
import { inferMealSlot } from "@/lib/slots";
import { Contributors, type ContributorEntry } from "@/components/analytics/Contributors";

export default async function ContributorsPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const tz = profile.timezone;
  const today = todayIn(tz);
  const [entries, dayType, customTargets] = await Promise.all([
    getDayEntries(userId, today),
    getDayType(userId, today),
    getDayTargets(userId),
  ]);
  const effectiveDayType = resolveDayType(
    dayType,
    profile.weeklySchedule,
    today,
    profile.heavyDayEnabled,
  );
  const targets = targetsForDay(profile, effectiveDayType, customTargets);

  const items: ContributorEntry[] = entries.map((e) => ({
    id: e.id,
    name: e.name,
    quantity: e.quantity,
    calories: e.calories,
    proteinG: e.proteinG,
    carbsG: e.carbsG,
    fatG: e.fatG,
    fiberG: e.fiberG,
    slot: e.mealSlot ?? inferMealSlot(new Date(e.loggedAt), tz),
  }));

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <Link
          href="/"
          className="press mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-dim"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M14.5 6 9 12l5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Today
        </Link>
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Who&apos;s doing the work
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Contributors</h1>
      </header>

      <Contributors
        entries={items}
        targets={{
          proteinG: targets.proteinG,
          carbsG: targets.carbsG,
          fatG: targets.fatG,
          fiberG: targets.fiberG,
        }}
      />
    </main>
  );
}
