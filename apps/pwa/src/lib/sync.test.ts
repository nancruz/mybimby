import { afterEach, describe, expect, it, vi } from "vitest";
import { getActiveCatalog, getMeta } from "./db.ts";
import { savePairing, unpair, _resetMemoryTokenForTests } from "./settings.ts";
import { SyncError, syncCatalog } from "./sync.ts";
import { TOKEN, bread, buildRemote, fakeFetch, freshDb, soup } from "../test/fixtures.ts";

const API = "http://localhost:8787";

async function paired(store = true) {
  const db = freshDb();
  await savePairing(API, TOKEN, store, db);
  return db;
}

async function files(recipes = [soup(), bread()]) {
  const r = await buildRemote(recipes);
  return { remote: r, files: { "manifest.json": JSON.stringify(r.manifest), [r.manifest.catalogUrl]: r.catalogJson } };
}

afterEach(() => _resetMemoryTokenForTests());

describe("catalog sync", () => {
  it("requires pairing", async () => {
    const db = freshDb();
    await expect(syncCatalog({ db, fetch: fakeFetch({}) })).rejects.toMatchObject({ code: "not_paired" });
    expect((await getMeta(db)).lastErrorCode).toBe("not_paired");
  });

  it("downloads, verifies and activates a catalog, sending the bearer token", async () => {
    const db = await paired();
    const { remote, files: f } = await files();
    const fetch = fakeFetch(f);
    const res = await syncCatalog({ db, fetch, now: () => 1234 });
    expect(res).toEqual({ status: "updated", version: remote.version, recipeCount: 2 });
    expect(fetch.calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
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

  it("works with an in-memory token when the user did not consent to store it", async () => {
    const db = await paired(false);
    expect(await db.settings.get("token")).toBeUndefined();
    const { files: f } = await files();
    expect((await syncCatalog({ db, fetch: fakeFetch(f) })).status).toBe("updated");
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
    [401, "unauthorized"],
    [403, "forbidden"],
    [500, "server"],
  ])("maps HTTP %s to %s", async (status, code) => {
    const db = await paired();
    await expect(syncCatalog({ db, fetch: fakeFetch({}, { fail: status }) })).rejects.toMatchObject({ code });
  });

  it("reports offline and keeps the library; revoked tokens keep offline copies", async () => {
    const db = await paired();
    const { files: f } = await files();
    await syncCatalog({ db, fetch: fakeFetch(f) });
    await expect(syncCatalog({ db, fetch: fakeFetch(f, { fail: "network" }) })).rejects.toMatchObject({ code: "offline" });
    await expect(syncCatalog({ db, fetch: fakeFetch(f, { token: "revoked-or-rotated-token-000000000000" }) })).rejects.toMatchObject({ code: "forbidden" });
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

  it("unpair removes the token but keeps downloaded recipes", async () => {
    const db = await paired();
    const { files: f } = await files();
    await syncCatalog({ db, fetch: fakeFetch(f) });
    await unpair(db);
    await expect(syncCatalog({ db, fetch: fakeFetch(f) })).rejects.toMatchObject({ code: "not_paired" });
    expect((await getActiveCatalog(db))?.recipes).toHaveLength(2);
  });

  it("never stores the token in sync metadata or catalogs", async () => {
    const db = await paired();
    const { files: f } = await files();
    await syncCatalog({ db, fetch: fakeFetch(f) });
    await syncCatalog({ db, fetch: fakeFetch(f, { fail: 403 }) }).catch(() => {});
    const dump = JSON.stringify([await db.meta.toArray(), await db.catalogs.toArray(), await db.sessions.toArray()]);
    expect(dump).not.toContain(TOKEN);
  });
});
