import { expect, test } from "@playwright/test";

test("renders the landing page", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Grok Slides");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Shape complex ideas into clear slides.",
    }),
  ).toBeVisible();
});

test("reports application health", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.ok()).toBe(true);
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});
