import { redirect } from "next/navigation";
import { auth, signIn, devLoginEnabled } from "@/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  const { error } = await searchParams;
  const googleConfigured = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <main className="relative z-10 flex min-h-dvh flex-col px-8 pt-safe pb-safe">
      <div className="flex flex-1 flex-col justify-center">
        <div className="reveal-0">
          <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
            <path
              d="M 39.9 17.9 A 15.4 15.4 0 1 1 33.5 14.2"
              fill="none"
              stroke="var(--color-cream)"
              strokeWidth="4.6"
              strokeLinecap="round"
            />
            <circle cx="40.1" cy="18.5" r="3.1" fill="var(--color-apricot)" />
          </svg>
        </div>
        <h1 className="font-display reveal-1 mt-6 text-6xl font-medium tracking-tight">
          Morsel<span className="text-apricot">.</span>
        </h1>
        <p className="reveal-2 mt-4 max-w-60 text-lg leading-snug text-ink-dim">
          A quiet little ledger for everything you eat — and every workout
          you survive.
        </p>
      </div>

      <div className="flex flex-col gap-3 pb-10">
        {error === "AccessDenied" && (
          <p className="reveal-0 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            That Google account isn&apos;t on the guest list.
          </p>
        )}

        {googleConfigured && (
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="press reveal-3 flex w-full items-center justify-center gap-3 rounded-full bg-cream py-4 text-base font-semibold text-bg"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.5c-.1 1.1-.8 2.7-2.4 3.8l-.02.14 3.5 2.7.24.02c2.2-2 3.5-5 3.5-8.6"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 5.9-1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5l-.14.01-3.63 2.8-.05.13C3.4 21.3 7.4 24 12 24"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.4c-.3-.8-.4-1.6-.4-2.4s.2-1.7.4-2.4l-.01-.16-3.67-2.85-.12.06C.5 8.2 0 10 0 12s.5 3.8 1.4 5.4l3.8-3"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.6c2.3 0 3.8 1 4.7 1.8l3.4-3.3C18 1.2 15.2 0 12 0 7.4 0 3.4 2.7 1.4 6.6l3.8 3c1-2.9 3.6-5 6.8-5"
                />
              </svg>
              Continue with Google
            </button>
          </form>
        )}

        {!googleConfigured && !devLoginEnabled && (
          <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-dim">
            Google sign-in isn&apos;t configured yet. Set{" "}
            <code className="text-ink">AUTH_GOOGLE_ID</code> and{" "}
            <code className="text-ink">AUTH_GOOGLE_SECRET</code>.
          </p>
        )}

        {devLoginEnabled && (
          <form
            action={async () => {
              "use server";
              await signIn("dev-login", { redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="press reveal-4 w-full rounded-full border border-line bg-surface py-4 text-base font-medium text-ink-dim"
            >
              Dev login (local only)
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
