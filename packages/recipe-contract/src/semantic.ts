import { type Amount, type MachineOperation, type Recipe, isLinkedImage } from "./types.ts";
import { isAllowedUnit } from "./units.ts";
import { TM6 } from "./tm6.ts";

export type IssueLevel = "error" | "warning";

export interface Issue {
  level: IssueLevel;
  path: string;
  message: string;
}

const err = (path: string, message: string): Issue => ({ level: "error", path, message });
const warn = (path: string, message: string): Issue => ({ level: "warning", path, message });

function checkAmount(amount: Amount, path: string, issues: Issue[]): void {
  if (amount.kind === "text") return;
  if (!isAllowedUnit(amount.unit)) {
    issues.push(err(`${path}.unit`, `Unit "${amount.unit}" is not in the allowlist (use kind "text" or ask for an allowlist change).`));
  }
  if (amount.kind === "range" && !(amount.min < amount.max)) {
    issues.push(err(path, `Range min (${amount.min}) must be smaller than max (${amount.max}).`));
  }
}

function isValidIsoDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isOnSpeedGrid(value: number): boolean {
  return (
    value >= TM6.minSpeed &&
    value <= TM6.maxSpeed &&
    Number.isInteger(value / TM6.speedStep)
  );
}

function checkTm6Operation(op: MachineOperation, path: string, issues: Issue[]): void {
  if (op.mode === "other") {
    issues.push(
      err(`${path}.mode`, `Mode "other"${op.modeLabel ? ` (${op.modeLabel})` : ""} is not verified for TM6; publication is blocked until the owner approves a schema/validator change.`),
    );
    return;
  }
  if (op.modeLabel !== undefined) {
    issues.push(warn(`${path}.modeLabel`, "modeLabel is only needed for mode \"other\"."));
  }

  const t = op.temperature;
  if (t.kind === "celsius" && (t.value < TM6.minCelsius || t.value > TM6.maxCelsius)) {
    issues.push(err(`${path}.temperature`, `Temperature ${t.value} °C is outside the TM6 manual range ${TM6.minCelsius}-${TM6.maxCelsius} °C.`));
  }

  const s = op.speed;
  if (s.kind === "numeric" && !isOnSpeedGrid(s.value)) {
    issues.push(err(`${path}.speed`, `Speed ${s.value} is not a valid TM6 speed (${TM6.minSpeed}-${TM6.maxSpeed}, steps of ${TM6.speedStep}).`));
  }
  if (s.kind === "progressive") {
    if (!isOnSpeedGrid(s.from) || !isOnSpeedGrid(s.to)) {
      issues.push(err(`${path}.speed`, `Progressive speed ${s.from}-${s.to} has an invalid TM6 speed.`));
    } else if (!(s.from < s.to)) {
      issues.push(err(`${path}.speed`, "Progressive speed must increase (from < to)."));
    }
  }

  if (op.durationSeconds !== null && op.durationSeconds > TM6.maxDurationSeconds) {
    issues.push(warn(`${path}.durationSeconds`, `Duration exceeds ${TM6.maxDurationSeconds / 60} min; check that the source really sets this in one operation.`));
  }

  const heated = t.kind === "varoma" || (t.kind === "celsius" && t.value > TM6.turboMaxFoodCelsius);
  const topSpeed = s.kind === "numeric" ? s.value : s.kind === "progressive" ? s.to : 0;
  if (heated && topSpeed > 6) {
    issues.push(warn(`${path}.speed`, "High speed combined with heating: confirm against the source and keep its safety guidance (risk of hot splashes)."));
  }

  switch (op.mode) {
    case "standard":
      if (s.kind === "none") issues.push(err(`${path}.speed`, "Standard mode requires a speed."));
      if (op.durationSeconds === null) {
        issues.push(warn(`${path}.durationSeconds`, "No duration given; the cook must follow the instruction text. Confirm the source has no time."));
      }
      if (op.repetitions !== undefined) issues.push(warn(`${path}.repetitions`, "Repetitions are unusual in standard mode."));
      if (op.reverse && s.kind === "none") issues.push(err(`${path}.reverse`, "Reverse requires a speed."));
      break;
    case "knead":
      if (t.kind !== "none") issues.push(err(`${path}.temperature`, "Knead (dough) mode does not take a temperature."));
      if (s.kind !== "none") issues.push(err(`${path}.speed`, "Knead (dough) mode does not take a speed."));
      if (op.durationSeconds === null) issues.push(err(`${path}.durationSeconds`, "Knead mode requires a duration."));
      break;
    case "turbo":
      if (t.kind !== "none") issues.push(err(`${path}.temperature`, "Turbo must not be combined with heating (manual: not for food above 60 °C)."));
      if (s.kind !== "none") issues.push(err(`${path}.speed`, "Turbo does not take a separate speed."));
      if (op.reverse) issues.push(err(`${path}.reverse`, "Turbo cannot run in reverse."));
      if (op.durationSeconds === null) {
        issues.push(err(`${path}.durationSeconds`, "Turbo requires the pulse duration."));
      } else if (!TM6.turboPulseSeconds.includes(op.durationSeconds)) {
        issues.push(err(`${path}.durationSeconds`, `Turbo pulse must be one of ${TM6.turboPulseSeconds.join(", ")} s.`));
      }
      issues.push(warn(path, "Turbo: the source must not involve hot food above 60 °C; confirm during review."));
      break;
  }
}

