"use client";

import { useState, useTransition } from "react";
import type { FoodEntry } from "@/lib/db/schema";
import { deleteEntry, updateEntry } from "@/lib/actions/entries";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

const sourceGlyph: Record<FoodEntry["source"], string> = {
  text: "✎",
  photo: "📷",
  repeat: "↻",
};

export function EntryList({ entries, timezone }: { entries: FoodEntry[]; timezone: string }) {
  const [selected, setSelected] = useState<FoodEntry | null>(null);

  if (entries.length === 0) {
    return (
      <div className="card px-6 py-10 text-center">
        <p className="font-display text-xl text-ink-dim">Nothing on the plate yet.</p>
        <p className="mt-2 text-sm text-ink-faint">
          Tap <span className="text-cream">+</span> to log your first bite of the day.
        </p>
      </div>
    );
  }

  const timeFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <>
      <ul className="card divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button
              className="press flex w-full items-center gap-4 px-5 py-4 text-left"
              onClick={() => setSelected(entry)}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{entry.name}</p>
                <p className="mt-0.5 text-xs text-ink-faint">
                  {entry.quantity} · {timeFmt.format(new Date(entry.loggedAt))}{" "}
                  <span className="ml-1 opacity-70">{sourceGlyph[entry.source]}</span>
                </p>
                <p className="tnum mt-1 text-[11px] text-ink-faint">
                  <span className="text-protein">P {Math.round(entry.proteinG)}</span>
                  {" · "}
                  <span className="text-carbs">C {Math.round(entry.carbsG)}</span>
                  {" · "}
                  <span className="text-fat">F {Math.round(entry.fatG)}</span>
                </p>
              </div>
              <span className="tnum font-display text-xl font-medium text-cream">
                {Math.round(entry.calories)}
                <span className="ml-1 text-xs font-normal text-ink-faint">kcal</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {selected && <EntrySheet entry={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function EntrySheet({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const [name, setName] = useState(entry.name);
  const [quantity, setQuantity] = useState(entry.quantity);
  const [calories, setCalories] = useState<number | "">(Math.round(entry.calories));
  const [protein, setProtein] = useState<number | "">(Math.round(entry.proteinG * 10) / 10);
  const [carbs, setCarbs] = useState<number | "">(Math.round(entry.carbsG * 10) / 10);
  const [fat, setFat] = useState<number | "">(Math.round(entry.fatG * 10) / 10);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();

  const save = () =>
    startTransition(async () => {
      await updateEntry(entry.id, {
        name,
        quantity,
        calories: Number(calories) || 0,
        proteinG: Number(protein) || 0,
        carbsG: Number(carbs) || 0,
        fatG: Number(fat) || 0,
      });
      show("Entry updated");
      onClose();
    });

  const remove = () =>
    startTransition(async () => {
      await deleteEntry(entry.id);
      show("Entry deleted");
      onClose();
    });

  return (
    <Sheet open onClose={onClose} title="Edit entry">
      <div className="flex flex-col gap-4">
        <label className="block">
          <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Food</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Portion</span>
          <input
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
          />
        </label>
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
        </div>
        <button
          onClick={save}
          disabled={pending || !name.trim()}
          className="press mt-2 w-full rounded-full bg-cream py-4 font-semibold text-bg disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        <button
          onClick={remove}
          disabled={pending}
          className="press w-full rounded-full border border-danger/40 py-3.5 font-medium text-danger disabled:opacity-50"
        >
          Delete entry
        </button>
      </div>
    </Sheet>
  );
}
