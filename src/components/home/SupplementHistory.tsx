"use client";

import { useOptimistic, useTransition } from "react";
import { setSupplementTaken } from "@/lib/actions/trackers";

interface Supp {
  id: string;
  name: string;
}

export function SupplementHistory({
  supplements,
  days,
  taken,
  today,
}: {
  supplements: Supp[];
  days: string[]; // ascending, ends at today
  taken: Record<string, string[]>; // date -> supplement ids
  today: string;
}) {
  const [optimistic, setOptimistic] = useOptimistic(
    new Set(Object.entries(taken).flatMap(([date, ids]) => ids.map((id) => `${date}|${id}`))),
  );
  const [, startTransition] = useTransition();

  const toggle = (id: string, date: string) => {
    if (date > today) return;
    const key = `${date}|${id}`;
    const next = !optimistic.has(key);
    startTransition(async () => {
      setOptimistic((prev) => {
        const s = new Set(prev);
        if (next) s.add(key);
        else s.delete(key);
        return s;
      });
      await setSupplementTaken(id, next, date);
    });
  };

  const weekTicks = days.filter((_, i) => i % 7 === 0);

  return (
    <div className="flex flex-col gap-4">
      {supplements.map((s) => {
        const takenCount = days.filter((d) => optimistic.has(`${d}|${s.id}`)).length;
        return (
          <div key={s.id} className="card p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="text-sm font-semibold">{s.name}</p>
              <p className="tnum text-xs text-ink-faint">
                {takenCount}/{days.length} days
              </p>
            </div>
            <div className="grid grid-cols-14 gap-1">
              {days.map((d) => {
                const isTaken = optimistic.has(`${d}|${s.id}`);
                const isToday = d === today;
                return (
                  <button
                    key={d}
                    onClick={() => toggle(s.id, d)}
                    aria-label={`${s.name} on ${d}: ${isTaken ? "taken" : "missed"}`}
                    aria-pressed={isTaken}
                    title={d}
                    className="press aspect-square rounded-[5px] transition-colors"
                    style={{
                      background: isTaken
                        ? "var(--color-apricot)"
                        : "color-mix(in srgb, var(--color-ink-faint) 14%, transparent)",
                      boxShadow: isToday
                        ? "inset 0 0 0 1.5px var(--color-ink-dim)"
                        : undefined,
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[9px] text-ink-faint">
              {weekTicks.map((d) => (
                <span key={d}>{d.slice(5).replace("-", "/")}</span>
              ))}
              <span>today</span>
            </div>
          </div>
        );
      })}
      <p className="px-1 text-xs text-ink-faint">
        Tap any square to fix a missed (or mistaken) day — changes save instantly.
      </p>
    </div>
  );
}
