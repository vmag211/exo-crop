# Exo Crop: NASA Space Apps 2026

Exo Crop is our entry for the "Field Shift: Adapting Farms with NASA Data" challenge (the official challenge title; keep it as written).
Status: scaffold only. There are no pages, UI, data fetching, schema or product features yet.

Next.js-specific guidance (read before writing Next code; this Next version differs from older docs):

@../AGENTS.md

## Stack

Next.js 16 (App Router, TypeScript strict, `@/*` -> `src/*`) + Tailwind CSS 4 + Supabase (`@supabase/supabase-js`) + Vercel. No component library (no shadcn). **pnpm only**: never npm or yarn.

## Commands

```
pnpm install        # install deps
pnpm dev            # dev server (http://localhost:3000)
pnpm lint           # eslint
pnpm typecheck      # next typegen && tsc --noEmit
pnpm build          # production build
```

Before committing code changes, `pnpm lint && pnpm typecheck && pnpm build` must pass.

## Layout

- `src/app/` App Router routes and layouts. `src/lib/supabase.ts` is the shared Supabase client.
- `data/` frozen JSON for the offline demo (create it when the first dataset is frozen).
- `.paradev/` Paradev workspace setup. `.mcp.json` project-scope MCP servers. `.claude/` project config and skills.
- `.env.example` documents env vars. `.env.local` is the real one (see Secrets).

## Rules

- Small, focused commits. Only touch the folders the task names.
- Ask before adding a dependency. Ask before installing any skill or plugin.
- The demo must run offline: frozen JSON in `data/`, no live API calls on the demo path.
- Put the source URL in a comment next to every NASA/USDA data call.

## Secrets and env

- Vars: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `NEXT_PUBLIC_` values ship to the browser, and the publishable key is safe there.
- The Supabase secret / service_role key never goes in client code, a `NEXT_PUBLIC_` var, or git.
- `.env.local` is gitignored and owned by the repo owner. Do not read, print, or commit it (it is denied in `.claude/settings.json`). `.env.example` is tracked via a `!.env.example` line in `.gitignore`; keep its values empty.
- Production: https://exo-crop.earth/ (also served at https://fieldshift-dun.vercel.app/; Vercel is connected to this repo, so a push to `main` starts a build). Production env vars are set in the Vercel dashboard.

## Supabase

- Client: `getSupabase()` from `@/lib/supabase` returns the browser client, or null on the server and when the env vars are missing. App code goes through `@/lib/saved` (optional sign-in with an email magic link, saved fields and setups). Schema: `supabase/migrations/`, setup steps in `supabase/README.md`.
- MCP: `.mcp.json` adds the Supabase MCP at project scope, read-only and scoped to this project. First use needs the `/mcp` OAuth login.
- New tables are NOT exposed to the Data API by default (new projects since 2026-05-30, all projects since 2026-10-30). Each public-read table needs, in this order:
  ```sql
  alter table public.my_table enable row level security;
  grant select on public.my_table to anon;
  create policy "public read" on public.my_table for select to anon using (true);
  ```
  `using (true)` makes every row readable by anyone with the publishable key: only for public data. `to anon` covers signed-out visitors only; if signed-in users must read too, also `grant select ... to authenticated` and use `to anon, authenticated`.
- Use the project `supabase` skill for any Supabase work.

## Paradev workspaces

Workspaces are git worktrees and only contain git-tracked files. `.paradev/config.json` runs `.paradev/setup.sh`, which runs `pnpm install --frozen-lockfile` and copies `.env.local` from the root repo (`$SUPERSET_ROOT_PATH`). Keep setup fast.

## Parallel work and agent teams

Agent teams are on (experimental, set in `.claude/settings.json`). Terminal.app has no split panes, so teammates run in-process: arrow keys in the agent panel switch between them, Ctrl+T shows the task list. `claude agents` (or `←` on an empty prompt) opens agent view for background sessions.

- **Size:** 3-5 teammates at most, one workstream each. Every teammate costs a full context window, so use a single session for sequential or same-file work.
- **Own distinct files.** Two agents never edit the same file. Suggested split: data (`data/`, `scripts/`) goes to `data-freezer`; UI (`src/app/`, `src/components/`) goes to builders, only after the Design section is filled in; `src/lib/` and Supabase SQL go to one owner; `evaluator` is read-only.
- **Lead-only files:** `package.json`, `pnpm-lock.yaml`, `.claude/**`, root configs and this file. Teammates ask the lead for a dependency (rule: ask before adding one).
- **Git:** stage only your own paths (`git add <paths>`, never `git add -A`), make small commits, `git pull --rebase` before pushing, and only the lead pushes to `main`.
- **Machine:** one agent at a time runs `pnpm build`; at most two dev servers in total, each on its own port (`pnpm dev -p <port>`).
- **Isolation:** for parallel sessions use `claude --worktree <name>`. `.worktreeinclude` copies `.env.local` into each worktree, and Paradev's `setup.sh` does the same for its workspaces. Worktrees live under `.claude/worktrees/` (gitignored).
- **Agents and skills:** `data-freezer` freezes NASA/USDA data into `data/`. `evaluator`, which preloads the `app-evaluator` skill, scores the app against the Space Apps criteria, finds blockers and proposes ranked ideas.

## Machine limits

2019 Intel MacBook Pro, 16 GB. Run at most about 2 dev servers at once, stop them when done, and do not run builds in parallel.

## Design

Direction (set 2026-11-14, replaces the palette and type in `docs/fable-build-prompt.md` section 3; everything else there still applies):

- **Palette:** cream page (`cream` #F4EEE2), white cards (`paper`), deep teal ink for text (`loam` #12262A, `loam-2`, `muted`), one dark teal accent (`teal` #0E5459) for primary actions, links and selected states, `teal-soft` for selected backgrounds. Dark sections (the landing hero) use `teal-deep` #0A2F33 with white text. Risk stays low / medium / high = teal / wheat / clay, always with a word. Crop colours unchanged. Tokens only, defined in `src/app/globals.css`.
- **Type:** Geist for headings and body (crisp, tight tracking on headings), Geist Mono for figures with units. Bundled in `src/app/fonts/`.
- **Landing page:** looks like a landing page. A dark teal hero with white text and the interactive Earth, then on scroll the cream sections with text and graphs.
- **Layout:** responsive, 360 px phones to 2560 px ultrawide and short windows; no desktop-only gate. Mobile first (sm/md/lg/xl), no sideways page scroll, 44 px touch targets. Below 1024 px the header menu folds and the field rail is a sticky tab bar of views.
- Avoid the default shadcn/Tailwind look.
