"use client";

import { useState } from "react";
import type { AnalyzedItem } from "@/lib/schemas";
import type { MealSlotName } from "@/lib/slots";
import { ConfirmSheet } from "@/components/add/ConfirmSheet";
import { AnalyzingLabel, RingSpinner } from "@/components/ui/Analyzing";

const EXAMPLES = ["chicken 200gm", "2 rotis with dal", "masala dosa", "paneer bhurji 150g + 1 chapati"];

export function TextAnalyzeForm({ initialSlot, date }: { initialSlot?: MealSlotName | null; date?: string | null }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<AnalyzedItem[] | null>(null);

  const analyze = async () => {
    const query = text.trim();
    if (!query || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed");
      setItems(data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed — try rephrasing");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          analyze();
        }}
      >
        <div className="card flex items-end gap-2 p-2 pl-5">
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            placeholder="What did you eat?"
            rows={1}
            className="max-h-40 w-full resize-none bg-transparent py-3 outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={!text.trim() || loading}
            aria-label="Analyze"
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-bg disabled:opacity-40"
          >
            {loading ? (
              <RingSpinner size={18} />
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12h13M13 6l6 6-6 6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
      </form>

      {loading && (
        <div className="card mt-4 flex items-center justify-center px-4 py-5">
          <AnalyzingLabel
            messages={[
              "Weighing the plate…",
              "Looking up every item…",
              "Counting the macros…",
              "Almost there…",
            ]}
          />
        </div>
      )}
      {error && !loading && (
        <p className="mt-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {!loading && !error && (
        <div className="mt-5 px-1">
          <p className="mb-2.5 text-xs text-ink-faint">
            List a whole meal at once — one item per line, or joined with “+”.
          </p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                onClick={() => setText(ex)}
                className="press rounded-full border border-line bg-surface px-3.5 py-2 text-xs text-ink-dim"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {items && (
        <ConfirmSheet items={items} source="text" initialSlot={initialSlot} date={date} onClose={() => setItems(null)} />
      )}
    </div>
  );
}
