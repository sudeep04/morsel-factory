import Link from "next/link";

export default function NoAccessPage() {
  return (
    <main className="relative z-10 flex min-h-dvh flex-col items-start justify-center px-8 pt-safe pb-safe">
      <p className="font-display reveal-0 text-7xl">🍽️</p>
      <h1 className="font-display reveal-1 mt-6 text-4xl font-medium tracking-tight">
        Table not set for you — yet.
      </h1>
      <p className="reveal-2 mt-4 max-w-72 text-lg leading-snug text-ink-dim">
        Morsel is invite-only. Ask the person running this app to add your
        Google email to the guest list.
      </p>
      <Link
        href="/login"
        className="press reveal-3 mt-10 rounded-full bg-cream px-8 py-3.5 font-semibold text-bg"
      >
        Try another account
      </Link>
    </main>
  );
}
