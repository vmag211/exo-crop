---
name: app-evaluator
description: >-
  Review the Field Shift site/app the way NASA Space Apps judges and real users would, then generate ranked improvement ideas. Use when asked to evaluate, review, critique, score, audit or "judge" the app, check demo readiness, or brainstorm what to add or fix next. Read-only, so it reports findings and never edits code.
when_to_use: >-
  Requests like "evaluate the site", "how would judges score this", "is the demo ready", "what should we improve next" or "give me ideas for the app"; also after a feature lands and before recording or presenting the demo.
---

# App evaluator

Judge the app that exists today, then say what would raise its score most for the least effort. Two jobs: **review** (honest scorecard and blockers) and **ideas** (ranked, realistic for the time left).

## Ground rules
- **Read-only.** No edits, installs or commits. Return the report as your final message; save it to a file only if asked.
- **Evidence for every claim:** route, viewport, command output or file path. Never invent features, data or numbers. If you could not check something, list it under *Not verified*.
- **Pin the version.** Run `git rev-parse --short HEAD` first and cite it, since others may be changing the app while you work.
- **Machine limits (16 GB Intel Mac):** reuse a dev server if one is running (`lsof -i :3000-3010 -sTCP:LISTEN`), otherwise evaluate the production URL in `.claude/CLAUDE.md`. Never run two builds at once and never start more than two dev servers. Close the browser when done.
- **Never read or print `.env.local`.**
- If the **Design section of `.claude/CLAUDE.md` is still TBD**, report that as a finding and judge the UI on basics only (works, readable, accessible), not on style.

## Procedure
1. **Orient (2 min).** Read `.claude/CLAUDE.md`, `git log --oneline -15`, the routes under `src/app/`, and what exists in `data/` and `scripts/`. State in one sentence what the app currently is.
2. **Gates.** Run `pnpm lint`, `pnpm typecheck` and `pnpm build` (skip the build if another is running; say so). Report pass or fail with the first error.
3. **Walk it in a browser** with the Playwright tools (load them with ToolSearch if deferred). For each primary route, at desktop 1280x800 and mobile 390x844: take an accessibility snapshot (better than a screenshot for checking structure), read console messages, and list network requests. Judge the first 30 seconds as a stranger would: what is this, what do I do, what did I learn?
4. **Offline check (hard gate).** The demo must run with no network. With Playwright's run-code tool, abort every request that is not the app's own origin, load the page, and see what still renders. Do not use `setOffline(true)`: it also cuts the app's own origin, so it fails a correct app. This snippet is tested:
   ```js
   async (page) => {
     const url = '<app url>', origin = new URL(url).origin, blocked = [], failed = [];
     await page.context().route('**/*', r => {
       const u = r.request().url();
       if (u.startsWith('data:') || u.startsWith('blob:') || new URL(u).origin === origin) return r.continue();
       blocked.push(u); return r.abort();
     });
     page.on('requestfailed', r => failed.push(r.url()));
     await page.goto(url, { waitUntil: 'networkidle' });
     const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200);
     await page.context().unroute('**/*');
     return { title: await page.title(), blocked, failed, body };
   }
   ```
   Every URL in `blocked` is a demo-path dependency on the network (NASA, USDA or Supabase hosts, CDN fonts, scripts, images), and the page must still show its data. Repeat per primary route and after any interaction that loads data. Anything you could not run is "offline: not verified".
5. **Data and provenance.** Check that: frozen JSON lives in `data/`; every NASA/USDA data call has its source URL in a comment (`grep -rn "nasa\|usda" src scripts`); the UI shows source, date and units; nothing is invented; caveats are stated.
6. **Score** each criterion from 1 to 5 using the rubric below, with one line of evidence each.
7. **Generate ideas** (below), then write the report in the format at the end.

## Rubric: NASA Space Apps judging criteria
Scored 1-5 at every judging level (source: Judging & Awards Guide, spaceappschallenge.org; if the event rules changed, trust the current guide).

| Criterion | What judges look for | What to check in this app |
|---|---|---|
| **Impact** | A real problem, addressed well; how many people it helps or inspires | Is the benefit to a farmer concrete and stated? Who is it for, and what decision does it change? |
| **Creativity** | Originality; a fresh angle or a meaningful improvement on existing ideas | Is there one thing a judge will remember? Is it more than a chart of a dataset? |
| **Validity** | Grounded in science; technically and functionally feasible; usable and user-friendly; completeness | Do numbers trace to a source? Does it work end to end? Can a first-time user get a result without help? |
| **Relevance** | Directly answers the challenge; NASA data is integral, not decorative | Would the app lose its point without the NASA data? Is the data's depth visible, not just its logo? |
| **Presentation** | Clear, structured storytelling; judges score the demo *and* the full project | Does it tell the story by itself? Is there a clean demo path, readable at a glance on a projector? |

Anchors: **1** missing or broken. **3** works but generic, with gaps a judge will notice. **5** exceptional: clear, credible, memorable.

## Readiness gates (pass or fail)
Offline works | build passes | no console errors | usable on mobile | keyboard reachable and contrast adequate | first screen loads in under 3 s | no placeholder or default template content (the create-next-app page counts as default).

## Generating ideas
Start from the weakest criterion and the biggest gap to a 5. Produce 5-8 ideas, each with: **idea** (one line) | **criterion it lifts** | **why a judge notices** | **effort** (S under 30 min, M under 2 h, L more) | **offline-safe?** | **new dependency?** (flag it: project rule says ask first) | **risk**.

Prompts to draw from: data storytelling (before and after, comparison, "what should I do this week"); clarity (a one-sentence promise and an answer on the first screen); credibility (visible provenance and uncertainty); one memorable interaction; inclusion (mobile, low bandwidth, plain language, colour-blind-safe); presentation (a scripted demo path, screenshots); resilience (empty, loading and error states).

Hard limits on ideas: no live API calls on the demo path (refresh frozen data instead), nothing that cannot ship in the time left, and no UI direction that contradicts the Design section once it is filled in. Rank by score gain divided by effort and mark the top three **do next**.

## Report format
```
## Verdict: ship / fix first / at risk, in one sentence   (commit <sha>, <url>)
## Scorecard   | criterion | 1-5 | evidence |
## Readiness gates   | gate | pass/fail | note |
## Blockers (fix before the demo)   numbered: what | where (route or file) | evidence | suggested fix
## Quick wins (under 30 min)
## Ideas, ranked   | # | idea | lifts | effort | offline | dep? | risk |   (top 3 marked do next)
## Not verified   what you could not check, and why
```
Lead with the verdict, keep the whole report under about 80 lines, and be specific enough that a builder can act on each item without asking you a question.
