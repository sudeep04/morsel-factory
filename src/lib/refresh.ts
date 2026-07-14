"use client";

/**
 * Refresh server-rendered data after a mutation.
 *
 * WebKit/Safari intermittently fails to COMMIT router.refresh()'s RSC payload
 * (the server renders the right data; the DOM keeps the old one — verified
 * against Next 16.2 with an 8-cycle stress test). A full reload is the only
 * reliable path there; everything else keeps the smooth in-place refresh.
 */
export function reliableRefresh(router: { refresh: () => void }): void {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const isSafari = /Safari/i.test(ua) && !/Chrom(e|ium)|CriOS|Edg|Android/i.test(ua);
  if (isSafari) {
    window.location.reload();
  } else {
    router.refresh();
  }
}
