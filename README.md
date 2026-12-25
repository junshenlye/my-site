# jun_shen

> A personal site that stays honest — nothing published until it's real.

Built for a computing student in Singapore who wanted a home on the internet that reflects how he actually works: quietly, incrementally, and in public.

---

![Landing page](.github/screenshots/landing.png)

---

## The idea

Most portfolio sites are frozen in time. They show a version of you that existed at some point — and then slowly become a lie as you grow past them.

This site is built differently. The content is intentionally empty at launch. The writing section fills up as posts get written. Projects appear when they're worth documenting. Experience gets added when there's experience worth adding. Nothing is fabricated to make the page look fuller than it is.

The design reflects that too — clean holding states instead of placeholder content, and a structure that makes adding one new thing as simple as editing a text file.

---

## What's here

### ✦ Writing

Notes from learning computing. The blog is for things worth writing down — explanations of concepts I had to work out myself, reflections on building things, observations about how software works. Written slowly, published when they're ready.

![Blog](.github/screenshots/blog.png)

---

### ✦ Projects

Things built to understand. Not a portfolio of polished deliverables — more a record of learning through making. Each project gets a writeup that explains what it was, what the interesting problem was, and what came out of it.

![Projects](.github/screenshots/projects.png)

---

### ✦ Experience

Roles and education, documented plainly. Added as they accumulate. No inflated titles or vague descriptions — just what happened and what it involved.

![Experience](.github/screenshots/experience.png)

---

## How it stays current

The site is designed to be updated like a notebook, not rebuilt like a project. New content is a JSON entry and an HTML file. No CMS, no dashboard, no rebuild pipeline to think about. Write the post, drop the file in, push — it's live.

The same applies to everything else. A new project is two lines in a manifest. A new experience entry is a JSON object. The structure stays out of the way so the actual work of writing and building can happen without friction.

### Adding a blog post

Blog posts live in two places:

1. Add a metadata entry to `content/blog/index.json` with `slug`, `title`, `date`, `category`, `description`, and `readTime`.
2. Create the matching HTML body at `content/blog/posts/<slug>.html`.

The blog loader sorts posts by the ISO `date` field automatically, newest first, so the JSON file does not need to stay manually ordered.

### Adding a project

1. Add an entry to `content/projects/index.json`. Only list the good ones. They show in this order.
2. Create the matching page at `content/projects/posts/<slug>.html`.

### The homepage

| Part | Component | Content |
|---|---|---|
| The questions | `Ask.tsx`, `Drawing.tsx`, `printer.ts`, `shapes.ts` | `content/questions.json`. Like a transformer that makes pictures: a row of layers comes towards you from left to right. A lit one glides along it, from static through large blocks to smaller ones, becoming clearer and larger, and every sixth layer keeps what it was. At the end the last one grows until the finished picture is all there is, drawn in text characters. More words fill in at each layer. It moves on by itself. Every answer must be true. The 3D scenes are in `shapes.ts`; `printer.ts` turns them into characters on the graphics card. Devices that can't do that get the still pictures in `public/drawings/`, so retake a still when its scene changes. `stack.webp` and `stack-small.webp` there are its first moment, which shows until the drawing starts. The drawing keeps the time, and the words follow it |

Competition results are in `content/results.json`. The experience page has a short skills list (`content/skills.json`) and a block for each job or project by kind of work (`Areas.tsx`, `content/areas.json`). Amber always means something is live.

---

### Checks and upkeep

Run `npm run check` before pushing. It lints, checks types, builds the site and tests every page in Chrome, on desktop and phone sizes.

| What | When | Needs |
|---|---|---|
| Checks (`ci.yml`) | Every pull request, pushes to `main`, and Mondays | Nothing |
| Agent review (`review.yml`) | Every pull request that isn't a draft | `ANTHROPIC_API_KEY` |
| Weekly upkeep (`maintain.yml`) | Mondays, or run by hand | `ANTHROPIC_API_KEY` |
| Dependency updates (`dependabot.yml`) | Mondays | Nothing |

The agents' instructions are in `.claude/agents/`. Agents comment and open pull requests. A person merges.

To turn the agents on:

1. Install the [Claude GitHub App](https://github.com/apps/claude) on this repo. Weekly upkeep needs it.
2. Add `ANTHROPIC_API_KEY` under Settings, Secrets and variables, Actions. Runs use paid credits.
3. Add a ruleset on `main` that requires a pull request and the `check` job. Without it, nothing but its instructions stops the upkeep agent pushing to `main`.

---

HTML is used intentionally instead of Markdown so post layouts can keep tighter visual control when needed.

---

## Built with

Next.js · TypeScript · IBM Plex · Vercel

---

*Everything on this site is real or not yet here.*
