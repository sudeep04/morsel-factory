"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, dayLabel, mondayOf, shortDate, weeksBetween } from "@/lib/dates";

export type ChartDayType = "rest" | "training" | "heavy";

export interface ChartDay {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  entryCount: number;
  dayType: ChartDayType;
  /** THIS day's goal set — varies by day type when training mode is on */
  targets: Targets;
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
  fiberG: number;
}

interface Fuel {
  p: number;
  c: number;
  f: number;
}

interface Props {
  days: ChartDay[];
  entriesByDate: Record<string, DayEntry[]>;
  /** training mode on -> targets differ per day */
  variable: boolean;
  today: string;
  offset: number;
  currentMonday: string;
  initialSelected: string | null;
  trend: { label: string; avg: number; avgTarget: number; current: boolean }[];
  fuel: Fuel | null;
  fuelTargets: Fuel;
}

const dayTypeDot: Record<ChartDayType, string | null> = {
  rest: null,
  training: "var(--color-apricot)",
  heavy: "var(--color-protein)",
};

const MACROS = [
  { key: "p", label: "Protein", color: "var(--color-protein)", kcalPerG: 4 },
  { key: "c", label: "Carbs", color: "var(--color-carbs)", kcalPerG: 4 },
  { key: "f", label: "Fat", color: "var(--color-fat)", kcalPerG: 9 },
] as const;

/** Soft pastel tint of a chart color that stays clean in both themes. */
const soft = (color: string, pct = 42) =>
  `color-mix(in srgb, ${color} ${pct}%, var(--color-surface))`;

function CardHeader({
  icon,
  title,
  right,
}: {
  icon: React.ReactNode;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-apricot">
          {icon}
        </span>
        <p className="text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          {title}
        </p>
      </div>
      {right}
    </div>
  );
}

const icons = {
  flame: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3c1 3-1.8 4.6-1.8 7A4.6 4.6 0 0 0 12 13.6c3.4-1.8 1.4-5 1.4-5 2.6 1.5 4.6 4.3 4.6 7.2A6 6 0 0 1 6 15.8C6 10 10.8 8.4 12 3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  ),
  bars: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 19v-5M12 19V6M19 19v-9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  ),
  pie: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3a9 9 0 1 0 9 9h-9V3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  ),
  trend: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m4 15 5-5 4 3.5L20 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15 7h5v5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
} as const;

export function AnalyticsClient({
  days,
  entriesByDate,
  variable,
  today,
  offset,
  currentMonday,
  initialSelected,
  trend,
  fuel,
  fuelTargets,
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
      <CalorieBars days={days} variable={variable} today={today} selected={selected} onSelect={goTo} />
      {sel && (
        <DayDetail
          day={sel}
          entries={entriesByDate[sel.date] ?? []}
          variable={variable}
          today={today}
          onStep={goTo}
        />
      )}
      <MacroRhythm days={days} today={today} selected={selected} onSelect={goTo} />
      <NutritionBalance actual={fuel} goal={fuelTargets} />
      <TrendChart trend={trend} variable={variable} />
    </div>
  );
}

/* ---------- calorie bars (kcal per day vs goal) ---------- */

