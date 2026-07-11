"use client";

import { useEffect, useRef, useState } from "react";

function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      setValue(target);
      return;
    }
    started.current = true;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / durationMs, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return value;
}

/** CaloriCam-style hero: percentage-first intake card with a compact ring. */
export function IntakeHero({ consumed, target }: { consumed: number; target: number }) {
  const over = consumed > target;
  const pct = target > 0 ? Math.round((consumed / target) * 100) : 0;
  const remaining = Math.round(Math.abs(target - consumed));
  const shownPct = useCountUp(pct);

  const size = 128;
  const r = 52;
  const c = 2 * Math.PI * r;
  const ringPct = target > 0 ? Math.min(consumed / target, 1) : 0;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const accent = over ? "var(--color-danger)" : "var(--color-apricot)";

  return (
    <div
      className={`flex items-center justify-between rounded-3xl border p-5 ${
        over ? "border-danger/25 bg-danger/10" : "border-apricot/25 bg-apricot/12"
      }`}
    >
      <div className="min-w-0">
        <span className="flex w-fit items-center gap-1.5 rounded-full bg-surface/70 px-3 py-1.5">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M13 2 5 13.5h5.5L10 22l8-11.5h-5.5L13 2Z"
              fill={accent}
              stroke={accent}
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-[11px] font-semibold tracking-wide text-ink-dim">
            Daily intake
          </span>
        </span>
        <p
          className="tnum font-display mt-2.5 text-6xl leading-none font-medium tracking-tight"
          style={{ color: over ? "var(--color-danger)" : "var(--color-ink)" }}
        >
          {shownPct}%
        </p>
        <p className="tnum mt-2 text-sm text-ink-dim">
          {Math.round(consumed).toLocaleString()} of {target.toLocaleString()} kcal
        </p>
      </div>

      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="color-mix(in srgb, var(--color-cream) 12%, transparent)"
            strokeWidth="11"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={accent}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={drawn ? c * (1 - ringPct) : c}
            style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tnum font-display text-2xl leading-none font-medium">
            {remaining.toLocaleString()}
          </span>
          <span className="mt-1 text-[10px] text-ink-dim">
            {over ? "kcal over" : "kcal left"}
          </span>
        </div>
      </div>
    </div>
  );
}
