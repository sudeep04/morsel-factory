"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, dayLabel, mondayOf, shortDate, weeksBetween } from "@/lib/dates";

export interface ChartDay {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  entryCount: number;
}

export interface DayEntry {
  id: string;
  name: string;
  quantity: string;
  calories: number;
  time: string;
}

interface Targets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface Props {
  days: ChartDay[];
  entriesByDate: Record<string, DayEntry[]>;
  targets: Targets;
  today: string;
  offset: number;
  currentMonday: string;
  initialSelected: string | null;
  trend: { label: string; avg: number; current: boolean }[];
  fuel: { p: number; c: number; f: number } | null;
}

const MACROS = [
  { key: "p", label: "Protein", color: "var(--color-protein)", kcalPerG: 4 },
  { key: "c", label: "Carbs", color: "var(--color-carbs)", kcalPerG: 4 },
  { key: "f", label: "Fat", color: "var(--color-fat)", kcalPerG: 9 },
] as const;

export function AnalyticsClient({
  days,
  entriesByDate,
  targets,
  today,
  offset,
  currentMonday,
  initialSelected,
  trend,
  fuel,
}: Props) {
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const router = useRouter();

  const weekStart = days[0].date;
  const weekEnd = days[6].date;

  const goTo = (date: string) => {
    if (date > today) return;
    if (date >= weekStart && date <= weekEnd) {
      setSelected(date);
      return;
    }
    const w = weeksBetween(mondayOf(date), currentMonday);
    router.push(`/analytics?w=${w}&d=${date}`, { scroll: false });
  };

  const sel = selected ? days.find((d) => d.date === selected) ?? null : null;

  return (
    <div className="flex flex-col gap-4">
      <CalorieBars days={days} targets={targets} today={today} selected={selected} onSelect={goTo} />
      {sel && (
        <DayDetail
          day={sel}
          entries={entriesByDate[sel.date] ?? []}
          targets={targets}
          today={today}
          onStep={goTo}
        />
      )}
      <MacroRhythm days={days} today={today} selected={selected} onSelect={goTo} />
      <div className="grid grid-cols-2 gap-4">
        <FuelDonut fuel={fuel} />
        <TrendChart trend={trend} target={targets.calories} />
      </div>
    </div>
  );
}

/* ---------- calorie bars (kcal per day vs goal) ---------- */

