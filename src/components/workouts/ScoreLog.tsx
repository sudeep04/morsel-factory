"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { deleteScore, logScore, updateScore, type ScoreInput } from "@/lib/actions/workouts";
import { wodResultTypes, type WodLoad, type WodResultType } from "@/lib/db/schema";
import type { ScoreWithWod } from "@/lib/db/queries";
import { shortDate } from "@/lib/dates";
import { stripWodHeader } from "@/components/workouts/WodBody";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

const typeLabels: Record<WodResultType, string> = {
  time: "Time",
  reps: "Reps",
  rounds_reps: "Rounds + reps",
  load: "Load",
  other: "Other",
};

const placeholders: Record<WodResultType, string> = {
  time: "12:34",
  reps: "87",
  rounds_reps: "10+4",
  load: "3RM 140kg",
  other: "Score",
};

type LoadDraft = { movement: string; weight: number | ""; unit: "kg" | "lb" };

function wodSnippet(body: string | null): string | null {
  if (!body) return null;
  const first = stripWodHeader(body)
    .split("\n")
    .map((l) => l.replace(/[*_~]/g, "").trim())
    .find((l) => l.length > 0);
  if (!first) return null;
  return first.length > 44 ? `${first.slice(0, 44)}…` : first;
}

type LogTarget = { id: string; wodDate: string; label: string };

