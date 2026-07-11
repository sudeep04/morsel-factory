"use client";

import { useState, useTransition } from "react";
import { logWeight } from "@/lib/actions/trackers";
import { Sheet } from "@/components/ui/Sheet";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";

export interface WeightPoint {
  date: string; // yyyy-mm-dd
  kg: number;
}

export function WeightCard({ history, currentKg }: { history: WeightPoint[]; currentKg: number | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<number | "">(currentKg ?? "");
  const [pending, startTransition] = useTransition();
  const { show } = useToast();

  const latest = history.at(-1)?.kg ?? currentKg;
  const first = history[0]?.kg;
  const delta = latest != null && first != null ? Math.round((latest - first) * 10) / 10 : null;

  const save = () =>
    startTransition(async () => {
      try {
        await logWeight(Number(value));
        show("Weight logged");
        setOpen(false);
      } catch {
        show("Couldn't save that weight");
      }
    });

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
            Weight
          </p>
          <p className="tnum font-display mt-1 text-3xl font-medium text-cream">
            {latest != null ? latest : "—"}
            <span className="ml-1 text-sm font-normal text-ink-faint">kg</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          {delta != null && history.length >= 2 && (
            <span
              className={`tnum rounded-full px-3 py-1.5 text-xs font-semibold ${
                delta > 0 ? "bg-carbs/15 text-carbs" : delta < 0 ? "bg-fat/15 text-fat" : "bg-raised text-ink-dim"
              }`}
            >
              {delta > 0 ? "+" : ""}
              {delta} kg
            </span>
          )}
          <button
            onClick={() => setOpen(true)}
            className="press rounded-full border border-apricot/40 px-4 py-2 text-sm font-semibold text-apricot"
          >
            + Log
          </button>
        </div>
      </div>

      {history.length >= 2 && <Sparkline history={history} />}

      {open && (
        <Sheet open onClose={() => setOpen(false)} title="Log today's weight">
          <NumberField label="Weight" value={value} onChange={setValue} suffix="kg" step={0.1} />
          <button
            onClick={save}
            disabled={pending || value === "" || Number(value) <= 0}
            className="press mt-5 w-full rounded-full bg-cream py-4 font-semibold text-bg disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save weight"}
          </button>
          <p className="mt-3 text-center text-xs text-ink-faint">
            Updates your TDEE suggestion automatically.
          </p>
        </Sheet>
      )}
    </div>
  );
}

function Sparkline({ history }: { history: WeightPoint[] }) {
  const W = 300;
  const H = 64;
  const pad = 8;
  const kgs = history.map((h) => h.kg);
  const min = Math.min(...kgs);
  const max = Math.max(...kgs);
  const span = Math.max(max - min, 0.5);
  const pts = history.map((h, i) => {
    const x = pad + (i / (history.length - 1)) * (W - 2 * pad);
    const y = pad + (1 - (h.kg - min) / span) * (H - 2 * pad);
    return { x, y };
  });
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const last = pts.at(-1)!;

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <path d={path} fill="none" stroke="var(--color-apricot)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={last.x} cy={last.y} r="3.5" fill="var(--color-apricot)" />
      </svg>
      <div className="mt-1 flex justify-between text-[9px] text-ink-faint">
        <span>{history[0].date.slice(5).replace("-", "/")}</span>
        <span className="tnum">
          {min} – {max} kg
        </span>
        <span>{history.at(-1)!.date.slice(5).replace("-", "/")}</span>
      </div>
    </div>
  );
}
