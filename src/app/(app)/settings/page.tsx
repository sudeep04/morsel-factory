import { auth, signOut } from "@/auth";
import { getProfile } from "@/lib/db/queries";
import { ProfileForm } from "@/components/settings/ProfileForm";
import { ThemeToggle } from "@/components/settings/ThemeToggle";
import { WidgetPrefs } from "@/components/settings/WidgetPrefs";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const session = await auth();
  const userId = session!.user!.id!;
  const user = session!.user!;
  const profile = await getProfile(userId);
  const { onboarding } = await searchParams;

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
            Morsel · macro estimates by Gemini
          </p>
        </section>
      )}
    </main>
  );
}
