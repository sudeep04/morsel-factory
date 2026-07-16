"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AnalyzedItem } from "@/lib/schemas";
import type { EntrySource } from "@/lib/db/schema";
import { createEntries } from "@/lib/actions/entries";
import { MEAL_SLOTS, inferSlotNow, slotLabels, type MealSlotName } from "@/lib/slots";
import { parsePortion, formatPortion, scaleMacro, type ParsedPortion } from "@/lib/portion";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

const MULTIPLIERS = [0.5, 1, 1.5, 2];

interface Baseline {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

interface EditableItem {
  name: string;
  quantity: string; // original text (fallback mode) / template source (parsed mode)
  baseline: Baseline; // macros for the ORIGINAL portion — scaling never compounds
  parsed: ParsedPortion | null;
  portionValue: number | ""; // parsed mode
  multiplier: number; // fallback mode
  calories: number | "";
  proteinG: number | "";
  carbsG: number | "";
  fatG: number | "";
  fiberG: number | "";
  confidence: AnalyzedItem["confidence"];
}

function scaledFields(baseline: Baseline, ratio: number) {
  return {
    calories: scaleMacro(baseline.calories, ratio, true),
    proteinG: scaleMacro(baseline.proteinG, ratio),
    carbsG: scaleMacro(baseline.carbsG, ratio),
    fatG: scaleMacro(baseline.fatG, ratio),
    fiberG: scaleMacro(baseline.fiberG, ratio),
  };
}

export function ConfirmSheet({
  items,
  source,
  initialSlot,
  date,
  onClose,
}: {
  items: AnalyzedItem[];
  source: EntrySource;
  initialSlot?: MealSlotName | null;
  /** log to this past date instead of today */
  date?: string | null;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<MealSlotName>(initialSlot ?? inferSlotNow());
  const [rows, setRows] = useState<EditableItem[]>(
    items.map((i) => {
      const baseline: Baseline = {
        calories: Math.round(i.calories),
        proteinG: Math.round(i.protein_g * 10) / 10,
        carbsG: Math.round(i.carbs_g * 10) / 10,
        fatG: Math.round(i.fat_g * 10) / 10,
        fiberG: Math.round((i.fiber_g ?? 0) * 10) / 10,
      };
      return {
        name: i.name,
        quantity: i.quantity,
        baseline,
        parsed: parsePortion(i.quantity),
        portionValue: parsePortion(i.quantity)?.value ?? "",
        multiplier: 1,
        ...baseline,
        confidence: i.confidence,
      };
    }),
  );
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const update = (idx: number, patch: Partial<EditableItem>) =>
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  // Portion changes re-derive ALL macro fields from the baseline
  const setPortion = (idx: number, value: number | "") =>
    setRows((rs) =>
      rs.map((r, i) => {
        if (i !== idx || !r.parsed) return r;
        const ratio = typeof value === "number" && value > 0 ? value / r.parsed.value : 1;
        return { ...r, portionValue: value, ...(typeof value === "number" && value > 0 ? scaledFields(r.baseline, ratio) : {}) };
      }),
    );

  const setMultiplier = (idx: number, m: number) =>
    setRows((rs) =>
      rs.map((r, i) => (i === idx ? { ...r, multiplier: m, ...scaledFields(r.baseline, m) } : r)),
    );

  const remove = (idx: number) => setRows((rs) => rs.filter((_, i) => i !== idx));

  const finalQuantity = (r: EditableItem): string => {
    if (r.parsed && typeof r.portionValue === "number" && r.portionValue > 0) {
      return formatPortion(r.parsed, r.portionValue);
    }
    if (!r.parsed && r.multiplier !== 1) return `${r.quantity} ×${r.multiplier}`;
    return r.quantity;
  };

  const totalKcal = rows.reduce((sum, r) => sum + (Number(r.calories) || 0), 0);

  const saveAll = () =>
    startTransition(async () => {
      try {
        await createEntries(
          rows.map((r) => ({
            name: r.name,
            quantity: finalQuantity(r),
            calories: Number(r.calories) || 0,
            proteinG: Number(r.proteinG) || 0,
            carbsG: Number(r.carbsG) || 0,
            fatG: Number(r.fatG) || 0,
            fiberG: Number(r.fiberG) || 0,
          })),
          source,
          slot,
          date ?? undefined,
        );
        show(
          date
            ? `Logged for ${date} ✓`
            : rows.length === 1
              ? "Logged ✓"
              : `Logged ${rows.length} items ✓`,
        );
        onClose();
        router.push(date ? `/?d=${date}` : "/");
      } catch {
        show("Couldn't save — check the values");
      }
    });

  return (
    <Sheet open onClose={onClose} title="Look right?">
      <p className="-mt-2 mb-4 text-sm text-ink-dim">
        Gemini&apos;s estimate — adjust the portion and the macros follow.
      </p>
      <div className="mb-5 flex gap-2">
        {MEAL_SLOTS.map((s) => (
          <button
            key={s}
            onClick={() => setSlot(s)}
            className={`press flex-1 rounded-full border py-2 text-xs font-medium ${
              slot === s
                ? "border-apricot bg-apricot/15 text-apricot"
                : "border-line bg-raised text-ink-dim"
            }`}
          >
            {slotLabels[s]}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        {rows.map((row, idx) => (
          <div key={idx} className="rounded-2xl border border-line bg-raised/60 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <input
                value={row.name}
                onChange={(e) => update(idx, { name: e.target.value })}
                className="w-full bg-transparent font-medium outline-none"
              />
              {rows.length > 1 && (
                <button
                  onClick={() => remove(idx)}
                  aria-label="Remove item"
                  className="press shrink-0 text-ink-faint"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M6 6l12 12M18 6L6 18"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              )}
            </div>

            {/* Portion: numeric when the quantity has one number, multiplier chips otherwise */}
            {row.parsed ? (
              <div className="mb-3 flex items-center gap-2">
                <div className="flex flex-1 items-center rounded-lg border border-line bg-surface focus-within:border-ink-faint">
                  {row.parsed.prefix.trim() && (
                    <span className="pl-3 text-sm text-ink-dim">{row.parsed.prefix.trim()}</span>
                  )}
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={row.portionValue}
                    onChange={(e) =>
                      setPortion(idx, e.target.value === "" ? "" : Number(e.target.value))
                    }
                    aria-label={`Portion for ${row.name}`}
                    className="tnum w-full bg-transparent px-3 py-2 text-sm outline-none"
                  />
                  <span className="pr-3 text-sm whitespace-nowrap text-ink-dim">
                    {row.parsed.suffix.trim() || "portion"}
                  </span>
                </div>
                {row.confidence === "low" && (
                  <span className="shrink-0 rounded-full bg-carbs/15 px-2.5 py-1 text-[10px] font-medium text-carbs">
                    rough guess
                  </span>
                )}
              </div>
            ) : (
              <div className="mb-3">
                <div className="flex items-center gap-2">
                  <input
                    value={row.quantity}
                    onChange={(e) => update(idx, { quantity: e.target.value })}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none"
                  />
                  {row.confidence === "low" && (
                    <span className="shrink-0 rounded-full bg-carbs/15 px-2.5 py-1 text-[10px] font-medium text-carbs">
                      rough guess
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="mr-1 text-[10px] text-ink-faint">portion</span>
                  {MULTIPLIERS.map((m) => (
                    <button
                      key={m}
                      onClick={() => setMultiplier(idx, m)}
                      className={`press flex-1 rounded-full border py-1.5 text-xs font-medium ${
                        row.multiplier === m
                          ? "border-apricot bg-apricot/15 text-apricot"
                          : "border-line text-ink-dim"
                      }`}
                    >
                      {m === 0.5 ? "½×" : m === 1.5 ? "1½×" : `${m}×`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-5 gap-1.5">
              <NumberField
                label="kcal"
                value={row.calories}
                onChange={(v) => update(idx, { calories: v })}
              />
              <NumberField
                label="P (g)"
                value={row.proteinG}
                onChange={(v) => update(idx, { proteinG: v })}
                step={0.5}
                accent="var(--color-protein)"
              />
              <NumberField
                label="C (g)"
                value={row.carbsG}
                onChange={(v) => update(idx, { carbsG: v })}
                step={0.5}
                accent="var(--color-carbs)"
              />
              <NumberField
                label="F (g)"
                value={row.fatG}
                onChange={(v) => update(idx, { fatG: v })}
                step={0.5}
                accent="var(--color-fat)"
              />
              <NumberField
                label="Fb (g)"
                value={row.fiberG}
                onChange={(v) => update(idx, { fiberG: v })}
                step={0.5}
                accent="var(--color-fiber)"
              />
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 px-1 text-[11px] text-ink-faint">
        Macros follow the portion — fine-tune any number after.
      </p>

      {/* Sticky action: stays reachable even when the item list scrolls */}
      <div className="sticky bottom-0 -mx-6 mt-4 bg-gradient-to-t from-surface via-surface to-transparent px-6 pt-4 pb-1">
        <button
          onClick={saveAll}
          disabled={pending || rows.length === 0 || rows.some((r) => !r.name.trim())}
          className="press w-full rounded-full bg-cream py-4 font-semibold text-bg shadow-lg shadow-black/20 disabled:opacity-50"
        >
          {pending
            ? "Logging…"
            : `Log ${rows.length > 1 ? `${rows.length} items` : "it"} · ${Math.round(totalKcal)} kcal`}
        </button>
      </div>
    </Sheet>
  );
}
