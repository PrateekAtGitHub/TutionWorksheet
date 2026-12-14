-- Worksheet Studio — table privileges for signed-in users.
-- Newer Supabase projects don't grant API roles access to tables automatically.
-- Row Level Security (0001) still decides WHICH rows a user can touch; these
-- grants only decide which operations are possible at all.
-- Safe to run more than once.

grant usage on schema public to authenticated;

-- Centres: read, and update branding columns only (never `plan`).
grant select on public.organizations to authenticated;
grant update (name, footer, logo_path, english_variant) on public.organizations to authenticated;

-- Memberships: read own rows only (policy in 0001).
grant select on public.memberships to authenticated;

-- Worksheets: full CRUD within your centre (policies in 0001).
grant select, insert, update, delete on public.worksheets to authenticated;

-- Anonymous visitors get nothing.
revoke all on public.organizations, public.memberships, public.worksheets from anon;
