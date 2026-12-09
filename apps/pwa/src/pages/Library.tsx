import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveCatalog } from "../lib/db.ts";
import { categories, filterRecipes } from "../lib/search.ts";
import { formatTotalTime } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { getPairing } from "../lib/settings.ts";
import { useOnline } from "../lib/useOnline.ts";
import { FavoriteButton } from "../components/FavoriteButton.tsx";
import { SyncStatus } from "../components/SyncStatus.tsx";

export function Library() {
  const catalog = useLiveQuery(() => getActiveCatalog(), [], null);
  const favorites = useLiveQuery(() => db.favorites.toArray(), []);
  const active = useLiveQuery(() => db.sessions.where("status").equals("active").toArray(), []) ?? [];
  const pairing = useLiveQuery(() => getPairing(), []);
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
      <h1>Receitas</h1>

      {active.length > 0 && (
        <section aria-labelledby="em-curso" className="card card-accent">
          <h2 id="em-curso">Continuar a cozinhar</h2>
          <ul className="plain">
            {active.map((s) => (
              <li key={s.id}>
                <a className="btn btn-primary btn-block" href={href.cook(s.id)}>
                  {s.recipe.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!catalog ? (
        <section className="card" aria-labelledby="primeira">
          <h2 id="primeira">Ainda não há receitas neste dispositivo</h2>
          {!pairing?.token ? (
            <p>
              Para começar, abre <a href={href.settings()}>Definições</a>, introduz o código de acesso deste dispositivo e sincroniza.
            </p>
          ) : !online ? (
            <p role="alert">Sem ligação à Internet. A primeira sincronização precisa de Internet; depois as receitas ficam disponíveis offline.</p>
          ) : (
            <p>Carrega em “Atualizar receitas” para descarregar a biblioteca.</p>
          )}
          {pairing?.token && <SyncStatus />}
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
                <div>
                  <a className="recipe-link" href={href.recipe(r.id)}>
                    {r.title}
                  </a>
                  <p className="muted">
                    {r.category} · {formatTotalTime(r.totalTimeSeconds)}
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
