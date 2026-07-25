"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { setWorkoutPrefs } from "@/lib/actions/workouts";
import { PushOptIn } from "@/components/workouts/PushOptIn";

const UNITS = ["kg", "lb"] as const;
type WeightUnit = (typeof UNITS)[number];

export function WorkoutPrefs({
  enabled,
  weightUnit,
}: {
  enabled: boolean;
  weightUnit: WeightUnit;
}) {
  const [optimisticOn, setOn] = useOptimistic(enabled);
  const [optimisticUnit, setUnit] = useOptimistic(weightUnit);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const toggle = () =>
    startTransition(async () => {
      setOn(!optimisticOn);
      await setWorkoutPrefs({ workoutsEnabled: !optimisticOn });
      reliableRefresh(router);
    });

  const pickUnit = (u: WeightUnit) =>
    startTransition(async () => {
      setUnit(u);
      await setWorkoutPrefs({ weightUnit: u });
      reliableRefresh(router);
    });

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">Workouts</p>
          <p className="mt-0.5 text-xs text-ink-faint">
            The Train tab: your gym&apos;s daily WOD, scores, and strategy.
          </p>
        </div>
        <button
          role="switch"
          aria-checked={optimisticOn}
          aria-label="Workout tracking"
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            optimisticOn ? "bg-apricot" : "bg-overlay"
          }`}
        >
          <span
            className="absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-surface shadow-md transition-transform"
            style={{ transform: optimisticOn ? "translateX(20px)" : "translateX(0)" }}
          />
        </button>
      </div>

      {optimisticOn && (
        <>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
            <div>
              <p className="text-sm font-medium">Weights in</p>
              <p className="mt-0.5 text-[10px] text-ink-faint">
                Used for logged loads and lift benchmarks
              </p>
            </div>
            <div className="flex gap-1.5">
              {UNITS.map((u) => (
                <button
                  key={u}
                  onClick={() => pickUnit(u)}
                  aria-pressed={optimisticUnit === u}
                  aria-label={`Weights in ${u}`}
                  className={`press rounded-full border px-4 py-1.5 text-[11px] font-medium ${
                    optimisticUnit === u
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-surface text-ink-faint"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          {/* Persistent home for the push toggle — the workouts-page copy
              disappears once the nightly cron has auto-briefed. */}
          <div className="mt-3 border-t border-line pt-1">
            <PushOptIn />
          </div>
        </>
      )}
    </div>
  );
}
