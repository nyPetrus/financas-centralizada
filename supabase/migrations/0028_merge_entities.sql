-- Merging entities. Only adds things; nothing existing changes, so the app
-- version before this one keeps working after it runs.
--
-- - entity_names: the names an entity inherited from the ones merged into it,
--   lowercase and without accents, like entities.source_name. A name belongs
--   to one entity only.
-- - merge_entities: moves everything to the entity with the most transactions
--   and deletes the others. It's a function so that it all happens or none.

begin;

create table public.entity_names (
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_id uuid not null references public.entities(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);

create index entity_names_entity_idx on public.entity_names (entity_id);

alter table public.entity_names enable row level security;

create policy "entity_names_owner" on public.entity_names
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- p_names: every name the merged entities are recognized by, normalized by the
-- app (comparisonKey). Runs with the caller's permissions, so RLS applies.
create function public.merge_entities(
  p_ids uuid[],
  p_name text,
  p_names text[],
  p_category_id uuid,
  p_class_id uuid,
  p_autonomy text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[];
  v_keep uuid;
begin
  -- Locked until the end, so a sync can't add transactions to an entity that
  -- is about to be deleted.
  select array_agg(locked.id) into v_ids
  from (
    select id from public.entities
    where user_id = v_user and id = any(p_ids)
    order by id
    for update
  ) locked;

  if coalesce(cardinality(v_ids), 0) < 2
    or cardinality(v_ids) <> (select count(distinct id) from unnest(p_ids) id) then
    raise exception 'entities_not_found' using errcode = 'P0002';
  end if;

  select e.id into v_keep
  from public.entities e
  where e.id = any(v_ids)
  order by (select count(*) from public.transactions t where t.entity_id = e.id) desc, e.created_at, e.id
  limit 1;

  update public.transactions set entity_id = v_keep
  where user_id = v_user and entity_id = any(v_ids) and entity_id <> v_keep;
  update public.entity_patterns set entity_id = v_keep
  where user_id = v_user and entity_id = any(v_ids) and entity_id <> v_keep;
  update public.entity_names set entity_id = v_keep
  where user_id = v_user and entity_id = any(v_ids) and entity_id <> v_keep;

  delete from public.entities where user_id = v_user and id = any(v_ids) and id <> v_keep;

  update public.entities
  set name = p_name,
      category_id = p_category_id,
      class_id = p_class_id,
      autonomy = p_autonomy,
      is_active = true,
      is_generated = false
  where id = v_keep;

  insert into public.entity_names (user_id, entity_id, name)
  select distinct v_user, v_keep, inherited.name
  from unnest(p_names) as inherited(name)
  join public.entities e on e.id = v_keep
  where inherited.name is distinct from e.source_name
  on conflict (user_id, name) do nothing;

  return v_keep;
end;
$$;

revoke execute on function public.merge_entities(uuid[], text, text[], uuid, uuid, text) from public, anon;
grant execute on function public.merge_entities(uuid[], text, text[], uuid, uuid, text) to authenticated;

commit;
