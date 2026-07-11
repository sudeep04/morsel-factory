import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  getDayEntries,
  getDayTotals,
  getProfile,
  getStreak,
  getWaterGlasses,
} from "@/lib/db/queries";
import { effectiveTargets } from "@/lib/nutrition";
import { friendlyToday, todayIn } from "@/lib/dates";
import { inferMealSlot } from "@/lib/slots";
import { CalorieRing } from "@/components/home/CalorieRing";
import { MacroBars } from "@/components/home/MacroBars";
import { EntryList } from "@/components/home/EntryList";
import { WaterTracker } from "@/components/home/WaterTracker";

export default async function HomePage() {
  const session = await auth();
  const userId = session!.user!.id!;

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const tz = profile.timezone;
  const today = todayIn(tz);
  const [totals, entries, streak, water] = await Promise.all([
    getDayTotals(userId, today),
    getDayEntries(userId, today),
    getStreak(userId, today),
    getWaterGlasses(userId, today),
  ]);
  const targets = effectiveTargets(profile);

  const dinnerLogged = entries.some(
    (e) => (e.mealSlot ?? inferMealSlot(new Date(e.loggedAt), tz)) === "dinner",
  );
  const dayClosedWell = dinnerLogged && totals.calories <= targets.calories;

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 flex items-end justify-between pt-7 pb-6 px-1">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            {friendlyToday(tz)}
          </p>
          <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Today</h1>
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
              stroke="#f4ecdd"
              strokeWidth="4.6"
              strokeLinecap="round"
            />
            <circle cx="40.1" cy="18.5" r="3.1" fill="#ffb27d" />
          </svg>
        )}
      </header>

      <section className="reveal-1 py-2">
        <CalorieRing consumed={totals.calories} target={targets.calories} />
        {dayClosedWell && (
          <p className="mt-4 text-center text-xs font-medium tracking-wide text-fat">
            ✦ Kitchen closed — right on budget
          </p>
        )}
      </section>

      <section className="reveal-2 mt-6">
        <MacroBars
          values={{
            protein: { consumed: totals.proteinG, target: targets.proteinG },
            carbs: { consumed: totals.carbsG, target: targets.carbsG },
            fat: { consumed: totals.fatG, target: targets.fatG },
          }}
        />
      </section>

      <section className="reveal-3 mt-4">
        <WaterTracker glasses={water} />
      </section>

      <section className="reveal-4 mt-8">
        <h2 className="font-display mb-3 px-1 text-xl font-medium tracking-tight">Meals</h2>
        <EntryList entries={entries} timezone={tz} />
      </section>
    </main>
  );
}
