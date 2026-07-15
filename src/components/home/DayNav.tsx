"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays } from "@/lib/dates";

export function DayNav({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const isToday = date === today;
  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  const friendly = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

  return (
    <div className="flex items-center justify-between">
      <Link
        href={prev === today ? "/" : `/?d=${prev}`}
        aria-label="Previous day"
        className="press flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-dim"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M14.5 6 9 12l5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>

      <label className="press relative flex cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 py-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-apricot">
          <rect x="4" y="6" width="16" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4 10h16M8.5 4v3.5M15.5 4v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="text-sm font-medium">
          {friendly}
          {isToday && <span className="ml-1.5 text-xs text-apricot">· Today</span>}
        </span>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            const d = e.target.value;
            if (d) router.push(d === today ? "/" : `/?d=${d}`);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Jump to day"
        />
      </label>

      {isToday ? (
        <span className="h-9 w-9" />
      ) : (
        <Link
          href={next === today ? "/" : `/?d=${next}`}
          aria-label="Next day"
          className="press flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-dim"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      )}
    </div>
  );
}
