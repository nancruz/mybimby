import { useLiveQuery } from "dexie-react-hooks";
import { getActiveCatalog } from "../lib/db.ts";
import { formatAmount, formatTotalTime } from "../lib/format.ts";
import { href, navigate } from "../lib/router.ts";
import { activeSessionFor, startOrResume } from "../lib/sessions.ts";
import { isLinkedImage } from "@mybimby/recipe-contract";
import { licenseLabel } from "../lib/images.ts";
import { FavoriteButton } from "../components/FavoriteButton.tsx";
import { RecipeHero } from "../components/RecipeHero.tsx";
import { IconChevronLeft, IconChevronRight, IconClock, IconPeople } from "../components/Icons.tsx";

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
      <a className="back" href={href.library()}>
        <IconChevronLeft />
        Receitas
      </a>
      <div className="panel stack">
        <RecipeHero id={recipe.id} category={recipe.category} image={recipe.image} />
        <header className="stack-sm">
          <p className="eyebrow">{recipe.category}</p>
          <h1>{recipe.title}</h1>
          {recipe.origin === "adapted" && (
            <p className="warning" role="note">Receita adaptada · {recipe.tested === true ? "Testada" : "Não testada"}</p>
          )}
          <div className="meta-row">
            <ul className="plain meta">
              {recipe.totalTimeSeconds !== null && (
                <li>
                  <IconClock />
                  {formatTotalTime(recipe.totalTimeSeconds)}
                </li>
              )}
              {recipe.servings !== null && (
                <li>
                  <IconPeople />
                  {recipe.servings} {recipe.servings === 1 ? "pessoa" : "pessoas"}
                </li>
              )}
            </ul>
            <FavoriteButton recipeId={recipe.id} title={recipe.title} />
          </div>
          {recipe.tags.length > 0 && (
            <ul className="plain tags" aria-label="Etiquetas">
              {recipe.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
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
            <a className="btn btn-primary btn-lg btn-block" href={href.cook(active.id)}>
              Continuar a cozinhar
              <IconChevronRight />
            </a>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              onClick={async () => {
                const s = await startOrResume(recipe, catalog?.version ?? null);
                navigate(href.cook(s.id));
              }}
            >
              Começar a cozinhar
              <IconChevronRight />
            </button>
          )}
        </div>
      </div>

      <section aria-labelledby="ingredientes" className="card">
        <h2 id="ingredientes">Ingredientes</h2>
        <ul className="plain ingredients">
          {recipe.ingredients.map((i) => (
            <li key={i.id}>
              <strong className="qty">{formatAmount(i.amount)}</strong> {i.name}
              {i.note && <span className="muted">, {i.note}</span>}
            </li>
          ))}
        </ul>
      </section>

      {recipe.accessories.length > 0 && (
        <section aria-labelledby="acessorios" className="card">
          <h2 id="acessorios">Acessórios</h2>
          <ul>
            {recipe.accessories.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="passos" className="card">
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
        {recipe.image && isLinkedImage(recipe.image) && (
          <p className="muted" data-testid="photo-credit">
            Foto: da{" "}
            <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">
              fonte original
            </a>
          </p>
        )}
        {recipe.image && !isLinkedImage(recipe.image) && (
          <p className="muted" data-testid="photo-credit">
            Foto:{" "}
            {recipe.image.credit.url ? (
              <a href={recipe.image.credit.url} target="_blank" rel="noopener noreferrer">
                {recipe.image.credit.author}
              </a>
            ) : (
              recipe.image.credit.author
            )}{" "}
            · {licenseLabel(recipe.image)}
          </p>
        )}
      </section>
    </article>
  );
}
