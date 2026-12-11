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
import { RecipeHero } from "../components/RecipeHero.tsx";
import { IconChevronLeft, IconChevronRight, IconClock, IconGauge, IconPeople, IconReverse, IconThermometer, IconTimer, IconWarning } from "../components/Icons.tsx";

const KIND_LABEL: Record<Step["kind"], string> = { manual: "Passo manual", machine: "Na Bimby", wait: "Espera" };

function timerSeconds(step: Step): number | null {
  if (step.kind === "wait") return step.durationSeconds ?? null;
  const op = step.operation;
  if (!op || op.mode === "turbo" || op.durationSeconds === null || op.durationSeconds < 1) return null;
  return op.durationSeconds;
}

function MachineSettings({ step, adapted }: { step: Step; adapted: boolean }) {
  const op = step.operation;
  if (!op) return null;
  return (
    <section className="machine" aria-label="Programação da Bimby">
      <dl className="tiles">
        <div className="tile">
          <dt>
            <IconTimer />
            Tempo
          </dt>
          <dd className={op.durationSeconds === null ? "tile-value tile-value-sm" : "tile-value"}>{op.durationSeconds === null ? "Sem tempo indicado" : formatDuration(op.durationSeconds)}</dd>
        </div>
        <div className="tile">
          <dt>
            <IconThermometer />
            Temperatura
          </dt>
          <dd className={op.temperature.kind === "none" ? "tile-value tile-value-sm" : "tile-value"}>{formatTemperature(op.temperature)}</dd>
        </div>
        <div className="tile">
          <dt>
            <IconGauge />
            Velocidade
          </dt>
          <dd className={op.speed.kind === "progressive" ? "tile-value tile-value-sm" : "tile-value"}>{formatSpeed(op.speed)}</dd>
        </div>
      </dl>
      <dl className="chips">
        <div className={op.reverse ? "chip chip-alert" : "chip"}>
          <dt>Sentido</dt>
          <dd>
            {op.reverse && <IconReverse />}
            {op.reverse ? "Inverso" : "Normal"}
          </dd>
        </div>
        {op.mode !== "standard" && (
          <div className="chip chip-alert">
            <dt>Modo</dt>
            <dd>{formatMode(op)}</dd>
          </div>
        )}
      </dl>
      <p className="muted small">{adapted ? "Programação proposta" : "Indicação original"}: {op.sourceSettingText}</p>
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
    <section className="stack checklist-section" aria-labelledby="separar">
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
      <p className={`kind kind-${step.kind}`}>{KIND_LABEL[step.kind]}</p>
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
              <IconWarning />
              <span>
                <strong>Atenção:</strong> {w}
              </span>
            </p>
          ))}
        </div>
      )}
      <MachineSettings step={step} adapted={r.origin === "adapted"} />
      {step.accessories.length > 0 && (
        <p className="muted">
          <strong>Acessórios:</strong> {step.accessories.join(", ")}
        </p>
      )}
      {seconds !== null && (
        <StepTimer key={step.id} durationSeconds={seconds} state={session.timers[step.id]} onChange={(t) => void setTimer(session, step.id, t)} />
      )}
    </section>
  );
}

function Progress({ index, total }: { index: number; total: number }) {
  const done = index + 1;
  const pct = index === -1 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="progress">
      <div className="progress-head">
        <p className="step-count" id="passo-titulo">
          {index === -1 ? `Preparação · ${total} passos` : `Passo ${done} de ${total}`}
        </p>
        <span className="progress-pct" aria-hidden="true">
          {pct}%
        </span>
      </div>
      <div className="segments" role="progressbar" aria-label="Progresso da receita" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.max(done, 0)}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < done ? "seg seg-done" : i === done ? "seg seg-next" : "seg"} />
        ))}
      </div>
    </div>
  );
}

