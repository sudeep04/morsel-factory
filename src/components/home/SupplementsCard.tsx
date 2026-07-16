"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import type { SupplementWithStatus } from "@/lib/db/queries";
import { setSupplementTaken } from "@/lib/actions/trackers";

export function SupplementsCard({ items }: { items: SupplementWithStatus[] }) {
  const [optimistic, setOptimistic] = useOptimistic(
    new Map(items.map((s) => [s.id, s.takenToday])),
  );
  const [, startTransition] = useTransition();

  if (items.length === 0) return null;
  const takenCount = [...optimistic.values()].filter(Boolean).length;
  const allDone = takenCount === items.length;

  const toggle = (id: string) => {
    const next = !optimistic.get(id);
    startTransition(async () => {
      setOptimistic((prev) => {
        const map = new Map(prev);
        map.set(id, next);
        return map;
      });
      await setSupplementTaken(id, next);
    });
  };

  return (
    <div className="card px-5 py-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-apricot">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="3.2" y="9.5" width="17.6" height="8" rx="4" stroke="currentColor" strokeWidth="1.8" transform="rotate(-38 12 13.5)" />
              <path d="m9.2 9.3 4.6 6" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
          <p className="text-sm font-semibold">Supplements</p>
        </div>
        <span className="flex items-center gap-2">
          <span
            className={`tnum rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              allDone ? "bg-fat/15 text-fat" : "bg-raised text-ink-dim"
            }`}
          >
            {allDone ? "all done ✓" : `${takenCount}/${items.length}`}
          </span>
          <Link
            href="/supplements"
            aria-label="Supplement history"
            className="press flex items-center gap-0.5 text-xs font-medium text-apricot"
          >
            History
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </span>
      </div>
      <ul className="flex flex-col gap-1">
        {items.map((s) => {
          const taken = optimistic.get(s.id) ?? false;
          return (
            <li key={s.id}>
              <button
                onClick={() => toggle(s.id)}
                role="checkbox"
                aria-checked={taken}
                aria-label={s.name}
                className="press flex w-full items-center gap-3 rounded-xl px-1.5 py-2 text-left"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                  style={{
                    borderColor: taken ? "var(--color-apricot)" : "var(--color-line)",
                    background: taken ? "var(--color-apricot)" : "transparent",
                  }}
                >
                  {taken && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                      <path d="m5.5 12.5 4 4 9-9.5" stroke="var(--color-bg)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className={`text-sm ${taken ? "text-ink-faint line-through" : "font-medium"}`}>
                  {s.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
