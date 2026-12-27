-- One kind of rule for everything that fills in transactions: "if these
-- conditions hold, then fill in these fields". Only adds things; nothing
-- existing changes, so the app version before this one keeps working after it
-- runs. The tables it replaces (mapped_descriptions, entity_patterns,
-- entity_rules and the defaults in entities) stay as a copy.
--
-- - rules: the value and date conditions, and what the rule fills in.
-- - rule_texts, rule_targets: the texts of the description condition, and the
--   accounts, entities, categories and classes of the others.
-- - rules.condition_key: every condition in one text, kept by the functions
--   below, so two active rules can't have the same conditions.
-- - transactions.*_filled_by: the id of the rule that filled in the field, or
--   'original' when it came from the transaction this one follows. Not a
--   foreign key, so a deleted rule can still be told apart.
--
-- Deletes that would leave a dangling reference are refused (NO ACTION, see
-- migration 0018 for why not RESTRICT).

begin;

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  condition_key text not null default '',

  -- Conditions. Amounts are compared without their sign; 'direction' keeps
  -- the rule to money coming in or going out.
  direction text check (direction in ('in', 'out')),
  amount_op text check (amount_op in ('equal_to', 'greater_than', 'less_than', 'between')),
  amount numeric check (amount >= 0),
  amount_max numeric,
  -- Both days included.
  date_from date,
  date_to date,

  -- What it fills in. 'name_after' creates the entity from the name after the
  -- description's text; 'ignore' stops that.
  entity_action text not null default 'none' check (entity_action in ('none', 'set', 'name_after', 'ignore')),
  set_entity_id uuid references public.entities(id),
  set_category_id uuid references public.categories(id),
  set_class_id uuid references public.classes(id),
  set_autonomy text check (set_autonomy in ('high', 'low')),

  constraint rules_amount check (
    (amount_op is null and amount is null and amount_max is null)
    or (amount_op = 'between' and amount is not null and amount_max >= amount)
    or (amount_op <> 'between' and amount is not null and amount_max is null)
  ),
  constraint rules_date check (date_from is null or date_to is null or date_from <= date_to),
  constraint rules_entity check ((entity_action = 'set') = (set_entity_id is not null)),
  constraint rules_fills_something check (
    entity_action <> 'none' or set_category_id is not null or set_class_id is not null or set_autonomy is not null
  ),
  constraint rules_category_class_fkey
    foreign key (set_category_id, set_class_id)
    references public.category_classes(category_id, class_id)
);

create unique index rules_active_conditions_idx on public.rules (user_id, condition_key) where is_active;
create index rules_entity_idx on public.rules (set_entity_id);

create table public.rule_texts (
  user_id uuid not null references auth.users(id) on delete cascade,
  rule_id uuid not null references public.rules(id) on delete cascade,
  -- Stored trimmed and lowercase, like transactions.description.
  text text not null check (btrim(text) <> ''),
  check_type text not null check (check_type in ('equal_to', 'starts_with', 'contains')),
  primary key (rule_id, check_type, text)
);

create table public.rule_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  rule_id uuid not null references public.rules(id) on delete cascade,
  account_id uuid references public.accounts(id),
  entity_id uuid references public.entities(id),
  category_id uuid references public.categories(id),
  class_id uuid references public.classes(id),
  constraint rule_targets_one check (num_nonnulls(account_id, entity_id, category_id, class_id) = 1),
  constraint rule_targets_unique unique nulls not distinct (rule_id, account_id, entity_id, category_id, class_id)
);

create index rule_targets_entity_idx on public.rule_targets (entity_id);

alter table public.rules enable row level security;
alter table public.rule_texts enable row level security;
alter table public.rule_targets enable row level security;

create policy "rules_owner" on public.rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "rule_texts_owner" on public.rule_texts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "rule_targets_owner" on public.rule_targets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Which rule filled in each field --------------------------------------------

alter table public.transactions
  add column entity_filled_by text,
  add column category_filled_by text,
  add column class_filled_by text,
  add column autonomy_filled_by text;

