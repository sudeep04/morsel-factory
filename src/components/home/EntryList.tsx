"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { useEffect, useState, useTransition } from "react";
import type { FoodEntry } from "@/lib/db/schema";
import { deleteEntry, updateEntry } from "@/lib/actions/entries";
import { MEAL_SLOTS, inferSlotFromHour, slotLabels, type MealSlotName } from "@/lib/slots";
import { parsePortion, formatPortion, scaleMacro } from "@/lib/portion";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

const sourceGlyph: Record<FoodEntry["source"], string> = {
  text: "✎",
  photo: "📷",
  repeat: "↻",
};

const slotIcons: Record<MealSlotName, React.ReactNode> = {
  breakfast: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1-1 1.5-1 2.5M12 3.5c0 1-1 1.5-1 2.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  lunch: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  snacks: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 8c-3.5-1.6-7 .8-7 4.6C5 16.6 8 20 10.4 20c.8 0 1-.4 1.6-.4s.8.4 1.6.4C16 20 19 16.6 19 12.6c0-3.8-3.5-6.2-7-4.6Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 8c0-2 1-3.5 3-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  dinner: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M20 13.5A8.5 8.5 0 1 1 10.5 4 6.8 6.8 0 0 0 20 13.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  ),
};

function slotOf(entry: FoodEntry, timezone: string): MealSlotName {
  if (entry.mealSlot) return entry.mealSlot;
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date(entry.loggedAt)),
  );
  return inferSlotFromHour(hour);
}

