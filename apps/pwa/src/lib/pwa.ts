/** Service-worker update prompt: the app never reloads by itself (a cook may be mid-recipe). */
let ready = false;
let update: (() => Promise<void>) | null = null;
const listeners = new Set<() => void>();

export function subscribeAppUpdate(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const isAppUpdateReady = () => ready;
export function applyAppUpdate(): void {
  void update?.();
}

/** Check for a new deploy at most this often while the app is open (it stays open while cooking). */
const UPDATE_CHECK_MS = 60 * 60 * 1000;

export async function registerServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  const { registerSW } = await import("virtual:pwa-register");
  update = registerSW({
    onNeedRefresh() {
      ready = true;
      listeners.forEach((l) => l());
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      let last = Date.now();
      const check = () => {
        if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < UPDATE_CHECK_MS) return;
        last = Date.now();
        void registration.update().catch(() => {});
      };
      // Home-screen apps on iOS resume rather than reload, so also check when brought back to the front.
      document.addEventListener("visibilitychange", check);
      setInterval(check, UPDATE_CHECK_MS);
    },
  });
}