-- A field that changes without saying who filled it in was changed by the
-- user, one by one or in a batch.
create function public.clear_filled_by() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- merge_entities_and_rules only gives the entity another id.
  if new.entity_id is distinct from old.entity_id
    and new.entity_filled_by is not distinct from old.entity_filled_by
    and coalesce(current_setting('app.merging_entities', true), '') <> 'on' then
    new.entity_filled_by := null;
  end if;
  if new.category_id is distinct from old.category_id
    and new.category_filled_by is not distinct from old.category_filled_by then
    new.category_filled_by := null;
  end if;
  if new.class_id is distinct from old.class_id
    and new.class_filled_by is not distinct from old.class_filled_by then
    new.class_filled_by := null;
  end if;
  if new.autonomy is distinct from old.autonomy
    and new.autonomy_filled_by is not distinct from old.autonomy_filled_by then
    new.autonomy_filled_by := null;
  end if;
  return new;
end;
$$;

create trigger transactions_clear_filled_by
  before update of entity_id, category_id, class_id, autonomy on public.transactions
  for each row execute function public.clear_filled_by();

-- Transactions per entity ----------------------------------------------------

create view public.entity_transaction_counts
with (security_invoker = true) as
select
  entity_id,
  count(*)::int as transactions,
  (count(*) filter (where category_id is null))::int as uncategorized
from public.transactions
where entity_id is not null
group by entity_id;

revoke all on public.entity_transaction_counts from anon;
grant select on public.entity_transaction_counts to authenticated;

-- Functions ------------------------------------------------------------------
-- All run with the caller's permissions, so RLS applies.

-- Every condition of a rule in one text, the same for the same conditions.
-- Texts are compared like in the app: lowercase and without accents.
create function public.rule_condition_key(p_rule_id uuid) returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select concat_ws(
    ' ',
    (
      select 'texts:' || jsonb_agg(distinct jsonb_build_array(
        t.check_type,
        regexp_replace(normalize(lower(btrim(t.text)), NFD), '[\u0300-\u036f]', '', 'g')
      ))::text
      from public.rule_texts t where t.rule_id = r.id
    ),
    (
      select 'targets:' || string_agg(x.target, ',' order by x.target)
      from (
        select coalesce('account ' || account_id, 'entity ' || entity_id, 'category ' || category_id, 'class ' || class_id) as target
        from public.rule_targets where rule_id = r.id
      ) x
    ),
    'direction:' || r.direction,
    'amount:' || r.amount_op || ':' || trim_scale(r.amount) || coalesce(':' || trim_scale(r.amount_max), ''),
    'from:' || r.date_from,
    'to:' || r.date_to
  )
  from public.rules r
  where r.id = p_rule_id;
$$;

-- Updates the keys of rules whose conditions changed on their own, after a
-- merge or a delete. When that leaves two active rules with the same
-- conditions, the older one stays active. Returns how many were deactivated.
create function public.refresh_rule_keys(p_rule_ids uuid[]) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rule record;
  v_key text;
  v_deactivated integer := 0;
begin
  for v_rule in
    select id, user_id, created_at from public.rules where id = any(p_rule_ids) and is_active order by created_at, id
  loop
    -- An earlier step may have deactivated it.
    continue when not exists (select 1 from public.rules where id = v_rule.id and is_active);
    v_key := public.rule_condition_key(v_rule.id);
    if exists (
      select 1 from public.rules
      where user_id = v_rule.user_id and is_active and id <> v_rule.id and condition_key = v_key
        and (created_at, id) < (v_rule.created_at, v_rule.id)
    ) then
      update public.rules set is_active = false, condition_key = v_key where id = v_rule.id;
      v_deactivated := v_deactivated + 1;
    else
      with newer as (
        update public.rules set is_active = false
        where user_id = v_rule.user_id and is_active and id <> v_rule.id and condition_key = v_key
        returning 1
      )
      select v_deactivated + count(*) into v_deactivated from newer;
      update public.rules set condition_key = v_key where id = v_rule.id;
    end if;
  end loop;
  update public.rules set condition_key = public.rule_condition_key(id)
  where id = any(p_rule_ids) and not is_active;
  return v_deactivated;
