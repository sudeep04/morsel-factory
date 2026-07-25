"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { deleteBenchmark, upsertBenchmark, type BenchmarkInput } from "@/lib/actions/workouts";
import { benchmarkCategories, type Benchmark, type BenchmarkCategory } from "@/lib/db/schema";
import { shortDate } from "@/lib/dates";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";

const categoryLabels: Record<BenchmarkCategory, string> = {
  lift: "Lifts",
  benchmark_wod: "Benchmark WODs",
  gymnastic: "Gymnastics & skills",
  monostructural: "Engine",
};

const categoryHints: Record<BenchmarkCategory, string> = {
  lift: "1RMs and heavy sets — back squat, clean, deadlift…",
  benchmark_wod: "Named WODs — Fran, Murph, Grace…",
  gymnastic: "Max reps & skills — pull-ups, HSPU, muscle-ups…",
  monostructural: "Row, run, bike, double-unders…",
};

const valuePlaceholders: Record<BenchmarkCategory, string> = {
  lift: "140",
  benchmark_wod: "3:15",
  gymnastic: "25",
  monostructural: "2:00 /500m",
};

export function BenchmarksEditor({
  items,
  weightUnit,
}: {
  items: Benchmark[];
  weightUnit: "kg" | "lb";
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Benchmark | null>(null);
  const [category, setCategory] = useState<BenchmarkCategory>("lift");
  const [name, setName] = useState("");
  const [valueText, setValueText] = useState("");
  const [unit, setUnit] = useState("");
  const [achievedOn, setAchievedOn] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const openNew = (cat: BenchmarkCategory) => {
    setEditing(null);
    setCategory(cat);
    setName("");
    setValueText("");
    setUnit(cat === "lift" ? weightUnit : "");
    setAchievedOn("");
    setNotes("");
    setOpen(true);
  };

  const openEdit = (b: Benchmark) => {
    setEditing(b);
    setCategory(b.category);
    setName(b.name);
    setValueText(b.valueText);
    setUnit(b.unit ?? "");
    setAchievedOn(b.achievedOn ?? "");
    setNotes(b.notes ?? "");
    setOpen(true);
  };

  const save = () =>
    startTransition(async () => {
      const input: BenchmarkInput = {
        category,
        name: name.trim(),
        valueText: valueText.trim(),
        unit: unit.trim() || undefined,
        achievedOn: achievedOn || null,
        notes: notes.trim() || undefined,
      };
      try {
        // Renames swap a PK component — the action removes the old row in
        // the same server call so nothing is lost between round trips.
        await upsertBenchmark(
          input,
          editing ? { category: editing.category, name: editing.name } : undefined,
        );
        show(editing ? "Benchmark updated" : "Benchmark added");
        setOpen(false);
        reliableRefresh(router);
      } catch {
        show("Couldn't save — check the values");
      }
    });

  const remove = () =>
    startTransition(async () => {
      if (!editing) return;
      try {
        await deleteBenchmark(editing.category, editing.name);
        show("Benchmark deleted");
        setOpen(false);
        reliableRefresh(router);
      } catch {
        show("Couldn't delete");
      }
    });

  return (
    <div className="flex flex-col gap-6">
      {benchmarkCategories.map((cat) => {
        const rows = items.filter((b) => b.category === cat);
        return (
          <section key={cat}>
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
                {categoryLabels[cat]}
              </h2>
              <button
                onClick={() => openNew(cat)}
                className="press text-[11px] font-semibold text-apricot"
              >
                + Add
              </button>
            </div>
            {rows.length === 0 ? (
              <p className="px-1 text-xs text-ink-faint">{categoryHints[cat]}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {rows.map((b) => (
                  <button
                    key={`${b.category}:${b.name}`}
                    onClick={() => openEdit(b)}
                    className="card press flex items-baseline justify-between gap-3 p-4 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.name}</p>
                      {b.achievedOn && (
                        <p className="mt-0.5 text-[10px] text-ink-faint">
                          {shortDate(b.achievedOn)}
                        </p>
                      )}
                    </div>
                    <p className="tnum shrink-0 font-semibold">
                      {b.valueText}
                      {/* Skip the unit when the value already carries it. */}
                      {b.unit &&
                      !b.valueText.toLowerCase().includes(b.unit.toLowerCase()) ? (
                        <span className="ml-1 text-xs text-ink-dim">{b.unit}</span>
                      ) : null}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit benchmark" : "Add benchmark"}
      >
        <div className="flex flex-col gap-4">
          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Category</span>
            <div className="flex flex-wrap gap-1.5">
              {benchmarkCategories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  aria-pressed={category === c}
                  className={`press rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                    category === c
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-surface text-ink-faint"
                  }`}
                >
                  {categoryLabels[c]}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={category === "benchmark_wod" ? "Fran" : "Back squat"}
              maxLength={60}
              className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Value</span>
              <input
                value={valueText}
                onChange={(e) => setValueText(e.target.value)}
                placeholder={valuePlaceholders[category]}
                maxLength={30}
                className="tnum w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
                Unit <span className="text-ink-faint">— optional</span>
              </span>
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder={category === "lift" ? weightUnit : "reps"}
                maxLength={10}
                className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
              Achieved on <span className="text-ink-faint">— optional</span>
            </span>
            <input
              type="date"
              value={achievedOn}
              onChange={(e) => setAchievedOn(e.target.value)}
              className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
              Notes <span className="text-ink-faint">— optional</span>
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={300}
              className="w-full resize-none rounded-xl border border-line bg-raised px-3.5 py-3 text-sm outline-none focus:border-ink-faint"
            />
          </label>

          <button
            onClick={save}
            disabled={pending || !name.trim() || !valueText.trim()}
            className="press w-full rounded-full bg-cream py-3 text-sm font-semibold text-bg disabled:opacity-50"
          >
            {pending ? "Saving…" : editing ? "Save changes" : "Add benchmark"}
          </button>
          {editing && (
            <button
              onClick={remove}
              disabled={pending}
              className="press w-full rounded-full border border-danger/40 py-2.5 text-sm font-medium text-danger disabled:opacity-50"
            >
              Delete benchmark
            </button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
