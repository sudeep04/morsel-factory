"use client";

import { useState, useTransition } from "react";
import type { FrequentFood } from "@/lib/db/queries";
import { deleteEntries, relogEntry } from "@/lib/actions/entries";
import type { MealSlotName } from "@/lib/slots";
import { useToast } from "@/components/ui/Toast";

const MULTIPLIERS = [0.5, 1, 1.5, 2];

export function RecentFoods({
  foods,
  initialSlot,
}: {
  foods: FrequentFood[];
  initialSlot?: MealSlotName | null;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  const { show } = useToast();

  if (foods.length === 0) {
    return (
      <div className="card px-6 py-12 text-center">
        <p className="font-display text-xl text-ink-dim">No usuals yet.</p>
        <p className="mt-2 text-sm text-ink-faint">
          Once you log a few meals, your repeats show up here for one-tap logging.
        </p>
      </div>
    );
  }

  const add = (food: FrequentFood, multiplier: number) => {
    startTransition(async () => {
      try {
        const { ids } = await relogEntry(
          {
            name: food.name,
            quantity: food.quantity,
            calories: food.calories,
            proteinG: food.proteinG,
            carbsG: food.carbsG,
            fatG: food.fatG,
          },
          multiplier,
          initialSlot ?? undefined,
        );
        show(`${food.name} logged ✓`, {
          undo: () => startTransition(() => deleteEntries(ids)),
        });
      } catch {
        show("Couldn't log that — try again");
      }
    });
    setExpanded(null);
  };

  return (
    <ul className="flex flex-col gap-2.5">
      {foods.map((food, idx) => {
        const open = expanded === idx;
        return (
          <li key={`${food.name}-${food.quantity}-${idx}`} className="card overflow-hidden">
            <div className="flex items-center gap-3 p-4">
              <button
                className="min-w-0 flex-1 text-left"
                onClick={() => setExpanded(open ? null : idx)}
              >
                <p className="truncate font-medium">{food.name}</p>
                <p className="mt-0.5 text-xs text-ink-faint">
                  {food.quantity} · logged {food.timesLogged}×
                </p>
                <p className="tnum mt-1 text-[11px] text-ink-faint">
                  <span className="text-cream">{Math.round(food.calories)} kcal</span>
                  {" · "}
                  <span className="text-protein">P {Math.round(food.proteinG)}</span>
                  {" · "}
                  <span className="text-carbs">C {Math.round(food.carbsG)}</span>
                  {" · "}
                  <span className="text-fat">F {Math.round(food.fatG)}</span>
                </p>
              </button>
              <button
                onClick={() => add(food, 1)}
                aria-label={`Log ${food.name}`}
                className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-apricot"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 5v14M5 12h14"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            {open && (
              <div className="flex gap-2 border-t border-line bg-raised/40 px-4 py-3">
                {MULTIPLIERS.map((m) => (
                  <button
                    key={m}
                    onClick={() => add(food, m)}
                    className={`press flex-1 rounded-full border py-2 text-sm font-medium ${
                      m === 1
                        ? "border-apricot/40 text-apricot"
                        : "border-line text-ink-dim"
                    }`}
                  >
                    {m === 0.5 ? "½×" : m === 1.5 ? "1½×" : `${m}×`}
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
