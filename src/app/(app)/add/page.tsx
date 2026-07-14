import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getFrequentFoods, getProfile } from "@/lib/db/queries";
import { isMealSlot, slotLabels } from "@/lib/slots";
import { AddTabs } from "@/components/add/AddTabs";

export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<{ slot?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const { slot } = await searchParams;
  const initialSlot = isMealSlot(slot) ? slot : null;

  const foods = await getFrequentFoods(userId);

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          {initialSlot ? `Log ${slotLabels[initialSlot]}` : "Log a meal"}
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Add</h1>
      </header>
      <AddTabs foods={foods} initialSlot={initialSlot} />
    </main>
  );
}
