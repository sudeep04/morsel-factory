"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setWaterGlasses } from "@/lib/actions/trackers";

const GLASS_ML = 250;
const SHOWN_GLASSES = 8;
const MAX_ML = 40 * GLASS_ML; // 10 L

function fmt(ml: number): string {
  return ml >= 1000 ? `${(ml / 1000).toFixed(2).replace(/\.?0+$/, "")} L` : `${ml} ml`;
}

export function WaterTracker({ glasses }: { glasses: number }) {
  const [optimistic, setOptimistic] = useOptimistic(glasses);
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const setLevel = (next: number) => {
    startTransition(async () => {
      setOptimistic(next);
      await setWaterGlasses(next);
    });
  };

  const tap = (index: number) => {
    // Tap the last filled glass to unfill it; any other glass sets the level
    setLevel(index + 1 === optimistic ? index : index + 1);
  };

  const saveManual = () => {
    const ml = Math.round(Number(draft));
    setEditing(false);
    if (!Number.isFinite(ml) || ml < 0) return;
    setLevel(Math.min(Math.round(ml / GLASS_ML), MAX_ML / GLASS_ML));
  };

  return (
    <div className="card px-5 py-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs tracking-wide text-ink-dim">Water</p>
          {editing ? (
            <form
              className="mt-1 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                saveManual();
              }}
            >
              <input
                autoFocus
                type="number"
                inputMode="numeric"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={saveManual}
                className="tnum w-24 rounded-lg border border-line bg-raised px-2.5 py-1.5 outline-none"
                aria-label="Water in ml"
              />
              <span className="text-sm text-ink-faint">ml</span>
            </form>
          ) : (
            <button
              onClick={() => {
                setDraft(String(optimistic * GLASS_ML));
                setEditing(true);
              }}
              aria-label="Enter water amount"
              className="press flex items-baseline gap-1.5"
            >
              <span className="tnum font-display text-2xl font-medium text-cream">
                {fmt(optimistic * GLASS_ML)}
              </span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-ink-faint" aria-hidden>
                <path
                  d="M14.5 5.5 18 9 8.5 18.5 4.6 19.4l.9-3.9L14.5 5.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
        </div>
        <div className="flex items-end gap-1.5">
          {Array.from({ length: SHOWN_GLASSES }, (_, i) => {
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
          {optimistic > SHOWN_GLASSES && (
            <span className="tnum ml-1 self-center rounded-full bg-water/15 px-2 py-1 text-[11px] font-semibold text-water">
              +{fmt((optimistic - SHOWN_GLASSES) * GLASS_ML)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
