"use client";

import { useState } from "react";
import { dayLabel, shortDate } from "@/lib/dates";

export interface ChartDay {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  entryCount: number;
}

export function WeekChart({
  days,
  target,
  today,
  targets,
}: {
  days: ChartDay[];
  target: number;
  today: string;
  targets: { proteinG: number; carbsG: number; fatG: number };
}) {
  const defaultSelected = days.findLastIndex((d) => d.entryCount > 0);
  const [selected, setSelected] = useState<number | null>(
    defaultSelected >= 0 ? defaultSelected : null,
  );

  const W = 336;
  const H = 190;
  const padTop = 26;
  const padBottom = 34;
  const chartH = H - padTop - padBottom;
  const maxVal = Math.max(target, ...days.map((d) => d.calories)) * 1.12 || 1;
  const barW = 26;
  const gap = (W - 7 * barW) / 8;
  const targetY = padTop + chartH * (1 - target / maxVal);

  const sel = selected !== null ? days[selected] : null;

  return (
    <div>
      <div className="card p-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          {/* target line */}
          <line
            x1={4}
            x2={W - 4}
            y1={targetY}
            y2={targetY}
            stroke="var(--color-ink-faint)"
            strokeWidth="1"
            strokeDasharray="4 5"
          />
          <text
            x={W - 4}
            y={targetY - 6}
            textAnchor="end"
            fontSize="9"
            fill="var(--color-ink-faint)"
          >
            goal {target.toLocaleString()}
          </text>

          {days.map((d, i) => {
            const x = gap + i * (barW + gap);
            const h = d.calories > 0 ? Math.max((d.calories / maxVal) * chartH, 3) : 0;
            const y = padTop + chartH - h;
            const isSel = selected === i;
            const isToday = d.date === today;
            const over = d.calories > target;
            return (
              <g key={d.date} onClick={() => setSelected(d.entryCount > 0 ? i : null)}>
                {/* hit area */}
                <rect
                  x={x - gap / 2}
                  y={0}
                  width={barW + gap}
                  height={H}
                  fill="transparent"
                  style={{ cursor: "pointer" }}
                />
                {/* empty-day tick */}
                {d.calories === 0 && (
                  <rect
                    x={x}
                    y={padTop + chartH - 3}
                    width={barW}
                    height={3}
                    rx={1.5}
                    fill="var(--color-raised)"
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

      {sel && (
        <div className="card mt-3 p-5" key={sel.date}>
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-medium text-ink-dim">{shortDate(sel.date)}</p>
            <p className="tnum font-display text-2xl font-medium text-cream">
              {Math.round(sel.calories).toLocaleString()}
              <span className="ml-1 text-xs font-normal text-ink-faint">kcal</span>
            </p>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {(
              [
                ["Protein", sel.proteinG, targets.proteinG, "var(--color-protein)"],
                ["Carbs", sel.carbsG, targets.carbsG, "var(--color-carbs)"],
                ["Fat", sel.fatG, targets.fatG, "var(--color-fat)"],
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
                    style={{
                      width: `${Math.min((val / tgt) * 100, 100)}%`,
                      background: color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
