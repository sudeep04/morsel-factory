import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { supplements } from "@/lib/db/schema";
import { getDayTargets, getProfile } from "@/lib/db/queries";
import {
  DAY_TYPES,
  defaultDayTargets,
  effectiveTargets,
  parseWeeklySchedule,
  type DayTargetSet,
  type DayType,
} from "@/lib/nutrition";
import { ProfileForm } from "@/components/settings/ProfileForm";
import { ThemeToggle } from "@/components/settings/ThemeToggle";
import { WidgetPrefs } from "@/components/settings/WidgetPrefs";
import { TrainingPrefs } from "@/components/settings/TrainingPrefs";
import { WorkoutPrefs } from "@/components/settings/WorkoutPrefs";
import { SupplementsManager } from "@/components/settings/SupplementsManager";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");
  const user = session!.user!;
  const profile = await getProfile(userId);
  const { onboarding } = await searchParams;
  const supplementList = onboarding
    ? []
    : await db
        .select()
        .from(supplements)
        .where(eq(supplements.userId, userId))
        .orderBy(supplements.sortOrder, supplements.createdAt);
  const customDayTargets = onboarding ? {} : await getDayTargets(userId);
  const dayTargetDefaults = defaultDayTargets(effectiveTargets(profile));
  const dayTargetSets = Object.fromEntries(
    DAY_TYPES.map((t) => [
      t,
      customDayTargets[t]
        ? {
            calories: customDayTargets[t].calories,
            proteinG: customDayTargets[t].proteinG,
            carbsG: customDayTargets[t].carbsG,
            fatG: customDayTargets[t].fatG,
          }
        : dayTargetDefaults[t],
    ]),
  ) as Record<DayType, DayTargetSet>;

  return (
    <main className="px-5 pt-safe">
      <header className="reveal-0 pt-7 pb-6 px-1">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          {onboarding ? "Welcome to Morsel" : "Settings"}
        </p>
        <h1 className="font-display mt-1 text-4xl font-medium tracking-tight">
          {onboarding ? "Set your table." : "You"}
        </h1>
        {onboarding && (
          <p className="mt-3 text-sm leading-relaxed text-ink-dim">
            A few details about you and we&apos;ll suggest daily calorie and
            macro targets. You can override them anytime.
          </p>
        )}
      </header>

      <div className="reveal-1">
        <ProfileForm profile={profile} onboarding={!!onboarding} />
      </div>

      {!onboarding && (
        <section className="reveal-2 mt-8">
          <h2 className="mb-3 px-1 text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            App
          </h2>
          <div className="flex flex-col gap-4">
            <ThemeToggle />
            <WidgetPrefs
              initial={{
                showWater: profile?.showWater ?? true,
                showWeight: profile?.showWeight ?? true,
              }}
            />
            <TrainingPrefs
              enabled={profile?.trainingMode ?? false}
              heavyEnabled={profile?.heavyDayEnabled ?? false}
              targets={dayTargetSets}
              schedule={parseWeeklySchedule(profile?.weeklySchedule)}
            />
            <WorkoutPrefs
              enabled={profile?.workoutsEnabled ?? false}
              weightUnit={profile?.weightUnit === "lb" ? "lb" : "kg"}
            />
            <SupplementsManager items={supplementList} />
            <div className="card p-5">
              <p className="font-medium">Export your data</p>
              <p className="mt-0.5 text-xs text-ink-faint">
                Download everything as CSV — opens in Numbers, Excel, or Sheets.
              </p>
              <div className="mt-4 flex gap-2">
                <a
                  href="/api/export?type=food"
                  download
                  className="press flex-1 rounded-full border border-line py-2.5 text-center text-sm font-medium text-ink-dim"
                >
                  Food log
                </a>
                <a
                  href="/api/export?type=weight"
                  download
                  className="press flex-1 rounded-full border border-line py-2.5 text-center text-sm font-medium text-ink-dim"
                >
                  Weight
                </a>
                <a
                  href="/api/export?type=water"
                  download
                  className="press flex-1 rounded-full border border-line py-2.5 text-center text-sm font-medium text-ink-dim"
                >
                  Water
                </a>
              </div>
            </div>
          </div>
          <div className="card mt-8 flex items-center justify-between p-5">
            <div className="min-w-0">
              <p className="truncate font-medium">{user.name ?? "Signed in"}</p>
              <p className="truncate text-sm text-ink-faint">{user.email}</p>
            </div>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="press rounded-full border border-line px-4 py-2 text-sm font-medium text-ink-dim"
              >
                Sign out
              </button>
            </form>
          </div>
          <p className="mt-6 pb-4 text-center text-xs text-ink-faint">
            Morsel · estimates &amp; coaching by Gemini
          </p>
        </section>
      )}
    </main>
  );
}
