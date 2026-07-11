"use client";

import { useEffect } from "react";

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
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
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
        className="absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-md overflow-y-auto rounded-t-3xl border-t border-line bg-surface px-6 pt-3 pb-safe shadow-2xl shadow-black/60"
        style={{ animation: "sheetUp .35s cubic-bezier(0.22, 1, 0.36, 1) both" }}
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