end;
$$;

-- Creates a rule, or replaces the one with p_id. With p_new_entity, also
-- creates that entity and makes it the one the rule fills in. Raises
-- unique_violation when an active rule has the same conditions.
create function public.save_rule(
  p_id uuid,
  p_rule jsonb,
  p_texts jsonb,
  p_account_ids uuid[],
  p_entity_ids uuid[],
  p_category_ids uuid[],
  p_class_ids uuid[],
  p_new_entity text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := p_id;
  v_entity uuid := (p_rule ->> 'set_entity_id')::uuid;
  v_key text;
begin
  if p_new_entity is not null then
    insert into public.entities (user_id, name) values (v_user, p_new_entity) returning id into v_entity;
  end if;

  if v_id is null then
    -- The key is only known once the conditions are saved; until then the id
    -- keeps it unique.
    v_id := gen_random_uuid();
    insert into public.rules (id, user_id, condition_key, entity_action, set_entity_id, set_category_id, set_class_id, set_autonomy)
    values (
      v_id, v_user, v_id::text, p_rule ->> 'entity_action', v_entity,
      (p_rule ->> 'set_category_id')::uuid, (p_rule ->> 'set_class_id')::uuid, p_rule ->> 'set_autonomy'
    );
  else
    perform 1 from public.rules where id = v_id and user_id = v_user for update;
    if not found then
      raise exception 'rule_not_found' using errcode = 'P0002';
    end if;
    delete from public.rule_texts where rule_id = v_id;
    delete from public.rule_targets where rule_id = v_id;
  end if;

  insert into public.rule_texts (user_id, rule_id, text, check_type)
  select distinct v_user, v_id, t.text, t.check_type
  from jsonb_to_recordset(p_texts) as t(text text, check_type text);

  insert into public.rule_targets (user_id, rule_id, account_id, entity_id, category_id, class_id)
  select distinct v_user, v_id, x.account_id, x.entity_id, x.category_id, x.class_id
  from (
    select a as account_id, null::uuid as entity_id, null::uuid as category_id, null::uuid as class_id
    from unnest(p_account_ids) a
    union all select null, e, null, null from unnest(p_entity_ids) e
    union all select null, null, c, null from unnest(p_category_ids) c
    union all select null, null, null, c from unnest(p_class_ids) c
  ) x;

  update public.rules
  set direction = p_rule ->> 'direction',
      amount_op = p_rule ->> 'amount_op',
      amount = (p_rule ->> 'amount')::numeric,
      amount_max = (p_rule ->> 'amount_max')::numeric,
      date_from = (p_rule ->> 'date_from')::date,
      date_to = (p_rule ->> 'date_to')::date,
      entity_action = p_rule ->> 'entity_action',
      set_entity_id = v_entity,
      set_category_id = (p_rule ->> 'set_category_id')::uuid,
      set_class_id = (p_rule ->> 'set_class_id')::uuid,
      set_autonomy = p_rule ->> 'set_autonomy'
  where id = v_id;

  v_key := public.rule_condition_key(v_id);
  -- Such a rule would apply to every transaction.
  if v_key = '' then
    raise exception 'rule_without_conditions' using errcode = 'P0001';
  end if;
  update public.rules set condition_key = v_key where id = v_id;
  return v_id;
end;
$$;

-- Takes entities out of the conditions of every rule. A rule left with no
-- entity to look for is deleted, since it could never apply as written.
-- Returns the ids of the rules that changed but stay.
create function public.remove_entities_from_conditions(p_ids uuid[], p_only_entity_conditions boolean) returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rules uuid[];
begin
  select array_agg(distinct t.rule_id) into v_rules
  from public.rule_targets t
  join public.rules r on r.id = t.rule_id
  where t.entity_id = any(p_ids)
    and (
      not p_only_entity_conditions
      or (
        r.direction is null and r.amount_op is null and r.date_from is null and r.date_to is null
        and not exists (select 1 from public.rule_texts x where x.rule_id = r.id)
        and not exists (select 1 from public.rule_targets x where x.rule_id = r.id and x.entity_id is null)
      )
    );
  if v_rules is null then return '{}'; end if;

  delete from public.rule_targets where rule_id = any(v_rules) and entity_id = any(p_ids);
  delete from public.rules r
  where r.id = any(v_rules)
    and not exists (select 1 from public.rule_targets t where t.rule_id = r.id and t.entity_id is not null);
  return coalesce((select array_agg(id) from public.rules where id = any(v_rules)), '{}');
end;
$$;

-- Deletes the entities with no transactions, and their rules. The others
-- stay, and their names are returned.
create function public.delete_entities(p_ids uuid[]) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[];
  v_in_use text[];
  v_kept uuid[];
  v_deactivated integer;
begin
  -- Locked until the end, so a sync can't add transactions to them.
  perform 1 from public.entities where user_id = v_user and id = any(p_ids) order by id for update;

  select
    array_agg(e.id) filter (where not used.yes),
    array_agg(e.name order by e.name) filter (where used.yes)
  into v_ids, v_in_use
  from public.entities e
  cross join lateral (select exists (select 1 from public.transactions t where t.entity_id = e.id) as yes) used
  where e.user_id = v_user and e.id = any(p_ids);

  delete from public.rules where user_id = v_user and set_entity_id = any(v_ids);
  v_kept := public.remove_entities_from_conditions(v_ids, false);
  v_deactivated := public.refresh_rule_keys(v_kept);
  delete from public.entities where user_id = v_user and id = any(v_ids);

  return jsonb_build_object(
    'deleted', coalesce(cardinality(v_ids), 0),
    'in_use', coalesce(to_jsonb(v_in_use), '[]'::jsonb),
    'deactivated', v_deactivated
  );
end;
$$;

-- merge_entities (migration 0028) for rules. It has another name because the
-- app version before this one still uses that one. The category, class and
-- autonomy become the merged entity's "if the entity is" rule, in place of the
-- ones the entities had. Returns how many rules had to be deactivated.
create function public.merge_entities_and_rules(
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
  v_new uuid;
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

  if p_category_id is not null or p_autonomy is not null then
    v_new := public.save_rule(
      null,
      jsonb_build_object(
        'entity_action', 'none', 'set_category_id', p_category_id, 'set_class_id', p_class_id, 'set_autonomy', p_autonomy
      ),
      '[]', '{}', array[v_keep], '{}', '{}', null
    );
  end if;

  return public.refresh_rule_keys(v_changed);
end;
$$;

revoke execute on function public.rule_condition_key(uuid) from public, anon;
revoke execute on function public.refresh_rule_keys(uuid[]) from public, anon;
revoke execute on function public.save_rule(uuid, jsonb, jsonb, uuid[], uuid[], uuid[], uuid[], text) from public, anon;
revoke execute on function public.remove_entities_from_conditions(uuid[], boolean) from public, anon;
revoke execute on function public.delete_entities(uuid[]) from public, anon;
revoke execute on function public.merge_entities_and_rules(uuid[], text, text[], uuid, uuid, text) from public, anon;
grant execute on function public.rule_condition_key(uuid) to authenticated;
grant execute on function public.refresh_rule_keys(uuid[]) to authenticated;
grant execute on function public.save_rule(uuid, jsonb, jsonb, uuid[], uuid[], uuid[], uuid[], text) to authenticated;
grant execute on function public.remove_entities_from_conditions(uuid[], boolean) to authenticated;
grant execute on function public.delete_entities(uuid[]) to authenticated;
grant execute on function public.merge_entities_and_rules(uuid[], text, text[], uuid, uuid, text) to authenticated;

commit;
