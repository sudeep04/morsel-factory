"use client";

import { useRef, useState } from "react";
import { compressImage } from "@/lib/compress";
import type { AnalyzedItem } from "@/lib/schemas";
import type { MealSlotName } from "@/lib/slots";
import { ConfirmSheet } from "@/components/add/ConfirmSheet";
import { AnalyzingLabel } from "@/components/ui/Analyzing";

export function PhotoAnalyzeForm({ initialSlot, date }: { initialSlot?: MealSlotName | null; date?: string | null }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [payload, setPayload] = useState<{ base64: string; mimeType: string } | null>(null);
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<AnalyzedItem[] | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setItems(null);
    try {
      const { base64, mimeType, previewUrl } = await compressImage(file);
      setPreview(previewUrl);
      setPayload({ base64, mimeType });
    } catch {
      setError("Couldn't read that image — try another photo");
    }
  };

  const analyze = async () => {
    if (!payload || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: payload.base64,
          mimeType: payload.mimeType,
          hint: hint.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed");
      setItems(data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed — try a clearer photo");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Camera capture and library picker: iOS shows the camera directly for
          the capture input, and the photo library for the plain one. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />

      {!preview ? (
        <div className="card flex flex-col items-center border-dashed px-6 py-10">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-raised">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="text-apricot">
              <path
                d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.7A2 2 0 0 1 10.5 3h3a2 2 0 0 1 1.7 1.3L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="12" cy="12.5" r="3.4" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
          <p className="mt-3 font-medium">Show Gemini your plate</p>
          <p className="mt-1 text-xs text-ink-faint">It'll itemize what it sees</p>
          <div className="mt-5 flex w-full gap-2.5">
            <button
              onClick={() => cameraRef.current?.click()}
              className="press flex-1 rounded-full bg-cream py-3.5 text-sm font-semibold text-bg"
            >
              Snap a photo
            </button>
            <button
              onClick={() => libraryRef.current?.click()}
              className="press flex-1 rounded-full border border-line py-3.5 text-sm font-medium text-ink-dim"
            >
              Choose from library
            </button>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Your meal" className="max-h-80 w-full object-cover" />
            {loading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/45 backdrop-blur-[2px]">
                <span className="scan-line" />
                <AnalyzingLabel light />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3 p-4">
            <input
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Optional note — e.g. “the bowl is dal”"
              className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 text-sm outline-none placeholder:text-ink-faint"
            />
            <div className="flex gap-2.5">
              <button
                onClick={() => {
                  setPreview(null);
                  setPayload(null);
                  setHint("");
                }}
                disabled={loading}
                className="press rounded-full border border-line px-5 py-3.5 text-sm font-medium text-ink-dim disabled:opacity-40"
              >
                Retake
              </button>
              <button
                onClick={analyze}
                disabled={loading}
                className="press flex-1 rounded-full bg-cream py-3.5 font-semibold text-bg disabled:opacity-60"
              >
                {loading ? "Analyzing…" : "Analyze photo"}
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {items && (
        <ConfirmSheet items={items} source="photo" initialSlot={initialSlot} date={date} onClose={() => setItems(null)} />
      )}
    </div>
  );
}
