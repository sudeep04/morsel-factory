"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reliableRefresh } from "@/lib/refresh";
import type { ImportBenchmark, ImportResult } from "@/lib/schemas";
import { useToast } from "@/components/ui/Toast";

type Preview = { benchmarks: ImportBenchmark[]; results: ImportResult[]; dropped: number };

export function ImportPanel() {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  const parse = () =>
    startTransition(async () => {
      try {
        const res = await fetch("/api/workout-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "parse", text }),
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          show(data.error ?? "Couldn't parse the export");
          return;
        }
        setPreview(data);
      } catch {
        show("Couldn't parse the export");
      }
    });

  const save = () =>
    startTransition(async () => {
      if (!preview) return;
      try {
        const res = await fetch("/api/workout-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "save",
            benchmarks: preview.benchmarks,
            results: preview.results,
          }),
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // A part-way failure reports what committed — drop those rows so
          // the retry resumes instead of duplicating.
          if (data.committed) {
            setPreview((p) =>
              p
                ? {
                    ...p,
                    benchmarks: p.benchmarks.slice(data.committed.benchmarks),
                    results: p.results.slice(data.committed.results),
                  }
                : p,
            );
          }
          show(data.error ?? "Saving failed");
          return;
        }
        show(
          `Imported ${data.saved.benchmarks} benchmarks and ${data.saved.results} results`,
        );
        setPreview(null);
        setText("");
        reliableRefresh(router);
      } catch {
        show("Saving failed");
      }
    });

  return (
    <section className="card mt-8 p-5">
      <p className="font-medium">Import your history</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-faint">
        Paste the export from your old Gemini chats — you&apos;ll review
        everything before it&apos;s saved.
      </p>

      {!preview ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            maxLength={60000}
            placeholder={"BENCHMARK LIFTS\nBack squat | 145 kg | 2026-06-12\n…"}
            className="mt-3 w-full resize-none rounded-xl border border-line bg-raised px-3.5 py-3 font-mono text-xs leading-relaxed outline-none focus:border-ink-faint"
          />
          <button
            onClick={parse}
            disabled={pending || text.trim().length < 20}
            className="press mt-3 w-full rounded-full border border-apricot/40 py-2.5 text-sm font-semibold text-apricot disabled:opacity-50"
          >
            {pending ? "Reading your history…" : "Parse with Gemini"}
          </button>
        </>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <div className="rounded-xl border border-line bg-raised px-4 py-3">
            <p className="text-sm font-semibold">
              {preview.benchmarks.length} benchmarks · {preview.results.length} results
              {preview.dropped > 0 && (
                <span className="ml-1 font-normal text-ink-faint">
                  ({preview.dropped} unreadable, skipped)
                </span>
              )}
            </p>
            <div className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto">
              {preview.benchmarks.map((b, i) => (
                <p key={`b${i}`} className="truncate text-xs text-ink-dim">
                  <span className="text-ink-faint">{b.category}</span> · {b.name} —{" "}
                  <span className="tnum">{b.valueText}{b.unit ? ` ${b.unit}` : ""}</span>
                </p>
              ))}
              {preview.results.map((s, i) => (
                <p key={`r${i}`} className="truncate text-xs text-ink-dim">
                  <span className="text-ink-faint">{s.loggedDate}</span> ·{" "}
                  <span className="tnum">{s.score}</span> {s.rx ? "RX" : "Scaled"}
                  {s.workout ? ` — ${s.workout}` : ""}
                </p>
              ))}
            </div>
          </div>
          <button
            onClick={save}
            disabled={pending}
            className="press w-full rounded-full bg-cream py-2.5 text-sm font-semibold text-bg disabled:opacity-50"
          >
            {pending ? "Saving…" : "Looks right — import it"}
          </button>
          <button
            onClick={() => setPreview(null)}
            disabled={pending}
            className="press w-full rounded-full border border-line py-2.5 text-sm font-medium text-ink-dim disabled:opacity-50"
          >
            Back to edit
          </button>
        </div>
      )}
    </section>
  );
}
