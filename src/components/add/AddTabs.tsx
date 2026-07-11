"use client";

import { useState } from "react";
import type { FrequentFood } from "@/lib/db/queries";
import { RecentFoods } from "@/components/add/RecentFoods";
import { TextAnalyzeForm } from "@/components/add/TextAnalyzeForm";
import { PhotoAnalyzeForm } from "@/components/add/PhotoAnalyzeForm";

const TABS = ["Usuals", "Describe", "Photo"] as const;
type Tab = (typeof TABS)[number];

export function AddTabs({ foods }: { foods: FrequentFood[] }) {
  const [tab, setTab] = useState<Tab>(foods.length > 0 ? "Usuals" : "Describe");

  return (
    <div>
      <div className="reveal-1 mb-6 flex rounded-full border border-line bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full py-2.5 text-sm font-medium transition-colors ${
              tab === t ? "bg-cream text-bg" : "text-ink-dim"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="reveal-2">
        {tab === "Usuals" && <RecentFoods foods={foods} />}
        {tab === "Describe" && <TextAnalyzeForm />}
        {tab === "Photo" && <PhotoAnalyzeForm />}
      </div>
    </div>
  );
}
