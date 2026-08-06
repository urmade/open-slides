import { readFile, stat } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";

test("redirects to the authenticated deck library", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/decks$/);
  await expect(page).toHaveTitle("Decks · Grok Slides");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Presentations with a point of view.",
    }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Analytical Engine" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create blank" })).toBeVisible();
});

test("creates, renames, duplicates, and deletes a blank deck", async ({ page }) => {
  await page.goto("/decks");

  await page.getByRole("button", { name: "Create blank" }).click();
  const createDialog = page.getByRole("dialog");
  await createDialog.getByLabel("Deck title").fill("Lifecycle test deck");
  await createDialog.getByRole("button", { name: "Create deck" }).click();

  let card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Lifecycle test deck", exact: true }) });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Rename" }).click();

  const renameDialog = page.getByRole("dialog");
  await renameDialog.getByLabel("Deck title").fill("Lifecycle test deck — renamed");
  await renameDialog.getByRole("button", { name: "Save new title" }).click();

  card = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Lifecycle test deck — renamed", exact: true }),
  });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Duplicate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Duplicate deck" }).click();

  const duplicateCard = page.getByRole("article").filter({
    has: page.getByRole("heading", {
      name: "Lifecycle test deck — renamed (Copy)",
      exact: true,
    }),
  });
  await expect(duplicateCard).toBeVisible();
  await duplicateCard.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete deck" }).click();
  await expect(duplicateCard).toHaveCount(0);

  await card.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete deck" }).click();
  await expect(card).toHaveCount(0);
});

test("reports application health", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.ok()).toBe(true);
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});

test("shows managed sharing and organization insights", async ({ page }) => {
  await page.goto("/decks/deck-sample");
  await page.getByRole("button", { name: "Share" }).click();

  const sharingDialog = page.getByRole("dialog", { name: "Share this presentation" });
  await expect(sharingDialog).toBeVisible();
  await expect(sharingDialog.getByText("Primary owner")).toBeVisible();
  await expect(sharingDialog.getByText("Grace Hopper")).toBeVisible();
  await expect(sharingDialog.getByText("Public")).toHaveCount(0);
  await expect(sharingDialog.getByText(/link access/i)).toHaveCount(0);
  await sharingDialog.getByRole("button", { name: "Done" }).click();

  await page.goto("/insights");
  await expect(
    page.getByRole("heading", { level: 1, name: "Signals from how your team builds." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Exports by format" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Theme popularity" })).toBeVisible();
});

test("generates, edits, presents, and exports an editable deck", async ({ page }) => {
  await page.goto("/decks/new");
  await page.getByLabel("Deck title").fill("Generation export check");
  await page
    .getByLabel("Prompt or brief")
    .fill(
      "Grok Slides turns a focused brief into a structured narrative. Teams can refine every page and keep a clear revision history.\n\nThe result stays editable, shareable, and ready to present.",
    );
  await page.getByRole("button", { name: "Generate deck" }).click();

  await expect(page).toHaveURL(/\/decks\/deck-[^/]+$/, { timeout: 15_000 });
  await expect(page.getByText("Generation export check", { exact: true }).first()).toBeVisible();

  const titleField = page.getByLabel("Title").first();
  await titleField.fill("Generation export verified");
  await expect(page.getByText(/Saved · R2/)).toBeVisible({ timeout: 10_000 });

  const themeSelect = page.getByLabel("Deck theme");
  await themeSelect.selectOption("theme-aurora");
  await expect(page.getByText(/Saved · R3/)).toBeVisible({ timeout: 10_000 });

  const presentLink = page.getByRole("link", { name: "Present" });
  await expect(presentLink).toBeVisible();
  const presentHref = await presentLink.getAttribute("href");
  expect(presentHref).toMatch(/\/present$/);

  await page.getByLabel("Export deck").click();
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: /Editable PowerPoint/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Generation export check.pptx");
  const downloadPath = await download.path();
  if (!downloadPath) {
    throw new Error("Playwright did not expose a downloaded PPTX path");
  }
  expect((await stat(downloadPath)).size).toBeGreaterThan(5_000);
  const files = unzipSync(new Uint8Array(await readFile(downloadPath)));
  const firstSlide = files["ppt/slides/slide1.xml"];
  if (!firstSlide) {
    throw new Error("Downloaded PPTX did not contain its first slide");
  }
  expect(strFromU8(firstSlide)).toContain("Generation export verified");

  if (!presentHref) {
    throw new Error("Present link did not include a destination");
  }
  await page.goto(presentHref);
  await expect(page.getByRole("link", { name: "Exit presentation" })).toBeVisible();
  await expect(page.getByText("Generation export verified", { exact: true })).toBeVisible();
});
