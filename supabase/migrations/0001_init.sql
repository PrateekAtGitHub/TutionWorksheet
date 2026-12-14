-- Worksheet Studio — initial schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
--
-- Security model:
--  * Every centre (organization) is a tenant. Users reach data only through a
--    membership row; Row Level Security enforces this on every table.
--  * Users can edit their centre's branding but NOT its plan. Only the server
--    (payment webhook, Phase 3) can change the plan.

-- ---------------------------------------------------------------- tables

create table public.organizations (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 120),
  footer          text not null default '' check (char_length(footer) <= 200),
  logo_path       text,                                   -- path in the 'logos' bucket
  english_variant text not null default 'UK' check (english_variant in ('UK', 'US')),
  plan            text not null default 'free' check (plan in ('free', 'starter', 'growth')),
  created_at      timestamptz not null default now()
);

create table public.memberships (
  org_id     uuid not null references public.organizations (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner', 'tutor')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.worksheets (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  title      text not null,
  board      text not null,
  grade      text not null,
  skill      text not null,
  request    jsonb not null,   -- the settings it was generated with
  content    jsonb not null,   -- the worksheet JSON (edited version)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index worksheets_org_created_idx on public.worksheets (org_id, created_at desc);

-- ---------------------------------------------------------------- helpers

-- True if the signed-in user belongs to the centre. SECURITY DEFINER so RLS
-- policies can call it without recursing into memberships' own policies.
create function public.is_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = target_org and m.user_id = (select auth.uid())
  );
$$;

-- On sign-up, create the user's centre and make them its owner.
-- The centre name comes from the sign-up form (user metadata), else the email.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_org uuid;
begin
  insert into public.organizations (name)
  values (
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'centre_name'), ''),
                  split_part(new.email, '@', 1), 'My centre'), 120)
  )
  returning id into new_org;

  insert into public.memberships (org_id, user_id, role) values (new_org, new.id, 'owner');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger worksheets_touch before update on public.worksheets
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- privileges + RLS

alter table public.organizations enable row level security;
alter table public.memberships  enable row level security;
alter table public.worksheets   enable row level security;

-- Organizations: members can read; they can update branding columns only.
revoke insert, update, delete on public.organizations from anon, authenticated;
grant update (name, footer, logo_path, english_variant) on public.organizations to authenticated;

create policy "members read their centre" on public.organizations
  for select to authenticated using ((select public.is_member(id)));
create policy "members update their centre's branding" on public.organizations
  for update to authenticated using ((select public.is_member(id))) with check ((select public.is_member(id)));

-- Memberships: users see their own rows; changes only via server (invites later).
revoke insert, update, delete on public.memberships from anon, authenticated;
create policy "users read own memberships" on public.memberships
  for select to authenticated using (user_id = (select auth.uid()));

-- Worksheets: full access within your own centre.
revoke all on public.worksheets from anon;
create policy "members read worksheets" on public.worksheets
  for select to authenticated using ((select public.is_member(org_id)));
create policy "members create worksheets" on public.worksheets
  for insert to authenticated
  with check ((select public.is_member(org_id)) and created_by = (select auth.uid()));
create policy "members update worksheets" on public.worksheets
  for update to authenticated
  using ((select public.is_member(org_id))) with check ((select public.is_member(org_id)));
create policy "members delete worksheets" on public.worksheets
  for delete to authenticated using ((select public.is_member(org_id)));

-- Helper functions aren't callable by anonymous visitors.
revoke execute on function public.is_member(uuid) from anon, public;
grant execute on function public.is_member(uuid) to authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated, public;

-- ---------------------------------------------------------------- logo storage

-- Private bucket; files live at '<org_id>/<file>'. PNG/JPG up to 2 MB (BRD FR-01).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "members read their logos" on storage.objects
  for select to authenticated
  using (bucket_id = 'logos' and (select public.is_member(((storage.foldername(name))[1])::uuid)));
create policy "members upload their logos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'logos' and (select public.is_member(((storage.foldername(name))[1])::uuid)));
create policy "members replace their logos" on storage.objects
  for update to authenticated
  using (bucket_id = 'logos' and (select public.is_member(((storage.foldername(name))[1])::uuid)));
create policy "members delete their logos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'logos' and (select public.is_member(((storage.foldername(name))[1])::uuid)));
