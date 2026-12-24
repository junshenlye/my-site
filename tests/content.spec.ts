import fs from "fs";
import path from "path";
import { expect, test } from "@playwright/test";
import { getBlogPosts, getProjects, getQuestions, getResults } from "../lib/content";

test.skip(({ isMobile }) => isMobile, "Reads files only, so once is enough");

const content = path.join(process.cwd(), "content");

test("every project and post has a page body", () => {
  for (const p of getProjects()) expect(fs.existsSync(path.join(content, "projects/posts", `${p.slug}.html`)), p.slug).toBe(true);
  for (const p of getBlogPosts()) expect(fs.existsSync(path.join(content, "blog/posts", `${p.slug}.html`)), p.slug).toBe(true);
});

test("slugs are unique", () => {
  for (const list of [getProjects(), getBlogPosts()]) {
    const slugs = list.map((x) => x.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  }
});

const pages = new Set(["/experience", ...getProjects().map((p) => `/projects/${p.slug}`), ...getBlogPosts().map((p) => `/blog/${p.slug}`)]);

test("every homepage answer is short and leads somewhere", () => {
  for (const q of getQuestions()) {
    expect([...pages, "/projects"], q.ask).toContain(q.href);
    expect(q.more.length, q.ask).toBeLessThan(150);
  }
});

test("results link to real projects", () => {
  const pages = getProjects().map((p) => `/projects/${p.slug}`);
  for (const r of getResults()) if (r.href) expect(pages).toContain(r.href);
});

test("no phone number, email or key is published", () => {
  const files = fs.readdirSync(content, { recursive: true, encoding: "utf-8" }).filter((f) => /\.(json|html)$/.test(f));
  for (const file of files) {
    const text = fs.readFileSync(path.join(content, file), "utf-8");
    expect(text, file).not.toMatch(/[\w.+-]+@[\w-]+\.\w{2,}/);
    expect(text, file).not.toMatch(/(?:\+65[ -]?)?\b[89]\d{3}[ -]\d{4}\b/);
    expect(text, file).not.toMatch(/\b(?:sk-|ghp_|AKIA|sEd)[A-Za-z0-9]{12,}/);
  }
});
