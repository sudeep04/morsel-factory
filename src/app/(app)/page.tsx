import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDayEntries, getDayTotals, getProfile } from "@/lib/db/queries";
import { effectiveTargets } from "@/lib/nutrition";
import { friendlyToday, todayIn } from "@/lib/dates";
import { CalorieRing } from "@/components/home/CalorieRing";
import { MacroBars } from "@/components/home/MacroBars";
import { EntryList } from "@/components/home/EntryList";

export default async function HomePage() {
  const session = await auth();
  const userId = session!.user!.id!;

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const tz = profile.timezone;
  const today = todayIn(tz);
  const [totals, entries] = await Promise.all([
    getDayTotals(userId, today),
    getDayEntries(userId, today),
  ]);
  const targets = effectiveTargets(profile);

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 flex items-end justify-between pt-7 pb-6 px-1">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            {friendlyToday(tz)}
          </p>
          <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Today</h1>
        </div>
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
      </header>

      <section className="reveal-1 py-2">
        <CalorieRing consumed={totals.calories} target={targets.calories} />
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

      <section className="reveal-3 mt-8">
        <div className="mb-3 flex items-baseline justify-between px-1">
          <h2 className="font-display text-xl font-medium tracking-tight">Eaten today</h2>
          {entries.length > 0 && (
            <Link href="/add" className="text-sm font-medium text-apricot">
              Add more
            </Link>
          )}
        </div>
        <EntryList entries={entries} timezone={tz} />
      </section>
    </main>
  );
}
