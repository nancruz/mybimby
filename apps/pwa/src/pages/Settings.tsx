import { useState } from "react";
import { BackupError, type ImportSummary, type PersonalStateBackup, clearLibrary, exportPersonalState, importPersonalState, parseBackup, planImport } from "../lib/backup.ts";
import { ConfirmButton } from "../components/ConfirmButton.tsx";
import { SyncStatus } from "../components/SyncStatus.tsx";

function Backup() {
  const [pending, setPending] = useState<{ backup: PersonalStateBackup; plan: ImportSummary } | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  return (
    <section className="card stack" aria-labelledby="copia">
      <h2 id="copia">Cópia de segurança</h2>
      <p>Exporta favoritos, histórico e sessões em curso.</p>
      <button
        type="button"
        className="btn"
        onClick={async () => {
          const data = await exportPersonalState();
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `mybimby-dados-${data.exportedAt.slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
          setMessage({ text: "Cópia exportada.", error: false });
        }}
      >
        Exportar dados pessoais
      </button>
      <label className="field">
        <span>Importar cópia de segurança</span>
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            setMessage(null);
            setPending(null);
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const backup = parseBackup(await file.text());
              setPending({ backup, plan: await planImport(backup) });
            } catch (err) {
              setMessage({ text: err instanceof BackupError ? err.message : "Não foi possível ler o ficheiro.", error: true });
            }
            e.target.value = "";
          }}
        />
      </label>
      {pending && (
        <div className="stack-sm">
          <p>
            Vai adicionar {pending.plan.favoritesAdded} favoritos e {pending.plan.sessionsAdded} sessões. {pending.plan.skipped} itens já existem e não serão substituídos.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const done = await importPersonalState(pending.backup);
                setPending(null);
                setMessage({ text: `Importado: ${done.favoritesAdded} favoritos, ${done.sessionsAdded} sessões (${done.skipped} ignorados).`, error: false });
              }}
            >
              Confirmar importação
            </button>
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={message.error ? "msg msg-error" : "msg"}>
          {message.text}
        </p>
      )}
    </section>
  );
}

function Privacy() {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="card stack" aria-labelledby="privacidade">
      <h2 id="privacidade">Privacidade</h2>
      <ConfirmButton
        label="Apagar biblioteca deste dispositivo"
        confirmLabel="Sim, apagar biblioteca"
        description="Apaga todas as receitas descarregadas e as sessões de cozinha (que contêm cópias das receitas). Os favoritos mantêm-se."
        danger
        onConfirm={async () => {
          await clearLibrary();
          setMessage("Biblioteca apagada deste dispositivo.");
        }}
      />
      {message && (
        <p role="status" className="msg">
          {message}
        </p>
      )}
    </section>
  );
}

export function Settings() {
  return (
    <div className="stack">
      <h1>Definições</h1>
      <section className="card stack" aria-label="Estado da sincronização">
        <h2>Sincronização</h2>
        <SyncStatus />
      </section>
      <Backup />
      <Privacy />
      <section className="card stack" aria-labelledby="sobre">
        <h2 id="sobre">Sobre</h2>
        <p>As receitas são públicas: fazem parte do site da app e qualquer pessoa com o endereço as pode ver. Os favoritos, o histórico e as sessões ficam só neste dispositivo.</p>
        <p>MyBimby não controla a Bimby: programa sempre a máquina manualmente. Sem contas, sem voz e sem inteligência artificial na app.</p>
      </section>
    </div>
  );
}
