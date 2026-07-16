import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getFrequentFoods, getProfile } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";
import { isMealSlot, slotLabels } from "@/lib/slots";
import { AddTabs } from "@/components/add/AddTabs";

export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<{ slot?: string; date?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const { slot, date } = await searchParams;
  const initialSlot = isMealSlot(slot) ? slot : null;
  const today = todayIn(profile.timezone);
  const backdate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date < today ? date : null;
  const backdateFriendly = backdate
    ? new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${backdate}T00:00:00Z`))
    : null;

  const foods = await getFrequentFoods(userId);

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          {initialSlot ? `Log ${slotLabels[initialSlot]}` : "Log a meal"}
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Add</h1>
        {backdateFriendly && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-carbs/40 bg-carbs/10 px-3 py-1.5 text-xs font-semibold text-carbs">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="4" y="6" width="16" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
              <path d="M4 10h16M8.5 4v3.5M15.5 4v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Logging for {backdateFriendly}
          </p>
        )}
      </header>
      <AddTabs foods={foods} initialSlot={initialSlot} date={backdate} />
    </main>
  );
}