/** Semantic checks for a single schema-valid recipe. */
/** Licenses that require attribution with a link to the original. */
const NEEDS_URL = new Set(["CC-BY-4.0", "CC-BY-SA-4.0", "Unsplash", "Pexels"]);

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function checkImage(recipe: Recipe, issues: Issue[]): void {
  const img = recipe.image!;
  if (isLinkedImage(img)) {
    if (!hostOf(img.url)) issues.push(err("image.url", "Not a valid URL."));
    return;
  }
  const stem = img.file.replace(/\.(webp|jpg)$/, "");
  if (stem !== recipe.id && !stem.startsWith(`${recipe.id}-`)) {
    issues.push(err("image.file", `Image file name must start with the recipe id ("${recipe.id}.webp" or "${recipe.id}-<n>.webp").`));
  }
  const { license, url } = img.credit;
  if (NEEDS_URL.has(license) && url === null) {
    issues.push(err("image.credit.url", `License ${license} needs a link to the original photo for attribution.`));
  }
  const photoHost = url ? hostOf(url) : null;
  const sourceHost = hostOf(recipe.source.url);
  if (photoHost && sourceHost && photoHost === sourceHost) {
    issues.push(err("image.credit.url", "Do not store a copy of the recipe source's photo in the repository; link it instead with image.url."));
  }
  const ratio = img.width / img.height;
  if (ratio < 1 || ratio > 2.5) {
    issues.push(warn("image", `Aspect ratio ${ratio.toFixed(2)} is unusual for a cover; landscape between 4:3 and 2:1 works best.`));
  }
}

