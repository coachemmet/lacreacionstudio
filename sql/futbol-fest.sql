create table public.futbol_fest (
  id integer primary key check (id=1),
  revision integer not null default 0,
  state jsonb not null default '{"teams":[],"matches":[],"live":"","match":"","side":0}'
);
insert into public.futbol_fest (id) values (1);
alter table public.futbol_fest enable row level security;
revoke all on public.futbol_fest from anon, authenticated;
grant select on public.futbol_fest to authenticated;
grant update (revision, state) on public.futbol_fest to authenticated;
create policy "Operators read tournament" on public.futbol_fest for select to authenticated
  using ((auth.jwt()->'app_metadata'->>'futbol_fest_operator') = 'true');
create policy "Operators update tournament" on public.futbol_fest for update to authenticated
  using ((auth.jwt()->'app_metadata'->>'futbol_fest_operator') = 'true')
  with check ((auth.jwt()->'app_metadata'->>'futbol_fest_operator') = 'true');

-- Public viewers receive published lineup names without access to full rosters.
create function public.read_futbol_fest()
returns table(revision integer, state jsonb)
language sql stable security definer set search_path = ''
as $$
  select f.revision, pg_catalog.jsonb_set(f.state, '{teams}',
    coalesce((select pg_catalog.jsonb_agg(team - 'players')
      from pg_catalog.jsonb_array_elements(f.state->'teams') as t(team)), '[]'::jsonb))
  from public.futbol_fest as f where f.id = 1
$$;
revoke all on function public.read_futbol_fest() from public;
grant execute on function public.read_futbol_fest() to anon, authenticated;
