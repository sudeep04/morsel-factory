"use client";

import { useEffect, useState } from "react";

/** The Morsel ring mark, spinning. */
export function RingSpinner({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      aria-hidden
      className="animate-spin"
      style={{ animationDuration: "0.9s" }}
    >
      <path
        d="M 39.9 17.9 A 15.4 15.4 0 1 1 33.5 14.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <circle cx="40.1" cy="18.5" r="3.4" fill="var(--color-apricot)" />
    </svg>
  );
}

const DEFAULT_MESSAGES = [
  "Reading the plate…",
  "Spotting every ingredient…",
  "Counting the macros…",
  "Almost there…",
];

/** Spinner + status message that cycles while Gemini works. */
export function AnalyzingLabel({
  messages = DEFAULT_MESSAGES,
  light = false,
}: {
  messages?: string[];
  light?: boolean;
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setIdx((i) => Math.min(i + 1, messages.length - 1)), 2200);
    return () => clearInterval(id);
  }, [messages.length]);

  return (
    <span className={`flex items-center gap-2.5 ${light ? "text-white" : "text-ink"}`}>
      <RingSpinner size={22} />
      <span
        key={idx}
        className={`reveal-0 text-sm font-medium ${light ? "text-white" : "text-ink-dim"}`}
      >
        {messages[idx]}
      </span>
    </span>
  );
}
