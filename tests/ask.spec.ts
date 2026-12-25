import { expect, test, type Page } from "@playwright/test";
import { getQuestions } from "../lib/content";

const questions = getQuestions();
const answer = (page: Page) => page.locator(".ask-words .is-on h2 .sr-only");
const stage = (page: Page) => page.getByRole("slider");
const picture = (page: Page) => page.locator(".stage canvas").evaluate((el) => (el as HTMLCanvasElement).toDataURL());
const waiting = (page: Page) => page.locator(".ask-words .is-on [aria-hidden] span:not(.is-said)");   // words still to be said

const said = (page: Page) => page.locator(".ask-words .is-on :is(h2, h2 + p) :is(.is-said, .is-new)").count();
const noCard = async (page: Page) => { await page.waitForTimeout(500); return page.locator(".stage img").isVisible(); };

type Held = Window & { allowed?: number };
/** The browser says that a drawing program is still being prepared, except for the first `allowed` ones. */
const holdPrograms = (page: Page) => page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype, link = gl.linkProgram, ask = gl.getProgramParameter, all: WebGLProgram[] = [];
  gl.linkProgram = function (program) { all.push(program); link.call(this, program); };
  gl.getProgramParameter = function (program, name) {
    return name === 0x91b1 && all.indexOf(program) >= ((window as Held).allowed ?? 0) ? false : ask.call(this, program, name);      // COMPLETION_STATUS_KHR
  };
});

test("the words wait for a drawing that is late", async ({ page }) => {
  await holdPrograms(page);
  await page.goto("/");
  test.skip(await noCard(page), "no graphics card here");
  await page.waitForTimeout(1500);
  expect(await said(page)).toBe(0);
  await expect(stage(page)).toHaveClass(/is-empty/);           // which shows a saved picture
  await page.evaluate(() => { (window as Held).allowed = 3; });           // enough for the stack at rest, not for the first picture
  await expect(stage(page)).not.toHaveClass(/is-empty/);
  await page.waitForTimeout(1500);
  expect(await said(page)).toBe(0);
  await page.evaluate(() => { (window as Held).allowed = Infinity; });
  await expect(waiting(page)).toHaveCount(0, { timeout: 8000 });
});

test("a tap waits for the next picture when that is late", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await holdPrograms(page);
  await page.addInitScript(() => { (window as Held).allowed = 5; });      // the stack at rest, and the first picture
  await page.goto("/");
  test.skip(await noCard(page), "no graphics card here");
  await expect(waiting(page)).toHaveCount(0, { timeout: 8000 });
  await stage(page).click();
  await page.waitForTimeout(2000);
  expect(await said(page)).toBe(0);
  await page.evaluate(() => { (window as Held).allowed = Infinity; });
  await expect(waiting(page)).toHaveCount(0, { timeout: 8000 });
  await expect(answer(page)).toHaveText(questions[1].answer);
  expect(errors).toEqual([]);
});

test("the words and the drawing stop together when the tab is hidden", async ({ page }) => {
  const show = (hidden: boolean) => page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await page.goto("/");
  test.skip(await noCard(page), "no graphics card here");
  await expect.poll(() => said(page)).toBeGreaterThan(4);
  await show(true);
  await page.waitForTimeout(100);
  const words = await said(page), drawing = await picture(page);
  await page.waitForTimeout(1500);
  expect(await said(page)).toBe(words);
  expect(await picture(page)).toBe(drawing);
  await expect(waiting(page)).not.toHaveCount(0);
  await show(false);
  await expect(waiting(page)).toHaveCount(0, { timeout: 8000 });
});

test("it moves on to the next question by itself", async ({ page }) => {
  await page.goto("/");
  await expect(answer(page)).toHaveText(questions[0].answer);
  await expect(answer(page)).toHaveText(questions[1].answer, { timeout: 25_000 });
});

test("the first picture comes before any question, and a link shows itself when it gets focus", async ({ page }) => {
  await holdPrograms(page);                                    // so there is time to look
  await page.goto("/");
  test.skip(await noCard(page), "no graphics card here, so there is no first picture");
  const link = page.locator(".ask-words .is-on a");
  await expect(page.locator(".ask-words .is-on .ask-now [data-static]").first()).toBeAttached();
  await expect(link).toHaveAccessibleName(questions[0].link);
  await expect(link).toHaveCSS("opacity", "0");
  await stage(page).focus();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("opacity", "1");
  await link.blur();
  await page.evaluate(() => { (window as Held).allowed = Infinity; });
  await expect(page.locator(".ask-words .is-on .ask-now [data-static]")).toHaveCount(0, { timeout: 12_000 });
  await expect(link).toHaveCSS("opacity", "1");
});

test("when a drawing program doesn't work it shows a saved picture", async ({ page }) => {
  await page.addInitScript(() => {
    const set = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (shader, code) { set.call(this, shader, code.replace("void main()", "broken")); };
  });
  await page.goto("/");
  await expect(page.locator(".stage img")).toBeVisible();
  await expect(page.locator(".stage canvas")).toBeHidden();
});

test("without a graphics card it shows a saved picture, and the question at once", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/");
  await expect(page.locator(".stage img")).toBeVisible();
  await expect(page.locator(".ask-words .is-on .ask-now [data-static]")).toHaveCount(0);
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("every word can be read", async ({ page }) => {
    await page.goto("/");
    for (const words of await page.locator(".ask-words .is-on [aria-hidden] span").all()) await expect(words).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await expect(page.locator(".ask-words .is-on a")).toHaveCSS("opacity", "1");
  });
});

test("tapping the drawing goes on to the next question", async ({ page }) => {
  await page.goto("/");
  await stage(page).click();
  await expect(answer(page)).toHaveText(questions[1].answer);
});

test("the first screen has nothing to press except links", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".ask button")).toHaveCount(0);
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
  const places = () => page.locator(".ask-intro, .stage, .ask-words").evaluateAll((all) => all.map((el) => JSON.stringify(el.getBoundingClientRect())));
  await page.evaluate(() => document.fonts.ready.then(() => scrollTo(0, 0)));
  const before = await places();
  for (const q of questions.slice(1)) {
    await stage(page).click();
    await expect(answer(page)).toHaveText(q.answer);
    expect(await places(), q.ask).toEqual(before);
  }
});

test.describe("with reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(waiting(page)).toHaveCount(0);
  });

  test("every answer is there at once, with its own still picture", async ({ page }) => {
    const seen = new Set<string>();
    for (const q of questions) {
      await expect(answer(page)).toHaveText(q.answer);
      await expect(waiting(page)).toHaveCount(0);
      await expect(page.locator(".ask-words .is-on a")).toBeVisible();
      await page.waitForTimeout(200);
      const still = await picture(page);
      await page.waitForTimeout(200);
      expect(await picture(page), q.ask).toBe(still);
      seen.add(still);
      await stage(page).click();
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
