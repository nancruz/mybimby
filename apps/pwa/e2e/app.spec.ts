import { expect, test } from "@playwright/test";
import { E2E_TOKEN } from "../playwright.config.ts";
import { pair, pairAndSync, publishModifiedCatalog, restoreCatalog } from "./helpers.ts";

test.afterEach(() => restoreCatalog());

test("first run without pairing explains what to do", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Ainda não há receitas neste dispositivo")).toBeVisible();
  await expect(page.getByText(/introduz o código de acesso/)).toBeVisible();
});

test("a wrong token shows an error without leaking it", async ({ page }) => {
  const wrong = "wrong-token-0123456789abcdefghijklmnopq";
  await pair(page, wrong);
  await expect(page.getByRole("alert")).toContainText("recusado ou revogado");
  expect(await page.content()).not.toContain(wrong);
});

test("pairing, sync, search and recipe details", async ({ page }) => {
  await pairAndSync(page);
  await page.getByRole("link", { name: "Receitas" }).click();
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await page.getByLabel("Pesquisar").fill("pao");
  await expect(page.getByText("1 de 2 receitas")).toBeVisible();
  await page.getByRole("link", { name: "Pão simples (receita de exemplo)" }).click();
  await expect(page.getByRole("heading", { name: "Ingredientes" })).toBeVisible();
  await expect(page.getByText("15–20 g")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fonte" })).toBeVisible();
  // Token never rendered back.
  expect(await page.content()).not.toContain(E2E_TOKEN);
});

test("guided cooking with large controls, persistence across reload and no auto-advance", async ({ page }) => {
  await pairAndSync(page);
  await page.goto("/#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("checkbox", { name: /cebola/ }).check();
  await page.getByRole("button", { name: "Começar passos →" }).click();
  await expect(page.getByText(/Passo 1 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "Seguinte →" }).click();
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();
  await expect(page.getByTestId("wake-status")).toBeVisible();

  for (const name of ["← Anterior", "Seguinte →"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(48);
    expect(box!.width).toBeGreaterThanOrEqual(48);
  }

  await page.waitForTimeout(1500);
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/Passo 2 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "← Anterior" }).click();
  await page.getByRole("button", { name: "← Anterior" }).click();
  await expect(page.getByRole("checkbox", { name: /cebola/ })).toBeChecked();
});

test("timer is deadline based and survives reload", async ({ page }) => {
  await pairAndSync(page);
  await page.goto("/#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos →" }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Seguinte →" }).click();
  await expect(page.getByText(/Passo 4 de 8/)).toBeVisible();
  await page.getByRole("button", { name: "Iniciar temporizador" }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await expect(page.locator(".timer-clock")).toHaveText(/0[0-2]:[0-5]\d/);
});

test("works offline after the first sync (app shell + IndexedDB)", async ({ page, context }) => {
  await pairAndSync(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto("/#/");
  await page.reload();
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await page.getByRole("link", { name: "Creme de cenoura (receita de exemplo)" }).click();
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos →" }).click();
  await expect(page.getByText(/Passo 1 de 8/)).toBeVisible();
  await page.goto("/#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByRole("alert")).toContainText("Sem ligação");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await context.setOffline(false);
});

test("a catalog update during a session keeps the pinned revision", async ({ page }) => {
  await pairAndSync(page);
  await page.goto("/#/receita/creme-de-cenoura-exemplo");
  await page.getByRole("button", { name: "Começar a cozinhar" }).click();
  await page.getByRole("button", { name: "Começar passos →" }).click();
  await expect(page.getByText("Descasca a cebola e o dente de alho e corta a cebola em quartos.")).toBeVisible();
  const sessionUrl = page.url();

  publishModifiedCatalog((r) => {
    r.revision = 2;
    r.steps[0].instruction = "Instrução da revisão 2.";
  });
  await page.goto("/#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByText(/Biblioteca atualizada/)).toBeVisible();

  await page.goto(sessionUrl);
  await expect(page.getByText(/Existe uma revisão mais recente/)).toBeVisible();
  await expect(page.getByText("Descasca a cebola e o dente de alho e corta a cebola em quartos.")).toBeVisible();
  await expect(page.getByText("Instrução da revisão 2.")).toHaveCount(0);
});

test("a corrupted release does not replace the library", async ({ page }) => {
  await pairAndSync(page);
  publishModifiedCatalog((r) => (r.revision = 3));
  // Corrupt the newly published release after the manifest points to it.
  const { readFileSync, writeFileSync } = await import("node:fs");
  const { E2E_CATALOG_DIR } = await import("../playwright.config.ts");
  const manifest = JSON.parse(readFileSync(`${E2E_CATALOG_DIR}/manifest.json`, "utf8"));
  writeFileSync(`${E2E_CATALOG_DIR}/${manifest.catalogUrl}`, '{"schemaVersion":1,"recipes":[]}');
  await page.goto("/#/");
  await page.getByRole("button", { name: "Atualizar receitas" }).click();
  await expect(page.getByRole("alert")).toContainText("corrompido");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
});

test("unpair and clear library require confirmation", async ({ page }) => {
  await pairAndSync(page);
  await page.getByRole("button", { name: "Desemparelhar dispositivo" }).click();
  await page.getByRole("button", { name: "Sim, desemparelhar" }).click();
  await expect(page.getByTestId("pairing-status")).toHaveText("Este dispositivo não está emparelhado.");
  // Library is still available offline until explicitly cleared.
  await page.goto("/#/");
  await expect(page.getByText("2 de 2 receitas")).toBeVisible();
  await page.goto("/#/definicoes");
  await page.getByRole("button", { name: "Apagar biblioteca deste dispositivo" }).click();
  await page.getByRole("button", { name: "Sim, apagar biblioteca" }).click();
  await page.goto("/#/");
  await expect(page.getByText("Ainda não há receitas neste dispositivo")).toBeVisible();
});

test("security: CSP present, API requires a token, no CSP violations", async ({ page, request }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
  });
  await pairAndSync(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("connect-src 'self' http://localhost:8787");
  expect((await request.get("http://localhost:8787/manifest.json")).status()).toBe(401);
  expect((await request.get("http://localhost:8787/manifest.json", { headers: { Authorization: `Bearer ${E2E_TOKEN}`, Origin: "https://evil.example" } })).status()).toBe(403);
  expect(violations).toEqual([]);
});
