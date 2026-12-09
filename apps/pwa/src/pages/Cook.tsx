import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Step } from "@mybimby/recipe-contract";
import { type CookingSession, db, getActiveCatalog } from "../lib/db.ts";
import { formatAmount, formatDuration, formatMode, formatSpeed, formatTemperature } from "../lib/format.ts";
import { href, navigate } from "../lib/router.ts";
import { finishSession, goToStep, restartSession, setTimer, stepIndex, toggleIngredient } from "../lib/sessions.ts";
import { WAKE_LOCK_TEXT, useWakeLock } from "../lib/useWakeLock.ts";
import { ConfirmButton } from "../components/ConfirmButton.tsx";
import { StepTimer } from "../components/StepTimer.tsx";

const KIND_LABEL: Record<Step["kind"], string> = { manual: "Passo manual", machine: "Na Bimby", wait: "Espera" };

function timerSeconds(step: Step): number | null {
  if (step.kind === "wait") return step.durationSeconds ?? null;
  const op = step.operation;
  if (!op || op.mode === "turbo" || op.durationSeconds === null || op.durationSeconds < 1) return null;
  return op.durationSeconds;
}

function MachineSettings({ step }: { step: Step }) {
  const op = step.operation;
  if (!op) return null;
  return (
    <section className="machine" aria-label="Programação da Bimby">
      <dl className="machine-grid">
        <div>
          <dt>Tempo</dt>
          <dd>{op.durationSeconds === null ? "Sem tempo indicado" : formatDuration(op.durationSeconds)}</dd>
        </div>
        <div>
          <dt>Temperatura</dt>
          <dd>{formatTemperature(op.temperature)}</dd>
        </div>
        <div>
          <dt>Velocidade</dt>
          <dd>{formatSpeed(op.speed)}</dd>
        </div>
        <div>
          <dt>Sentido</dt>
          <dd>{op.reverse ? "⟲ Inverso" : "Normal"}</dd>
        </div>
        {op.mode !== "standard" && (
          <div>
            <dt>Modo</dt>
            <dd>{formatMode(op)}</dd>
          </div>
        )}
      </dl>
      <p className="muted small">Indicação original: {op.sourceSettingText}</p>
    </section>
  );
}

