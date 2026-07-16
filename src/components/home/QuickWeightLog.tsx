"use client";

import { useState } from "react";
import { WeightLogSheet } from "@/components/analytics/WeightLogSheet";

/** One-tap weight logging from Home. */
export function QuickWeightLog({ latestKg }: { latestKg: number | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Log weight"
        className="press shrink-0 rounded-full border border-apricot/40 px-3.5 py-1.5 text-xs font-semibold text-apricot"
      >
        + Log
      </button>
      {open && <WeightLogSheet initialKg={latestKg} onClose={() => setOpen(false)} />}
    </>
  );
}
