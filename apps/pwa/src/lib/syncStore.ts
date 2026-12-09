import { useSyncExternalStore } from "react";
import { SYNC_ERROR_MESSAGES, SyncError, type SyncResult, syncCatalog } from "./sync.ts";

export interface SyncUiState {
  busy: boolean;
  message: string | null;
  error: boolean;
}

let state: SyncUiState = { busy: false, message: null, error: false };
const listeners = new Set<() => void>();
const set = (next: SyncUiState) => {
  state = next;
  listeners.forEach((l) => l());
};

export async function runSync(): Promise<SyncResult | null> {
  if (state.busy) return null;
  set({ busy: true, message: "A sincronizar…", error: false });
  try {
    const result = await syncCatalog();
    set({
      busy: false,
      error: false,
      message: result.status === "updated" ? `Biblioteca atualizada (${result.recipeCount} receitas).` : "A biblioteca já está atualizada.",
    });
    return result;
  } catch (e) {
    const code = e instanceof SyncError ? e.code : "server";
    set({ busy: false, error: true, message: SYNC_ERROR_MESSAGES[code] });
    return null;
  }
}

export function useSyncState(): SyncUiState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
