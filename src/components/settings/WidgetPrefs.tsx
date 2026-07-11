"use client";

import { useOptimistic, useTransition } from "react";
import { setWidgetPrefs } from "@/lib/actions/profile";

interface Prefs {
  showWater: boolean;
  showWeight: boolean;
}

export function WidgetPrefs({ initial }: { initial: Prefs }) {
  const [prefs, setOptimistic] = useOptimistic(initial);
  const [, startTransition] = useTransition();

  const toggle = (key: keyof Prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    startTransition(async () => {
      setOptimistic(next);
      await setWidgetPrefs({ [key]: next[key] });
    });
  };

  const rows: { key: keyof Prefs; label: string; hint: string }[] = [
    { key: "showWater", label: "Water tracker", hint: "Tap-to-fill glasses on Today" },
    { key: "showWeight", label: "Weight card", hint: "Current weight + trend on Today" },
  ];

  return (
    <div className="card divide-y divide-line">
      {rows.map(({ key, label, hint }) => (
        <div key={key} className="flex items-center justify-between p-5">
          <div>
            <p className="font-medium">{label}</p>
            <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>
          </div>
          <button
            role="switch"
            aria-checked={prefs[key]}
            aria-label={label}
            onClick={() => toggle(key)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              prefs[key] ? "bg-apricot" : "bg-overlay"
            }`}
          >
            <span
              className="absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-surface shadow-md transition-transform"
              style={{ transform: prefs[key] ? "translateX(20px)" : "translateX(0)" }}
            />
          </button>
        </div>
      ))}
    </div>
  );
}
