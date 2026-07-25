"use client";

import { useEffect, useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const arr = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

type PushState = "unsupported" | "denied" | "off" | "on" | "unknown";

export function PushOptIn() {
  const [state, setState] = useState<PushState>("unknown");
  const [pending, startTransition] = useTransition();
  const { show } = useToast();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        setState(sub ? "on" : "off");
      } catch {
        setState("off");
      }
    })();
  }, []);

  // iOS requires the PWA installed to the Home Screen; in Safari-tab mode
  // PushManager is absent and we render nothing rather than a dead toggle.
  if (state === "unsupported" || state === "unknown") return null;

  const enable = () =>
    startTransition(async () => {
      // Config check first — never burn the one permission prompt on a
      // deploy that can't subscribe anyway.
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) {
        show("Push isn't configured on this server");
        return;
      }
      try {
        // Must run inside this user-gesture handler (iOS requirement).
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "denied" : "off");
          show("Notifications stay off until allowed");
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key),
        });
        const res = await fetch("/api/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
          cache: "no-store",
        });
        if (!res.ok) {
          // Keep client and server state converged — a browser-side sub the
          // server doesn't know about would render a dead "on" toggle.
          await sub.unsubscribe().catch(() => {});
          throw new Error("save failed");
        }
        setState("on");
        show("You'll get a ping when the brief lands");
      } catch (err) {
        console.error("push subscribe failed:", err);
        show("Couldn't turn on notifications");
      }
    });

  const disable = () =>
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
            cache: "no-store",
          }).catch(() => {});
          await sub.unsubscribe();
        }
        setState("off");
        show("Notifications off");
      } catch {
        show("Couldn't turn off notifications");
      }
    });

  if (state === "denied") {
    return (
      <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-faint">
        Notifications are blocked for Morsel — allow them in your device
        settings to get the evening brief.
      </p>
    );
  }

  const on = state === "on";
  return (
    <div className="mt-3 flex items-center justify-between px-1">
      <p className="text-[11px] leading-relaxed text-ink-faint">
        {on ? "You'll get a ping when the brief lands" : "Get a ping when the evening brief lands"}
      </p>
      <button
        role="switch"
        aria-checked={on}
        aria-label="Brief notifications"
        onClick={on ? disable : enable}
        disabled={pending}
        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
          on ? "bg-apricot" : "bg-overlay"
        }`}
      >
        <span
          className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-surface shadow-md transition-transform"
          style={{ transform: on ? "translateX(16px)" : "translateX(0)" }}
        />
      </button>
    </div>
  );
}
