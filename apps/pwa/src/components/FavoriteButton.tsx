import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db.ts";

export function FavoriteButton({ recipeId, title }: { recipeId: string; title: string }) {
  const fav = useLiveQuery(() => db.favorites.get(recipeId), [recipeId]);
  const isFav = Boolean(fav);
  return (
    <button
      type="button"
      className="btn btn-icon"
      aria-pressed={isFav}
      aria-label={isFav ? `Remover ${title} dos favoritos` : `Adicionar ${title} aos favoritos`}
      onClick={() => (isFav ? db.favorites.delete(recipeId) : db.favorites.put({ recipeId, addedAt: Date.now() }))}
    >
      <span aria-hidden="true">{isFav ? "★" : "☆"}</span>
      <span className="btn-icon-text">{isFav ? "Favorita" : "Favoritar"}</span>
    </button>
  );
}
