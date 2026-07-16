"use client";

import { useRef, useState, useTransition } from "react";
import type { FrequentFood } from "@/lib/db/queries";
import { deleteEntries, hideUsual, relogEntry } from "@/lib/actions/entries";
import { parsePortion, formatPortion, scaleMacro } from "@/lib/portion";
import type { MealSlotName } from "@/lib/slots";
import type { AnalyzedItem, SaveItem } from "@/lib/schemas";
import { ConfirmSheet } from "@/components/add/ConfirmSheet";
import { useToast } from "@/components/ui/Toast";

const MULTIPLIERS = [0.5, 1, 1.5, 2];
const ACTIONS_W = 144; // revealed swipe-action width

export function RecentFoods({
  foods,
  initialSlot,
  date,
}: {
  foods: FrequentFood[];
  initialSlot?: MealSlotName | null;
  date?: string | null;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [swipedOpen, setSwipedOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<FrequentFood | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();
  const { show } = useToast();

  const q = query.trim().toLowerCase();
  const visible = foods
    .map((f, i) => [f, i] as const)
    .filter(([f, i]) => !hidden.has(i) && (!q || f.name.toLowerCase().includes(q)));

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
            fiberG: food.fiberG,
          },
          multiplier,
          initialSlot ?? undefined,
          date ?? undefined,
        );
        show(`${food.name} logged${date ? ` for ${date}` : ""} ✓`, {
          undo: () => startTransition(() => deleteEntries(ids)),
        });
      } catch {
        show("Couldn't log that — try again");
      }
    });
    setExpanded(null);
    setSwipedOpen(null);
  };

  // Log at an exact edited portion — macros arrive pre-scaled from the editor
  const addCustom = (item: SaveItem) => {
    startTransition(async () => {
      try {
        const { ids } = await relogEntry(item, 1, initialSlot ?? undefined, date ?? undefined);
        show(`${item.name} · ${item.quantity} logged${date ? ` for ${date}` : ""} ✓`, {
          undo: () => startTransition(() => deleteEntries(ids)),
        });
      } catch {
        show("Couldn't log that — try again");
      }
    });
    setExpanded(null);
    setSwipedOpen(null);
  };

  const remove = (food: FrequentFood, idx: number) => {
    setHidden((h) => new Set(h).add(idx));
    setSwipedOpen(null);
    startTransition(async () => {
      try {
        await hideUsual(food.name, food.quantity);
        show(`${food.name} removed from usuals`);
      } catch {
        show("Couldn't remove that");
      }
    });
  };

  return (
    <>
      <div className="card mb-3 flex items-center gap-2.5 px-4">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0 text-ink-faint" aria-hidden>
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your usuals"
          className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-ink-faint"
        />
        {query && (
          <button onClick={() => setQuery("")} aria-label="Clear search" className="press shrink-0 text-ink-faint">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      <p className="mb-3 px-1 text-xs text-ink-faint">
        Tap + to log · tap a card to adjust the portion · swipe left to edit or remove
      </p>
      {visible.length === 0 && (
        <div className="card px-6 py-8 text-center">
          <p className="text-sm text-ink-faint">Nothing matches “{query.trim()}”.</p>
        </div>
      )}
      <ul className="flex flex-col gap-2.5">
        {visible.map(([food, idx]) => (
          <SwipeCard
            key={`${food.name}-${food.quantity}-${idx}`}
            open={swipedOpen === idx}
            onOpenChange={(o) => setSwipedOpen(o ? idx : swipedOpen === idx ? null : swipedOpen)}
            actions={
              <>
                <button
                  onClick={() => {
                    setEditing(food);
                    setSwipedOpen(null);
                  }}
                  className="flex h-full w-[72px] flex-col items-center justify-center gap-1 bg-apricot/20 text-apricot"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M14.5 5.5 18 9 8.5 18.5 4.6 19.4l.9-3.9L14.5 5.5ZM13 7l3.5 3.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="text-[10px] font-semibold">Edit</span>
                </button>
                <button
                  onClick={() => remove(food, idx)}
                  className="flex h-full w-[72px] flex-col items-center justify-center gap-1 rounded-r-[calc(var(--radius-card)-1px)] bg-danger/20 text-danger"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M5 7h14M10 7V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V7m-7.5 0 .8 12a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7l.8-12M10 11v6M14 11v6"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="text-[10px] font-semibold">Remove</span>
                </button>
              </>
            }
          >
            <div className="flex items-center gap-3 bg-surface p-4">
              <button
                className="min-w-0 flex-1 text-left"
                onClick={() => setExpanded(expanded === idx ? null : idx)}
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
                  {" · "}
                  <span className="text-fiber">Fb {Math.round(food.fiberG)}</span>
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
            {expanded === idx && (
              <PortionEditor
                food={food}
                onQuick={(m) => add(food, m)}
                onCustom={addCustom}
              />
            )}
          </SwipeCard>
        ))}
      </ul>

      {editing && (
        <ConfirmSheet
          items={[
            {
              name: editing.name,
              quantity: editing.quantity,
              calories: editing.calories,
              protein_g: editing.proteinG,
              carbs_g: editing.carbsG,
              fat_g: editing.fatG,
              fiber_g: editing.fiberG,
              confidence: "high",
            } satisfies AnalyzedItem,
          ]}
          source="repeat"
          initialSlot={initialSlot}
          date={date}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

/**
 * Expanded row under a usual. Single-number quantities ("200 g") get an
 * editable portion with live macro preview; the ×-chips fill the input.
 * Multi-number quantities fall back to instant multiplier logging.
 */
function PortionEditor({
  food,
  onQuick,
  onCustom,
}: {
  food: FrequentFood;
  onQuick: (multiplier: number) => void;
  onCustom: (item: SaveItem) => void;
}) {
  const parsed = parsePortion(food.quantity);
  const [value, setValue] = useState<number | "">(parsed?.value ?? "");

  if (!parsed) {
    return (
      <div className="flex gap-2 border-t border-line bg-[color-mix(in_oklab,var(--color-raised)_40%,var(--color-surface))] px-4 py-3">
        {MULTIPLIERS.map((m) => (
          <button
            key={m}
            onClick={() => onQuick(m)}
            className={`press flex-1 rounded-full border py-2 text-sm font-medium ${
              m === 1 ? "border-apricot/40 text-apricot" : "border-line text-ink-dim"
            }`}
          >
            {m === 0.5 ? "½×" : m === 1.5 ? "1½×" : `${m}×`}
          </button>
        ))}
      </div>
    );
  }

  const valid = typeof value === "number" && value > 0;
  const ratio = valid ? value / parsed.value : 1;
  const preview = {
    calories: scaleMacro(food.calories, ratio, true),
    proteinG: scaleMacro(food.proteinG, ratio),
    carbsG: scaleMacro(food.carbsG, ratio),
    fatG: scaleMacro(food.fatG, ratio),
    fiberG: scaleMacro(food.fiberG, ratio),
  };

  const log = () => {
    if (!valid) return;
    onCustom({ name: food.name, quantity: formatPortion(parsed, value), ...preview });
  };

  return (
    <div className="border-t border-line bg-[color-mix(in_oklab,var(--color-raised)_40%,var(--color-surface))] px-4 pt-3 pb-3.5">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-full border border-line bg-surface focus-within:border-ink-faint">
          {parsed.prefix.trim() && (
            <span className="pl-3.5 text-sm text-ink-dim">{parsed.prefix.trim()}</span>
          )}
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            value={value}
            onChange={(e) => setValue(e.target.value === "" ? "" : Number(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && log()}
            aria-label={`Portion for ${food.name}`}
            className="tnum w-full min-w-0 bg-transparent py-2.5 pl-3.5 outline-none"
          />
          <span className="pr-3.5 text-sm whitespace-nowrap text-ink-dim">
            {parsed.suffix.trim() || "portion"}
          </span>
        </div>
        <button
          onClick={log}
          disabled={!valid}
          aria-label={`Log ${food.name} at this portion`}
          className="press shrink-0 rounded-full bg-cream px-5 py-2.5 text-sm font-semibold text-bg disabled:opacity-40"
        >
          Log
        </button>
      </div>
      <p className="tnum mt-2.5 px-1 text-[11px] text-ink-faint" aria-live="polite">
        <span className="text-cream">{preview.calories} kcal</span>
        {" · "}
        <span className="text-protein">P {Math.round(preview.proteinG)}</span>
        {" · "}
        <span className="text-carbs">C {Math.round(preview.carbsG)}</span>
        {" · "}
        <span className="text-fat">F {Math.round(preview.fatG)}</span>
        {" · "}
        <span className="text-fiber">Fb {Math.round(preview.fiberG)}</span>
      </p>
      <div className="mt-2.5 flex gap-2">
        {MULTIPLIERS.map((m) => {
          const target = Math.round(parsed.value * m * 100) / 100;
          const active = valid && Math.abs(value - target) < 0.005;
          return (
            <button
              key={m}
              onClick={() => setValue(target)}
              className={`press flex-1 rounded-full border py-1.5 text-xs font-medium ${
                active ? "border-apricot bg-apricot/15 text-apricot" : "border-line text-ink-dim"
              }`}
            >
              {m === 0.5 ? "½×" : m === 1.5 ? "1½×" : `${m}×`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Swipe-left to reveal actions; vertical scrolling stays native. */
function SwipeCard({
  open,
  onOpenChange,
  actions,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: React.ReactNode;
  children: React.ReactNode;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number; horizontal: boolean | null }>({
    x: 0,
    y: 0,
    horizontal: null,
  });

  const base = open ? -ACTIONS_W : 0;
  const offset = drag ?? base;

  return (
    <li className="card relative overflow-hidden">
      <div className="absolute inset-y-0 right-0 flex" style={{ width: ACTIONS_W }}>
        {actions}
      </div>
      <div
        className="relative"
        style={{
          transform: `translateX(${offset}px)`,
          transition: drag === null ? "transform .25s cubic-bezier(0.22, 1, 0.36, 1)" : "none",
          touchAction: "pan-y",
        }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY, horizontal: null };
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1 && e.pointerType === "mouse") return;
          const dx = e.clientX - start.current.x;
          const dy = e.clientY - start.current.y;
          if (start.current.horizontal === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            start.current.horizontal = Math.abs(dx) > Math.abs(dy);
          }
          if (!start.current.horizontal) return;
          setDrag(Math.max(-ACTIONS_W, Math.min(0, base + dx)));
        }}
        onPointerUp={() => {
          if (drag !== null) onOpenChange(drag < -ACTIONS_W / 2);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        {children}
      </div>
    </li>
  );
}
