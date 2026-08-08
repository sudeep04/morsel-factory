"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import { undoBenchmarkUpdate, undoChatScore } from "@/lib/actions/workouts";
import type { BenchmarkCategory, StrategyChatMessage, WorkoutStrategy } from "@/lib/db/schema";
import { StrategyMarkdown } from "@/components/workouts/StrategyMarkdown";
import { PushOptIn } from "@/components/workouts/PushOptIn";
import { useToast } from "@/components/ui/Toast";

type LoggedChip = {
  id: string;
  score: string;
  resultType: string;
  rx: boolean;
  // Non-null when the auto-log UPDATED an existing entry: undo restores it.
  prev: {
    resultType: "time" | "reps" | "rounds_reps" | "load" | "other";
    score: string;
    rx: boolean;
    loads: { movement: string; weight: number; unit: "kg" | "lb" }[] | null;
    rpe: number | null;
    notes: string | null;
    source: "manual" | "chat" | "import";
  } | null;
};
type PrChip = {
  category: BenchmarkCategory;
  name: string;
  valueText: string;
  unit: string | null;
  prev: { valueText: string; unit: string | null; achievedOn: string | null; notes: string | null } | null;
};
type Chips = { logged: LoggedChip | null; prs: PrChip[] };

export function StrategyPanel({
  wodId,
  strategy,
  chat,
}: {
  wodId: string;
  strategy: WorkoutStrategy | null;
  chat: StrategyChatMessage[];
}) {
  const [message, setMessage] = useState("");
  // Optimistic thread tail: shown until the refreshed server thread arrives.
  // Entries carry ids so a failed send rolls back exactly its own bubble.
  // Model entries may carry auto-log chips (undo window = this session).
  const [tail, setTail] = useState<
    { id: string; role: "user" | "model"; content: string; chips?: Chips }[]
  >([]);
  const [generating, startGenerate] = useTransition();
  const [asking, startAsk] = useTransition();
  // Separate from `asking` so undo doesn't show "Coach is thinking…" or
  // disable the send button.
  const [undoing, startUndo] = useTransition();
  const { show } = useToast();
  const router = useRouter();
  const threadEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Grow the composer with its content (1 to ~5 lines); the scrollbar only
  // exists past the cap. Runs on programmatic changes too (send clears the
  // draft, a failed send restores it).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 208)}px`;
  }, [message]);

  // Scroll after the DOM actually has the new bubble / thinking card —
  // a timer inside the transition raced the render and often missed.
  const tailCount = tail.length;
  useEffect(() => {
    if (tailCount > 0) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [tailCount, asking]);

  const generate = () =>
    startGenerate(async () => {
      try {
        const res = await fetch("/api/strategy/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wodId }),
          cache: "no-store",
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          show(data.error ?? "Couldn't generate the brief");
          return;
        }
        reliableRefresh(router);
      } catch {
        show("Couldn't generate the brief");
      }
    });

  const ask = () => {
    const text = message.trim();
    // Gate on pending: Enter-to-send must not race a request in flight.
    if (!text || asking) return;
    const turnId = crypto.randomUUID();
    // Urgent updates OUTSIDE the transition: React 19 defers state set
    // inside an async action until it completes — the bubble and the
    // cleared composer must paint immediately.
    setTail((t) => [...t, { id: turnId, role: "user", content: text }]);
    setMessage("");
    startAsk(async () => {
      const rollback = () => {
        setTail((t) => t.filter((m) => m.id !== turnId));
        setMessage(text);
      };
      try {
        const res = await fetch("/api/strategy/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wodId, message: text }),
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          rollback();
          show(data.error ?? "The coach is unreachable — try again");
          return;
        }
        setTail((t) => [
          ...t,
          {
            id: `${turnId}-reply`,
            role: "model",
            content: data.reply,
            chips:
              data.logged || (data.prs && data.prs.length > 0)
                ? { logged: data.logged ?? null, prs: data.prs ?? [] }
                : undefined,
          },
        ]);
        if (data.logged || (data.prs && data.prs.length > 0)) {
          // Re-render the server-driven Recent scores/benchmark surfaces.
          // Plain refresh (not reliableRefresh): a Safari full reload would
          // wipe the undo chips; router.refresh keeps client state.
          router.refresh();
        }
        threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      } catch {
        rollback();
        show("The coach is unreachable — try again");
      }
    });
  };

  // Server thread is the source of truth; drop the optimistic tail once the
  // server already contains its messages (post-refresh render). No refresh
  // is forced after a chat send — the tail keeps the thread snappy and the
  // server copy reconciles on the next natural render.
  const shownTail = tail.filter(
    (t) => !chat.some((c) => c.role === t.role && c.content === t.content),
  );
  // router.refresh() (after an auto-log) replaces the tail copy of the reply
  // with the server row — carry the chips over to it or the undo affordance
  // vanishes the moment the refresh lands.
  const chipsByContent = new Map<string, Chips>();
  for (const t of tail) {
    if (t.role === "model" && t.chips) chipsByContent.set(t.content, t.chips);
  }
  const thread: { role: "user" | "model"; content: string; key: string; chips?: Chips }[] = [
    ...chat.map((c) => ({
      role: c.role,
      content: c.content,
      key: c.id,
      chips: c.role === "model" ? chipsByContent.get(c.content) : undefined,
    })),
    ...shownTail.map((t) => ({ role: t.role, content: t.content, key: t.id, chips: t.chips })),
  ];

  // No reliableRefresh here: chips live only on the optimistic tail, and a
  // refresh (a full reload on Safari) would wipe the sibling chips' undo
  // affordances. The server actions already revalidate; lists catch up on
  // the next natural render.
  const undoLogged = (chip: LoggedChip) =>
    startUndo(async () => {
      try {
        await undoChatScore(chip.id, chip.prev);
        setTail((t) =>
          t.map((m) =>
            m.chips?.logged === chip ? { ...m, chips: { ...m.chips!, logged: null } } : m,
          ),
        );
        show(chip.prev ? `Restored previous score (${chip.prev.score})` : "Score removed");
        router.refresh();
      } catch {
        show("Couldn't undo");
      }
    });

  const undoPr = (pr: PrChip) =>
    startUndo(async () => {
      try {
        await undoBenchmarkUpdate(pr.category, pr.name, pr.prev);
        setTail((t) =>
          t.map((m) =>
            m.chips?.prs.includes(pr)
              ? { ...m, chips: { ...m.chips!, prs: m.chips!.prs.filter((p) => p !== pr) } }
              : m,
          ),
        );
        show(pr.prev ? `Restored ${pr.name} to ${pr.prev.valueText}` : "PR removed");
        router.refresh();
      } catch {
        show("Couldn't undo");
      }
    });

  if (!strategy || strategy.status === "error" || !strategy.content) {
    return (
      <section className="card reveal-2 mt-4 border-apricot/20 p-5">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-apricot uppercase">
          Coach&apos;s brief
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-dim">
          {strategy?.status === "error"
            ? "The last attempt didn't go through. Give it another shot."
            : "A personal game plan for this workout — pacing, loads off your PRs, and where it'll hurt."}
        </p>
        <button
          onClick={generate}
          disabled={generating}
          className="press mt-4 w-full rounded-full bg-cream py-2.5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {generating ? "Writing your brief…" : "Write my brief"}
        </button>
        <PushOptIn />
      </section>
    );
  }

  return (
    <section className="reveal-2 mt-4">
      <div className="card overflow-hidden border-apricot/20">
        <div className="flex items-center justify-between border-b border-apricot/15 bg-apricot/5 px-5 py-3">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-apricot uppercase">
            Coach&apos;s brief
          </p>
          <button
            onClick={generate}
            disabled={generating}
            className="press text-[11px] font-medium text-ink-faint disabled:opacity-60"
          >
            {generating ? "Rewriting…" : "Rewrite"}
          </button>
        </div>
        <div className="px-5 py-4">
          <StrategyMarkdown content={strategy.content} />
        </div>
      </div>

      <div className="mt-4">
        {thread.length > 0 && (
          <div className="mb-3 flex flex-col gap-3">
            {thread.map((m) =>
              m.role === "user" ? (
                <div key={m.key} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md border border-apricot/25 bg-apricot/10 px-3.5 py-2 text-sm leading-relaxed">
                    {m.content}
                  </p>
                </div>
              ) : (
                <div key={m.key} className="card p-4">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-[0.16em] text-ink-faint uppercase">
                    Coach
                  </p>
                  <StrategyMarkdown content={m.content} />
                  {m.chips && (m.chips.logged || m.chips.prs.length > 0) && (
                    <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
                      {m.chips.logged && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2">
                          <p className="min-w-0 truncate text-xs">
                            <span className="text-ink-faint">Logged</span>{" "}
                            <span className="tnum font-semibold">{m.chips.logged.score}</span>{" "}
                            <span className="text-ink-faint">
                              · {m.chips.logged.rx ? "RX" : "Scaled"}
                            </span>
                          </p>
                          <button
                            onClick={() => undoLogged(m.chips!.logged!)}
                            disabled={undoing}
                            className="press shrink-0 text-[11px] font-medium text-ink-faint disabled:opacity-50"
                          >
                            Undo
                          </button>
                        </div>
                      )}
                      {m.chips.prs.map((pr) => (
                        <div
                          key={`${pr.category}:${pr.name}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-apricot/25 bg-apricot/10 px-3 py-2"
                        >
                          <p className="min-w-0 truncate text-xs">
                            <span className="font-semibold text-apricot">PR</span>{" "}
                            {pr.name} —{" "}
                            <span className="tnum font-semibold">
                              {pr.valueText}
                              {/* Only append the unit when the value doesn't
                                  already carry it ("3RM 60 kg" + "kg"). */}
                              {pr.unit &&
                              !pr.valueText.toLowerCase().includes(pr.unit.toLowerCase())
                                ? ` ${pr.unit}`
                                : ""}
                            </span>
                          </p>
                          <button
                            onClick={() => undoPr(pr)}
                            disabled={undoing}
                            className="press shrink-0 text-[11px] font-medium text-ink-faint disabled:opacity-50"
                          >
                            Undo
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {asking && (
              <div className="card flex items-center gap-3 p-4">
                <span aria-hidden className="flex items-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-apricot"
                      style={{ animationDelay: `${i * 220}ms` }}
                    />
                  ))}
                </span>
                <p className="text-xs text-ink-dim">
                  Coach is reading your message — logging anything you reported…
                </p>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>
        )}

        <div className="flex items-end gap-1.5 rounded-[22px] border border-line bg-surface p-1.5 pl-4 transition-colors focus-within:border-apricot/60">
          <textarea
            ref={inputRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={1}
            maxLength={1000}
            placeholder="Ask the coach — tweaks, swaps, doubts…"
            className="max-h-52 w-full flex-1 resize-none self-center overflow-y-auto bg-transparent py-2 text-sm leading-relaxed outline-none placeholder:text-ink-faint"
          />
          <button
            onClick={ask}
            disabled={asking || !message.trim()}
            aria-label={asking ? "Sending" : "Send"}
            className={`press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apricot text-bg transition-opacity ${
              asking ? "" : "disabled:opacity-35"
            }`}
          >
            {asking ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden
                className="animate-spin"
              >
                <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2.4" opacity="0.3" />
                <path d="M20 12a8 8 0 0 0-8-8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M12 19V5M6 11l6-6 6 6"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