export function ScoreLog({
  targets,
  today,
  weightUnit,
  scores,
}: {
  // WODs the athlete may be logging against (today's and/or yesterday's) —
  // never the upcoming preview. Empty = unbound logging only.
  targets: LogTarget[];
  today: string;
  weightUnit: "kg" | "lb";
  scores: ScoreWithWod[];
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ScoreWithWod | null>(null);
  // Index into targets, or -1 for "not tied to a WOD".
  const [targetIdx, setTargetIdx] = useState(0);
  const [resultType, setResultType] = useState<WodResultType>("time");
  const [score, setScore] = useState("");
  const [rx, setRx] = useState(false);
  const [loads, setLoads] = useState<LoadDraft[]>([]);
  const [rpe, setRpe] = useState<number | "">("");
  const [notes, setNotes] = useState("");
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const openNew = () => {
    setEditing(null);
    setTargetIdx(targets.length > 0 ? 0 : -1);
    setResultType("time");
    setScore("");
    setRx(false);
    setLoads([]);
    setRpe("");
    setNotes("");
    setOpen(true);
  };

  const openEdit = (s: ScoreWithWod) => {
    setEditing(s);
    setResultType(s.resultType);
    setScore(s.score);
    setRx(s.rx);
    setLoads(
      (s.loads ?? []).map((l: WodLoad) => ({
        movement: l.movement,
        weight: l.weight,
        unit: l.unit === "lb" ? "lb" : "kg",
      })),
    );
    setRpe(s.rpe ?? "");
    setNotes(s.notes ?? "");
    setOpen(true);
  };

  const save = () =>
    startTransition(async () => {
      const target = targetIdx >= 0 ? targets[targetIdx] : null;
      const input: ScoreInput = {
        wodId: editing ? editing.wodId : (target?.id ?? null),
        loggedDate: editing ? editing.loggedDate : (target?.wodDate ?? today),
        resultType,
        score: score.trim(),
        rx,
        loads: loads
          .filter((l) => l.movement.trim() && l.weight !== "" && Number(l.weight) > 0)
          .map((l) => ({ movement: l.movement.trim(), weight: Number(l.weight), unit: l.unit })),
        rpe: rpe === "" ? null : Number(rpe),
        notes: notes.trim(),
      };
      try {
        if (editing) {
          await updateScore(editing.id, input);
          show("Score updated");
        } else {
          await logScore(input);
          show("Score logged");
        }
        setOpen(false);
        reliableRefresh(router);
      } catch {
        show("Couldn't save — check the score");
      }
    });

  const remove = () =>
    startTransition(async () => {
      if (!editing) return;
      try {
        await deleteScore(editing.id);
        show("Score deleted");
        setOpen(false);
        reliableRefresh(router);
      } catch {
        show("Couldn't delete");
      }
    });

  return (
    <section className="reveal-2 mt-6">
      <button
        onClick={openNew}
        className="press w-full rounded-full border border-apricot/40 py-2.5 text-sm font-semibold text-apricot"
      >
        {targets[0]?.label === "Today" ? "Log today's score" : "Log a score"}
      </button>

      {scores.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 px-1 text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            Recent scores
          </h2>
          <div className="flex flex-col gap-2">
            {scores.map((s) => {
              const snippet = wodSnippet(s.wodBody);
              return (
                <button
                  key={s.id}
                  onClick={() => openEdit(s)}
                  className="card press p-4 text-left"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold">{s.score}</p>
                    <p className="shrink-0 text-[10px] text-ink-faint">
                      {shortDate(s.loggedDate)}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-ink-dim">
                      {typeLabels[s.resultType]}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] ${
                        s.rx
                          ? "border-apricot/50 text-apricot"
                          : "border-line text-ink-faint"
                      }`}
                    >
                      {s.rx ? "RX" : "Scaled"}
                    </span>
                    {s.rpe != null && (
                      <span className="text-[10px] text-ink-faint">RPE {s.rpe}</span>
                    )}
                  </div>
                  {snippet && (
                    <p className="mt-1.5 truncate text-xs text-ink-faint">{snippet}</p>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit score" : "Log score"}
      >
        <div className="flex flex-col gap-4">
          {!editing && targets.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
                Which workout?
              </span>
              <div className="flex flex-wrap gap-1.5">
                {targets.map((t, i) => (
                  <button
                    key={t.id}
                    onClick={() => setTargetIdx(i)}
                    aria-pressed={targetIdx === i}
                    className={`press rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                      targetIdx === i
                        ? "border-apricot bg-apricot/15 text-apricot"
                        : "border-line bg-surface text-ink-faint"
                    }`}
                  >
                    {t.label}&apos;s WOD
                  </button>
                ))}
                <button
                  onClick={() => setTargetIdx(-1)}
                  aria-pressed={targetIdx === -1}
                  className={`press rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                    targetIdx === -1
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-surface text-ink-faint"
                  }`}
                >
                  Not a WOD
                </button>
              </div>
            </div>
          )}
          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Result type</span>
            <div className="flex flex-wrap gap-1.5">
              {wodResultTypes.map((t) => (
                <button
                  key={t}
                  onClick={() => setResultType(t)}
                  aria-pressed={resultType === t}
                  className={`press rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                    resultType === t
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-surface text-ink-faint"
                  }`}
                >
                  {typeLabels[t]}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Score</span>
            <input
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder={placeholders[resultType]}
              maxLength={40}
              className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">As prescribed?</span>
            <div className="flex gap-1.5">
              {([true, false] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => setRx(v)}
                  aria-pressed={rx === v}
                  className={`press flex-1 rounded-full border py-1.5 text-[11px] font-medium ${
                    rx === v
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-surface text-ink-faint"
                  }`}
                >
                  {v ? "RX" : "Scaled"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
              Weights used <span className="text-ink-faint">— optional</span>
            </span>
            <div className="flex flex-col gap-1.5">
              {loads.map((l, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input
                    value={l.movement}
                    onChange={(e) =>
                      setLoads(loads.map((x, j) => (j === i ? { ...x, movement: e.target.value } : x)))
                    }
                    placeholder="Thruster"
                    aria-label="Movement"
                    className="w-full min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 py-2.5 text-sm outline-none focus:border-ink-faint"
                  />
                  <div className="flex w-28 shrink-0 items-center rounded-xl border border-line bg-raised focus-within:border-ink-faint">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={l.weight}
                      onChange={(e) =>
                        setLoads(
                          loads.map((x, j) =>
                            j === i
                              ? { ...x, weight: e.target.value === "" ? "" : Number(e.target.value) }
                              : x,
                          ),
                        )
                      }
                      aria-label="Weight"
                      className="tnum w-full bg-transparent px-3 py-2.5 text-sm outline-none"
                    />
                    <span className="pr-3 text-xs text-ink-dim">{l.unit}</span>
                  </div>
                  <button
                    onClick={() => setLoads(loads.filter((_, j) => j !== i))}
                    aria-label="Remove load"
                    className="press shrink-0 p-2 text-ink-faint"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
              <button
                onClick={() => setLoads([...loads, { movement: "", weight: "", unit: weightUnit }])}
                className="press rounded-full border border-line py-2 text-xs font-medium text-ink-dim"
              >
                + Add movement
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="RPE (1–10)"
              value={rpe}
              onChange={(v) =>
                setRpe(v === "" ? "" : Math.min(10, Math.max(1, Math.round(Number(v)))))
              }
              step={1}
            />
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">
              Notes <span className="text-ink-faint">— how did it feel?</span>
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={1000}
              className="w-full resize-none rounded-xl border border-line bg-raised px-3.5 py-3 text-sm outline-none focus:border-ink-faint"
            />
          </label>

          <button
            onClick={save}
            disabled={pending || !score.trim()}
            className="press w-full rounded-full bg-cream py-3 text-sm font-semibold text-bg disabled:opacity-50"
          >
            {pending ? "Saving…" : editing ? "Save changes" : "Log score"}
          </button>
          {editing && (
            <button
              onClick={remove}
              disabled={pending}
              className="press w-full rounded-full border border-danger/40 py-2.5 text-sm font-medium text-danger disabled:opacity-50"
            >
              Delete score
            </button>
          )}
        </div>
      </Sheet>
    </section>
  );
}
