import { useLiveQuery } from "dexie-react-hooks";
import { getActiveCatalog } from "../lib/db.ts";
import { formatAmount, formatTotalTime } from "../lib/format.ts";
import { href, navigate } from "../lib/router.ts";
import { activeSessionFor, startOrResume } from "../lib/sessions.ts";
import { FavoriteButton } from "../components/FavoriteButton.tsx";

export function RecipeDetail({ id }: { id: string }) {
  const catalog = useLiveQuery(() => getActiveCatalog(), [], null);
  const active = useLiveQuery(() => activeSessionFor(id), [id]);
  if (catalog === null) return <p>A carregar…</p>;
  const recipe = catalog?.recipes.find((r) => r.id === id);
  if (!recipe) {
    return (
      <div className="stack">
        <h1>Receita não encontrada</h1>
        <p>Esta receita não existe na biblioteca deste dispositivo.</p>
        <a href={href.library()}>Voltar às receitas</a>
      </div>
    );
  }
  const tm6 = recipe.compatibleModels.includes("TM6");
  const hasMachine = recipe.steps.some((s) => s.kind === "machine");

  return (
    <article className="stack">
      <a href={href.library()}>← Receitas</a>
      <header className="stack-sm">
        <h1>{recipe.title}</h1>
        <p className="muted">
          {recipe.category}
          {recipe.tags.length > 0 && ` · ${recipe.tags.join(", ")}`}
        </p>
        <FavoriteButton recipeId={recipe.id} title={recipe.title} />
      </header>

      <dl className="facts">
        <div>
          <dt>Doses</dt>
          <dd>{recipe.servings ?? "—"}</dd>
        </div>
        <div>
          <dt>Preparação</dt>
          <dd>{formatTotalTime(recipe.prepTimeSeconds)}</dd>
        </div>
        <div>
          <dt>Tempo total</dt>
          <dd>{formatTotalTime(recipe.totalTimeSeconds)}</dd>
        </div>
        <div>
          <dt>Modelo</dt>
          <dd>{tm6 ? "Compatível com TM6" : hasMachine ? "⚠ Compatibilidade com TM6 não confirmada" : "Sem passos na Bimby"}</dd>
        </div>
      </dl>

      <div className="row">
        {active ? (
          <a className="btn btn-primary btn-lg" href={href.cook(active.id)}>
            Continuar a cozinhar
          </a>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={async () => {
              const s = await startOrResume(recipe, catalog?.version ?? null);
              navigate(href.cook(s.id));
            }}
          >
            Começar a cozinhar
          </button>
        )}
      </div>

      <section aria-labelledby="ingredientes">
        <h2 id="ingredientes">Ingredientes</h2>
        <ul className="ingredients">
          {recipe.ingredients.map((i) => (
            <li key={i.id}>
              <strong className="qty">{formatAmount(i.amount)}</strong> {i.name}
              {i.note && <span className="muted">, {i.note}</span>}
            </li>
          ))}
        </ul>
      </section>

      {recipe.accessories.length > 0 && (
        <section aria-labelledby="acessorios">
          <h2 id="acessorios">Acessórios</h2>
          <ul>
            {recipe.accessories.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="passos">
        <h2 id="passos">Passos</h2>
        <ol className="steps-overview">
          {recipe.steps.map((s) => (
            <li key={s.id}>{s.instruction}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="fonte" className="card">
        <h2 id="fonte">Fonte</h2>
        <p>
          <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">
            {recipe.source.title ?? recipe.source.url}
          </a>
          {recipe.source.author && <> · {recipe.source.author}</>}
        </p>
        <p className="muted">
          Consultada em {recipe.source.retrievedAt} · revisão {recipe.revision}
        </p>
      </section>
    </article>
  );
}
