# Supabase setup for Exo Crop

## What this is

Exo Crop works with no account. Sign-in is optional. A signed-in grower can save their fields, their Compare setup and their planting crop choice.

Two tables hold that data:

- `public.saved_fields` holds one row per saved field. It has the field id, an optional name, and lat and lon for a live point.
- `public.field_configs` holds one row per field. It has the Compare setup as JSON (`{ weights, limits, scenario }`) and the plant crop.

Both tables use row-level security. A signed-in grower sees and changes only their own rows. Signed-out visitors have no access.

The app uses only the publishable key. If the two Supabase variables are missing, sign-in hides and the rest of the site works as before.

## 1. Apply the migration

The migration is `supabase/migrations/20261115120000_saved_items.sql`. It is safe to run twice.

**Option A: dashboard**

1. Open your project in the Supabase dashboard.
2. Go to SQL Editor.
3. Paste the whole file.
4. Click Run.

**Option B: CLI**

1. Find your project ref in the dashboard URL. It is the part after `/project/`.
2. Run `supabase link --project-ref <your-ref>`.
3. Run `supabase db push`.

The repo's Supabase MCP is read-only. So the project owner applies the migration.

## 2. Auth settings

**Authentication -> Sign In / Providers:** turn on Email. Magic link sign-in uses it.

**Authentication -> URL Configuration:**

- Site URL: `https://fieldshift-dun.vercel.app`
- Redirect URLs, add each one:
  - `https://fieldshift-dun.vercel.app/**`
  - `http://localhost:3000/**`
  - `http://localhost:3100/**`

After a grower clicks the link, Supabase sends them to `/<lang>/auth/callback?next=...`. `<lang>` is `en` or `es`. The `next` value is the page to return to. The app accepts same-site paths only.

Sign-in uses PKCE. The browser that asks for the link keeps a code verifier for it. So the grower must open the link in the same browser. If they open it in another browser or on another device, the app shows a calm message and asks them to request a new link.

The default email template works. It uses `{{ .ConfirmationURL }}`.

To make the link work across browsers, you can edit the Magic Link template so it points straight at the app:

```
{{ .SiteURL }}/en/auth/callback?token_hash={{ .TokenHash }}&type=email
```

The app accepts this form too. Use `/es/` in place of `/en/` for Spanish emails.

The built-in email sender is rate limited. It sends only a few emails per hour. That is enough for a demo. For anything more, set up custom SMTP in the Authentication email settings.

## 3. Environment

Set these two variables. Both come from the Supabase dashboard (Project Settings).

- `NEXT_PUBLIC_SUPABASE_URL`: the project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key. It starts with `sb_publishable_`.

**Locally:** put them in `.env.local`. Restart `pnpm dev` after you change them. Keep `.env.local` out of git.

**Vercel:** go to Project -> Settings -> Environment Variables. Add both. Then redeploy, so the new values reach the build.

Use only the publishable key. The secret or service_role key is never used by this app. It never goes in a `NEXT_PUBLIC_` variable, in client code, or in git.

## 4. Test the access rules (two users)

Run these in the SQL Editor. Use two real users. Go to Authentication -> Users and copy their ids. Replace `<USER_A_UUID>` and `<USER_B_UUID>` in each snippet. Pick users who have no saved rows yet, so the counts below are exact.

Every snippet ends with `rollback;`, so no test row is kept.

**Snippet 1: A sees only A's rows, and B cannot change them**

```sql
begin;
set local role authenticated;
-- act as user A
set local request.jwt.claims = '{"sub":"<USER_A_UUID>","role":"authenticated"}';
insert into public.saved_fields (field_id, name) values ('union-corn', 'Test A');
select count(*) from public.saved_fields; -- 1: A sees only A's row
-- act as user B
set local request.jwt.claims = '{"sub":"<USER_B_UUID>","role":"authenticated"}';
select count(*) from public.saved_fields; -- 0: B cannot see A's row
update public.saved_fields set name = 'hacked'; -- 0 rows updated
delete from public.saved_fields; -- 0 rows deleted
rollback;
```

**Snippet 2: B cannot write a row for A**

Run this on its own. The failing insert stops the run, which is the expected result.

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_B_UUID>","role":"authenticated"}';
insert into public.saved_fields (user_id, field_id) values ('<USER_A_UUID>', 'union-corn'); -- fails: row-level security
rollback;
```

If the editor stops at the error and leaves the transaction open, run `rollback;` on its own.

**Snippet 3: a signed-out visitor has no access**

Run this on its own. The error is the expected result.

```sql
begin;
set local role anon;
select count(*) from public.saved_fields; -- fails: permission denied
rollback;
```

**The same checks for `public.field_configs`**

Snippet 4: A sees only A's rows, and B cannot change them.

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_A_UUID>","role":"authenticated"}';
insert into public.field_configs (field_id, plant_crop) values ('union-corn', 'corn');
select count(*) from public.field_configs; -- 1: A sees only A's row
set local request.jwt.claims = '{"sub":"<USER_B_UUID>","role":"authenticated"}';
select count(*) from public.field_configs; -- 0: B cannot see A's row
update public.field_configs set plant_crop = 'hacked'; -- 0 rows updated
delete from public.field_configs; -- 0 rows deleted
rollback;
```

Snippet 5: B cannot write a row for A. Run this on its own.

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_B_UUID>","role":"authenticated"}';
insert into public.field_configs (user_id, field_id, plant_crop) values ('<USER_A_UUID>', 'union-corn', 'corn'); -- fails: row-level security
rollback;
```

Snippet 6: a signed-out visitor. Run this on its own.

```sql
begin;
set local role anon;
select count(*) from public.field_configs; -- fails: permission denied
rollback;
```

## 5. Remove your data

- **Delete my saved data:** a signed-in grower can press this in the app. It deletes that grower's rows in both tables. Their account stays.
- **Delete the account:** in Authentication -> Users, delete the user. The `on delete cascade` rule removes their rows from both tables.
