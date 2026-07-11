const macros = [
  { key: "protein", label: "Protein", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", color: "var(--color-fat)" },
] as const;

export interface MacroValues {
  protein: { consumed: number; target: number };
  carbs: { consumed: number; target: number };
  fat: { consumed: number; target: number };
}

export function MacroBars({ values }: { values: MacroValues }) {
  return (
    <div className="card grid grid-cols-3 divide-x divide-line">
      {macros.map(({ key, label, color }) => {
        const { consumed, target } = values[key];
        const left = Math.round(target - consumed);
        const pct = target > 0 ? Math.min(consumed / target, 1) : 0;
        const over = consumed > target;
        return (
          <div key={key} className="px-4 py-4">
            <p className="text-xs tracking-wide text-ink-dim">{label}</p>
            <p className="tnum font-display mt-1 text-2xl font-medium" style={{ color }}>
              {over ? `+${-left}` : left}
              <span className="ml-0.5 text-sm text-ink-faint">g</span>
            </p>
            <p className="text-[10px] text-ink-faint">{over ? "over" : "left"}</p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct * 100}%`,
                  background: color,
                  opacity: over ? 1 : 0.85,
                }}
              />
            </div>
            <p className="tnum mt-1.5 text-[10px] text-ink-faint">
              {Math.round(consumed)} / {target} g
            </p>
          </div>
        );
      })}
    </div>
  );
}