function CalorieBars({
  days,
  targets,
  today,
  selected,
  onSelect,
}: {
  days: ChartDay[];
  targets: Targets;
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const W = 336;
  const H = 190;
  const padTop = 26;
  const padBottom = 34;
  const chartH = H - padTop - padBottom;
  const target = targets.calories;
  const maxVal = Math.max(target, ...days.map((d) => d.calories)) * 1.12 || 1;
  const barW = 26;
  const gap = (W - 7 * barW) / 8;
  const targetY = padTop + chartH * (1 - target / maxVal);

  return (
    <div className="card p-4">
      <p className="mb-1 px-1 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
        Calories
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <line
          x1={4}
          x2={W - 4}
          y1={targetY}
          y2={targetY}
          stroke="var(--color-ink-faint)"
          strokeWidth="1"
          strokeDasharray="4 5"
        />
        <text x={W - 4} y={targetY - 6} textAnchor="end" fontSize="9" fill="var(--color-ink-faint)">
          goal {target.toLocaleString()}
        </text>

        {days.map((d, i) => {
          const x = gap + i * (barW + gap);
          const h = d.calories > 0 ? Math.max((d.calories / maxVal) * chartH, 3) : 0;
          const y = padTop + chartH - h;
          const isSel = selected === d.date;
          const isToday = d.date === today;
          const future = d.date > today;
          const over = d.calories > target;
          return (
            <g key={d.date} onClick={() => !future && onSelect(d.date)}>
              <rect
                x={x - gap / 2}
                y={0}
                width={barW + gap}
                height={H}
                fill="transparent"
                style={{ cursor: future ? "default" : "pointer" }}
              />
              {d.calories === 0 && !future && (
                <rect
                  x={x}
                  y={padTop + chartH - 3}
                  width={barW}
                  height={3}
                  rx={1.5}
                  fill={isSel ? "var(--color-ink-faint)" : "var(--color-raised)"}
                />
              )}
              {d.calories > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={7}
                  fill={
                    isSel
                      ? over
                        ? "var(--color-danger)"
                        : "var(--color-apricot)"
                      : over
                        ? "color-mix(in srgb, var(--color-danger) 45%, transparent)"
                        : "color-mix(in srgb, var(--color-cream) 30%, transparent)"
                  }
                  style={{ transition: "fill .2s ease" }}
                />
              )}
              {isSel && d.calories > 0 && (
                <text
                  x={x + barW / 2}
                  y={y - 7}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="var(--color-ink)"
                >
                  {Math.round(d.calories).toLocaleString()}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={H - 18}
                textAnchor="middle"
                fontSize="10"
                fill={isToday ? "var(--color-apricot)" : "var(--color-ink-faint)"}
                fontWeight={isToday ? 700 : 400}
              >
                {dayLabel(i)}
              </text>
              <text
                x={x + barW / 2}
                y={H - 5}
                textAnchor="middle"
                fontSize="9"
                fill="var(--color-ink-faint)"
              >
                {d.date.slice(8)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------- selected day: steppers, date jump, macros, entries ---------- */

function DayDetail({
  day,
  entries,
  targets,
  today,
  onStep,
}: {
  day: ChartDay;
  entries: DayEntry[];
  targets: Targets;
  today: string;
  onStep: (date: string) => void;
}) {
  const isToday = day.date === today;
  const nextDisabled = addDays(day.date, 1) > today;
  const delta = Math.round(day.calories - targets.calories);

  const friendly = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day.date}T00:00:00Z`));

  return (
    <div className="card p-5" key={day.date}>
      <div className="flex items-center justify-between">
        <button
          onClick={() => onStep(addDays(day.date, -1))}
          aria-label="Previous day"
          className="press flex h-9 w-9 items-center justify-center rounded-full border border-line bg-raised text-ink-dim"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="M14.5 6 9 12l5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <label className="press relative flex cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-4 py-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-apricot">
            <rect x="4" y="6" width="16" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
            <path d="M4 10h16M8.5 4v3.5M15.5 4v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className="text-sm font-medium">
            {friendly}
            {isToday && <span className="ml-1.5 text-xs text-apricot">· Today</span>}
          </span>
          <input
            type="date"
            value={day.date}
            max={today}
            onChange={(e) => e.target.value && onStep(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="Jump to date"
          />
        </label>

        <button
          onClick={() => !nextDisabled && onStep(addDays(day.date, 1))}
          aria-label="Next day"
          disabled={nextDisabled}
          className="press flex h-9 w-9 items-center justify-center rounded-full border border-line bg-raised text-ink-dim disabled:opacity-30"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="mt-5 flex items-baseline justify-between">
        <p className="tnum font-display text-3xl font-medium text-cream">
          {Math.round(day.calories).toLocaleString()}
          <span className="ml-1 text-sm font-normal text-ink-faint">kcal</span>
        </p>
        {day.entryCount > 0 && (
          <span
            className={`tnum rounded-full px-3 py-1 text-xs font-semibold ${
              delta > 0 ? "bg-danger/15 text-danger" : "bg-fat/15 text-fat"
            }`}
          >
            {delta > 0 ? "+" : ""}
            {delta.toLocaleString()} vs goal
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {(
          [
            ["Protein", day.proteinG, targets.proteinG, "var(--color-protein)"],
            ["Carbs", day.carbsG, targets.carbsG, "var(--color-carbs)"],
            ["Fat", day.fatG, targets.fatG, "var(--color-fat)"],
          ] as const
        ).map(([label, val, tgt, color]) => (
          <div key={label}>
            <p className="text-[10px] tracking-wide text-ink-faint">{label}</p>
            <p className="tnum mt-0.5 text-lg font-medium" style={{ color }}>
              {Math.round(val)}
              <span className="text-xs text-ink-faint">/{tgt}g</span>
            </p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min((val / tgt) * 100, 100)}%`, background: color }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        {entries.length === 0 ? (
          <p className="py-2 text-center text-sm text-ink-faint">Nothing logged this day.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{e.name}</p>
                  <p className="text-xs text-ink-faint">
                    {e.quantity} · {e.time}
                  </p>
                </div>
                <span className="tnum shrink-0 text-sm font-medium text-cream">
                  {Math.round(e.calories)}
                  <span className="ml-0.5 text-xs font-normal text-ink-faint">kcal</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- macro rhythm: stacked fuel bars per day ---------- */

function MacroRhythm({
  days,
  today,
  selected,
  onSelect,
}: {
  days: ChartDay[];
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const W = 336;
  const H = 130;
  const padTop = 10;
  const padBottom = 20;
  const chartH = H - padTop - padBottom;
  const barW = 26;
  const gap = (W - 7 * barW) / 8;

  const fuelOf = (d: ChartDay) => ({
    p: d.proteinG * 4,
    c: d.carbsG * 4,
    f: d.fatG * 9,
  });
  const maxTotal = Math.max(...days.map((d) => { const f = fuelOf(d); return f.p + f.c + f.f; }), 1);

  return (
    <div className="card p-4">
      <div className="mb-1 flex items-center justify-between px-1">
        <p className="text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Macro rhythm
        </p>
        <div className="flex items-center gap-2.5">
          {MACROS.map((m) => (
            <span key={m.key} className="flex items-center gap-1 text-[9px] text-ink-faint">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
              {m.label}
            </span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {days.map((d, i) => {
          const x = gap + i * (barW + gap);
          const f = fuelOf(d);
          const total = f.p + f.c + f.f;
          const isSel = selected === d.date;
          const future = d.date > today;
          const opacity = isSel ? 1 : 0.55;
          let yCursor = padTop + chartH;
          const segs = (
            [
              ["p", "var(--color-protein)"],
              ["c", "var(--color-carbs)"],
              ["f", "var(--color-fat)"],
            ] as const
          ).map(([key, color]) => {
            const h = total > 0 ? (f[key] / maxTotal) * chartH : 0;
            yCursor -= h;
            return { color, h, y: yCursor };
          });
          return (
            <g key={d.date} onClick={() => !future && onSelect(d.date)} opacity={future ? 0.3 : 1}>
              <rect
                x={x - gap / 2}
                y={0}
                width={barW + gap}
                height={H}
                fill="transparent"
                style={{ cursor: future ? "default" : "pointer" }}
              />
              {total === 0 && !future && (
                <rect x={x} y={padTop + chartH - 3} width={barW} height={3} rx={1.5} fill="var(--color-raised)" />
              )}
              {segs.map(
                (s, j) =>
                  s.h > 0 && (
                    <rect
                      key={j}
                      x={x}
                      y={s.y}
                      width={barW}
                      height={Math.max(s.h - 1.5, 1)}
                      rx={3}
                      fill={s.color}
                      opacity={opacity}
                      style={{ transition: "opacity .2s ease" }}
                    />
                  ),
              )}
              <text
                x={x + barW / 2}
                y={H - 5}
                textAnchor="middle"
                fontSize="9"
                fill={d.date === today ? "var(--color-apricot)" : "var(--color-ink-faint)"}
                fontWeight={d.date === today ? 700 : 400}
              >
                {dayLabel(i)[0]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------- fuel mix donut (avg calorie share per macro) ---------- */

function FuelDonut({ fuel }: { fuel: { p: number; c: number; f: number } | null }) {
  const size = 128;
  const r = 46;
  const C = 2 * Math.PI * r;

  let content;
  if (!fuel) {
    content = <p className="py-8 text-center text-xs text-ink-faint">No data yet</p>;
  } else {
    const kcal = { p: fuel.p * 4, c: fuel.c * 4, f: fuel.f * 9 };
    const total = kcal.p + kcal.c + kcal.f || 1;
    const fracs = [kcal.p / total, kcal.c / total, kcal.f / total];
    const biggest = fracs.indexOf(Math.max(...fracs));
    let cum = 0;
    content = (
      <div className="flex flex-col items-center">
        <div className="relative" style={{ width: size, height: size }}>
          <svg width={size} height={size} className="-rotate-90">
            {MACROS.map((m, i) => {
              const start = cum;
              cum += fracs[i];
              return (
                <circle
                  key={m.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={m.color}
                  strokeWidth="13"
                  strokeDasharray={`${Math.max(C * fracs[i] - 3, 0)} ${C}`}
                  strokeDashoffset={-C * start}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="tnum font-display text-xl font-medium" style={{ color: MACROS[biggest].color }}>
              {Math.round(fracs[biggest] * 100)}%
            </span>
            <span className="text-[9px] text-ink-faint">{MACROS[biggest].label.toLowerCase()}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-1 self-stretch">
          {MACROS.map((m, i) => (
            <div key={m.key} className="flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1.5 text-ink-dim">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
                {m.label}
              </span>
              <span className="tnum text-ink-faint">
                {Math.round(fracs[i] * 100)}% · {Math.round(fuel[m.key])}g
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="card p-4">
      <p className="mb-3 px-1 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
        Fuel mix
      </p>
      {content}
    </div>
  );
}

/* ---------- 4-week trend ---------- */

function TrendChart({
  trend,
  target,
}: {
  trend: { label: string; avg: number; current: boolean }[];
  target: number;
}) {
  const W = 150;
  const H = 150;
  const padTop = 18;
  const padBottom = 22;
  const chartH = H - padTop - padBottom;
  const maxVal = Math.max(target, ...trend.map((t) => t.avg)) * 1.15 || 1;
  const barW = 22;
  const gap = (W - trend.length * barW) / (trend.length + 1);
  const targetY = padTop + chartH * (1 - target / maxVal);

  return (
    <div className="card flex flex-col p-4">
      <p className="mb-3 px-1 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
        4-week avg
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full flex-1">
        <line
          x1={2}
          x2={W - 2}
          y1={targetY}
          y2={targetY}
          stroke="var(--color-ink-faint)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        {trend.map((t, i) => {
          const x = gap + i * (barW + gap);
          const h = t.avg > 0 ? Math.max((t.avg / maxVal) * chartH, 3) : 0;
          const y = padTop + chartH - h;
          return (
            <g key={t.label}>
              {t.avg === 0 && (
                <rect x={x} y={padTop + chartH - 3} width={barW} height={3} rx={1.5} fill="var(--color-raised)" />
              )}
              {t.avg > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={6}
                  fill={
                    t.current
                      ? "var(--color-apricot)"
                      : "color-mix(in srgb, var(--color-cream) 30%, transparent)"
                  }
                />
              )}
              {t.avg > 0 && (
                <text
                  x={x + barW / 2}
                  y={y - 5}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill={t.current ? "var(--color-ink)" : "var(--color-ink-faint)"}
                  fontWeight={t.current ? 600 : 400}
                >
                  {(Math.round(t.avg / 10) * 10).toLocaleString()}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={H - 6}
                textAnchor="middle"
                fontSize="8"
                fill="var(--color-ink-faint)"
              >
                {t.label}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-center text-[9px] text-ink-faint">avg kcal · logged days</p>
    </div>
  );
}
