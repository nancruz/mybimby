import { canonicalJson, type Recipe } from "@mybimby/recipe-contract";
import { MyBimbyDb } from "../lib/db.ts";
import { sha256Hex } from "../lib/sync.ts";

import soupJson from "../../../../recipes/creme-de-cenoura-exemplo.json";
import breadJson from "../../../../recipes/pao-simples-exemplo.json";

export const soup = (): Recipe => structuredClone(soupJson) as Recipe;
export const bread = (): Recipe => structuredClone(breadJson) as Recipe;

let n = 0;
export const freshDb = () => new MyBimbyDb(`test-${Date.now()}-${n++}`);

export async function buildRemote(recipes: Recipe[]) {
  const sorted = [...recipes].sort((a, b) => a.id.localeCompare(b.id));
  const catalogJson = canonicalJson({ schemaVersion: 1, recipes: sorted });
  const sha = await sha256Hex(catalogJson);
  const version = sha.slice(0, 16);
  const manifest = { schemaVersion: 1, catalogVersion: version, catalogUrl: `releases/${version}/catalog.json`, catalogSha256: sha, recipeCount: sorted.length };
  return { manifest, catalogJson, version };
}

export const TOKEN = "test-token-0123456789abcdefghijklmnop";

/** Fake fetch that serves a manifest + catalog and enforces the bearer token. */
export function fakeFetch(files: Record<string, string>, opts: { token?: string; fail?: "network" | number } = {}) {
  const calls: { url: string; auth: string | null }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const auth = new Headers(init?.headers).get("Authorization");
    calls.push({ url, auth });
    if (opts.fail === "network") throw new TypeError("Failed to fetch");
    if (typeof opts.fail === "number") return new Response("{}", { status: opts.fail });
    if (auth !== `Bearer ${opts.token ?? TOKEN}`) return new Response("{}", { status: 403 });
    const path = new URL(url).pathname.slice(1);
    return path in files ? new Response(files[path], { status: 200 }) : new Response("{}", { status: 404 });
  }) as typeof fetch;
  return Object.assign(fn, { calls });
}
