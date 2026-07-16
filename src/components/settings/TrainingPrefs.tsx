"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { saveWeeklySchedule, setTrainingPrefs } from "@/lib/actions/profile";
import { saveDayTargets } from "@/lib/actions/trackers";
import {
  DAY_TYPES,
  WEEKDAY_LABELS,
  dayTypeLabels,
  type DayTargetSet,
  type DayType,
} from "@/lib/nutrition";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

type Draft = Record<DayType, { calories: number | ""; proteinG: number | ""; carbsG: number | ""; fatG: number | "" }>;

const hints: Record<DayType, string> = {
  rest: "No workout — eat a little lighter",
  training: "Regular session",
  heavy: "Big session — fuel up",
};

export function TrainingPrefs({
  enabled,
  heavyEnabled,
  targets,
  schedule,
}: {
  enabled: boolean;
  heavyEnabled: boolean;
  targets: Record<DayType, DayTargetSet>;
  schedule: DayType[] | null;
}) {
  const [optimisticOn, setOn] = useOptimistic(enabled);
  const [optimisticHeavy, setHeavy] = useOptimistic(heavyEnabled);
  const [week, setWeek] = useState<DayType[]>(
    schedule ?? ["rest", "rest", "rest", "rest", "rest", "rest", "rest"],
  );
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(DAY_TYPES.map((t) => [t, { ...targets[t] }])) as Draft,
  );
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const toggle = () =>
    startTransition(async () => {
      setOn(!optimisticOn);
      await setTrainingPrefs({ trainingMode: !optimisticOn });
      reliableRefresh(router);
    });

  const toggleHeavy = () =>
    startTransition(async () => {
      setHeavy(!optimisticHeavy);
      await setTrainingPrefs({ heavyDayEnabled: !optimisticHeavy });
      reliableRefresh(router);
    });

  const setWeekday = (idx: number, type: DayType) => {
    const next = week.map((t, i) => (i === idx ? type : t));
    setWeek(next);
    startTransition(async () => {
      try {
        await saveWeeklySchedule(next);
      } catch {
        show("Couldn't save the schedule");
      }
    });
  };

  const update = (t: DayType, key: keyof Draft[DayType], v: number | "") =>
    setDraft((d) => ({ ...d, [t]: { ...d[t], [key]: v } }));

  const save = () =>
    startTransition(async () => {
      try {
        await saveDayTargets(
          Object.fromEntries(
            DAY_TYPES.map((t) => [
              t,
              {
                calories: Number(draft[t].calories) || 0,
                proteinG: Number(draft[t].proteinG) || 0,
                carbsG: Number(draft[t].carbsG) || 0,
                fatG: Number(draft[t].fatG) || 0,
              },
            ]),
          ) as Parameters<typeof saveDayTargets>[0],
        );
        show("Day targets saved");
        reliableRefresh(router);
      } catch {
        show("Couldn't save — check the values");
      }
    });

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">Training-day targets</p>
          <p className="mt-0.5 text-xs text-ink-faint">
            Different calories &amp; macros for rest, training, and heavy days.
          </p>
        </div>
        <button
          role="switch"
          aria-checked={optimisticOn}
          aria-label="Training-day targets"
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
        <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
          {DAY_TYPES.filter((t) => t !== "heavy" || optimisticHeavy).map((t) => (
            <div key={t}>
              <div className="mb-2 flex items-baseline justify-between px-0.5">
                <p className="text-sm font-semibold">{dayTypeLabels[t]} day</p>
                <p className="text-[10px] text-ink-faint">{hints[t]}</p>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <NumberField
                  label="kcal"
                  value={draft[t].calories}
                  onChange={(v) => update(t, "calories", v)}
                  step={50}
                />
                <NumberField
                  label="P (g)"
                  value={draft[t].proteinG}
                  onChange={(v) => update(t, "proteinG", v)}
                  step={5}
                  accent="var(--color-protein)"
                />
                <NumberField
                  label="C (g)"
                  value={draft[t].carbsG}
                  onChange={(v) => update(t, "carbsG", v)}
                  step={5}
                  accent="var(--color-carbs)"
                />
                <NumberField
                  label="F (g)"
                  value={draft[t].fatG}
                  onChange={(v) => update(t, "fatG", v)}
                  step={5}
                  accent="var(--color-fat)"
                />
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl border border-line bg-raised px-4 py-3">
            <div>
              <p className="text-sm font-medium">Heavy day</p>
              <p className="mt-0.5 text-[10px] text-ink-faint">
                Add a third day type for your biggest sessions
              </p>
            </div>
            <button
              role="switch"
              aria-checked={optimisticHeavy}
              aria-label="Heavy day type"
              onClick={toggleHeavy}
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                optimisticHeavy ? "bg-apricot" : "bg-overlay"
              }`}
            >
              <span
                className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-surface shadow-md transition-transform"
                style={{ transform: optimisticHeavy ? "translateX(16px)" : "translateX(0)" }}
              />
            </button>
          </div>
          <div className="rounded-xl border border-line bg-raised px-4 py-3.5">
            <p className="text-sm font-medium">Weekly schedule</p>
            <p className="mt-0.5 mb-3 text-[10px] text-ink-faint">
              Preset each weekday — Today picks it up automatically. The
              selector on Today still overrides any single day.
            </p>
            <div className="flex flex-col gap-1.5">
              {WEEKDAY_LABELS.map((label, idx) => (
                <div key={label} className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs font-semibold text-ink-dim">{label}</span>
                  <div className="flex flex-1 gap-1.5">
                    {DAY_TYPES.filter((t) => t !== "heavy" || optimisticHeavy).map((t) => (
                      <button
                        key={t}
                        onClick={() => setWeekday(idx, t)}
                        aria-pressed={week[idx] === t}
                        aria-label={`${label} ${dayTypeLabels[t]}`}
                        className={`press flex-1 rounded-full border py-1.5 text-[11px] font-medium ${
                          week[idx] === t
                            ? "border-apricot bg-apricot/15 text-apricot"
                            : "border-line bg-surface text-ink-faint"
                        }`}
                      >
                        {dayTypeLabels[t]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-ink-faint">
            Fiber targets follow each day&apos;s calories automatically.
          </p>
          <button
            onClick={save}
            disabled={pending}
            className="press w-full rounded-full border border-apricot/40 py-2.5 text-sm font-semibold text-apricot disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save day targets"}
          </button>
        </div>
      )}
    </div>
  );
}
