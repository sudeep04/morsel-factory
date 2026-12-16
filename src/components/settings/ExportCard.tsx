"use client";

import { useState } from "react";

const FOOD_TYPES = [
  { type: "food", label: "Food log" },
  { type: "weight", label: "Weight" },
  { type: "water", label: "Water" },
] as const;

const TRAINING_TYPES = [
  { type: "workouts", label: "Workouts" },
  { type: "benchmarks", label: "Benchmarks" },
] as const;

export function ExportCard() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // yyyy-mm-dd strings compare correctly as strings. A reversed range
  // matches nothing, so block the date-ranged downloads and say why.
  const reversed = Boolean(from && to && from > to);

  const url = (type: string) => {
    const p = new URLSearchParams({ type });
    // Benchmarks ignore the range server-side — don't imply otherwise in
    // the query string or the downloaded filename.
    if (type !== "benchmarks") {
      if (from) p.set("from", from);
      if (to) p.set("to", to);
    }
    return `/api/export?${p.toString()}`;
  };

  const btn =
    "press flex-1 rounded-full border border-line py-2.5 text-center text-sm font-medium text-ink-dim";
  const btnDisabled =
    "flex-1 rounded-full border border-line py-2.5 text-center text-sm font-medium text-ink-faint opacity-50 cursor-not-allowed";

  const link = (t: { type: string; label: string }) =>
    reversed && t.type !== "benchmarks" ? (
      <span key={t.type} role="link" aria-disabled="true" className={btnDisabled}>
        {t.label}
      </span>
    ) : (
      <a key={t.type} href={url(t.type)} download className={btn}>
        {t.label}
      </a>
    );

  return (
    <div className="card p-5">
      <p className="font-medium">Export your data</p>
      <p className="mt-0.5 text-xs text-ink-faint">
        Download as CSV — opens in Numbers, Excel, or Sheets, and feeds any
        AI assistant. Leave the dates empty for everything.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[10px] tracking-wide text-ink-faint">
            From — optional
          </span>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-invalid={reversed}
            aria-describedby={reversed ? "export-range-error" : undefined}
            className="w-full rounded-xl border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-ink-faint"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] tracking-wide text-ink-faint">
            To — optional
          </span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-invalid={reversed}
            aria-describedby={reversed ? "export-range-error" : undefined}
            className="w-full rounded-xl border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-ink-faint"
          />
        </label>
      </div>
      {reversed && (
        <p id="export-range-error" role="alert" className="mt-2 px-1 text-xs text-danger">
          The From date is after the To date — swap them to export that range.
        </p>
      )}

      <p className="mt-4 mb-1.5 px-1 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
        Food
      </p>
      <div className="flex gap-2">
        {FOOD_TYPES.map(link)}
      </div>
      <p className="mt-3 mb-1.5 px-1 text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
        Training
      </p>
      <div className="flex gap-2">
        {TRAINING_TYPES.map(link)}
      </div>
    </div>
  );
}
