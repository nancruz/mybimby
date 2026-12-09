import { describe, expect, it, vi } from "vitest";
import { getActiveCatalog, getMeta } from "./db.ts";
import { type SyncDeps, SyncError, syncCatalog as realSync } from "./sync.ts";
import { CATALOG_BASE_URL as API, bread, buildRemote, fakeFetch, freshDb, soup } from "../test/fixtures.ts";

const syncCatalog = (deps: Partial<SyncDeps>) => realSync({ catalogBase: API, ...deps });
const paired = async () => freshDb();

async function files(recipes = [soup(), bread()]) {
  const r = await buildRemote(recipes);
  return { remote: r, files: { "manifest.json": JSON.stringify(r.manifest), [r.manifest.catalogUrl]: r.catalogJson } };
}

describe("catalog sync", () => {
  it("downloads, verifies and activates the catalog published with the app, without credentials", async () => {
    const db = await paired();
    const { remote, files: f } = await files();
    const fetch = fakeFetch(f);
    const res = await syncCatalog({ db, fetch, now: () => 1234 });
    expect(res).toEqual({ status: "updated", version: remote.version, recipeCount: 2 });
    expect(fetch.calls.every((c) => c.init?.headers === undefined && c.init?.credentials === "omit" && c.init?.cache === "no-store")).toBe(true);
    expect(fetch.calls.map((c) => c.url)).toEqual([`${API}/manifest.json`, `${API}/${remote.manifest.catalogUrl}`]);
    const active = await getActiveCatalog(db);
    expect(active?.recipes.map((r) => r.id)).toEqual(["creme-de-cenoura-exemplo", "pao-simples-exemplo"]);
    expect((await getMeta(db)).lastSuccessAt).toBe(1234);
  });

  it("skips the download when the version is unchanged", async () => {
    const db = await paired();
    const { files: f } = await files();
    await syncCatalog({ db, fetch: fakeFetch(f) });
    const fetch = fakeFetch(f);
    expect((await syncCatalog({ db, fetch })).status).toBe("unchanged");
    expect(fetch.calls).toHaveLength(1);
  });

  async function expectPreserved(mutate: (f: Record<string, string>, manifest: any) => void, code: string) {
    const db = await paired();
    const first = await files([soup()]);
    await syncCatalog({ db, fetch: fakeFetch(first.files) });
    const second = await files([soup(), bread()]);
    const f = { ...second.files };
    const manifest = { ...second.remote.manifest };
    mutate(f, manifest);
    f["manifest.json"] = f["manifest.json"] === "KEEP" ? f["manifest.json"] : JSON.stringify(manifest);
    await expect(syncCatalog({ db, fetch: fakeFetch(f) })).rejects.toMatchObject({ code });
    const active = await getActiveCatalog(db);
    expect(active?.version).toBe(first.remote.version);
    expect(active?.recipes).toHaveLength(1);
    expect((await getMeta(db)).lastErrorCode).toBe(code);
  }

  it("keeps the previous library on hash mismatch", () =>
    expectPreserved((f, m) => (f[m.catalogUrl] = f[m.catalogUrl]!.replace("Sopas", "Sopa")), "hash_mismatch"));

  it("keeps the previous library on an invalid manifest", () => expectPreserved((_f, m) => (m.catalogUrl = "https://evil.example/x.json"), "invalid_manifest"));

  it("keeps the previous library when the catalog is missing", () => expectPreserved((f, m) => delete f[m.catalogUrl], "not_found"));

  it("keeps the previous library on recipe count mismatch", () => expectPreserved((_f, m) => (m.recipeCount = 5), "invalid_catalog"));

  it("rejects schema-invalid catalogs even with a matching hash", async () => {
    const db = await paired();
    const bad = soup() as any;
    bad.steps[0].operation = { mode: "standard" };
    const r = await buildRemote([bad]);
    const f = { "manifest.json": JSON.stringify(r.manifest), [r.manifest.catalogUrl]: r.catalogJson };
    await expect(syncCatalog({ db, fetch: fakeFetch(f) })).rejects.toMatchObject({ code: "invalid_catalog" });
    expect(await getActiveCatalog(db)).toBeUndefined();
  });

  it.each([
    [404, "not_found"],
    [500, "server"],
  ])("maps HTTP %s to %s", async (status, code) => {
    const db = await paired();
    await expect(syncCatalog({ db, fetch: fakeFetch({}, { fail: status }) })).rejects.toMatchObject({ code });
  });

  it("reports offline and keeps the library", async () => {
    const db = await paired();
    const { files: f } = await files();
    await syncCatalog({ db, fetch: fakeFetch(f) });
    await expect(syncCatalog({ db, fetch: fakeFetch(f, { fail: "network" }) })).rejects.toMatchObject({ code: "offline" });
    expect((await getActiveCatalog(db))?.recipes).toHaveLength(2);
  });

  it("keeps the previous library when storage fails during the switch", async () => {
    const db = await paired();
    const first = await files([soup()]);
    await syncCatalog({ db, fetch: fakeFetch(first.files) });
    const second = await files([soup(), bread()]);
    const spy = vi.spyOn(db.catalogs, "put").mockRejectedValueOnce(new DOMException("QuotaExceededError", "QuotaExceededError"));
    await expect(syncCatalog({ db, fetch: fakeFetch(second.files) })).rejects.toBeInstanceOf(SyncError);
    spy.mockRestore();
    expect((await getActiveCatalog(db))?.version).toBe(first.remote.version);
    expect(await db.catalogs.count()).toBe(1);
  });

  it("tolerates a trailing slash in the catalog base", async () => {
    const db = await paired();
    const { files: f } = await files();
    const fetch = fakeFetch(f);
    await syncCatalog({ db, fetch, catalogBase: `${API}/` });
    expect(fetch.calls[0]?.url).toBe(`${API}/manifest.json`);
  });
});
