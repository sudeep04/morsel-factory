import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { supplements } from "@/lib/db/schema";
import { getProfile, getSupplementLogRange } from "@/lib/db/queries";
import { addDays, todayIn } from "@/lib/dates";
import { SupplementHistory } from "@/components/home/SupplementHistory";

const WINDOW_DAYS = 28;

export default async function SupplementsPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const today = todayIn(profile.timezone);
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) =>
    addDays(today, i - (WINDOW_DAYS - 1)),
  );

  const [list, logMap] = await Promise.all([
    db
      .select()
      .from(supplements)
      .where(eq(supplements.userId, userId))
      .orderBy(supplements.sortOrder, supplements.createdAt),
    getSupplementLogRange(userId, days[0], today),
  ]);

  const taken: Record<string, string[]> = {};
  for (const [date, ids] of logMap) taken[date] = [...ids];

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
          Missed days at a glance
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Supplements</h1>
      </header>

      <div className="reveal-1">
        {list.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <p className="font-display text-xl text-ink-dim">Nothing tracked yet.</p>
            <p className="mt-2 text-sm text-ink-faint">
              Add supplements in{" "}
              <Link href="/settings" className="text-apricot underline">
                Settings
              </Link>{" "}
              and they&apos;ll show up here.
            </p>
          </div>
        ) : (
          <SupplementHistory
            supplements={list.map((s) => ({ id: s.id, name: s.name }))}
            days={days}
            taken={taken}
            today={today}
          />
        )}
      </div>
    </main>
  );
}
