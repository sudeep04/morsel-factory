"use client";

import { useState } from "react";
import { WeightLogSheet } from "@/components/analytics/WeightLogSheet";

export interface WeightPoint {
  date: string; // yyyy-mm-dd
  kg: number;
}

const RANGES = [
  { key: "1w", label: "1W", days: 7 },
  { key: "1m", label: "1M", days: 30 },
  { key: "3m", label: "3M", days: 91 },
  { key: "all", label: "All", days: Infinity },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

export function WeightCard({ history, currentKg }: { history: WeightPoint[]; currentKg: number | null }) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<RangeKey>("1m");

  const today = new Date().toLocaleDateString("en-CA");
  const rangeDef = RANGES.find((r) => r.key === range)!;
  const cutoff =
    rangeDef.days === Infinity
      ? ""
      : new Date(Date.now() - rangeDef.days * 86400000).toLocaleDateString("en-CA");
  const visible = history.filter((h) => h.date >= cutoff && h.date <= today);

  const latest = history.at(-1)?.kg ?? currentKg;
  const first = visible[0]?.kg;
  const last = visible.at(-1)?.kg;
  const delta = last != null && first != null ? Math.round((last - first) * 10) / 10 : null;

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
          {delta != null && visible.length >= 2 && (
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

      <div className="mt-4 flex rounded-full border border-line bg-raised p-0.5">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            aria-pressed={range === r.key}
            className={`press flex-1 rounded-full py-1.5 text-xs font-medium transition-colors ${
              range === r.key ? "bg-surface text-ink shadow-sm" : "text-ink-faint"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {visible.length >= 2 ? (
        <TrendGraph history={visible} />
      ) : (
        <p className="mt-5 pb-1 text-center text-xs text-ink-faint">
          {history.length < 2
            ? "Log a couple of weigh-ins to see the trend."
            : "No entries in this range yet."}
        </p>
      )}

      {open && <WeightLogSheet initialKg={latest ?? null} onClose={() => setOpen(false)} />}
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
  const x = (i: number) =>
    history.length === 1 ? W / 2 : padL + (i / (history.length - 1)) * (W - padL - padR);
  const y = (kg: number) => padY + (1 - (kg - min) / span) * (H - 2 * padY);
  const pts = history.map((h, i) => ({ x: x(i), y: y(h.kg) }));
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${path} L ${pts.at(-1)!.x.toFixed(1)} ${H} L ${pts[0].x.toFixed(1)} ${H} Z`;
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
