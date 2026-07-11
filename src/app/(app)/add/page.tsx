import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getFrequentFoods, getProfile } from "@/lib/db/queries";
import { AddTabs } from "@/components/add/AddTabs";

export default async function AddPage() {
  const session = await auth();
  const userId = session!.user!.id!;

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");

  const foods = await getFrequentFoods(userId);

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Log a meal
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">Add</h1>
      </header>
      <AddTabs foods={foods} />
    </main>
  );
}
