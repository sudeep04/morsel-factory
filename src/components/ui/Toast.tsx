"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

interface ToastState {
  message: string;
  undo?: () => void;
  key: number;
}

const ToastContext = createContext<{
  show: (message: string, opts?: { undo?: () => void }) => void;
}>({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, opts?: { undo?: () => void }) => {
    setToast({ message, undo: opts?.undo, key: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && (
        <div
          key={toast.key}
          className="reveal-0 fixed inset-x-4 bottom-28 z-50 mx-auto flex max-w-md items-center justify-between rounded-2xl border border-line bg-overlay px-5 py-3.5 shadow-2xl shadow-black/50"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          <span className="text-sm font-medium">{toast.message}</span>
          {toast.undo && (
            <button
              className="press ml-4 text-sm font-semibold text-apricot"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}
