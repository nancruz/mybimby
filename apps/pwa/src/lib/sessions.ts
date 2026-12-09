import type { Recipe } from "@mybimby/recipe-contract";
import { type CookingSession, type MyBimbyDb, db } from "./db.ts";
import type { TimerState } from "./timer.ts";

export function newId(): string {
  return crypto.randomUUID();
}

export async function activeSessionFor(recipeId: string, database: MyBimbyDb = db): Promise<CookingSession | undefined> {
  return database.sessions.where("recipeId").equals(recipeId).filter((s) => s.status === "active").first();
}

/** Starts a session pinned to this exact recipe revision, or returns the existing active one. */
export async function startOrResume(recipe: Recipe, catalogVersion: string | null, now = Date.now(), database: MyBimbyDb = db): Promise<CookingSession> {
  return database.transaction("rw", database.sessions, async () => {
    const existing = await activeSessionFor(recipe.id, database);
    if (existing) return existing;
    const session: CookingSession = {
      id: newId(),
      recipeId: recipe.id,
      recipeRevision: recipe.revision,
      catalogVersion,
      recipe: structuredClone(recipe),
      status: "active",
      phase: "checklist",
      stepId: null,
      checkedIngredientIds: [],
      timers: {},
      startedAt: now,
      updatedAt: now,
      endedAt: null,
    };
    await database.sessions.add(session);
    return session;
  });
}

type Patch = Partial<Pick<CookingSession, "phase" | "stepId" | "checkedIngredientIds" | "timers">>;

/** Persists every change immediately so reloads resume exactly where the cook left off. */
export async function updateSession(id: string, patch: Patch, now = Date.now(), database: MyBimbyDb = db): Promise<void> {
  await database.transaction("rw", database.sessions, async () => {
    const s = await database.sessions.get(id);
    if (!s || s.status !== "active") throw new Error("session_not_active");
    await database.sessions.put({ ...s, ...patch, updatedAt: now });
  });
}

/** Reads the latest stored state inside the transaction so quick successive taps are never lost. */
export async function toggleIngredient(s: CookingSession, ingredientId: string, now = Date.now(), database: MyBimbyDb = db) {
  await database.transaction("rw", database.sessions, async () => {
    const fresh = await database.sessions.get(s.id);
    if (!fresh || fresh.status !== "active") throw new Error("session_not_active");
    const set = new Set(fresh.checkedIngredientIds);
    if (set.has(ingredientId)) set.delete(ingredientId);
    else set.add(ingredientId);
    await database.sessions.put({ ...fresh, checkedIngredientIds: [...set], updatedAt: now });
  });
}

export async function goToStep(s: CookingSession, index: number, now = Date.now(), database: MyBimbyDb = db) {
  const steps = s.recipe.steps;
  if (index < 0) return updateSession(s.id, { phase: "checklist", stepId: null }, now, database);
  const step = steps[Math.min(index, steps.length - 1)]!;
  await updateSession(s.id, { phase: "steps", stepId: step.id }, now, database);
}

export function stepIndex(s: CookingSession): number {
  if (s.phase === "checklist" || s.stepId === null) return -1;
  const i = s.recipe.steps.findIndex((st) => st.id === s.stepId);
  return i === -1 ? 0 : i;
}

export async function setTimer(s: CookingSession, stepId: string, timer: TimerState, now = Date.now(), database: MyBimbyDb = db) {
  const fresh = await database.sessions.get(s.id);
  if (!fresh) return;
  await updateSession(s.id, { timers: { ...fresh.timers, [stepId]: timer } }, now, database);
}

async function end(id: string, status: "finished" | "abandoned", now: number, database: MyBimbyDb) {
  await database.transaction("rw", database.sessions, async () => {
    const s = await database.sessions.get(id);
    if (!s || s.status !== "active") return;
    await database.sessions.put({ ...s, status, endedAt: now, updatedAt: now });
  });
}

export const finishSession = (id: string, now = Date.now(), database: MyBimbyDb = db) => end(id, "finished", now, database);

/** Restart = close the current session and start a fresh one with the latest catalog revision. */
export async function restartSession(id: string, recipe: Recipe, catalogVersion: string | null, now = Date.now(), database: MyBimbyDb = db) {
  await end(id, "abandoned", now, database);
  return startOrResume(recipe, catalogVersion, now, database);
}
