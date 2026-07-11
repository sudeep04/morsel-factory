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
    href: "/add",
    label: "Add",
    icon: () => null, // rendered as the raised button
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
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl pb-safe">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          if (tab.href === "/add") {
            return (
              <Link
                key={tab.href}
                href="/add"
                aria-label="Add food"
                className="flex items-center justify-center py-2"
              >
                <span
                  className={`press flex h-13 w-13 -translate-y-3.5 items-center justify-center rounded-full shadow-lg shadow-black/40 transition-colors ${
                    active ? "bg-apricot text-bg" : "bg-cream text-bg"
                  }`}
                >
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M12 5v14M5 12h14"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center gap-1 py-2.5 transition-colors ${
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
  );
}
