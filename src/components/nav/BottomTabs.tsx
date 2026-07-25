"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  {
    href: "/",
    label: "Today",
    icon: (active: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle
          cx="12"
          cy="12"
          r="8"
          stroke="currentColor"
          strokeWidth={active ? 2.4 : 1.8}
          strokeLinecap="round"
          strokeDasharray="38 12.3"
          transform="rotate(-70 12 12)"
        />
        <circle cx="12" cy="12" r={active ? 2.6 : 2} fill="currentColor" />
      </svg>
    ),
  },
  {
    href: "/analytics",
    label: "Weeks",
    icon: (active: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 19v-6M9.3 19V9M14.7 19v-8M20 19V5"
          stroke="currentColor"
          strokeWidth={active ? 2.4 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    href: "/workouts",
    label: "Train",
    icon: (active: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M7 8.4v7.2M3.8 10v4M17 8.4v7.2M20.2 10v4M7 12h10"
          stroke="currentColor"
          strokeWidth={active ? 2.4 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "You",
    icon: (active: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="8.2" r="3.6" stroke="currentColor" strokeWidth={active ? 2.4 : 1.8} />
        <path
          d="M4.8 19.4c1.4-2.9 4-4.4 7.2-4.4s5.8 1.5 7.2 4.4"
          stroke="currentColor"
          strokeWidth={active ? 2.4 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

export function BottomTabs() {
  const pathname = usePathname();

  return (
    <>
      {/* Floating add button — raised above the bar, thumb zone.
          Hidden on /add itself, where it would be a dead control. */}
      {pathname !== "/add" && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md pb-safe">
          <Link
            href="/add"
            aria-label="Add food"
            className="press pointer-events-auto absolute right-5 bottom-[86px] flex h-15 w-15 items-center justify-center rounded-full bg-cream text-bg shadow-xl shadow-black/50 ring-1 ring-black/20 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-apricot"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M12 5v14M5 12h14"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </Link>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl pb-safe">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {tabs.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center gap-1 rounded-xl py-2.5 outline-none transition-colors focus-visible:bg-raised ${
                  active ? "text-cream" : "text-ink-faint"
                }`}
              >
                {tab.icon(active)}
                <span className={`text-[10px] tracking-wide ${active ? "font-semibold" : ""}`}>
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
