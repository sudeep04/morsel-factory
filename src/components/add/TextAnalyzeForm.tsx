"use client";

import { useState } from "react";
import type { AnalyzedItem } from "@/lib/schemas";
import type { MealSlotName } from "@/lib/slots";
import { ConfirmSheet } from "@/components/add/ConfirmSheet";

const EXAMPLES = ["chicken 200gm", "2 rotis with dal", "masala dosa", "paneer bhurji 150g + 1 chapati"];

export function TextAnalyzeForm({ initialSlot }: { initialSlot?: MealSlotName | null }) {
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
        <div className="card flex items-center gap-2 p-2 pl-5">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What did you eat?"
            enterKeyHint="go"
            className="w-full bg-transparent py-3 outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={!text.trim() || loading}
            aria-label="Analyze"
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-bg disabled:opacity-40"
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-bg/30 border-t-bg" />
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
        <p className="mt-4 animate-pulse px-1 text-sm text-ink-dim">
          Weighing the plate, counting the macros…
        </p>
      )}
      {error && !loading && (
        <p className="mt-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {!loading && !error && (
        <div className="mt-5 px-1">
          <p className="mb-2.5 text-xs text-ink-faint">Try something like</p>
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
        <ConfirmSheet items={items} source="text" initialSlot={initialSlot} onClose={() => setItems(null)} />
      )}
    </div>
  );
}
