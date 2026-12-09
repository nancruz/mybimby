import { useLiveQuery } from "dexie-react-hooks";
import { EMPTY_META, db } from "../lib/db.ts";
import { formatDateTime } from "../lib/format.ts";
import { SYNC_ERROR_MESSAGES, type SyncErrorCode } from "../lib/sync.ts";
import { runSync, useSyncState } from "../lib/syncStore.ts";

export function SyncStatus() {
  const meta = useLiveQuery(() => db.meta.get("sync"), []) ?? EMPTY_META;
  const ui = useSyncState();
  const storedError = meta.lastErrorCode ? (SYNC_ERROR_MESSAGES[meta.lastErrorCode as SyncErrorCode] ?? null) : null;
  const message = ui.message ?? storedError;
  const isError = ui.message ? ui.error : Boolean(storedError);
  return (
    <section className="sync" aria-label="Sincronização">
      <p>
        Última sincronização: <strong data-testid="last-sync">{formatDateTime(meta.lastSuccessAt)}</strong>
      </p>
      <button type="button" className="btn" onClick={() => void runSync()} disabled={ui.busy}>
        {ui.busy ? "A sincronizar…" : "Atualizar receitas"}
      </button>
      {message && (
        <p role={isError ? "alert" : "status"} className={isError ? "msg msg-error" : "msg"}>
          {isError ? "Erro: " : ""}
          {message}
        </p>
      )}
    </section>
  );
}
