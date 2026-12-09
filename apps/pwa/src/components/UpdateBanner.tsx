import { useSyncExternalStore } from "react";
import { applyAppUpdate, subscribeAppUpdate, isAppUpdateReady } from "../lib/pwa.ts";

export function UpdateBanner() {
  const ready = useSyncExternalStore(subscribeAppUpdate, isAppUpdateReady);
  if (!ready) return null;
  return (
    <div className="banner" role="status">
      <span>Há uma nova versão da app.</span>
      <button type="button" className="btn btn-primary" onClick={applyAppUpdate}>
        Atualizar app
      </button>
    </div>
  );
}
