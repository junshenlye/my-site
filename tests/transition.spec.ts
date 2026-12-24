import { expect, test } from "@playwright/test";

test("a project title carries over to its page", async ({ page }) => {
  await page.addInitScript(() => {
    const original = document.startViewTransition;
    document.startViewTransition = function (...args) {
      document.documentElement.dataset.transitioned = "yes";
      return original.apply(this, args);
    };
  });
  await page.goto("/projects");
  await page.getByRole("link", { name: "Stackplan" }).click();
  await expect(page).toHaveURL("/projects/stackplan");
  await expect(page.locator("html")).toHaveAttribute("data-transitioned", "yes");
});
