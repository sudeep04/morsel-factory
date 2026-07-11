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

export function CalorieRing({ consumed, target }: { consumed: number; target: number }) {
  const size = 264;
  const r = 112;
  const c = 2 * Math.PI * r;
  const over = consumed > target;
  const pct = target > 0 ? Math.min(consumed / target, 1) : 0;
  const remaining = Math.round(Math.abs(target - consumed));
  const shown = useCountUp(remaining);

  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={over ? "#ff6b5e" : "#ffb27d"} />
            <stop offset="100%" stopColor={over ? "#ff8e7a" : "#f4ecdd"} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-raised)"
          strokeWidth="14"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={drawn ? c * (1 - pct) : c}
          style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={`font-display tnum text-[64px] leading-none font-medium tracking-tight ${
            over ? "text-danger" : "text-cream"
          }`}
        >
          {shown.toLocaleString()}
        </span>
        <span className="mt-1.5 text-sm text-ink-dim">
          {over ? "kcal over" : "kcal left"}
        </span>
        <span className="tnum mt-3 rounded-full bg-raised px-3 py-1 text-xs text-ink-dim">
          {Math.round(consumed).toLocaleString()} of {target.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
