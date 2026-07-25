import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getBenchmarks, getProfile } from "@/lib/db/queries";
import { BenchmarksEditor } from "@/components/workouts/BenchmarksEditor";
import { ImportPanel } from "@/components/workouts/ImportPanel";

export default async function BenchmarksPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const profile = await getProfile(userId);
  if (!profile) redirect("/settings?onboarding=1");
  if (!profile.workoutsEnabled) redirect("/workouts");

  const items = await getBenchmarks(userId);

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 px-1 pt-7 pb-6">
        <Link href="/workouts" className="press text-[11px] font-semibold text-ink-faint">
          ← Train
        </Link>
        <p className="mt-3 text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Benchmarks
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">
          Your numbers.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-dim">
          Your 1RMs, named WODs, and skills. The evening strategy uses these to
          suggest loads and pacing.
        </p>
      </header>

      <div className="reveal-1 pb-8">
        <BenchmarksEditor
          items={items}
          weightUnit={profile.weightUnit === "lb" ? "lb" : "kg"}
        />
        <ImportPanel />
      </div>
    </main>
  );
}
