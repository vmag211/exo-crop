-- Saved items for optional sign-in (Exo Crop).
--
-- Adds two owner-only tables so a signed-in grower can save fields and keep a
-- per-field setup (Compare sliders, limits, climate scenario, planting crop):
--   public.saved_fields   one row per saved field per user
--   public.field_configs  one row per field setup per user
--
-- The browser talks to these tables with the publishable key only, so Row
-- Level Security is the sole protection. There is no anon access at all: the
-- anon role gets no grants and no policies, and nothing here runs with
-- elevated privileges or needs a secret key.
--
-- Applied by the repo owner, either pasted into the Supabase SQL editor or run
-- with `supabase db push` (see supabase/README.md). Safe to re-run: tables use
-- IF NOT EXISTS, the triggers and policies are dropped before they are created.

begin;

-- 1. saved_fields -----------------------------------------------------------
-- field_id is either a frozen slug (e.g. union-corn) or a live id (e.g.
-- p-34980-n80470); both match the check below. user_id defaults to the caller
-- so the browser never has to send it, and RLS (below) rejects any other value.
create table if not exists public.saved_fields (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field_id   text not null
    constraint saved_fields_field_id_format check (field_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name       text
    constraint saved_fields_name_length check (name is null or char_length(name) between 1 and 80),
  lat        double precision
    constraint saved_fields_lat_range check (lat is null or lat between -90 and 90),
  lon        double precision
    constraint saved_fields_lon_range check (lon is null or lon between -180 and 180),
  created_at timestamptz not null default now(),
  constraint saved_fields_user_field_key unique (user_id, field_id)
);

-- 2. field_configs ----------------------------------------------------------
-- compare holds { weights, limits, scenario }. The shape is validated by
-- src/lib/saved before writing and again after reading; the database only
-- guards that it is a JSON object of bounded size (4 KB).
create table if not exists public.field_configs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field_id   text not null
    constraint field_configs_field_id_format check (field_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  compare    jsonb
    constraint field_configs_compare_shape check (
      compare is null
      or (jsonb_typeof(compare) = 'object' and pg_column_size(compare) <= 4096)
    ),
  plant_crop text
    constraint field_configs_plant_crop_length check (plant_crop is null or char_length(plant_crop) between 1 and 40),
  updated_at timestamptz not null default now(),
  primary key (user_id, field_id)
);

-- 3. Keep updated_at fresh -------------------------------------------------
-- The browser does not send updated_at, so a trigger stamps it on every
-- UPDATE. The function runs as the caller (security invoker) with an empty
-- search_path, and nobody needs to call it directly, so execute is revoked.
create or replace function public.field_configs_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.field_configs_touch_updated_at() from public, anon, authenticated;

drop trigger if exists field_configs_touch_updated_at on public.field_configs;
create trigger field_configs_touch_updated_at
  before update on public.field_configs
  for each row execute function public.field_configs_touch_updated_at();

-- 4. Per-grower row cap ----------------------------------------------------
-- A signed-in grower may keep at most 200 rows in each table, so one account
-- cannot fill the database. The trigger runs as the caller (security invoker),
-- so row-level security limits count(*) to the caller's own rows, which is
-- what is wanted. An upsert that only re-saves a row the grower already has
-- is let through at the cap (the row would not be a new one). The error code
-- 54000 (program_limit_exceeded) is what src/lib/saved turns into a calm
-- "limit reached" message. Two parallel inserts can overshoot by a row or two;
-- that is fine for a limit whose only job is to keep accounts bounded.
create or replace function public.saved_fields_enforce_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_fields where user_id = new.user_id) >= 200
     and not exists (
       select 1 from public.saved_fields
       where user_id = new.user_id and field_id = new.field_id
     )
  then
    raise exception 'saved item limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create or replace function public.field_configs_enforce_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.field_configs where user_id = new.user_id) >= 200
     and not exists (
       select 1 from public.field_configs
       where user_id = new.user_id and field_id = new.field_id
     )
  then
    raise exception 'saved item limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.saved_fields_enforce_cap() from public, anon, authenticated;
revoke execute on function public.field_configs_enforce_cap() from public, anon, authenticated;

drop trigger if exists saved_fields_enforce_cap on public.saved_fields;
create trigger saved_fields_enforce_cap
  before insert on public.saved_fields
  for each row execute function public.saved_fields_enforce_cap();

drop trigger if exists field_configs_enforce_cap on public.field_configs;
create trigger field_configs_enforce_cap
  before insert on public.field_configs
  for each row execute function public.field_configs_enforce_cap();

-- 5. Row Level Security and grants -----------------------------------------
-- Turn RLS on, strip every default privilege from anon and public, then grant
-- the four table privileges to signed-in users only. RLS still decides which
-- rows each signed-in user can touch.
alter table public.saved_fields enable row level security;
revoke all on table public.saved_fields from anon, public;
grant select, insert, update, delete on table public.saved_fields to authenticated;

alter table public.field_configs enable row level security;
revoke all on table public.field_configs from anon, public;
grant select, insert, update, delete on table public.field_configs to authenticated;

-- 6. Policies --------------------------------------------------------------
-- Owner-only, one policy per command, all `to authenticated`. The check is
-- written (select auth.uid()) rather than auth.uid() so Postgres evaluates it
-- once per statement instead of once per row (Supabase RLS performance
-- guidance). Each policy is dropped first so the file can be re-run. UPDATE
-- has both using (which rows can be changed) and with check (what the changed
-- row may look like), so a row cannot be handed to another user.

-- saved_fields
drop policy if exists "saved_fields: owner can select" on public.saved_fields;
create policy "saved_fields: owner can select" on public.saved_fields
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "saved_fields: owner can insert" on public.saved_fields;
create policy "saved_fields: owner can insert" on public.saved_fields
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "saved_fields: owner can update" on public.saved_fields;
create policy "saved_fields: owner can update" on public.saved_fields
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "saved_fields: owner can delete" on public.saved_fields;
create policy "saved_fields: owner can delete" on public.saved_fields
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- field_configs
drop policy if exists "field_configs: owner can select" on public.field_configs;
create policy "field_configs: owner can select" on public.field_configs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "field_configs: owner can insert" on public.field_configs;
create policy "field_configs: owner can insert" on public.field_configs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "field_configs: owner can update" on public.field_configs;
create policy "field_configs: owner can update" on public.field_configs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "field_configs: owner can delete" on public.field_configs;
create policy "field_configs: owner can delete" on public.field_configs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 7. Indexes ---------------------------------------------------------------
-- None beyond the unique and primary keys. Both lead with user_id, which is
-- the filter every policy and every query uses, so they already cover it.

commit;
