import { validateRecipe } from "@mybimby/recipe-contract";
import { type CookingSession, type FavoriteRow, type MyBimbyDb, db } from "./db.ts";

export const BACKUP_FORMAT = "mybimby-personal-state";
export const BACKUP_VERSION = 1;

/** Personal state only. Pairing settings and credentials are never exported. */
export interface PersonalStateBackup {
  format: typeof BACKUP_FORMAT;
  formatVersion: typeof BACKUP_VERSION;
  exportedAt: string;
  favorites: FavoriteRow[];
  sessions: CookingSession[];
}

export async function exportPersonalState(now = new Date(), database: MyBimbyDb = db): Promise<PersonalStateBackup> {
  const [favorites, sessions] = await Promise.all([database.favorites.toArray(), database.sessions.toArray()]);
  return { format: BACKUP_FORMAT, formatVersion: BACKUP_VERSION, exportedAt: now.toISOString(), favorites, sessions };
}

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length < 200;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function checkFavorite(v: unknown): FavoriteRow {
  if (!isObj(v) || !isStr(v.recipeId) || !isNum(v.addedAt)) throw new BackupError("Favorito inválido.");
  return { recipeId: v.recipeId, addedAt: v.addedAt };
}

function checkTimers(v: unknown): CookingSession["timers"] {
  if (!isObj(v)) throw new BackupError("Temporizadores inválidos.");
  const out: CookingSession["timers"] = {};
  for (const [k, t] of Object.entries(v)) {
    if (!isObj(t) || !isNum(t.durationMs) || !isNum(t.remainingMs) || !["idle", "running", "paused"].includes(t.status as string) || !(t.endsAt === null || isNum(t.endsAt))) {
      throw new BackupError("Temporizador inválido.");
    }
    out[k] = { durationMs: t.durationMs, remainingMs: t.remainingMs, status: t.status as "idle", endsAt: t.endsAt as number | null };
  }
  return out;
}

function checkSession(v: unknown): CookingSession {
  if (!isObj(v)) throw new BackupError("Sessão inválida.");
  const recipe = validateRecipe(v.recipe);
  if (!recipe.ok || !recipe.recipe) throw new BackupError("Sessão com receita inválida.");
  const r = recipe.recipe;
  if (!isStr(v.id) || v.recipeId !== r.id || v.recipeRevision !== r.revision) throw new BackupError("Sessão inconsistente.");
  if (!["active", "finished", "abandoned"].includes(v.status as string)) throw new BackupError("Estado de sessão inválido.");
  if (v.phase !== "checklist" && v.phase !== "steps") throw new BackupError("Fase de sessão inválida.");
  if (!(v.stepId === null || (isStr(v.stepId) && r.steps.some((s) => s.id === v.stepId)))) throw new BackupError("Passo inválido.");
  if (!Array.isArray(v.checkedIngredientIds) || !v.checkedIngredientIds.every((id) => r.ingredients.some((i) => i.id === id))) {
    throw new BackupError("Lista de ingredientes inválida.");
  }
  if (!isNum(v.startedAt) || !isNum(v.updatedAt) || !(v.endedAt === null || isNum(v.endedAt))) throw new BackupError("Datas inválidas.");
  if (!(v.catalogVersion === null || isStr(v.catalogVersion))) throw new BackupError("Versão inválida.");
  return {
    id: v.id,
    recipeId: r.id,
    recipeRevision: r.revision,
    catalogVersion: v.catalogVersion as string | null,
    recipe: r,
    status: v.status as CookingSession["status"],
    phase: v.phase,
    stepId: v.stepId as string | null,
    checkedIngredientIds: v.checkedIngredientIds as string[],
    timers: checkTimers(v.timers),
    startedAt: v.startedAt,
    updatedAt: v.updatedAt,
    endedAt: v.endedAt as number | null,
  };
}

/** Parses and validates a backup file. Unknown fields (including any credential) are dropped. */
export function parseBackup(text: string): PersonalStateBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("O ficheiro não é JSON válido.");
  }
  if (!isObj(data) || data.format !== BACKUP_FORMAT) throw new BackupError("Não é uma cópia de segurança do MyBimby.");
  if (data.formatVersion !== BACKUP_VERSION) throw new BackupError("Versão de cópia de segurança não suportada.");
  if (!Array.isArray(data.favorites) || !Array.isArray(data.sessions)) throw new BackupError("Estrutura inválida.");
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
    favorites: data.favorites.map(checkFavorite),
    sessions: data.sessions.map(checkSession),
  };
}

export interface ImportSummary {
  favoritesAdded: number;
  sessionsAdded: number;
  skipped: number;
}

/** What an import would do, without writing (shown to the user before confirming). */
export async function planImport(backup: PersonalStateBackup, database: MyBimbyDb = db): Promise<ImportSummary> {
  return applyImport(backup, database, true);
}

/** Merges without ever overwriting: existing favorites/sessions and conflicting active sessions are skipped. */
export async function importPersonalState(backup: PersonalStateBackup, database: MyBimbyDb = db): Promise<ImportSummary> {
  return applyImport(backup, database, false);
}

async function applyImport(backup: PersonalStateBackup, database: MyBimbyDb, dryRun: boolean): Promise<ImportSummary> {
  return database.transaction(dryRun ? "r" : "rw", database.favorites, database.sessions, async () => {
    const summary: ImportSummary = { favoritesAdded: 0, sessionsAdded: 0, skipped: 0 };
    for (const f of backup.favorites) {
      if (await database.favorites.get(f.recipeId)) summary.skipped++;
      else {
        if (!dryRun) await database.favorites.add(f);
        summary.favoritesAdded++;
      }
    }
    const activeRecipes = new Set((await database.sessions.where("status").equals("active").toArray()).map((s) => s.recipeId));
    for (const s of backup.sessions) {
      const conflictActive = s.status === "active" && activeRecipes.has(s.recipeId);
      if (conflictActive || (await database.sessions.get(s.id))) summary.skipped++;
      else {
        if (!dryRun) await database.sessions.add(s);
        if (s.status === "active") activeRecipes.add(s.recipeId);
        summary.sessionsAdded++;
      }
    }
    return summary;
  });
}

/** Deletes downloaded recipes, including the recipe copies inside cooking sessions. Favorites stay. */
export async function clearLibrary(database: MyBimbyDb = db): Promise<void> {
  await database.transaction("rw", database.catalogs, database.meta, database.sessions, async () => {
    await database.catalogs.clear();
    await database.sessions.clear();
    await database.meta.delete("sync");
  });
}
