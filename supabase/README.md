# Supabase setup for Exo Crop

## What this is

Exo Crop works with no account. Sign-in is optional. A signed-in grower can save their fields, their Compare setup and their planting crop choice.

Two tables hold that data:

- `public.saved_fields` holds one row per saved field. It has the field id, an optional name, and lat and lon for a live point.
- `public.field_configs` holds one row per field. It has the Compare setup as JSON (`{ weights, limits, scenario }`) and the plant crop.

Both tables use row-level security. A signed-in grower sees and changes only their own rows. Signed-out visitors have no access.

Each grower can keep up to 200 rows in each table (200 saved fields and 200 setups). A database trigger enforces it. Saving a new one after that fails with a calm message. Saving a field that is already there still works.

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

- Site URL: `https://exo-crop.earth`
- Redirect URLs, add each one:
  - `https://exo-crop.earth/**`
  - `https://fieldshift-dun.vercel.app/**` (the Vercel address, if you still use it)
  - `http://localhost:3000/**`
  - `http://localhost:3100/**`

A Vercel preview host is not covered. Supabase then sends the link to the Site URL (production), where the sign-in cannot finish. To test on a preview, add its address too, for example `https://*-<team>.vercel.app/**`.

After a grower clicks the link, Supabase sends them to `/<lang>/auth/callback?next=...`. `<lang>` is `en` or `es`. The `next` value is the page to return to. The app accepts same-site paths only.

Sign-in uses PKCE. The browser that asks for the link keeps a code verifier for it. So the grower must open the link in the same browser. If they open it in another browser or on another device, the app shows a calm message and asks them to request a new link.

The default email template works. It uses `{{ .ConfirmationURL }}`. Do not change the Confirm signup or Magic Link templates to a token_hash link: the app accepts only the default PKCE link, which works only in the browser that asked for it.

The built-in email sender only sends to addresses of your Supabase organisation members, and only a few per hour. Anyone else gets no email. So that any grower or judge can sign in, set up custom SMTP (Authentication, Emails, SMTP settings) before the demo.

Keep Allow anonymous sign-ins turned off (anonymous users get the authenticated role).

Consider turning on CAPTCHA (Authentication, Attack Protection) since sign-up is open.

## 3. Environment

Set these two variables. Both come from the Supabase dashboard (Project Settings).

- `NEXT_PUBLIC_SUPABASE_URL`: the project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key. It starts with `sb_publishable_`.

**Locally:** put them in `.env.local`. Restart `pnpm dev` after you change them. Keep `.env.local` out of git.

**Vercel:** go to Project -> Settings -> Environment Variables. Add both. Then redeploy, so the new values reach the build.

Use only the publishable key. The secret or service_role key is never used by this app. It never goes in a `NEXT_PUBLIC_` variable, in client code, or in git.

Warning: an `sb_secret_` key or a legacy `service_role` JWT in a `NEXT_PUBLIC_` variable ships in the browser bundle and bypasses all row rules. The app refuses to use such a key, but that does not remove it from the bundle. If it happened, rotate the key in the Supabase dashboard immediately.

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

**Snippet 2b: A cannot hand a row to B**

Run this on its own. The failing update stops the run, which is the expected result.

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_A_UUID>","role":"authenticated"}';
insert into public.saved_fields (field_id) values ('union-corn');
update public.saved_fields set user_id = '<USER_B_UUID>'; -- fails: new row violates row-level security policy
rollback;
```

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

Snippet 5b: A cannot hand a row to B. Run this on its own.

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_A_UUID>","role":"authenticated"}';
insert into public.field_configs (field_id, plant_crop) values ('union-corn', 'corn');
update public.field_configs set user_id = '<USER_B_UUID>'; -- fails: new row violates row-level security policy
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
