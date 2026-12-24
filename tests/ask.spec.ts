import { expect, test, type Page } from "@playwright/test";
import { getQuestions } from "../lib/content";

const questions = getQuestions();
const answer = (page: Page) => page.locator(".ask-words .is-on h2 .sr-only");
const button = (page: Page, name: string) => page.locator(".ask").getByRole("button", { name, exact: true });
const stage = (page: Page) => page.getByRole("slider");
const picture = (page: Page) => page.locator(".stage canvas").evaluate((el) => (el as HTMLCanvasElement).toDataURL());
const waiting = (page: Page) => page.locator(".ask-words .is-on [aria-hidden] span:not(.is-said)");   // words still to be said

test("it moves on to the next question by itself", async ({ page }) => {
  await page.goto("/");
  await expect(answer(page)).toHaveText(questions[0].answer);
  await expect(answer(page)).toHaveText(questions[1].answer, { timeout: 20_000 });
});

test("a picked question is answered, held, and then it carries on", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/");
  await button(page, questions[2].ask).click();
  await page.mouse.move(2, 2);
  await expect(button(page, questions[2].ask)).toHaveAttribute("aria-pressed", "true");
  await expect(waiting(page)).toHaveCount(0, { timeout: 12_000 });
  await page.waitForTimeout(6000);
  await expect(answer(page)).toHaveText(questions[2].answer);
  await expect(answer(page)).toHaveText(questions[3].answer, { timeout: 10_000 });
  await expect(button(page, "Pause")).toBeVisible();
});

test("pause holds everything still until the visitor plays it again", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(3000);   // halfway through a change
  await button(page, "Pause").click();
  await page.waitForTimeout(200);
  const held = await picture(page);
  await page.waitForTimeout(1500);
  expect(await picture(page)).toBe(held);
  await button(page, "Play").click();
  await expect.poll(() => picture(page)).not.toBe(held);
});

test("an answer waits while its link has focus", async ({ page }) => {
  await page.goto("/");
  await expect(waiting(page)).toHaveCount(0, { timeout: 12_000 });
  const link = page.locator(".ask-words .is-on a");
  await link.focus();
  await page.waitForTimeout(7000);
  await expect(link).toBeFocused();
});

test("nothing moves on the page while it runs", async ({ page }) => {
  await page.goto("/");
  const places = () => page.locator(".ask-intro, .stage, .ask-words, .ask-list, .ask-pause").evaluateAll((all) => all.map((el) => JSON.stringify(el.getBoundingClientRect())));
  await button(page, "Pause").click();   // its label is the only one that changes
  await button(page, "Play").click();
  await page.evaluate(() => { document.fonts.ready.then(() => scrollTo(0, 0)); });
  const before = await places();
  for (const q of questions) {
    await button(page, q.ask).click();
    await page.waitForTimeout(700);
    expect(await places(), q.ask).toEqual(before);
  }
});

test.describe("with reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(button(page, "Play")).toBeVisible();
  });

  test("every answer is there at once, with its own still picture", async ({ page }) => {
    const seen = new Set<string>();
    for (const q of questions) {
      await button(page, q.ask).click();
      await expect(answer(page)).toHaveText(q.answer);
      await expect(waiting(page)).toHaveCount(0);
      await expect(page.locator(".ask-words .is-on a")).toBeVisible();
      await page.waitForTimeout(200);
      const still = await picture(page);
      await page.waitForTimeout(200);
      expect(await picture(page), q.ask).toBe(still);
      seen.add(still);
    }
    expect(seen.size).toBe(questions.length);
  });

  test("it can be turned by dragging or with the arrow keys", async ({ page }) => {
    await expect.poll(() => picture(page).then((p) => p.length)).toBeGreaterThan(10_000);
    const start = await picture(page);
    const box = (await stage(page).boundingBox())!;
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 100, { steps: 5 });
    await page.mouse.up();
    await expect(stage(page)).not.toHaveAttribute("aria-valuenow", "0");
    await page.waitForTimeout(200);
    const dragged = await picture(page);
    expect(dragged).not.toBe(start);
    await stage(page).press("ArrowLeft");
    await expect.poll(() => picture(page)).not.toBe(dragged);
  });
});
