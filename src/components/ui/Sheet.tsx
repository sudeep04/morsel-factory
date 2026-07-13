"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // iOS-safe body scroll lock: overflow:hidden alone doesn't stop background
  // scrolling in Safari, and a scrolled page misplaces fixed layers.
  useEffect(() => {
    if (!open) return;
    const scrollY = window.scrollY;
    const { style } = document.body;
    style.position = "fixed";
    style.top = `-${scrollY}px`;
    style.left = "0";
    style.right = "0";
    style.width = "100%";
    return () => {
      style.position = "";
      style.top = "";
      style.left = "";
      style.right = "";
      style.width = "";
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  // Keyboard handling. The sheet itself NEVER moves off the bottom edge —
  // instead, while a field inside the sheet is focused, we add bottom padding
  // equal to the keyboard height so the focused field can scroll above it.
  // The focus gate is load-bearing: iOS fires stale VisualViewport events
  // after the keyboard closes, and an unconditional inset left the sheet
  // floating mid-screen on real devices.
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    if (!vv) return;

    const compute = () => {
      const active = document.activeElement;
      const editing =
        !!active &&
        !!panelRef.current?.contains(active) &&
        (active as HTMLElement).matches?.("input, textarea, select");
      const raw = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const inset = editing ? Math.max(0, Math.min(raw, window.innerHeight * 0.55)) : 0;
      setKeyboardInset(inset > 40 ? inset : 0);
    };
    const recomputeSoon = () => setTimeout(compute, 60);

    vv.addEventListener("resize", compute);
    vv.addEventListener("scroll", compute);
    document.addEventListener("focusin", recomputeSoon);
    document.addEventListener("focusout", recomputeSoon);
    compute();
    return () => {
      vv.removeEventListener("resize", compute);
      vv.removeEventListener("scroll", compute);
      document.removeEventListener("focusin", recomputeSoon);
      document.removeEventListener("focusout", recomputeSoon);
      setKeyboardInset(0);
    };
  }, [open]);

  // Portal to <body>: any ancestor with a transform/filter (e.g. the page's
  // reveal animations) becomes the containing block for position:fixed and
  // would anchor the sheet to itself instead of the screen.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        aria-label="Close"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        style={{ animation: "fadeIn .25s ease both" }}
      />
      <div
        ref={panelRef}
        data-sheet-panel
        className="absolute inset-x-0 bottom-0 mx-auto max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border-t border-line bg-surface px-6 pt-3 pb-safe shadow-2xl shadow-black/60"
        style={{
          animation: "sheetUp .35s cubic-bezier(0.22, 1, 0.36, 1) both",
          maxHeight: "min(88dvh, calc(100dvh - env(safe-area-inset-top) - 40px))",
          paddingBottom: keyboardInset > 0 ? keyboardInset : undefined,
        }}
        onFocusCapture={(e) => {
          const target = e.target as HTMLElement;
          if (target.matches?.("input, textarea, select")) {
            // wait for the keyboard animation, then bring the field into view
            setTimeout(
              () => target.scrollIntoView({ block: "center", behavior: "smooth" }),
              300,
            );
          }
        }}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-overlay" />
        {title && (
          <h2 className="font-display mb-4 text-2xl font-medium tracking-tight">{title}</h2>
        )}
        <div className="pb-8">{children}</div>
      </div>
      <style>{`
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        @keyframes sheetUp { from { transform: translateY(100%) } to { transform: translateY(0) } }
      `}</style>
    </div>,
    document.body,
  );
}
