# Field Shift: NASA Space Apps 2026

Entry for the "Field Shift: Adapting Farms with NASA Data" challenge.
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
- Production: https://fieldshift-dun.vercel.app/ (Vercel is connected to this repo, so a push to `main` starts a build). Production env vars are set in the Vercel dashboard.

## Supabase

- Client: `import { supabase } from "@/lib/supabase"`.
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

## Machine limits

2019 Intel MacBook Pro, 16 GB. Run at most about 2 dev servers at once, stop them when done, and do not run builds in parallel.

## Design

Direction: **TBD** (the owner will fill this in). Until then, build no UI, pages or components: `src/app/page.tsx` stays the create-next-app default. Once a direction is set, avoid the default shadcn/Tailwind look.
