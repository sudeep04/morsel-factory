"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import type { Supplement } from "@/lib/db/schema";
import { addSupplement, removeSupplement } from "@/lib/actions/trackers";
import { useToast } from "@/components/ui/Toast";

export function SupplementsManager({ items }: { items: Supplement[] }) {
  const [draft, setDraft] = useState("");
  const [optimisticRemoved, setRemoved] = useOptimistic(new Set<string>());
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const visible = items.filter((s) => !optimisticRemoved.has(s.id));

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    setDraft("");
    startTransition(async () => {
      try {
        await addSupplement(name);
        reliableRefresh(router);
      } catch {
        show("Couldn't add that");
      }
    });
  };

  const remove = (id: string) =>
    startTransition(async () => {
      setRemoved((prev) => new Set(prev).add(id));
      await removeSupplement(id);
      reliableRefresh(router);
    });

  return (
    <div className="card p-5">
      <p className="font-medium">Supplements</p>
      <p className="mt-0.5 text-xs text-ink-faint">
        Shown as a daily checklist on Today. Remove one here to stop tracking it.
      </p>

      {visible.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {visible.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between rounded-xl border border-line bg-raised px-3.5 py-2.5"
            >
              <span className="text-sm font-medium">{s.name}</span>
              <button
                onClick={() => remove(s.id)}
                aria-label={`Remove ${s.name}`}
                className="press text-ink-faint"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Creatine 5g"
          className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 text-sm outline-none focus:border-ink-faint"
        />
        <button
          type="submit"
          disabled={pending || !draft.trim()}
          className="press shrink-0 rounded-full bg-cream px-5 text-sm font-semibold text-bg disabled:opacity-40"
        >
          Add
        </button>
      </form>
    </div>
  );
}
