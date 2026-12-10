import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveCatalog } from "../lib/db.ts";
import { categories, filterRecipes } from "../lib/search.ts";
import { formatTotalTime } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { useOnline } from "../lib/useOnline.ts";
import { FavoriteButton } from "../components/FavoriteButton.tsx";
import { SyncStatus } from "../components/SyncStatus.tsx";
import { RecipeHero } from "../components/RecipeHero.tsx";
import { IconChevronRight, IconClock } from "../components/Icons.tsx";

export function Library() {
  const catalog = useLiveQuery(() => getActiveCatalog(), [], null);
  const favorites = useLiveQuery(() => db.favorites.toArray(), []);
  const active = useLiveQuery(() => db.sessions.where("status").equals("active").toArray(), []) ?? [];
  const online = useOnline();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const recipes = useMemo(() => catalog?.recipes ?? [], [catalog]);
  const favSet = useMemo(() => new Set((favorites ?? []).map((f) => f.recipeId)), [favorites]);
  const shown = useMemo(() => filterRecipes(recipes, { query, category, favoritesOnly }, favSet), [recipes, query, category, favoritesOnly, favSet]);

  if (catalog === null) return <p>A carregar…</p>;

  return (
    <div className="stack">
      <header className="page-head">
        <p className="eyebrow">A tua cozinha</p>
        <h1>Receitas</h1>
      </header>

      {active.length > 0 && (
        <section aria-labelledby="em-curso" className="card card-accent">
          <h2 id="em-curso">Continuar a cozinhar</h2>
          <ul className="plain">
            {active.map((s) => (
              <li key={s.id}>
                <a className="btn btn-primary btn-block btn-split" href={href.cook(s.id)}>
                  <span>{s.recipe.title}</span>
                  <IconChevronRight />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!catalog ? (
        <section className="card" aria-labelledby="primeira">
          <h2 id="primeira">Ainda não há receitas neste dispositivo</h2>
          {!online ? (
            <p role="alert">Sem ligação à Internet. A primeira sincronização precisa de Internet; depois as receitas ficam disponíveis offline.</p>
          ) : (
            <p>A descarregar a biblioteca. Se não aparecer, carrega em “Atualizar receitas”.</p>
          )}
          <SyncStatus />
        </section>
      ) : (
        <>
          <div className="filters" role="search">
            <label className="field">
              <span>Pesquisar</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Título, etiqueta ou ingrediente" />
            </label>
            <label className="field">
              <span>Categoria</span>
              <select value={category ?? ""} onChange={(e) => setCategory(e.target.value || null)}>
                <option value="">Todas as categorias</option>
                {categories(recipes).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
              <span>Só favoritas</span>
            </label>
          </div>

          <p aria-live="polite" className="muted">
            {shown.length} de {recipes.length} receitas
          </p>
          <ul className="plain recipe-list">
            {shown.map((r) => (
              <li key={r.id} className="card recipe-item">
                <RecipeHero id={r.id} category={r.category} image={r.image} size="sm" />
                <div className="recipe-text">
                  <a className="recipe-link" href={href.recipe(r.id)}>
                    {r.title}
                  </a>
                  <p className="muted small meta-inline">
                    <span>{r.category}</span>
                    <span>
                      <IconClock />
                      {formatTotalTime(r.totalTimeSeconds)}
                    </span>
                  </p>
                </div>
                <FavoriteButton recipeId={r.id} title={r.title} />
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p>Nenhuma receita corresponde à pesquisa.</p>}
          <SyncStatus />
        </>
      )}
    </div>
  );
}
