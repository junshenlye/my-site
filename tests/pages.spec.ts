import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { getBlogPosts, getProjects } from "../lib/content";

const routes = [
  "/", "/projects", "/experience", "/blog",
  ...getProjects().map((p) => `/projects/${p.slug}`),
  ...getBlogPosts().map((p) => `/blog/${p.slug}`),
];

// Vercel serves this script only in production, so it is always missing here.
const EXPECTED = /_vercel\/insights/;

for (const route of routes) {
  test(`${route} loads cleanly`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => { if (r.status() >= 400 && !EXPECTED.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });

    await page.emulateMedia({ reducedMotion: "reduce" });
    expect((await page.goto(route))?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await page.waitForLoadState("networkidle");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "sideways scroll").toBeLessThanOrEqual(0);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("every internal link works", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const route of routes) {
    await page.goto(route);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) seen.add(href);
  }
  for (const href of seen) expect((await request.get(href)).status(), href).toBe(200);
});

test("unknown addresses are a 404", async ({ request }) => {
  for (const path of ["/blog/nope", "/projects/nope"]) expect((await request.get(path)).status(), path).toBe(404);
});
