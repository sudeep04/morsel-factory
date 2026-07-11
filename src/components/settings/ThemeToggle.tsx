"use client";

import { useEffect, useState } from "react";

type ThemeChoice = "auto" | "light" | "dark";

const choices: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  {
    value: "auto",
    label: "Auto",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 3.5v17A8.5 8.5 0 0 0 12 3.5Z" fill="currentColor" />
      </svg>
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M20 13.5A8.5 8.5 0 1 1 10.5 4 6.8 6.8 0 0 0 20 13.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

function applyTheme(choice: ThemeChoice) {
  if (choice === "auto") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = choice;
  }
}

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("auto");

  useEffect(() => {
    try {
      const stored = localStorage.getItem("morsel-theme");
      if (stored === "light" || stored === "dark") setChoice(stored);
    } catch {
      // localStorage unavailable — stay on auto
    }
  }, []);

  const pick = (value: ThemeChoice) => {
    setChoice(value);
    applyTheme(value);
    try {
      if (value === "auto") localStorage.removeItem("morsel-theme");
      else localStorage.setItem("morsel-theme", value);
    } catch {
      // non-fatal
    }
  };

  return (
    <div className="card flex items-center justify-between p-5">
      <div>
        <p className="font-medium">Appearance</p>
        <p className="mt-0.5 text-xs text-ink-faint">
          {choice === "auto" ? "Follows your device setting" : `Always ${choice}`}
        </p>
      </div>
      <div className="flex rounded-full border border-line bg-raised p-1">
        {choices.map((c) => (
          <button
            key={c.value}
            onClick={() => pick(c.value)}
            aria-label={`${c.label} theme`}
            className={`press flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
              choice === c.value ? "bg-cream text-bg" : "text-ink-dim"
            }`}
          >
            {c.icon}
            {choice === c.value && <span>{c.label}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
