"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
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
  const today = new Date().toLocaleDateString("en-CA");
  const [value, setValue] = useState<number | "">(currentKg ?? "");
  const [date, setDate] = useState(today);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const latest = history.at(-1)?.kg ?? currentKg;
  const first = history[0]?.kg;
  const delta = latest != null && first != null ? Math.round((latest - first) * 10) / 10 : null;

  const save = () =>
    startTransition(async () => {
      try {
        await logWeight(Number(value), date);
        show(date === today ? "Weight logged" : `Weight logged for ${date}`);
        setOpen(false);
        reliableRefresh(router);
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
            {latest != null ? Math.round(latest * 10) / 10 : "—"}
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
            onClick={() => {
              setDate(today);
              setOpen(true);
            }}
            className="press rounded-full border border-apricot/40 px-4 py-2 text-sm font-semibold text-apricot"
          >
            + Log
          </button>
        </div>
      </div>

      {history.length >= 2 && <TrendGraph history={history} />}

      {open && (
        <Sheet open onClose={() => setOpen(false)} title="Log weight">
          <div className="flex flex-col gap-4">
            <NumberField label="Weight" value={value} onChange={setValue} suffix="kg" step={0.1} />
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
            disabled={pending || value === "" || Number(value) <= 0}
            className="press mt-5 w-full rounded-full bg-cream py-4 font-semibold text-bg disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save weight"}
          </button>
          <p className="mt-3 text-center text-xs text-ink-faint">
            One entry per day — logging a date again replaces it. Your newest
            weight feeds the TDEE suggestion.
          </p>
        </Sheet>
      )}
    </div>
  );
}

function TrendGraph({ history }: { history: WeightPoint[] }) {
  const W = 320;
  const H = 120;
  const padL = 8;
  const padR = 30;
  const padY = 14;
  const kgs = history.map((h) => h.kg);
  const min = Math.min(...kgs);
  const max = Math.max(...kgs);
  const span = Math.max(max - min, 0.5);
  const x = (i: number) => padL + (i / (history.length - 1)) * (W - padL - padR);
  const y = (kg: number) => padY + (1 - (kg - min) / span) * (H - 2 * padY);
  const pts = history.map((h, i) => ({ x: x(i), y: y(h.kg) }));
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${path} L ${pts.at(-1)!.x.toFixed(1)} ${H} L ${pts[0].x.toFixed(1)} ${H} Z`;
  const last = pts.at(-1)!;
  const mid = history[Math.floor((history.length - 1) / 2)];

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <defs>
          <linearGradient id="wtFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-apricot)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--color-apricot)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* min/max guide lines */}
        {[max, min].map((v) => (
          <g key={v}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--color-line)"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <text x={W - padR + 4} y={y(v) + 3} fontSize="8.5" fill="var(--color-ink-faint)" className="tnum">
              {Math.round(v * 10) / 10}
            </text>
          </g>
        ))}
        <path d={area} fill="url(#wtFill)" />
        <path d={path} fill="none" stroke="var(--color-apricot)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={i === pts.length - 1 ? 3.5 : 2}
            fill={i === pts.length - 1 ? "var(--color-apricot)" : "var(--color-surface)"}
            stroke="var(--color-apricot)"
            strokeWidth="1.5"
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[9px] text-ink-faint">
        <span>{history[0].date.slice(5).replace("-", "/")}</span>
        {history.length > 2 && <span>{mid.date.slice(5).replace("-", "/")}</span>}
        <span>{history.at(-1)!.date.slice(5).replace("-", "/")}</span>
      </div>
    </div>
  );
}
