import Dexie, { type EntityTable } from "dexie";
import type { Recipe } from "@mybimby/recipe-contract";
import type { TimerState } from "./timer.ts";

/** Pairing settings. The token row exists only if the user consented to keep it on this device. */
export interface SettingRow {
  key: "apiBase" | "token";
  value: string;
}

/** A verified catalog version (private content, never in the service-worker cache). */
export interface CatalogRow {
  version: string;
  sha256: string;
  recipes: Recipe[];
  storedAt: number;
}

export interface SyncMetaRow {
  key: "sync";
  activeVersion: string | null;
  lastSuccessAt: number | null;
  lastAttemptAt: number | null;
  lastErrorCode: string | null;
}

export interface FavoriteRow {
  recipeId: string;
  addedAt: number;
}

export type SessionStatus = "active" | "finished" | "abandoned";

/** A cooking session pins the exact recipe revision it started with (snapshot). */
export interface CookingSession {
  id: string;
  recipeId: string;
  recipeRevision: number;
  catalogVersion: string | null;
  recipe: Recipe;
  status: SessionStatus;
  phase: "checklist" | "steps";
  stepId: string | null;
  checkedIngredientIds: string[];
  timers: Record<string, TimerState>;
  startedAt: number;
  updatedAt: number;
  endedAt: number | null;
}

export class MyBimbyDb extends Dexie {
  settings!: EntityTable<SettingRow, "key">;
  catalogs!: EntityTable<CatalogRow, "version">;
  meta!: EntityTable<SyncMetaRow, "key">;
  favorites!: EntityTable<FavoriteRow, "recipeId">;
  sessions!: EntityTable<CookingSession, "id">;

  constructor(name = "mybimby") {
    super(name);
    // Schema history. Never edit a released version: add a new one with an upgrade function.
    this.version(1).stores({
      settings: "key",
      catalogs: "version",
      meta: "key",
      favorites: "recipeId",
      sessions: "id, recipeId, status, updatedAt",
    });
  }
}

export const db = new MyBimbyDb();

export const EMPTY_META: SyncMetaRow = {
  key: "sync",
  activeVersion: null,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastErrorCode: null,
};

export async function getMeta(database: MyBimbyDb = db): Promise<SyncMetaRow> {
  return (await database.meta.get("sync")) ?? EMPTY_META;
}

export async function getActiveCatalog(database: MyBimbyDb = db): Promise<CatalogRow | undefined> {
  const meta = await getMeta(database);
  return meta.activeVersion ? database.catalogs.get(meta.activeVersion) : undefined;
}
