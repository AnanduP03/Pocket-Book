import { expect, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

/**
 * The suite signs up more users from one IP than the production limit
 * (5/hour) allows. Clear only the signup counters, and only in the e2e
 * database (playwright.config.ts refuses any non-local URI).
 */
async function resetSignupLimit(): Promise<void> {
  const conn = await mongoose.createConnection(process.env.E2E_MONGODB_URI!).asPromise();
  try {
    await conn.db!.collection("rate_limits").deleteMany({ key: /^signup:/ });
  } finally {
    await conn.close();
  }
}

/** Sign up a brand-new throwaway user; returns its email. */
export async function signUpFreshUser(page: Page): Promise<string> {
  await resetSignupLimit();
  const email = `e2e-${Date.now()}-${randomBytes(3).toString("hex")}@pocketbook.test`;
  await page.goto("/auth/signup");
  await page.getByLabel("Name").fill("E2E Tester");
  await page.getByLabel("Email").fill(email);
  // Random per run, never stored: these accounts are disposable.
  await page.getByLabel("Password").fill(randomBytes(12).toString("base64url"));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return email;
}
