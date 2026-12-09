import { describe, expect, it } from "vitest";
import { BackupError, clearLibrary, exportPersonalState, importPersonalState, parseBackup, planImport } from "./backup.ts";
import { savePairing } from "./settings.ts";
import { startOrResume } from "./sessions.ts";
import { TOKEN, freshDb, soup, bread } from "../test/fixtures.ts";

describe("backup and privacy", () => {
  it("exports personal state without credentials", async () => {
    const db = freshDb();
    await savePairing("http://localhost:8787", TOKEN, true, db);
    await db.favorites.put({ recipeId: "pao-simples-exemplo", addedAt: 1 });
    await startOrResume(soup(), "v1", 1, db);
    const out = JSON.stringify(await exportPersonalState(new Date("2026-12-09T00:00:00Z"), db));
    expect(out).not.toContain(TOKEN);
    expect(out).not.toContain("localhost:8787");
    const parsed = parseBackup(out);
    expect(parsed.favorites).toHaveLength(1);
    expect(parsed.sessions).toHaveLength(1);
  });

  it("imports without overwriting existing data", async () => {
    const source = freshDb();
    await source.favorites.put({ recipeId: "a", addedAt: 1 });
    await source.favorites.put({ recipeId: "b", addedAt: 2 });
    await startOrResume(soup(), "v1", 1, source);
    await startOrResume(bread(), "v1", 1, source);
    const backup = parseBackup(JSON.stringify(await exportPersonalState(new Date(), source)));

    const target = freshDb();
    await target.favorites.put({ recipeId: "a", addedAt: 99 });
    const mine = await startOrResume(soup(), "v1", 5, target);
    const plan = await planImport(backup, target);
    expect(plan).toEqual({ favoritesAdded: 1, sessionsAdded: 1, skipped: 2 });
    expect(await target.favorites.count()).toBe(1); // plan does not write
    expect(await importPersonalState(backup, target)).toEqual(plan);
    expect((await target.favorites.get("a"))!.addedAt).toBe(99);
    expect((await target.sessions.get(mine.id))!.startedAt).toBe(5);
    expect(await target.sessions.count()).toBe(2);
  });

  it.each([
    ["not json", "{"],
    ["wrong format", JSON.stringify({ format: "x" })],
    ["future version", JSON.stringify({ format: "mybimby-personal-state", formatVersion: 2, favorites: [], sessions: [] })],
    ["bad favorite", JSON.stringify({ format: "mybimby-personal-state", formatVersion: 1, favorites: [{}], sessions: [] })],
    ["bad session recipe", JSON.stringify({ format: "mybimby-personal-state", formatVersion: 1, favorites: [], sessions: [{ id: "x", recipe: { id: "y" } }] })],
  ])("rejects invalid backups: %s", (_n, text) => {
    expect(() => parseBackup(text)).toThrow(BackupError);
  });

  it("drops unknown fields such as smuggled credentials", () => {
    const text = JSON.stringify({ format: "mybimby-personal-state", formatVersion: 1, favorites: [{ recipeId: "a", addedAt: 1, token: "x" }], sessions: [], token: "y" });
    expect(JSON.stringify(parseBackup(text))).not.toContain("token");
  });

  it("clears the library and session copies but keeps favorites", async () => {
    const db = freshDb();
    await db.favorites.put({ recipeId: "a", addedAt: 1 });
    await db.catalogs.put({ version: "v", sha256: "x", recipes: [soup()], storedAt: 1 });
    await db.meta.put({ key: "sync", activeVersion: "v", lastSuccessAt: 1, lastAttemptAt: 1, lastErrorCode: null });
    await startOrResume(soup(), "v", 1, db);
    await clearLibrary(db);
    expect(await db.catalogs.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.meta.count()).toBe(0);
    expect(await db.favorites.count()).toBe(1);
  });
});
