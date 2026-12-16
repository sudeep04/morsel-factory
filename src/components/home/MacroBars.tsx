import Link from "next/link";

const macros = [
  { key: "protein", label: "Protein", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", color: "var(--color-fat)" },
  { key: "fiber", label: "Fiber", color: "var(--color-fiber)" },
] as const;

export interface MacroValues {
  protein: { consumed: number; target: number };
  carbs: { consumed: number; target: number };
  fat: { consumed: number; target: number };
  fiber: { consumed: number; target: number };
}

export function MacroBars({
  values,
  date,
}: {
  values: MacroValues;
  /** The past day being viewed; omitted on today. */
  date?: string;
}) {
  return (
    <div className="card">
      <Link
        href="/analytics"
        className="press flex items-center justify-between border-b border-line px-5 py-3.5"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="text-apricot" aria-hidden>
              <path d="M12 3a9 9 0 1 0 9 9h-9V3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              <path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </span>
          <h3 className="text-sm font-semibold">Nutrition</h3>
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-ink-faint" aria-hidden>
          <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>

      <div className="flex flex-col gap-4 px-5 py-4">
        {macros.map(({ key, label, color }) => {
          const { consumed, target } = values[key];
          const pct = target > 0 ? Math.round((consumed / target) * 100) : 0;
          // exceeding the fiber guideline is a win, not a warning
          const over = consumed > target && key !== "fiber";
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between">
                <p className="text-xs text-ink-dim">{label}</p>
                <p className="tnum text-sm font-medium">
                  {Math.round(consumed * 10) / 10}
                  <span className="text-ink-faint"> / {target} g</span>
                </p>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <span
                  className="tnum w-10 shrink-0 text-sm font-semibold"
                  style={{ color: over ? "var(--color-danger)" : color }}
                >
                  {pct}%
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(pct, 100)}%`,
                      background: over ? "var(--color-danger)" : color,
                      transition: "width .6s cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Link
        // Carry the viewed day so contributors match the totals above
        href={date ? `/contributors?d=${date}` : "/contributors"}
        className="press flex items-center justify-between border-t border-line px-5 py-3.5"
      >
        <span className="text-sm font-medium text-apricot">Top contributors</span>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="text-apricot" aria-hidden>
          <path d="m9.5 6 5.5 6-5.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
    </div>
  );
}
