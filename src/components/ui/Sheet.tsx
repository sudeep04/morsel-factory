"use client";

import { useEffect, useState } from "react";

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

  // Keyboard inset: when the iOS keyboard opens, shrink the sheet's usable
  // space ourselves (via padding) so Safari doesn't shove the fixed layer
  // off-screen to reveal the focused input.
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () =>
      setKeyboardInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      setKeyboardInset(0);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <button
        aria-label="Close"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        style={{ animation: "fadeIn .25s ease both" }}
      />
      <div
        className="absolute inset-x-0 bottom-0 mx-auto max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border-t border-line bg-surface px-6 pt-3 pb-safe shadow-2xl shadow-black/60"
        style={{
          animation: "sheetUp .35s cubic-bezier(0.22, 1, 0.36, 1) both",
          maxHeight: `calc(88dvh - ${keyboardInset}px)`,
          marginBottom: keyboardInset,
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
    </div>
  );
}
