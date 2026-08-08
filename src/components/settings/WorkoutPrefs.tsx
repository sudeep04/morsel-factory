"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { setWorkoutPrefs } from "@/lib/actions/workouts";
import { PushOptIn } from "@/components/workouts/PushOptIn";

const UNITS = ["kg", "lb"] as const;
type WeightUnit = (typeof UNITS)[number];

export function WorkoutPrefs({
  enabled,
  weightUnit,
  coachNotes,
}: {
  enabled: boolean;
  weightUnit: WeightUnit;
  coachNotes: string;
}) {
  const [optimisticOn, setOn] = useOptimistic(enabled);
  const [optimisticUnit, setUnit] = useOptimistic(weightUnit);
  const [notes, setNotes] = useState(coachNotes);
  const [notesSaved, setNotesSaved] = useState(true);
  // Latest field value — an in-flight save must not mark NEWER edits saved.
  const notesRef = useRef(coachNotes);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const saveNotes = () => {
    if (notesSaved) return;
    const value = notes.trim();
    startTransition(async () => {
      await setWorkoutPrefs({ coachNotes: value });
      if (notesRef.current.trim() === value) setNotesSaved(true);
      // No refresh: notes render nowhere else on this page, and a Safari
      // full reload on every blur would be jarring mid-edit.
    });
  };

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
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm font-medium">Current state</p>
            <p className="mt-0.5 mb-2 text-[10px] text-ink-faint">
              The coach follows this in every brief — injuries, constraints,
              focus (&quot;doing DU singles this week&quot;, &quot;left shoulder rehab&quot;)
            </p>
            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                notesRef.current = e.target.value;
                setNotesSaved(false);
              }}
              onBlur={saveNotes}
              rows={3}
              maxLength={600}
              placeholder="Nothing to report — all systems go"
              className="w-full resize-none rounded-xl border border-line bg-raised px-3.5 py-3 text-sm outline-none focus:border-ink-faint"
            />
            {!notesSaved && (
              <button
                onClick={saveNotes}
                className="press mt-2 w-full rounded-full border border-apricot/40 py-2 text-xs font-semibold text-apricot"
              >
                Save current state
              </button>
            )}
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
