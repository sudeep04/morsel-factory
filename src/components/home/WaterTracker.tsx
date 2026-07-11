"use client";

import { useOptimistic, useTransition } from "react";
import { setWaterGlasses } from "@/lib/actions/trackers";

const TOTAL = 8;

export function WaterTracker({ glasses }: { glasses: number }) {
  const [optimistic, setOptimistic] = useOptimistic(glasses);
  const [, startTransition] = useTransition();

  const tap = (index: number) => {
    // Tap the last filled glass to unfill it; any other glass sets the level
    const next = index + 1 === optimistic ? index : index + 1;
    startTransition(async () => {
      setOptimistic(next);
      await setWaterGlasses(next);
    });
  };

  return (
    <div className="card flex items-center justify-between px-5 py-4">
      <div>
        <p className="text-xs tracking-wide text-ink-dim">Water</p>
        <p className="tnum font-display mt-0.5 text-2xl font-medium text-cream">
          {optimistic * 250 >= 1000
            ? `${((optimistic * 250) / 1000).toFixed(2).replace(/\.?0+$/, "")} L`
            : `${optimistic * 250} ml`}
        </p>
      </div>
      <div className="flex items-end gap-1.5">
        {Array.from({ length: TOTAL }, (_, i) => {
          const filled = i < optimistic;
          return (
            <button
              key={i}
              onClick={() => tap(i)}
              aria-label={`${i + 1} glasses`}
              className="press p-0.5"
            >
              <svg width="16" height="22" viewBox="0 0 16 22" fill="none">
                <path
                  d="M2 1.5h12l-1.6 17a2 2 0 0 1-2 1.8H5.6a2 2 0 0 1-2-1.8L2 1.5Z"
                  stroke={filled ? "var(--color-water)" : "var(--color-ink-faint)"}
                  strokeWidth="1.5"
                  fill={filled ? "color-mix(in srgb, var(--color-water) 35%, transparent)" : "transparent"}
                  style={{ transition: "all .2s ease" }}
                />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}
