import { expect, test } from "@playwright/test";

test("the failsafe stops the motor", async ({ page }) => {
  await page.goto("/projects/flume");
  await page.getByRole("button", { name: "Crash the computer" }).click();
  await expect(page.locator(".panel-status")).toHaveText(/The driver did it alone/, { timeout: 12_000 });
  await expect(page.locator(".motor b")).toHaveText("0");
});

test("without the failsafe the motor keeps turning", async ({ page }) => {
  await page.goto("/projects/flume");
  await page.locator(".panel").getByRole("button", { name: "Off" }).click();
  await page.getByRole("button", { name: "Crash the computer" }).click();
  await expect(page.locator(".panel-status")).toHaveText(/Still turning/, { timeout: 12_000 });
  await expect(page.locator(".motor b")).toHaveText("5");
});
