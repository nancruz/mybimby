import { describe, expect, it } from "vitest";
import { finishSession, goToStep, restartSession, setTimer, startOrResume, stepIndex, toggleIngredient, updateSession } from "./sessions.ts";
import { createTimer, startTimer } from "./timer.ts";
import { freshDb, soup } from "../test/fixtures.ts";

describe("cooking sessions", () => {
  it("pins the recipe revision and resumes the same active session", async () => {
    const db = freshDb();
    const r = soup();
    const s = await startOrResume(r, "v1", 1, db);
    expect(s.recipeRevision).toBe(1);
    expect(s.phase).toBe("checklist");
    const again = await startOrResume({ ...r, revision: 2, title: "Mudou" }, "v2", 2, db);
    expect(again.id).toBe(s.id);
    expect(again.recipe.title).toBe(r.title);
  });

  it("persists every change so a reload resumes exactly", async () => {
    const db = freshDb();
    let s = await startOrResume(soup(), "v1", 1, db);
    await toggleIngredient(s, "cebola", 2, db);
    s = (await db.sessions.get(s.id))!;
    await toggleIngredient(s, "alho", 3, db);
    s = (await db.sessions.get(s.id))!;
    await goToStep(s, 2, 4, db);
    await setTimer(s, "cozer", startTimer(createTimer(1_200_000), 5), 5, db);
    // "Reload": read from a new handle on the same database.
    const reopened = (await db.sessions.get(s.id))!;
    expect(reopened.checkedIngredientIds).toEqual(["cebola", "alho"]);
    expect(reopened.stepId).toBe("raspar");
    expect(stepIndex(reopened)).toBe(2);
    expect(reopened.timers.cozer?.endsAt).toBe(1_200_005);
    expect(reopened.updatedAt).toBe(5);
  });

  it("navigates back to the checklist and clamps at the last step", async () => {
    const db = freshDb();
    const s = await startOrResume(soup(), "v1", 1, db);
    await goToStep(s, 99, 2, db);
    expect((await db.sessions.get(s.id))!.stepId).toBe("servir");
    await goToStep(s, -1, 3, db);
    expect(stepIndex((await db.sessions.get(s.id))!)).toBe(-1);
  });

  it("finishing is final; restart starts a new session with the latest revision", async () => {
    const db = freshDb();
    const s = await startOrResume(soup(), "v1", 1, db);
    const newer = { ...soup(), revision: 2 };
    const restarted = await restartSession(s.id, newer, "v2", 2, db);
    expect(restarted.id).not.toBe(s.id);
    expect(restarted.recipeRevision).toBe(2);
    expect((await db.sessions.get(s.id))!.status).toBe("abandoned");
    await finishSession(restarted.id, 3, db);
    expect((await db.sessions.get(restarted.id))!.status).toBe("finished");
    await expect(updateSession(restarted.id, { stepId: "servir" }, 4, db)).rejects.toThrow(/not_active/);
  });
});
