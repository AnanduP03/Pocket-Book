import { expect, test } from "@playwright/test";
import { signUpFreshUser } from "./helpers";

test("a new user sees the welcome checklist and empty states", async ({ page }) => {
  await signUpFreshUser(page);
  await expect(page.getByRole("heading", { name: "Welcome to Pocketbook" })).toBeVisible();
  await page.goto("/variable");
  await expect(page.getByText("Nothing logged this month yet")).toBeVisible();
  await page.goto("/fixed");
  await expect(page.getByText("No bills yet")).toBeVisible();
});

test("log an expense, then undo it", async ({ page }) => {
  await signUpFreshUser(page);
  await page.goto("/variable");
  await page.getByRole("button", { name: "Log an expense" }).click();
  const sheet = page.getByRole("dialog", { name: "Quick log" });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Amount").fill("240");
  await sheet.getByRole("radio").first().click();
  await sheet.getByRole("button", { name: /^Log/ }).click();
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Logged" });
  await expect(toast).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("main [data-list-row]")).toHaveCount(1);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("main [data-list-row]")).toHaveCount(0);
});

test("add a bill due today and mark it paid", async ({ page }) => {
  await signUpFreshUser(page);
  await page.goto("/fixed?new=1");
  const form = page.getByRole("dialog");
  await form.getByLabel("Amount").fill("1500");
  await form.getByLabel("Name").fill("E2E Gym");
  await form.locator('button[type="submit"]').click();
  await expect(page.getByText("E2E Gym").first()).toBeVisible();
  await page.getByRole("button", { name: "Mark E2E Gym paid" }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: /paid/i }).first()).toBeVisible();
});

test("set a monthly budget", async ({ page }) => {
  await signUpFreshUser(page);
  await page.goto("/budgets");
  await page.locator("main button").filter({ hasText: /Food/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#budget-amount").fill("4000");
  await sheet.getByRole("button", { name: "Save budget" }).click();
  await expect(page.locator("main")).toContainText("4,000");
});

test("one user never sees another user's spending", async ({ browser }) => {
  const a = await browser.newPage();
  await signUpFreshUser(a);
  await a.goto("/variable");
  await a.getByRole("button", { name: "Log an expense" }).click();
  const sheet = a.getByRole("dialog", { name: "Quick log" });
  await sheet.getByLabel("Amount").fill("777");
  await sheet.getByRole("radio").first().click();
  await sheet.getByRole("button", { name: /^Log/ }).click();
  await expect(a.locator("[data-sonner-toast]").filter({ hasText: "Logged" })).toBeVisible();

  const ctx = await browser.newContext();
  const b = await ctx.newPage();
  await signUpFreshUser(b);
  const res = await b.request.get("/api/internal/search?q=777");
  expect((await res.json()).data.groups).toEqual([]);
  await b.goto("/variable");
  await expect(b.getByText("Nothing logged this month yet")).toBeVisible();
  await ctx.close();
});