export function EntryList({
  entries,
  timezone,
  currentSlot,
  addDate,
}: {
  entries: FoodEntry[];
  timezone: string;
  currentSlot?: MealSlotName;
  /** when set, the per-slot + buttons log to this past date */
  addDate?: string;
}) {
  const [selected, setSelected] = useState<FoodEntry | null>(null);

  // Collapsed slots persist per device
  const [collapsed, setCollapsed] = useState<Set<MealSlotName>>(new Set());
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("morsel-collapsed-slots") ?? "[]");
      if (Array.isArray(stored)) {
        setCollapsed(new Set(stored.filter((s: unknown) => MEAL_SLOTS.includes(s as MealSlotName))));
      }
    } catch {
      // ignore bad stored state
    }
  }, []);
  const toggleCollapsed = (slot: MealSlotName) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      try {
        localStorage.setItem("morsel-collapsed-slots", JSON.stringify([...next]));
      } catch {
        // non-fatal
      }
      return next;
    });
  };

  const timeFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  });

  const bySlot = new Map<MealSlotName, FoodEntry[]>();
  for (const e of entries) {
    const s = slotOf(e, timezone);
    bySlot.set(s, [...(bySlot.get(s) ?? []), e]);
  }

  // The slot you're eating right now comes first (evening = Dinner on top),
  // the rest stay chronological.
  const orderedSlots: MealSlotName[] = currentSlot
    ? [currentSlot, ...MEAL_SLOTS.filter((s) => s !== currentSlot)]
    : [...MEAL_SLOTS];

  return (
    <>
      <div className="flex flex-col gap-3">
        {orderedSlots.map((slot) => {
          const slotEntries = bySlot.get(slot) ?? [];
          const total = Math.round(slotEntries.reduce((s, e) => s + e.calories, 0));
          const isCollapsed = collapsed.has(slot);
          return (
            <section key={slot} className="card overflow-hidden">
              <div className={`flex items-center justify-between py-3 pr-2.5 pl-5 ${isCollapsed ? "" : "border-b border-line bg-raised/40"}`}>
                <button
                  onClick={() => toggleCollapsed(slot)}
                  aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${slotLabels[slot]}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span className="text-apricot">{slotIcons[slot]}</span>
                  <h3 className="text-sm font-semibold">{slotLabels[slot]}</h3>
                  {slot === currentSlot && (
                    <span className="rounded-full bg-apricot/15 px-2 py-0.5 text-[9px] font-bold tracking-wide text-apricot uppercase">
                      now
                    </span>
                  )}
                  {total > 0 && (
                    <span className="tnum text-xs text-ink-faint">{total.toLocaleString()} kcal</span>
                  )}
                  {isCollapsed && slotEntries.length > 0 && (
                    <span className="text-[10px] text-ink-faint">· {slotEntries.length} item{slotEntries.length > 1 ? "s" : ""}</span>
                  )}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden
                    className="ml-auto shrink-0 text-ink-faint transition-transform"
                    style={{ transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)" }}
                  >
                    <path d="m6 9.5 6 5.5 6-5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <Link
                  href={`/add?slot=${slot}${addDate ? `&date=${addDate}` : ""}`}
                  aria-label={`Add to ${slotLabels[slot]}`}
                  className="press ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-apricot"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                </Link>
              </div>
              {isCollapsed ? null : slotEntries.length === 0 ? (
                <p className="px-5 py-3.5 text-xs text-ink-faint">Nothing yet</p>
              ) : (
                <ul className="divide-y divide-line">
                  {slotEntries.map((entry) => (
                    <li key={entry.id}>
                      <button
                        className="press flex w-full items-center gap-4 px-5 py-3.5 text-left"
                        onClick={() => setSelected(entry)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{entry.name}</p>
                          <p className="mt-0.5 text-xs text-ink-faint">
                            {entry.quantity} · {timeFmt.format(new Date(entry.loggedAt))}{" "}
                            <span className="ml-1 opacity-70">{sourceGlyph[entry.source]}</span>
                          </p>
                          <p className="tnum mt-0.5 text-[11px] text-ink-faint">
                            <span className="text-protein">P {Math.round(entry.proteinG)}</span>
                            {" · "}
                            <span className="text-carbs">C {Math.round(entry.carbsG)}</span>
                            {" · "}
                            <span className="text-fat">F {Math.round(entry.fatG)}</span>
                            {" · "}
                            <span className="text-fiber">Fb {Math.round(entry.fiberG)}</span>
                          </p>
                        </div>
                        <span className="tnum font-display text-lg font-medium text-cream">
                          {Math.round(entry.calories)}
                          <span className="ml-1 text-xs font-normal text-ink-faint">kcal</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {selected && <EntrySheet entry={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function EntrySheet({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  // Baseline = the entry's stored values; portion changes rescale from here
  const baseline = {
    calories: Math.round(entry.calories),
    proteinG: Math.round(entry.proteinG * 10) / 10,
    carbsG: Math.round(entry.carbsG * 10) / 10,
    fatG: Math.round(entry.fatG * 10) / 10,
    fiberG: Math.round(entry.fiberG * 10) / 10,
  };
  const parsed = parsePortion(entry.quantity);
  const [name, setName] = useState(entry.name);
  const [quantity, setQuantity] = useState(entry.quantity);
  const [portionValue, setPortionValue] = useState<number | "">(parsed?.value ?? "");
  const [multiplier, setMultiplierState] = useState(1);
  const [calories, setCalories] = useState<number | "">(baseline.calories);
  const [protein, setProtein] = useState<number | "">(baseline.proteinG);
  const [carbs, setCarbs] = useState<number | "">(baseline.carbsG);
  const [fat, setFat] = useState<number | "">(baseline.fatG);
  const [fiber, setFiber] = useState<number | "">(baseline.fiberG);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const applyRatio = (ratio: number) => {
    setCalories(scaleMacro(baseline.calories, ratio, true));
    setProtein(scaleMacro(baseline.proteinG, ratio));
    setCarbs(scaleMacro(baseline.carbsG, ratio));
    setFat(scaleMacro(baseline.fatG, ratio));
    setFiber(scaleMacro(baseline.fiberG, ratio));
  };

  const onPortionChange = (v: number | "") => {
    setPortionValue(v);
    if (parsed && typeof v === "number" && v > 0) applyRatio(v / parsed.value);
  };

  const onMultiplier = (m: number) => {
    setMultiplierState(m);
    applyRatio(m);
  };

  const finalQuantity = (): string => {
    if (parsed && typeof portionValue === "number" && portionValue > 0) {
      return formatPortion(parsed, portionValue);
    }
    if (!parsed && multiplier !== 1) return `${quantity} ×${multiplier}`;
    return quantity;
  };

  const save = () =>
    startTransition(async () => {
      await updateEntry(entry.id, {
        name,
        quantity: finalQuantity(),
        calories: Number(calories) || 0,
        proteinG: Number(protein) || 0,
        carbsG: Number(carbs) || 0,
        fatG: Number(fat) || 0,
        fiberG: Number(fiber) || 0,
      });
      show("Entry updated");
      onClose();
      reliableRefresh(router);
    });

  const remove = () =>
    startTransition(async () => {
      await deleteEntry(entry.id);
      show("Entry deleted");
      onClose();
      reliableRefresh(router);
    });

  return (
    <Sheet open onClose={onClose}>
      {/* Header: title + always-visible delete */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-2xl font-medium tracking-tight">Edit entry</h2>
        <button
          onClick={remove}
          disabled={pending}
          aria-label="Delete entry"
          className="press flex items-center gap-1.5 rounded-full border border-danger/35 bg-danger/10 px-3.5 py-2 text-sm font-medium text-danger disabled:opacity-50"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M5 7h14M10 7V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V7m-7.5 0 .8 12a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7l.8-12M10 11v6M14 11v6"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
          Delete
        </button>
      </div>

      <div className="flex flex-col gap-4">
        <label className="block">
          <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Food</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
          />
        </label>
        {parsed ? (
          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
              Portion <span className="text-ink-faint">— macros follow</span>
            </span>
            <div className="flex items-center rounded-xl border border-line bg-raised focus-within:border-ink-faint">
              {parsed.prefix.trim() && (
                <span className="pl-3.5 text-ink-dim">{parsed.prefix.trim()}</span>
              )}
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={portionValue}
                onChange={(e) =>
                  onPortionChange(e.target.value === "" ? "" : Number(e.target.value))
                }
                aria-label="Portion amount"
                className="tnum w-full bg-transparent px-3.5 py-3 outline-none"
              />
              <span className="pr-3.5 whitespace-nowrap text-ink-dim">
                {parsed.suffix.trim() || "portion"}
              </span>
            </div>
          </label>
        ) : (
          <div>
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Portion</span>
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
              />
            </label>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="mr-1 text-[10px] text-ink-faint">scale</span>
              {[0.5, 1, 1.5, 2].map((m) => (
                <button
                  key={m}
                  onClick={() => onMultiplier(m)}
                  className={`press flex-1 rounded-full border py-1.5 text-xs font-medium ${
                    multiplier === m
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
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Calories" value={calories} onChange={setCalories} suffix="kcal" />
          <NumberField
            label="Protein"
            value={protein}
            onChange={setProtein}
            suffix="g"
            step={0.5}
            accent="var(--color-protein)"
          />
          <NumberField
            label="Carbs"
            value={carbs}
            onChange={setCarbs}
            suffix="g"
            step={0.5}
            accent="var(--color-carbs)"
          />
          <NumberField
            label="Fat"
            value={fat}
            onChange={setFat}
            suffix="g"
            step={0.5}
            accent="var(--color-fat)"
          />
          <NumberField
            label="Fiber"
            value={fiber}
            onChange={setFiber}
            suffix="g"
            step={0.5}
            accent="var(--color-fiber)"
          />
        </div>
      </div>

      {/* Sticky action: always reachable, matches the confirm sheet */}
      <div className="sticky bottom-0 -mx-6 mt-5 bg-gradient-to-t from-surface via-surface to-transparent px-6 pt-4 pb-1">
        <button
          onClick={save}
          disabled={pending || !name.trim()}
          className="press w-full rounded-full bg-cream py-4 font-semibold text-bg shadow-lg shadow-black/20 disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </Sheet>
  );
}
