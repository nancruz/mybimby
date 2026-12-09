import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getPairing, isValidApiBase, savePairing, TOKEN_PATTERN, unpair } from "../lib/settings.ts";
import { runSync } from "../lib/syncStore.ts";
import { BackupError, type ImportSummary, type PersonalStateBackup, clearLibrary, exportPersonalState, importPersonalState, parseBackup, planImport } from "../lib/backup.ts";
import { ConfirmButton } from "../components/ConfirmButton.tsx";
import { SyncStatus } from "../components/SyncStatus.tsx";

function Pairing() {
  const pairing = useLiveQuery(() => getPairing(), []);
  const [apiBase, setApiBase] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [store, setStore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = apiBase ?? pairing?.apiBase ?? "";

  return (
    <section className="card stack" aria-labelledby="emparelhar">
      <h2 id="emparelhar">Emparelhamento</h2>
      <p data-testid="pairing-status">
        {!pairing?.token
          ? "Este dispositivo não está emparelhado."
          : pairing.tokenStored
            ? "Emparelhado. O código está guardado neste dispositivo."
            : "Emparelhado apenas nesta sessão. O código será pedido de novo ao reabrir a app."}
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!isValidApiBase(base)) return setError("Endereço inválido. Usa https:// (ou http://localhost em desenvolvimento).");
          if (!TOKEN_PATTERN.test(token.trim())) return setError("O código de acesso tem um formato inválido.");
          await savePairing(base, token.trim(), store);
          setToken("");
          await runSync();
        }}
      >
        <label className="field">
          <span>Endereço do servidor de receitas</span>
          <input type="url" inputMode="url" value={base} onChange={(e) => setApiBase(e.target.value)} required autoComplete="off" />
        </label>
        <label className="field">
          <span>Código de acesso deste dispositivo</span>
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} required />
        </label>
        <label className="check">
          <input type="checkbox" checked={store} onChange={(e) => setStore(e.target.checked)} />
          <span>
            Guardar o código neste dispositivo. O armazenamento do navegador não é um cofre seguro: quem tiver acesso ao dispositivo pode lê-lo. O código só permite ler receitas e pode ser revogado.
          </span>
        </label>
        {error && (
          <p role="alert" className="msg msg-error">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary">
          Emparelhar e sincronizar
        </button>
      </form>
    </section>
  );
}

function Backup() {
  const [pending, setPending] = useState<{ backup: PersonalStateBackup; plan: ImportSummary } | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  return (
    <section className="card stack" aria-labelledby="copia">
      <h2 id="copia">Cópia de segurança</h2>
      <p>Exporta favoritos, histórico e sessões em curso. O código de acesso nunca é incluído.</p>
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
        label="Desemparelhar dispositivo"
        confirmLabel="Sim, desemparelhar"
        description="Apaga o código de acesso deste dispositivo. As receitas já descarregadas continuam disponíveis até apagares a biblioteca."
        danger
        onConfirm={async () => {
          await unpair();
          setMessage("Dispositivo desemparelhado.");
        }}
      />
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
      <Pairing />
      <section className="card stack" aria-label="Estado da sincronização">
        <h2>Sincronização</h2>
        <SyncStatus />
      </section>
      <Backup />
      <Privacy />
      <section className="card stack" aria-labelledby="sobre">
        <h2 id="sobre">Sobre</h2>
        <p>MyBimby não controla a Bimby: programa sempre a máquina manualmente. Sem contas, sem voz e sem inteligência artificial na app.</p>
      </section>
    </div>
  );
}