function CalorieBars({
  days,
  variable,
  today,
  selected,
  onSelect,
}: {
  days: ChartDay[];
  variable: boolean;
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const W = 336;
  const H = 190;
  const padTop = 26;
  const padBottom = 34;
  const chartH = H - padTop - padBottom;
  const maxVal =
    Math.max(...days.map((d) => d.targets.calories), ...days.map((d) => d.calories)) * 1.12 || 1;
  const barW = 26;
  const gap = (W - 7 * barW) / 8;
  const yFor = (v: number) => padTop + chartH * (1 - v / maxVal);
  const uniformTarget = days[0].targets.calories;

  return (
    <div className="card p-4">
      <CardHeader
        icon={icons.flame}
        title="Calories"
        right={
          variable ? (
            <div className="flex items-center gap-2.5">
              {(
                [
                  ["training", "var(--color-apricot)"],
                  ["heavy", "var(--color-protein)"],
                ] as const
              ).map(([label, color]) => (
                <span key={label} className="flex items-center gap-1 text-[9px] text-ink-faint">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                  {label}
                </span>
              ))}
            </div>
          ) : undefined
        }
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {/* single goal line when targets don't vary; per-day goal ticks when they do */}
        {!variable && (
          <>
            <line
              x1={4}
              x2={W - 4}
              y1={yFor(uniformTarget)}
              y2={yFor(uniformTarget)}
              stroke="var(--color-ink-faint)"
              strokeWidth="1"
              strokeDasharray="4 5"
            />
            <text
              x={W - 4}
              y={yFor(uniformTarget) - 6}
              textAnchor="end"
              fontSize="9"
              fill="var(--color-ink-faint)"
            >
              goal {uniformTarget.toLocaleString()}
            </text>
          </>
        )}

        {days.map((d, i) => {
          const x = gap + i * (barW + gap);
          const h = d.calories > 0 ? Math.max((d.calories / maxVal) * chartH, 3) : 0;
          const y = padTop + chartH - h;
          const isSel = selected === d.date;
          const isToday = d.date === today;
          const future = d.date > today;
          const over = d.calories > d.targets.calories;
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
                        ? soft("var(--color-danger)", 45)
                        : soft("var(--color-cream)", 22)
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
              {/* this day's own goal tick */}
              {variable && !future && (
                <line
                  x1={x - 2.5}
                  x2={x + barW + 2.5}
                  y1={yFor(d.targets.calories)}
                  y2={yFor(d.targets.calories)}
                  stroke={isSel ? "var(--color-ink-dim)" : "var(--color-ink-faint)"}
                  strokeWidth="1.4"
                  strokeDasharray="3 2.5"
                />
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
              {/* day-type dot (training/heavy) */}
              {variable && dayTypeDot[d.dayType] && !future && (
                <circle cx={x + barW / 2} cy={H - 28.5} r="2" fill={dayTypeDot[d.dayType]!} />
              )}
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
  variable,
  today,
  onStep,
}: {
  day: ChartDay;
  entries: DayEntry[];
  variable: boolean;
  today: string;
  onStep: (date: string) => void;
}) {
  const isToday = day.date === today;
  const nextDisabled = addDays(day.date, 1) > today;
  const targets = day.targets;
  const delta = Math.round(day.calories - targets.calories);
  const typeLabel = { rest: "Rest day", training: "Training day", heavy: "Heavy day" }[day.dayType];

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
        <span className="flex items-center gap-2">
          {variable && (
            <span
              className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
              style={{
                background: `color-mix(in srgb, ${dayTypeDot[day.dayType] ?? "var(--color-ink-faint)"} 15%, transparent)`,
                color: dayTypeDot[day.dayType] ?? "var(--color-ink-dim)",
              }}
            >
              {typeLabel}
            </span>
          )}
          {day.entryCount > 0 && (
            <span
              className={`tnum rounded-full px-3 py-1 text-xs font-semibold ${
                delta > 0 ? "bg-danger/15 text-danger" : "bg-fat/15 text-fat"
              }`}
            >
              {delta > 0 ? "+" : ""}
              {delta.toLocaleString()} vs {variable ? `${targets.calories.toLocaleString()} goal` : "goal"}
            </span>
          )}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2.5">
        {(
          [
            ["Protein", day.proteinG, targets.proteinG, "var(--color-protein)"],
            ["Carbs", day.carbsG, targets.carbsG, "var(--color-carbs)"],
            ["Fat", day.fatG, targets.fatG, "var(--color-fat)"],
            ["Fiber", day.fiberG, targets.fiberG, "var(--color-fiber)"],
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
      <CardHeader
        icon={icons.bars}
        title="Macro rhythm"
        right={
          <div className="flex items-center gap-2.5">
            {MACROS.map((m) => (
              <span key={m.key} className="flex items-center gap-1 text-[9px] text-ink-faint">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
                {m.label}
              </span>
            ))}
          </div>
        }
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {days.map((d, i) => {
          const x = gap + i * (barW + gap);
          const f = fuelOf(d);
          const total = f.p + f.c + f.f;
          const isSel = selected === d.date;
          const future = d.date > today;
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
                      fill={isSel ? s.color : soft(s.color, 48)}
                      style={{ transition: "fill .2s ease" }}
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

/* ---------- nutrition balance: goal vs actual calorie-share pies ---------- */

function fuelFractions(fuel: Fuel): [number, number, number] {
  const kcal = { p: fuel.p * 4, c: fuel.c * 4, f: fuel.f * 9 };
  const total = kcal.p + kcal.c + kcal.f || 1;
  return [kcal.p / total, kcal.c / total, kcal.f / total];
}

function Pie({
  fracs,
  size = 96,
  vivid = true,
}: {
  fracs: [number, number, number];
  size?: number;
  vivid?: boolean;
}) {
  const r = size * 0.36;
  const C = 2 * Math.PI * r;
  const biggest = fracs.indexOf(Math.max(...fracs));
  let cum = 0;
  return (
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
              stroke={vivid ? m.color : soft(m.color, 52)}
              strokeWidth={size * 0.11}
              strokeDasharray={`${Math.max(C * fracs[i] - 2.5, 0)} ${C}`}
              strokeDashoffset={-C * start}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="tnum font-display text-lg leading-none font-medium"
          style={{ color: MACROS[biggest].color }}
        >
          {Math.round(fracs[biggest] * 100)}%
        </span>
        <span className="mt-0.5 text-[8px] text-ink-faint">
          {MACROS[biggest].label.toLowerCase()}
        </span>
      </div>
    </div>
  );
}

function NutritionBalance({ actual, goal }: { actual: Fuel | null; goal: Fuel }) {
  const goalFracs = fuelFractions(goal);
  const actualFracs = actual ? fuelFractions(actual) : null;
  const maxDrift = actualFracs
    ? Math.max(...goalFracs.map((g, i) => Math.abs(g - actualFracs[i]))) * 100
    : 0;
  const onPlan = maxDrift <= 8;

  return (
    <div className="card p-5">
      <CardHeader
        icon={icons.pie}
        title="Nutrition balance"
        right={
          actualFracs && (
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                onPlan ? "bg-fat/15 text-fat" : "bg-carbs/15 text-carbs"
              }`}
            >
              {onPlan ? "on plan" : "drifting off plan"}
            </span>
          )
        }
      />

      {!actualFracs ? (
        <p className="py-6 text-center text-xs text-ink-faint">No data yet this week</p>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col items-center gap-1.5">
            <Pie fracs={goalFracs} vivid={false} />
            <span className="text-[10px] text-ink-faint">Goal</span>
          </div>
          <div className="h-24 w-px bg-line" />
          <div className="flex flex-col items-center gap-1.5">
            <Pie fracs={actualFracs} />
            <span className="text-[10px] text-ink-faint">Actual</span>
          </div>
          <div className="flex flex-1 flex-col gap-2 pl-1">
            {MACROS.map((m, i) => (
              <div key={m.key} className="text-[10px]">
                <span className="flex items-center gap-1.5 text-ink-dim">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
                  {m.label}
                </span>
                <span className="tnum block pl-3 text-ink-faint">
                  {Math.round(goalFracs[i] * 100)}% →{" "}
                  <span style={{ color: m.color }}>{Math.round(actualFracs[i] * 100)}%</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 4-week trend ---------- */

function TrendChart({
  trend,
  variable,
}: {
  trend: { label: string; avg: number; avgTarget: number; current: boolean }[];
  variable: boolean;
}) {
  const W = 336;
  const H = 130;
  const padTop = 18;
  const padBottom = 22;
  const chartH = H - padTop - padBottom;
  const maxVal =
    Math.max(...trend.map((t) => t.avgTarget), ...trend.map((t) => t.avg)) * 1.15 || 1;
  const barW = 44;
  const gap = (W - trend.length * barW) / (trend.length + 1);
  const yFor = (v: number) => padTop + chartH * (1 - v / maxVal);
  const uniform = trend[0].avgTarget;

  return (
    <div className="card flex flex-col p-4">
      <CardHeader icon={icons.trend} title="4-week avg" />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full flex-1">
        {!variable && (
          <>
            <line
              x1={2}
              x2={W - 2}
              y1={yFor(uniform)}
              y2={yFor(uniform)}
              stroke="var(--color-ink-faint)"
              strokeWidth="1"
              strokeOpacity="0.55"
              strokeDasharray="3 4"
            />
            <text x={W - 4} y={yFor(uniform) - 5} textAnchor="end" fontSize="8.5" fill="var(--color-ink-faint)">
              goal {uniform.toLocaleString()}
            </text>
          </>
        )}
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
                  fill={t.current ? "var(--color-apricot)" : soft("var(--color-apricot)", 30)}
                />
              )}
              {variable && t.avg > 0 && (
                <line
                  x1={x - 3}
                  x2={x + barW + 3}
                  y1={yFor(t.avgTarget)}
                  y2={yFor(t.avgTarget)}
                  stroke="var(--color-ink-faint)"
                  strokeWidth="1.4"
                  strokeDasharray="3 2.5"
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