function Checklist({ session }: { session: CookingSession }) {
  // Optimistic local state so the checkbox reacts instantly; every change is persisted immediately.
  const [checked, setChecked] = useState(() => new Set(session.checkedIngredientIds));
  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    void toggleIngredient(session, id);
  };
  const r = session.recipe;
  return (
    <section className="stack" aria-labelledby="separar">
      <h2 id="separar">Separa os ingredientes</h2>
      <ul className="plain checklist">
        {r.ingredients.map((i) => (
          <li key={i.id}>
            <label className="check check-lg">
              <input type="checkbox" checked={checked.has(i.id)} onChange={() => toggle(i.id)} />
              <span>
                <strong className="qty">{formatAmount(i.amount)}</strong> {i.name}
                {i.note && <span className="muted">, {i.note}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {r.accessories.length > 0 && (
        <p>
          <strong>Acessórios:</strong> {r.accessories.join(", ")}
        </p>
      )}
      <p className="muted">
        {checked.size} de {r.ingredients.length} ingredientes prontos
      </p>
    </section>
  );
}

function StepView({ session, index }: { session: CookingSession; index: number }) {
  const r = session.recipe;
  const step = r.steps[index]!;
  const ingredientById = new Map(r.ingredients.map((i) => [i.id, i]));
  const seconds = timerSeconds(step);
  return (
    <section className="stack step" aria-labelledby="passo-titulo">
      <p className="step-count" id="passo-titulo">
        Passo {index + 1} de {r.steps.length} · {KIND_LABEL[step.kind]}
      </p>
      {step.ingredientUses.length > 0 && (
        <ul className="plain uses">
          {step.ingredientUses.map((u) => {
            const ing = ingredientById.get(u.ingredientId);
            if (!ing) return null;
            return (
              <li key={u.ingredientId}>
                <strong className="qty qty-lg">{formatAmount(u.amount ?? ing.amount)}</strong> {ing.name}
              </li>
            );
          })}
        </ul>
      )}
      <p className="instruction">{step.instruction}</p>
      {step.warnings.length > 0 && (
        <div className="warning" role="note">
          {step.warnings.map((w) => (
            <p key={w}>
              <strong>⚠ Atenção:</strong> {w}
            </p>
          ))}
        </div>
      )}
      <MachineSettings step={step} />
      {step.accessories.length > 0 && (
        <p>
          <strong>Acessórios:</strong> {step.accessories.join(", ")}
        </p>
      )}
      {seconds !== null && (
        <StepTimer key={step.id} durationSeconds={seconds} state={session.timers[step.id]} onChange={(t) => void setTimer(session, step.id, t)} />
      )}
    </section>
  );
}

export function Cook({ sessionId }: { sessionId: string }) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId], null);
  const catalog = useLiveQuery(() => getActiveCatalog(), []);
  const isActive = session?.status === "active";
  const wake = useWakeLock(Boolean(isActive));

  if (session === null) return <p>A carregar…</p>;
  if (!session) {
    return (
      <div className="stack">
        <h1>Sessão não encontrada</h1>
        <a href={href.library()}>Voltar às receitas</a>
      </div>
    );
  }
  if (!isActive) {
    return (
      <div className="stack">
        <h1>{session.recipe.title}</h1>
        <p role="status">{session.status === "finished" ? "Receita terminada. Bom apetite!" : "Esta sessão foi encerrada."}</p>
        <a className="btn btn-primary" href={href.recipe(session.recipeId)}>
          Ver receita
        </a>
        <a href={href.library()}>Voltar às receitas</a>
      </div>
    );
  }

  const index = stepIndex(session);
  const total = session.recipe.steps.length;
  const latest = catalog?.recipes.find((r) => r.id === session.recipeId);
  const newer = latest && latest.revision !== session.recipeRevision;

  return (
    <div className="stack cook">
      <header className="stack-sm">
        <a href={href.recipe(session.recipeId)}>← Sair (a sessão fica guardada)</a>
        <h1>{session.recipe.title}</h1>
        {newer && (
          <p className="msg" role="status">
            Existe uma revisão mais recente desta receita. Esta sessão continua com a revisão {session.recipeRevision}; recomeça para usar a nova.
          </p>
        )}
        <p className={`wake wake-${wake}`} data-testid="wake-status">
          {WAKE_LOCK_TEXT[wake]}
        </p>
      </header>

      {index === -1 ? <Checklist session={session} /> : <StepView session={session} index={index} />}

      <nav className="cook-nav" aria-label="Navegação dos passos">
        <button type="button" className="btn btn-nav" disabled={index === -1} onClick={() => void goToStep(session, index - 1)}>
          ← Anterior
        </button>
        {index < total - 1 ? (
          <button type="button" className="btn btn-nav btn-primary" onClick={() => void goToStep(session, index + 1)}>
            {index === -1 ? "Começar passos →" : "Seguinte →"}
          </button>
        ) : (
          <ConfirmButton
            className="btn-nav"
            label="Terminar receita"
            confirmLabel="Sim, terminar"
            description="Terminar esta receita? O progresso desta sessão fica no histórico."
            onConfirm={async () => {
              await finishSession(session.id);
            }}
          />
        )}
      </nav>

      <ConfirmButton
        label="Recomeçar do início"
        confirmLabel="Sim, recomeçar"
        description="Recomeçar apaga o progresso desta sessão (passo atual, ingredientes marcados e temporizadores)."
        danger
        onConfirm={async () => {
          const fresh = latest ?? session.recipe;
          const s = await restartSession(session.id, fresh, latest ? (catalog?.version ?? null) : session.catalogVersion);
          navigate(href.cook(s.id));
        }}
      />
    </div>
  );
}
