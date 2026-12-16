"use client";

import { useId } from "react";

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  step = 1,
  accent,
  error,
}: {
  label: string;
  value: number | "";
  onChange: (v: number | "") => void;
  suffix?: string;
  step?: number;
  accent?: string;
  /** Shown under the field and announced; also marks the input invalid. */
  error?: string;
}) {
  const errorId = useId();
  return (
    // The error sits outside the <label> so it isn't read as part of the
    // input's name; aria-describedby links it instead.
    <div>
      <label className="block">
        <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">{label}</span>
        <div
          className={`flex items-center rounded-xl border bg-raised ${
            error ? "border-danger" : "border-line focus-within:border-ink-faint"
          }`}
        >
          <input
            type="number"
            inputMode="decimal"
            step={step}
            value={value}
            onChange={(e) => {
              const raw = e.target.value;
              onChange(raw === "" ? "" : Number(raw));
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="tnum w-full bg-transparent px-3.5 py-3 outline-none"
            style={accent ? { color: accent } : undefined}
          />
          {suffix && <span className="pr-3.5 text-sm text-ink-faint">{suffix}</span>}
        </div>
      </label>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
