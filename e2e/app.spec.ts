import { expect, test } from "@playwright/test";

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
