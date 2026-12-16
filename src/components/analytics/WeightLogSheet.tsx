"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { logWeight } from "@/lib/actions/trackers";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";
import { WEIGHT_MAX_KG, WEIGHT_MIN_KG } from "@/lib/schemas";

/** Shared weight-logging sheet — used from Analytics and the Home quick log. */
export function WeightLogSheet({
  initialKg,
  onClose,
}: {
  initialKg: number | null;
  onClose: () => void;
}) {
  const today = new Date().toLocaleDateString("en-CA");
  const [value, setValue] = useState<number | "">(initialKg ?? "");
  const [date, setDate] = useState(today);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();
  // Same bounds logWeight enforces, checked here so a typo like 8.5 for 85
  // is explained next to the field instead of failing as a generic toast.
  const outOfRange =
    value !== "" && (value < WEIGHT_MIN_KG || value > WEIGHT_MAX_KG);

  const save = () =>
    startTransition(async () => {
      try {
        await logWeight(Number(value), date);
        show(date === today ? "Weight logged" : `Weight logged for ${date}`);
        onClose();
        reliableRefresh(router);
      } catch {
        show("Couldn't save that weight");
      }
    });

  return (
    <Sheet open onClose={onClose} title="Log weight">
      <div className="flex flex-col gap-4">
        <NumberField
          label="Weight"
          value={value}
          onChange={setValue}
          suffix="kg"
          step={0.1}
          error={
            outOfRange
              ? `Enter a weight between ${WEIGHT_MIN_KG} and ${WEIGHT_MAX_KG} kg.`
              : undefined
          }
        />
        <label className="block">
          <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Date</span>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
          />
        </label>
      </div>
      <button
        onClick={save}
        disabled={pending || value === "" || outOfRange}
        className="press mt-5 w-full rounded-full bg-cream py-4 font-semibold text-bg disabled:opacity-50"
      >
        {pending ? "Saving…" : "Save weight"}
      </button>
      <p className="mt-3 text-center text-xs text-ink-faint">
        One entry per day — logging a date again replaces it. Your newest
        weight feeds the TDEE suggestion.
      </p>
    </Sheet>
  );
}
