"use client";

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  step = 1,
  accent,
}: {
  label: string;
  value: number | "";
  onChange: (v: number | "") => void;
  suffix?: string;
  step?: number;
  accent?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">{label}</span>
      <div className="flex items-center rounded-xl border border-line bg-raised focus-within:border-ink-faint">
        <input
          type="number"
          inputMode="decimal"
          step={step}
          value={value}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw === "" ? "" : Number(raw));
          }}
          className="tnum w-full bg-transparent px-3.5 py-3 outline-none"
          style={accent ? { color: accent } : undefined}
        />
        {suffix && <span className="pr-3.5 text-sm text-ink-faint">{suffix}</span>}
      </div>
    </label>
  );
}