export function validateRecipeSemantics(recipe: Recipe, today: Date = new Date()): Issue[] {
  const issues: Issue[] = [];

  try {
    const url = new URL(recipe.source.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocol");
    if (url.protocol === "http:") issues.push(warn("source.url", "Source URL is not HTTPS."));
  } catch {
    issues.push(err("source.url", "Source URL is not a valid http(s) URL."));
  }
  if (!isValidIsoDate(recipe.source.retrievedAt)) {
    issues.push(err("source.retrievedAt", "retrievedAt is not a valid calendar date."));
  } else if (new Date(`${recipe.source.retrievedAt}T00:00:00Z`).getTime() > today.getTime() + 86_400_000) {
    issues.push(err("source.retrievedAt", "retrievedAt is in the future."));
  }

  if (recipe.image) checkImage(recipe, issues);

  if (
    recipe.prepTimeSeconds !== null &&
    recipe.totalTimeSeconds !== null &&
    recipe.prepTimeSeconds > recipe.totalTimeSeconds
  ) {
    issues.push(warn("prepTimeSeconds", "Preparation time is longer than total time."));
  }

  const ingredientIds = new Map<string, number>();
  recipe.ingredients.forEach((ing, i) => {
    const path = `ingredients[${i}]`;
    if (ingredientIds.has(ing.id)) issues.push(err(`${path}.id`, `Duplicate ingredient id "${ing.id}".`));
    ingredientIds.set(ing.id, i);
    checkAmount(ing.amount, `${path}.amount`, issues);
  });

  const stepIds = new Set<string>();
  const supportsTm6 = recipe.compatibleModels.includes("TM6");
  let hasMachineStep = false;

  recipe.steps.forEach((step, i) => {
    const path = `steps[${i}]`;
    if (stepIds.has(step.id)) issues.push(err(`${path}.id`, `Duplicate step id "${step.id}".`));
    stepIds.add(step.id);

    step.ingredientUses.forEach((use, j) => {
      const usePath = `${path}.ingredientUses[${j}]`;
      const index = ingredientIds.get(use.ingredientId);
      if (index === undefined) {
        issues.push(err(`${usePath}.ingredientId`, `Unknown ingredient "${use.ingredientId}".`));
        return;
      }
      if (use.amount) {
        checkAmount(use.amount, `${usePath}.amount`, issues);
        const base = recipe.ingredients[index]!.amount;
        if (base.kind !== "text" && use.amount.kind !== "text" && base.unit !== use.amount.unit) {
          issues.push(err(`${usePath}.amount.unit`, `Unit "${use.amount.unit}" differs from the ingredient unit "${base.unit}" (no conversions allowed).`));
        }
      }
    });

    if (step.kind === "machine" && step.operation) {
      hasMachineStep = true;
      if (supportsTm6) checkTm6Operation(step.operation, `${path}.operation`, issues);
    }
  });

  if (hasMachineStep && !supportsTm6) {
    issues.push(warn("compatibleModels", "Recipe has machine steps but is not marked TM6-compatible; the app will flag it."));
  }

  return issues;
}

/** Normalise a source URL for duplicate detection (host case, trailing slash, fragment, tracking params). */
export function normalizeSourceUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("utm_") || key === "fbclid" || key === "gclid") url.searchParams.delete(key);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.protocol = "https:";
    let out = url.toString();
    if (out.endsWith("/")) out = out.slice(0, -1);
    return out;
  } catch {
    return raw.trim();
  }
}

/** Collection-level checks: unique recipe ids and unique source URLs. */
export function validateCollection(recipes: readonly Recipe[]): Issue[] {
  const issues: Issue[] = [];
  const ids = new Map<string, number>();
  const urls = new Map<string, string>();
  for (const r of recipes) {
    ids.set(r.id, (ids.get(r.id) ?? 0) + 1);
    const key = normalizeSourceUrl(r.source.url);
    const other = urls.get(key);
    if (other !== undefined && other !== r.id) {
      issues.push(err(`${r.id}.source.url`, `Duplicate source URL, already used by "${other}".`));
    } else {
      urls.set(key, r.id);
    }
  }
  for (const [id, count] of ids) {
    if (count > 1) issues.push(err(id, `Recipe id "${id}" is used ${count} times.`));
  }
  return issues;
}

/** Revision monotonicity against the base (e.g. main) version of the same recipe. */
export function checkRevision(base: Recipe | undefined, head: Recipe | undefined, stableStringify: (v: unknown) => string): Issue[] {
  if (!head) return base ? [warn(base.id, "Recipe removed; offline copies on devices remain until they sync.")] : [];
  if (!base) {
    return head.revision === 1 ? [] : [warn(`${head.id}.revision`, "New recipe should start at revision 1.")];
  }
  if (head.revision < base.revision) {
    return [err(`${head.id}.revision`, `Revision decreased from ${base.revision} to ${head.revision}.`)];
  }
  const changed = stableStringify({ ...base, revision: 0 }) !== stableStringify({ ...head, revision: 0 });
  if (changed && head.revision <= base.revision) {
    return [err(`${head.id}.revision`, `Content changed but revision was not increased (still ${head.revision}).`)];
  }
  if (!changed && head.revision !== base.revision) {
    return [warn(`${head.id}.revision`, "Revision changed without content changes.")];
  }
  return [];
}
