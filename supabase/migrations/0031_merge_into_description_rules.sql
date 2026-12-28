-- merge_entities_and_rules (migration 0029) for rules that only have a
-- description and an account: the category picked for the merged entity goes
-- into its description rules, instead of an "if the entity is" rule of its own.
--
-- Only replaces a function. It changes no data, and the app version before
-- this one keeps working after it runs.

begin;

create or replace function public.merge_entities_and_rules(
  p_ids uuid[],
  p_name text,
  p_names text[],
  p_category_id uuid,
  p_class_id uuid,
  p_autonomy text
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[];
  v_keep uuid;
  v_changed uuid[];
  v_usual uuid[];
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

  -- The rules to get the chosen category: those without one, and those with
  -- the usual one of their entity, which comes from the oldest active rule for
  -- every account (entityDefaultRules in the app). The rest are exceptions.
  with usual as (
    select distinct on (r.set_entity_id)
      r.set_entity_id, r.set_category_id, r.set_class_id, r.set_autonomy
    from public.rules r
    where r.user_id = v_user and r.set_entity_id = any(v_ids) and r.is_active and r.set_category_id is not null
      and not exists (select 1 from public.rule_targets t where t.rule_id = r.id)
    order by r.set_entity_id, r.created_at, r.id
  )
  select coalesce(array_agg(r.id), '{}') into v_usual
  from public.rules r
  left join usual u on u.set_entity_id = r.set_entity_id
  where r.user_id = v_user and r.set_entity_id = any(v_ids)
    and (
      r.set_category_id is null
      or (r.set_category_id, r.set_class_id, r.set_autonomy)
        is not distinct from (u.set_category_id, u.set_class_id, u.set_autonomy)
    );

  select e.id into v_keep
  from public.entities e
  where e.id = any(v_ids)
  order by (select count(*) from public.transactions t where t.entity_id = e.id) desc, e.created_at, e.id
  limit 1;

  perform set_config('app.merging_entities', 'on', true);
  update public.transactions set entity_id = v_keep
  where user_id = v_user and entity_id = any(v_ids) and entity_id <> v_keep;
  perform set_config('app.merging_entities', '', true);

  update public.entity_names set entity_id = v_keep
  where user_id = v_user and entity_id = any(v_ids) and entity_id <> v_keep;

  update public.rules set set_entity_id = v_keep
  where user_id = v_user and set_entity_id = any(v_ids) and set_entity_id <> v_keep;

  v_changed := public.remove_entities_from_conditions(v_ids, true);
  with others as (
    delete from public.rule_targets
    where user_id = v_user and entity_id = any(v_ids)
    returning rule_id
  ), kept as (
    insert into public.rule_targets (user_id, rule_id, entity_id)
    select distinct v_user, rule_id, v_keep from others
    returning rule_id
  )
  select v_changed || coalesce(array_agg(rule_id), '{}') into v_changed from kept;

  delete from public.entities where user_id = v_user and id = any(v_ids) and id <> v_keep;

  update public.entities
  set name = p_name,
      is_active = true,
      is_generated = false
  where id = v_keep;

  insert into public.entity_names (user_id, entity_id, name)
  select distinct v_user, v_keep, inherited.name
  from unnest(p_names) as inherited(name)
  join public.entities e on e.id = v_keep
  where inherited.name is distinct from e.source_name
  on conflict (user_id, name) do nothing;

  update public.rules
  set set_category_id = p_category_id, set_class_id = p_class_id, set_autonomy = p_autonomy
  where id = any(v_usual);

  -- With no rule to hold the category, one for the name itself does.
  if p_category_id is not null and not exists (
    select 1 from public.rules r
    where r.user_id = v_user and r.set_entity_id = v_keep and r.is_active and r.set_category_id is not null
      and not exists (select 1 from public.rule_targets t where t.rule_id = r.id)
  ) then
    begin
      perform public.save_rule(
        null,
        jsonb_build_object(
          'entity_action', 'set', 'set_entity_id', v_keep, 'set_category_id', p_category_id,
          'set_class_id', p_class_id, 'set_autonomy', p_autonomy
        ),
        jsonb_build_array(jsonb_build_object('text', p_name, 'check_type', 'equal_to')),
        '{}', '{}', '{}', '{}', null
      );
    exception when unique_violation then
      raise exception 'rule_for_name_exists' using errcode = 'P0003';
    end;
  end if;

  return public.refresh_rule_keys(v_changed);
end;
$$;

commit;
