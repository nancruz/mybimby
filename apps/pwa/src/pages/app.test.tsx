import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../App.tsx";
import { db } from "../lib/db.ts";
import { bread, soup } from "../test/fixtures.ts";

async function seed() {
  await db.delete();
  await db.open();
  await db.catalogs.put({ version: "0123456789abcdef", sha256: "x".repeat(64), recipes: [soup(), bread()], storedAt: 1 });
  await db.meta.put({ key: "sync", activeVersion: "0123456789abcdef", lastSuccessAt: Date.now(), lastAttemptAt: Date.now(), lastErrorCode: null });
}

beforeEach(seed);
afterEach(() => {
  cleanup();
  window.location.hash = "";
});

describe("library", () => {
  it("searches accent-insensitively and opens recipe details with source", async () => {
    window.location.hash = "#/";
    render(<App />);
    await screen.findByText("2 de 2 receitas");
    fireEvent.change(screen.getByLabelText("Pesquisar"), { target: { value: "PAO" } });
    await screen.findByText("1 de 2 receitas");
    fireEvent.click(screen.getByText("Pão simples (receita de exemplo)"));
    window.location.hash = "#/receita/pao-simples-exemplo";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await screen.findByRole("heading", { name: "Ingredientes" });
    expect(screen.getByText("Consultada em 2026-12-09 · revisão 1", { exact: false })).toBeTruthy();
    expect(screen.getByRole("link", { name: /github\.com/ }).getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows first-run guidance when there is no catalog", async () => {
    await db.delete();
    await db.open();
    window.location.hash = "#/";
    render(<App />);
    await screen.findByText(/Ainda não há receitas/);
    // No pairing step any more: the library offers a direct refresh.
    expect(screen.getByRole("button", { name: /Atualizar receitas|A sincronizar/ })).toBeTruthy();
    expect(screen.queryByText(/código de acesso/)).toBeNull();
  });

  it("shows the recipe photo lazily with credit, and falls back to the cover when it fails", async () => {
    const withPhoto = soup();
    withPhoto.image = {
      file: "creme-de-cenoura-exemplo.webp",
      sha256: "ab".repeat(32),
      width: 1200,
      height: 800,
      alt: "Taça de creme de cenoura",
      credit: { author: "Ana Silva", license: "CC-BY-4.0", url: "https://commons.wikimedia.org/wiki/File:Sopa.jpg" },
    };
    await db.catalogs.put({ version: "0123456789abcdef", sha256: "x".repeat(64), recipes: [withPhoto, bread()], storedAt: 1 });
    window.location.hash = "#/receita/creme-de-cenoura-exemplo";
    render(<App />);
    const img = await screen.findByRole("img", { name: "Taça de creme de cenoura" });
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("src")).toMatch(/catalog\/images\/creme-de-cenoura-exemplo\.webp\?v=abababababab$/);
    expect(screen.getByTestId("photo-credit").textContent).toBe("Foto: Ana Silva · CC BY 4.0");
    expect(screen.getByRole("link", { name: "Ana Silva" }).getAttribute("rel")).toBe("noopener noreferrer");
    fireEvent.error(img);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Taça de creme de cenoura" })).toBeNull());
    expect(screen.getByText("🥣")).toBeTruthy();
  });

  it("shows a photo linked from the recipe source without sending a referrer", async () => {
    const linked = soup();
    linked.image = { url: "https://example.org/fotos/sopa.jpg", alt: "Sopa na taça" };
    await db.catalogs.put({ version: "0123456789abcdef", sha256: "x".repeat(64), recipes: [linked, bread()], storedAt: 1 });
    window.location.hash = "#/receita/creme-de-cenoura-exemplo";
    render(<App />);
    const img = await screen.findByRole("img", { name: "Sopa na taça" });
    expect(img.getAttribute("src")).toBe("https://example.org/fotos/sopa.jpg");
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(screen.getByTestId("photo-credit").textContent).toBe("Foto: da fonte original");
    fireEvent.error(img);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Sopa na taça" })).toBeNull());
  });

  it("renders recipe text as text, never HTML", async () => {
    const evil = soup();
    evil.steps[0]!.instruction = '<img src=x onerror="alert(1)">Passo';
    await db.catalogs.put({ version: "0123456789abcdef", sha256: "x".repeat(64), recipes: [evil], storedAt: 1 });
    window.location.hash = "#/receita/creme-de-cenoura-exemplo";
    const { container } = render(<App />);
    await screen.findByText('<img src=x onerror="alert(1)">Passo');
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("guided cooking", () => {
  it("starts with the checklist, shows one step at a time and resumes after reload", async () => {
    window.location.hash = "#/receita/creme-de-cenoura-exemplo";
    const first = render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Começar a cozinhar" }));
    await screen.findByRole("heading", { name: "Separa os ingredientes" });
    fireEvent.click(screen.getByRole("checkbox", { name: /cebola/ }));
    await waitFor(async () => expect((await db.sessions.toArray())[0]!.checkedIngredientIds).toEqual(["cebola"]));
    fireEvent.click(screen.getByRole("button", { name: "Começar passos" }));
    await screen.findByText(/Passo 1 de 8/);
    fireEvent.click(screen.getByRole("button", { name: "Próximo passo" }));
    await screen.findByText(/Passo 2 de 8/);
    expect(screen.getByText("Vel. 5")).toBeTruthy();
    expect(screen.getByText("Sem aquecimento")).toBeTruthy();
    expect(screen.getByText("Indicação original: 5 seg/vel 5")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Progresso da receita" }).getAttribute("aria-valuenow")).toBe("2");
    expect(screen.getByText("25%")).toBeTruthy();
    expect(screen.getByText("Velocidade")).toBeTruthy();
    // The ingredients pill toggles the full list without leaving the step.
    const pill = screen.getByRole("button", { name: "Ingredientes" });
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(pill);
    expect(screen.getByRole("region", { name: "Ingredientes" })).toBeTruthy();

    // No automatic advance.
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByText(/Passo 2 de 8/)).toBeTruthy();

    // Simulated reload: unmount everything and render again from the URL.
    const hash = window.location.hash;
    first.unmount();
    window.location.hash = hash;
    render(<App />);
    await screen.findByText(/Passo 2 de 8/);
  });

  it("keeps the pinned revision when the catalog updates during a session", async () => {
    window.location.hash = "#/receita/creme-de-cenoura-exemplo";
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Começar a cozinhar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Começar passos" }));
    await screen.findByText(/Passo 1 de 8/);
    const updated = soup();
    updated.revision = 2;
    updated.steps[0]!.instruction = "Instrução alterada";
    await db.catalogs.put({ version: "fedcba9876543210", sha256: "y".repeat(64), recipes: [updated], storedAt: 2 });
    await db.meta.put({ key: "sync", activeVersion: "fedcba9876543210", lastSuccessAt: 2, lastAttemptAt: 2, lastErrorCode: null });
    await screen.findByText(/Existe uma revisão mais recente/);
    expect(screen.getByText("Descasca a cebola e o dente de alho e corta a cebola em quartos.")).toBeTruthy();
    expect(screen.queryByText("Instrução alterada")).toBeNull();
  });

  it("requires confirmation to finish", async () => {
    window.location.hash = "#/receita/pao-simples-exemplo";
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Começar a cozinhar" }));
    await screen.findByRole("heading", { name: "Separa os ingredientes" });
    const s = (await db.sessions.toArray())[0]!;
    await db.sessions.update(s.id, { phase: "steps", stepId: "cozer-forno" });
    fireEvent.click(await screen.findByRole("button", { name: "Terminar receita" }));
    expect((await db.sessions.get(s.id))!.status).toBe("active");
    fireEvent.click(screen.getByRole("button", { name: "Sim, terminar" }));
    await screen.findByText(/Receita terminada/);
  });
});