function IngredientsPanel({ session }: { session: CookingSession }) {
  const r = session.recipe;
  return (
    <section className="ingredients-panel" id="ingredientes-painel" aria-label="Ingredientes">
      <ul className="plain">
        {r.ingredients.map((i) => (
          <li key={i.id}>
            <strong className="qty">{formatAmount(i.amount)}</strong> {i.name}
            {i.note && <span className="muted">, {i.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Cook({ sessionId }: { sessionId: string }) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId], null);
  const catalog = useLiveQuery(() => getActiveCatalog(), []);
  const isActive = session?.status === "active";
  const wake = useWakeLock(Boolean(isActive));
  const [showIngredients, setShowIngredients] = useState(false);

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
      <div className="stack panel">
        <RecipeHero id={session.recipeId} category={session.recipe.category} image={session.recipe.image} />
        <h1>{session.recipe.title}</h1>
        <p role="status" className="lead">
          {session.status === "finished" ? "Receita terminada. Bom apetite!" : "Esta sessão foi encerrada."}
        </p>
        <a className="btn btn-primary btn-lg" href={href.recipe(session.recipeId)}>
          Ver receita
        </a>
        <a className="btn btn-ghost" href={href.library()}>
          Voltar às receitas
        </a>
      </div>
    );
  }

  const r = session.recipe;
  const index = stepIndex(session);
  const total = r.steps.length;
  const latest = catalog?.recipes.find((x) => x.id === session.recipeId);
  const newer = latest && latest.revision !== session.recipeRevision;

  return (
    <div className="stack cook">
      <a className="back" href={href.recipe(session.recipeId)}>
        <IconChevronLeft />
        Sair (a sessão fica guardada)
      </a>

      <div className="panel stack">
        <RecipeHero id={r.id} category={r.category} image={r.image} />
        <header className="stack-sm">
          <h1>{r.title}</h1>
          {r.origin === "adapted" && (
            <p className="warning" role="note">Receita adaptada · {r.tested === true ? "Testada" : "Não testada"}</p>
          )}
          <div className="meta-row">
            <ul className="plain meta">
              {r.totalTimeSeconds !== null && (
                <li>
                  <IconClock />
                  {formatDuration(r.totalTimeSeconds)}
                </li>
              )}
              {r.servings !== null && (
                <li>
                  <IconPeople />
                  {r.servings} {r.servings === 1 ? "pessoa" : "pessoas"}
                </li>
              )}
            </ul>
            {index !== -1 && (
              <button type="button" className="btn btn-pill" aria-expanded={showIngredients} aria-controls="ingredientes-painel" onClick={() => setShowIngredients((v) => !v)}>
                Ingredientes
              </button>
            )}
          </div>
          {index !== -1 && showIngredients && <IngredientsPanel session={session} />}
          {newer && (
            <p className="msg" role="status">
              Existe uma revisão mais recente desta receita. Esta sessão continua com a revisão {session.recipeRevision}; recomeça para usar a nova.
            </p>
          )}
        </header>

        <hr className="divider" />
        <Progress index={index} total={total} />

        {index === -1 ? <Checklist session={session} /> : <StepView session={session} index={index} />}

        <nav className="cook-nav" aria-label="Navegação dos passos">
          <button type="button" className="btn btn-nav btn-ghost" disabled={index === -1} onClick={() => void goToStep(session, index - 1)}>
            <IconChevronLeft />
            Anterior
          </button>
          {index < total - 1 ? (
            <button type="button" className="btn btn-nav btn-primary" onClick={() => void goToStep(session, index + 1)}>
              {index === -1 ? "Começar passos" : "Próximo passo"}
              <IconChevronRight />
            </button>
          ) : (
            <ConfirmButton
              className="btn-nav btn-primary"
              label="Terminar receita"
              confirmLabel="Sim, terminar"
              description="Terminar esta receita? O progresso desta sessão fica no histórico."
              onConfirm={async () => {
                await finishSession(session.id);
              }}
            />
          )}
        </nav>
      </div>

      <p className={`wake wake-${wake}`} data-testid="wake-status">
        {WAKE_LOCK_TEXT[wake]}
      </p>

      <ConfirmButton
        className="btn-ghost"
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
