"use client";

import { useState } from "react";
import { MEAL_SLOTS, slotLabels, type MealSlotName } from "@/lib/slots";

export interface ContributorEntry {
  id: string;
  name: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  slot: MealSlotName;
}

interface Targets {
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

const MACROS = [
  { key: "proteinG", label: "Protein", color: "var(--color-protein)" },
  { key: "carbsG", label: "Carbs", color: "var(--color-carbs)" },
  { key: "fatG", label: "Fat", color: "var(--color-fat)" },
  { key: "fiberG", label: "Fiber", color: "var(--color-fiber)" },
] as const;
type MacroKey = (typeof MACROS)[number]["key"];

const SLOT_FILTERS: ("all" | MealSlotName)[] = ["all", ...MEAL_SLOTS];

export function Contributors({
  entries,
  targets,
  dayLabel,
}: {
  entries: ContributorEntry[];
  targets: Targets;
  /** A past day's name, e.g. "Sun, Dec 13"; omitted on today. */
  dayLabel?: string;
}) {
  const [slot, setSlot] = useState<"all" | MealSlotName>("all");
  const [macro, setMacro] = useState<MacroKey>("proteinG");

  const m = MACROS.find((x) => x.key === macro)!;
  const filtered = entries.filter((e) => slot === "all" || e.slot === slot);
  const ranked = [...filtered]
    .filter((e) => e[macro] > 0)
    .sort((a, b) => b[macro] - a[macro]);
  const total = filtered.reduce((s, e) => s + e[macro], 0);
  const target = targets[macro];
  const pct = target > 0 ? Math.round((total / target) * 100) : 0;
  const maxVal = ranked[0]?.[macro] ?? 1;

  return (
    <div>
      {/* Meal filter */}
      <div className="reveal-1 -mx-5 mb-4 overflow-x-auto px-5">
        <div className="flex w-max gap-2">
          {SLOT_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setSlot(s)}
              className={`press rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap ${
                slot === s
                  ? "border-cream bg-cream text-bg"
                  : "border-line bg-surface text-ink-dim"
              }`}
            >
              {s === "all" ? "All meals" : slotLabels[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Macro switcher */}
      <div className="reveal-2 mb-4 flex rounded-full border border-line bg-surface p-1">
        {MACROS.map((x) => (
          <button
            key={x.key}
            onClick={() => setMacro(x.key)}
            className="press flex-1 rounded-full py-2.5 text-sm font-medium transition-colors"
            style={
              macro === x.key
                ? {
                    background: `color-mix(in srgb, ${x.color} 18%, var(--color-surface))`,
                    color: x.color,
                    boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${x.color} 45%, transparent)`,
                  }
                : { color: "var(--color-ink-faint)" }
            }
          >
            {x.label}
          </button>
        ))}
      </div>

      {/* Total tile */}
      <div className="reveal-3 card flex items-center justify-between p-5">
        <div className="flex items-center gap-3.5">
          <span
            className="flex h-12 w-12 items-center justify-center rounded-full"
            style={{ background: `color-mix(in srgb, ${m.color} 20%, var(--color-surface))` }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{ color: m.color }}>
              <path
                d="M13 2 5 13.5h5.5L10 22l8-11.5h-5.5L13 2Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div>
            <p className="text-xs text-ink-dim">
              {m.label}
              {dayLabel ? ` · ${dayLabel}` : slot === "all" ? " today" : ""}
              {slot !== "all" && ` · ${slotLabels[slot]}`}
            </p>
            <p className="tnum font-display mt-0.5 text-2xl font-medium">
              {Math.round(total * 10) / 10}
              <span className="text-sm text-ink-faint"> / {target} g</span>
            </p>
          </div>
        </div>
        <span className="tnum font-display text-4xl font-medium" style={{ color: m.color }}>
          {pct}%
        </span>
      </div>

      {/* Ranked list */}
      {ranked.length === 0 ? (
        <div className="reveal-4 card mt-4 px-6 py-10 text-center">
          <p className="text-sm text-ink-faint">
            Nothing with {m.label.toLowerCase()} logged{" "}
            {[
              slot !== "all" && `for ${slotLabels[slot].toLowerCase()}`,
              dayLabel ? `on ${dayLabel}` : slot === "all" && "today",
            ]
              .filter(Boolean)
              .join(" ")}
            {/* "yet" only makes sense while the day is still going */}
            {dayLabel ? "." : " yet."}
          </p>
        </div>
      ) : (
        <ul className="reveal-4 card mt-4 divide-y divide-line">
          {ranked.map((e) => (
            <li key={e.id} className="px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate font-medium">{e.name}</p>
                <p className="tnum shrink-0 font-semibold" style={{ color: m.color }}>
                  {Math.round(e[macro] * 10) / 10} g
                </p>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-xs text-ink-faint">
                  {e.quantity} · {Math.round(e.calories)} kcal
                  {slot === "all" && ` · ${slotLabels[e.slot]}`}
                </p>
                <span className="tnum shrink-0 text-[10px] text-ink-faint">
                  {total > 0 ? Math.round((e[macro] / total) * 100) : 0}%
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(e[macro] / maxVal) * 100}%`,
                    background: m.color,
                    transition: "width .4s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
