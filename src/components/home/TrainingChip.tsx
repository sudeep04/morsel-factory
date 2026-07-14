"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { setDayType } from "@/lib/actions/trackers";
import { DAY_TYPES, dayTypeLabels, type DayType } from "@/lib/nutrition";

const icons: Record<DayType, React.ReactNode> = {
  rest: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M20 13.5A8.5 8.5 0 1 1 10.5 4 6.8 6.8 0 0 0 20 13.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  ),
  training: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7.5 8v8M4.5 9.5v5M16.5 8v8M19.5 9.5v5M7.5 12h9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  ),
  heavy: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M13 2 5 13.5h5.5L10 22l8-11.5h-5.5L13 2Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  ),
};

export function DayTypeSelector({
  dayType,
  calories,
  types = DAY_TYPES,
}: {
  dayType: DayType;
  calories: Record<DayType, number>;
  types?: DayType[];
}) {
  const [optimistic, setOptimistic] = useOptimistic(dayType);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const pick = (t: DayType) => {
    if (t === optimistic) return;
    startTransition(async () => {
      setOptimistic(t);
      await setDayType(t);
      reliableRefresh(router);
    });
  };

  return (
    <div className="flex w-full rounded-full border border-line bg-surface p-1">
      {types.map((t) => {
        const active = optimistic === t;
        return (
          <button
            key={t}
            onClick={() => pick(t)}
            aria-pressed={active}
            aria-label={`${dayTypeLabels[t]} day`}
            className={`press flex flex-1 flex-col items-center rounded-full py-2 transition-colors ${
              active ? "bg-apricot/15 text-apricot" : "text-ink-faint"
            }`}
            style={active ? { boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--color-apricot) 45%, transparent)" } : undefined}
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              {icons[t]}
              {dayTypeLabels[t]}
            </span>
            <span className={`tnum mt-0.5 text-[10px] ${active ? "" : "text-ink-faint"}`}>
              {calories[t].toLocaleString()} kcal
            </span>
          </button>
        );
      })}
    </div>
  );
}
