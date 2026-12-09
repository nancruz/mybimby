import { type Catalog, isCatalogManifest, validateCatalog } from "@mybimby/recipe-contract";
import { type MyBimbyDb, db, getMeta } from "./db.ts";

export type SyncErrorCode =
  | "offline"
  | "not_found"
  | "server"
  | "invalid_manifest"
  | "hash_mismatch"
  | "invalid_catalog"
  | "storage";

export class SyncError extends Error {
  readonly code: SyncErrorCode;
  constructor(code: SyncErrorCode) {
    super(code);
    this.code = code;
  }
}

/** pt-PT messages. Never include server bodies. */
export const SYNC_ERROR_MESSAGES: Record<SyncErrorCode, string> = {
  offline: "Sem ligação. A biblioteca guardada continua disponível.",
  not_found: "O catálogo não foi encontrado no site.",
  server: "O site respondeu com um erro. Tenta mais tarde.",
  invalid_manifest: "O servidor devolveu um índice de catálogo inválido. Nada foi alterado.",
  hash_mismatch: "O catálogo descarregado está corrompido (verificação falhou). Nada foi alterado.",
  invalid_catalog: "O catálogo descarregado não é válido. Nada foi alterado.",
  storage: "Não foi possível guardar o catálogo neste dispositivo. A biblioteca anterior foi mantida.",
};

export type SyncResult =
  | { status: "updated"; version: string; recipeCount: number }
  | { status: "unchanged"; version: string };

/**
 * The catalog is built from recipes/ and published with the app itself (same origin, GitHub Pages),
 * so no credentials are needed. The base is relative to the deployed app (Vite base "./").
 */
export const CATALOG_BASE = `${import.meta.env.BASE_URL}catalog`;

export interface SyncDeps {
  fetch: typeof fetch;
  catalogBase: string;
  db: MyBimbyDb;
  now: () => number;
}

const defaultDeps = (): SyncDeps => ({ fetch: globalThis.fetch.bind(globalThis), catalogBase: CATALOG_BASE, db, now: Date.now });

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function get(deps: SyncDeps, url: string): Promise<Response> {
  let res: Response;
  try {
    res = await deps.fetch(url, {
      method: "GET",
      // Always ask the network: the manifest changes on every deploy that touches recipes.
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new SyncError("offline");
  }
  if (res.status === 404) throw new SyncError("not_found");
  if (!res.ok) throw new SyncError("server");
  return res;
}

/**
 * Downloads and verifies the catalog, then atomically switches the active version.
 * Any failure leaves the previous library untouched.
 */
export async function syncCatalog(partial: Partial<SyncDeps> = {}): Promise<SyncResult> {
  const deps = { ...defaultDeps(), ...partial };
  const database = deps.db;
  const attemptAt = deps.now();
  try {
    const base = deps.catalogBase.replace(/\/+$/, "");
    const manifestRes = await get(deps, `${base}/manifest.json`);
    let manifest: unknown;
    try {
      manifest = await manifestRes.json();
    } catch {
      throw new SyncError("invalid_manifest");
    }
    if (!isCatalogManifest(manifest)) throw new SyncError("invalid_manifest");

    const meta = await getMeta(database);
    if (meta.activeVersion === manifest.catalogVersion && (await database.catalogs.get(manifest.catalogVersion))) {
      await database.meta.put({ ...meta, lastAttemptAt: attemptAt, lastSuccessAt: deps.now(), lastErrorCode: null });
      return { status: "unchanged", version: manifest.catalogVersion };
    }

    const catalogRes = await get(deps, `${base}/${manifest.catalogUrl}`);
    let text: string;
    try {
      text = await catalogRes.text();
    } catch {
      throw new SyncError("offline");
    }
    if ((await sha256Hex(text)) !== manifest.catalogSha256) throw new SyncError("hash_mismatch");

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new SyncError("invalid_catalog");
    }
    const checked = validateCatalog(data);
    if (!checked.ok || checked.catalog!.recipes.length !== manifest.recipeCount) throw new SyncError("invalid_catalog");
    const catalog: Catalog = checked.catalog!;
    const version = manifest.catalogVersion;
    const sha256 = manifest.catalogSha256;

    try {
      await database.transaction("rw", database.catalogs, database.meta, async () => {
        await database.catalogs.put({ version, sha256, recipes: catalog.recipes, storedAt: deps.now() });
        const current = await getMeta(database);
        await database.meta.put({ ...current, activeVersion: version, lastAttemptAt: attemptAt, lastSuccessAt: deps.now(), lastErrorCode: null });
        // Sessions keep their own pinned snapshot, so older catalog versions can be dropped.
        await database.catalogs.where("version").notEqual(version).delete();
      });
    } catch {
      throw new SyncError("storage");
    }
    return { status: "updated", version, recipeCount: catalog.recipes.length };
  } catch (e) {
    const code: SyncErrorCode = e instanceof SyncError ? e.code : "server";
    try {
      const meta = await getMeta(database);
      await database.meta.put({ ...meta, lastAttemptAt: attemptAt, lastErrorCode: code });
    } catch {
      // Storage unavailable; nothing else to record.
    }
    throw e instanceof SyncError ? e : new SyncError("server");
  }
}
