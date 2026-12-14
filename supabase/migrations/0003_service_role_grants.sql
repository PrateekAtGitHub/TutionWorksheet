-- Worksheet Studio — table access for the server-side admin role.
-- `service_role` is what the SECRET key acts as. It is used only by trusted
-- server code (the security test now; the payment webhook that upgrades plans
-- in Phase 3). It is never sent to browsers. RLS does not apply to it.
-- Safe to run more than once.

grant usage on schema public to service_role;
grant select, insert, update, delete on public.organizations, public.memberships, public.worksheets to service_role;

-- Remove empty test centres left behind by an earlier security-test run
-- (centres with no members whose names start with "Verify ").
delete from public.organizations o
where o.name like 'Verify %'
  and not exists (select 1 from public.memberships m where m.org_id = o.id);
