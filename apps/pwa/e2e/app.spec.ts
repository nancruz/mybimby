import { expect, test } from "@playwright/test";
import { openAndSync, publishModifiedCatalog, restoreCatalog } from "./helpers.ts";

test.afterEach(() => restoreCatalog());

test("first visit downloads the catalog published with the site, no pairing", async ({ page }) => {
  await page.goto("#/");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await expect(page.getByText(/código de acesso/)).toHaveCount(0);
  await page.goto("#/definicoes");
  await expect(page.getByText(/As receitas são públicas/)).toBeVisible();
});

test("a new deploy's recipes are picked up the next time the app opens", async ({ page }) => {
  await openAndSync(page);
  publishModifiedCatalog((r) => {
    r.revision = 2;
    r.title = "Creme de cenoura (nova versão)";
  });
  await page.reload();
  await expect(page.getByRole("link", { name: "Creme de cenoura (nova versão)" })).toBeVisible();
});

test("sync, search and recipe details", async ({ page }) => {
  await openAndSync(page);
  await page.getByLabel("Pesquisar").fill("pao");
  await expect(page.getByText("1 de 2 receitas")).toBeVisible();
  await page.getByRole("link", { name: "Pão simples (receita de exemplo)" }).click();
  await expect(page.getByRole("heading", { name: "Ingredientes" })).toBeVisible();
  await expect(page.getByText("15–20 g")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fonte" })).toBeVisible();
});

test("guided cooking with large controls, persistence across reload and no auto-advance", async ({ page }) => {
  await openAndSync(page);
  await page.goto("#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("checkbox", { name: /cebola/ }).check();
  await page.getByRole("button", { name: "Começar passos" }).click();
  await expect(page.getByText(/Passo 1 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "Próximo passo" }).click();
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();
  await expect(page.getByTestId("wake-status")).toBeVisible();

  for (const name of ["Anterior", "Próximo passo"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(48);
    expect(box!.width).toBeGreaterThanOrEqual(48);
  }

  await page.waitForTimeout(1500);
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "Anterior" }).click();
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByRole("checkbox", { name: /cebola/ })).toBeChecked();
});

test("timer is deadline based and survives reload", async ({ page }) => {
  await openAndSync(page);
  await page.goto("#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos" }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Próximo passo" }).click();
  await expect(page.getByText(/Passo 4 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "Iniciar temporizador" }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await expect(page.locator(".timer-clock")).toHaveText(/0[0-2]:[0-5]\d/);
});

test("works offline after the first sync (app shell + IndexedDB)", async ({ page, context }) => {
  await openAndSync(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto("#/");
  await page.reload();
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await page.getByRole("link", { name: "Creme de cenoura (receita de exemplo)" }).click();
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos" }).click();
  await expect(page.getByText(/Passo 1 de 8/)).toBeVisible();
  await page.goto("#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByRole("alert")).toContainText("Sem ligação");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await context.setOffline(false);
});

test("a catalog update during a session keeps the pinned revision", async ({ page }) => {
  await openAndSync(page);
  await page.goto("#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos" }).click();
  await expect(page.getByText("Descasca a cebola e o dente de alho e corta a cebola em quartos.")).toBeVisible();
  const sessionUrl = page.url();

  publishModifiedCatalog((r) => {
    r.revision = 2;
    r.steps[0].instruction = "Instrução da revisão 2.";
  });
  await page.goto("#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByText(/Biblioteca atualizada/)).toBeVisible();

  await page.goto(sessionUrl);
  await expect(page.getByText(/Existe uma revisão mais recente/)).toBeVisible();
  await expect(page.getByText("Descasca a cebola e o dente de alho e corta a cebola em quartos.")).toBeVisible();
  await expect(page.getByText("Instrução da revisão 2.")).toHaveCount(0);
});

test("a corrupted release does not replace the library", async ({ page }) => {
  await openAndSync(page);
  publishModifiedCatalog((r) => (r.revision = 3));
  // Corrupt the newly published release after the manifest points to it.
  const { readFileSync, writeFileSync } = await import("node:fs");
  const { E2E_CATALOG_DIR } = await import("../playwright.config.ts");
  const manifest = JSON.parse(readFileSync(`${E2E_CATALOG_DIR}/manifest.json`, "utf8"));
  writeFileSync(`${E2E_CATALOG_DIR}/${manifest.catalogUrl}`, '{"schemaVersion":1,"recipes":[]}');
  await page.goto("#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByRole("alert")).toContainText("corrompido");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
});

test("clearing the library requires confirmation", async ({ page }) => {
  await openAndSync(page);
  await page.goto("#/definicoes");
  await page.getByRole("button", { name: "Apagar biblioteca deste dispositivo" }).click();
  await page.getByRole("button", { name: "Sim, apagar biblioteca" }).click();
  await page.goto("#/");
  await expect(page.getByText("Ainda não há receitas neste dispositivo")).toBeVisible();
});

test("security and privacy: CSP present, not indexed, no CSP violations", async ({ page, request }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
  });
  await openAndSync(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("connect-src 'self';");
  // Linked recipe photos may come from other https sites; nothing else is loaded cross-origin.
  expect(csp).toContain("img-src 'self' data: https:;");
  expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
  expect(await (await request.get("robots.txt")).text()).toContain("Disallow: /");
  expect(violations).toEqual([]);
});
