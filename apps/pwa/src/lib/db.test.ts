import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { MyBimbyDb } from "./db.ts";

describe("db migrations", () => {
  it("v2 drops the old pairing settings (and any stored token) but keeps personal data", async () => {
    const name = `migrate-${Date.now()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ settings: "key", catalogs: "version", meta: "key", favorites: "recipeId", sessions: "id, recipeId, status, updatedAt" });
    await v1.open();
    await v1.table("settings").put({ key: "token", value: "old-device-token-0123456789abcdefghij" });
    await v1.table("favorites").put({ recipeId: "pao-simples-exemplo", addedAt: 1 });
    v1.close();

    const db = new MyBimbyDb(name);
    await db.open();
    expect(db.verno).toBe(2);
    expect(db.tables.map((t) => t.name)).not.toContain("settings");
    expect(await db.favorites.count()).toBe(1);
    db.close();
  });
});
