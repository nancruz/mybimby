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

export async function registerServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  const { registerSW } = await import("virtual:pwa-register");
  update = registerSW({
    onNeedRefresh() {
      ready = true;
      listeners.forEach((l) => l());
    },
  });
}
