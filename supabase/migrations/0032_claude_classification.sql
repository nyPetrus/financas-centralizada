-- Classification by Claude from two rule files that the user writes (spec 008,
-- second delivery). Only adds things, so the app version before this one keeps
-- working after it runs.
--
-- - rule_files: the two texts. 'rules' is for new transactions that nothing
--   else classified; 'bypass' is for every transaction.
-- - classification_runs: each request to Claude.
-- - classification_changes: what each run changes, or proposes to change.
-- - The schema "claude" is all that the Claude task uses. The app's API doesn't
--   serve it, and only the database's owner can use it. Claude proposes changes
--   there, one rule at a time, and never writes to transactions itself.

begin;

create table public.rule_files (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('rules', 'bypass')),
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

create table public.classification_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('new', 'bypass')),
  -- pending: Claude hasn't answered. done: finished, nothing to approve.
  -- ready: a bypass list to approve, then applied, discarded or undone.
  status text not null default 'pending'
    check (status in ('pending', 'done', 'ready', 'applied', 'discarded', 'undone', 'failed')),
  -- The file as it was when asked.
  rules text not null,
  -- The transactions of a 'new' run. Empty in a bypass, which is for all.
  transaction_ids uuid[] not null default '{}',
  warnings text[] not null default '{}',
  summary text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  applied_at timestamptz
);

create index classification_runs_user_idx on public.classification_runs (user_id, kind, created_at desc);

-- The ids of entities, categories and classes aren't foreign keys: this is a
-- record of what was, and must not stop them from being deleted.
create table public.classification_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid not null references public.classification_runs(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  rule_title text not null,
  -- Who filled in what it replaces: 'hand', 'unknown' for transactions older
  -- than the *_filled_by columns, or 'app', also when it replaces nothing.
  origin text not null check (origin in ('hand', 'unknown', 'app')),
  status text not null default 'proposed'
    check (status in ('proposed', 'applied', 'rejected', 'skipped', 'undone', 'kept')),
  old_entity_id uuid,
  old_category_id uuid,
  old_class_id uuid,
  old_autonomy text,
  old_entity_filled_by text,
  old_category_filled_by text,
  old_class_filled_by text,
  old_autonomy_filled_by text,
  new_entity_id uuid,
  -- An entity to create when the change is applied; new_entity_id is then null.
  new_entity_name text,
  new_category_id uuid,
  new_class_id uuid,
  new_autonomy text,
  unique (run_id, transaction_id)
);

create index classification_changes_transaction_idx on public.classification_changes (transaction_id);

alter table public.rule_files enable row level security;
alter table public.classification_runs enable row level security;
alter table public.classification_changes enable row level security;

create policy "rule_files_owner" on public.rule_files
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "classification_runs_owner" on public.classification_runs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "classification_changes_owner" on public.classification_changes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Functions of the app -------------------------------------------------------
-- They run with the caller's permissions, so RLS applies.

-- Names are compared like in the app (comparisonKey).
create function public.name_key(p_text text) returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select regexp_replace(normalize(lower(btrim(p_text)), NFD), '[\u0300-\u036f]', '', 'g');
$$;

-- The entity with this name: the current one, then the bank's, then one it
-- inherited in a merge.
create function public.find_entity(p_user uuid, p_name text) returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select found.id
  from (
    select id, 1 as rank from public.entities where user_id = p_user and public.name_key(name) = public.name_key(p_name)
    union all
    select id, 2 from public.entities where user_id = p_user and source_name = public.name_key(p_name)
    union all
    select entity_id, 3 from public.entity_names where user_id = p_user and name = public.name_key(p_name)
  ) found
  order by found.rank
  limit 1;
$$;

-- Applies the chosen changes of a run and rejects the rest. A transaction that
-- changed since the list was made is skipped.
create function public.apply_classification_changes(p_run_id uuid, p_ids uuid[]) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.classification_runs;
  v_name text;
  v_entity uuid;
  v_applied integer;
  v_skipped integer;
begin
  select * into v_run from public.classification_runs where id = p_run_id for update;
  if not found or not (v_run.status = 'ready' or (v_run.kind = 'new' and v_run.status = 'pending')) then
    raise exception 'run_not_open' using errcode = 'P0002';
  end if;

  update public.classification_changes set status = 'rejected'
  where run_id = p_run_id and status = 'proposed' and not id = any(p_ids);

  perform 1 from public.transactions
  where id in (select transaction_id from public.classification_changes where run_id = p_run_id and status = 'proposed')
  order by id
  for update;

  update public.classification_changes c set status = 'skipped'
  from public.transactions t
  where c.run_id = p_run_id and c.status = 'proposed' and t.id = c.transaction_id
    and (
      (t.entity_id, t.category_id, t.class_id, t.autonomy)
        is distinct from (c.old_entity_id, c.old_category_id, c.old_class_id, c.old_autonomy)
      -- Deleted, or unlinked from each other, in the meantime.
      or (c.new_entity_id is not null and not exists (select 1 from public.entities e where e.id = c.new_entity_id))
      or (c.new_category_id is not null and not exists (select 1 from public.categories g where g.id = c.new_category_id))
      or (
        c.new_class_id is not null
        and not exists (
          select 1 from public.category_classes l
          where l.category_id = c.new_category_id and l.class_id = c.new_class_id
        )
      )
    );

  for v_name in
    select min(new_entity_name) from public.classification_changes
    where run_id = p_run_id and status = 'proposed' and new_entity_name is not null
    group by public.name_key(new_entity_name)
  loop
    -- It may have been created since.
    v_entity := public.find_entity(v_run.user_id, v_name);
    if v_entity is null then
      insert into public.entities (user_id, name) values (v_run.user_id, v_name) returning id into v_entity;
    end if;
    update public.classification_changes set new_entity_id = v_entity
    where run_id = p_run_id and status = 'proposed' and public.name_key(new_entity_name) = public.name_key(v_name);
  end loop;

  update public.classification_changes c
  set old_entity_filled_by = t.entity_filled_by,
      old_category_filled_by = t.category_filled_by,
      old_class_filled_by = t.class_filled_by,
      old_autonomy_filled_by = t.autonomy_filled_by
  from public.transactions t
  where c.run_id = p_run_id and c.status = 'proposed' and t.id = c.transaction_id;

  -- Only a field that changes gets a new source, and one left empty has none.
  update public.transactions t
  set entity_id = c.new_entity_id,
      category_id = c.new_category_id,
      class_id = c.new_class_id,
      autonomy = c.new_autonomy,
      entity_filled_by = case
        when c.new_entity_id is not distinct from t.entity_id then t.entity_filled_by
        when c.new_entity_id is not null then 'file:' || c.id end,
      category_filled_by = case
        when c.new_category_id is not distinct from t.category_id then t.category_filled_by
        when c.new_category_id is not null then 'file:' || c.id end,
      class_filled_by = case
        when c.new_class_id is not distinct from t.class_id then t.class_filled_by
        when c.new_class_id is not null then 'file:' || c.id end,
      autonomy_filled_by = case
        when c.new_autonomy is not distinct from t.autonomy then t.autonomy_filled_by
        when c.new_autonomy is not null then 'file:' || c.id end
  from public.classification_changes c
  where c.run_id = p_run_id and c.status = 'proposed' and t.id = c.transaction_id;

  update public.classification_changes set status = 'applied' where run_id = p_run_id and status = 'proposed';

  select count(*) filter (where status = 'applied'), count(*) filter (where status = 'skipped')
  into v_applied, v_skipped
  from public.classification_changes where run_id = p_run_id;

  update public.classification_runs
  set status = case when kind = 'new' then 'done' else 'applied' end, applied_at = now()
  where id = p_run_id;
  return jsonb_build_object('applied', v_applied, 'skipped', v_skipped);
end;
$$;

-- Gives the transactions of the last bypass applied what they had before. One
-- that changed since stays as it is.
create function public.undo_classification_run(p_run_id uuid) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.classification_runs;
  v_undone integer;
  v_kept integer;
begin
  select * into v_run from public.classification_runs where id = p_run_id for update;
  if not found or v_run.status <> 'applied' or exists (
    select 1 from public.classification_runs
    where user_id = v_run.user_id and status = 'applied' and applied_at > v_run.applied_at
  ) then
    raise exception 'run_not_undoable' using errcode = 'P0002';
  end if;

  perform 1 from public.transactions
  where id in (select transaction_id from public.classification_changes where run_id = p_run_id and status = 'applied')
  order by id
  for update;

  update public.classification_changes c set status = 'kept'
  from public.transactions t
  where c.run_id = p_run_id and c.status = 'applied' and t.id = c.transaction_id
    and (
      (t.entity_id, t.category_id, t.class_id, t.autonomy)
        is distinct from (c.new_entity_id, c.new_category_id, c.new_class_id, c.new_autonomy)
      or (c.old_entity_id is not null and not exists (select 1 from public.entities e where e.id = c.old_entity_id))
      or (c.old_category_id is not null and not exists (select 1 from public.categories g where g.id = c.old_category_id))
      or (
        c.old_class_id is not null
        and not exists (
          select 1 from public.category_classes l
          where l.category_id = c.old_category_id and l.class_id = c.old_class_id
        )
      )
    );

  update public.transactions t
  set entity_id = c.old_entity_id,
      category_id = c.old_category_id,
      class_id = c.old_class_id,
      autonomy = c.old_autonomy,
      entity_filled_by = c.old_entity_filled_by,
      category_filled_by = c.old_category_filled_by,
      class_filled_by = c.old_class_filled_by,
      autonomy_filled_by = c.old_autonomy_filled_by
  from public.classification_changes c
  where c.run_id = p_run_id and c.status = 'applied' and t.id = c.transaction_id;

  update public.classification_changes set status = 'undone' where run_id = p_run_id and status = 'applied';

  select count(*) filter (where status = 'undone'), count(*) filter (where status = 'kept')
  into v_undone, v_kept
  from public.classification_changes where run_id = p_run_id;
  update public.classification_runs set status = 'undone' where id = p_run_id;
  return jsonb_build_object('undone', v_undone, 'kept', v_kept);
end;
$$;

-- What the Claude task uses --------------------------------------------------

create schema claude;
revoke all on schema claude from public;

create view claude.open_runs as
select id as run_id, kind, created_at, rules
from public.classification_runs
where status = 'pending'
order by created_at;

create view claude.records as
select
  r.id as run_id,
  t.id,
  t.date,
  t.description,
  t.amount,
  a.name as account,
  e.name as entity,
  g.name as group_name,
  s.name as subgroup_name,
  coalesce(t.autonomy, s.autonomy) as autonomy
from public.classification_runs r
join public.transactions t
  on t.user_id = r.user_id
  and (r.kind = 'bypass' or (t.id = any(r.transaction_ids) and t.category_id is null))
join public.accounts a on a.id = t.account_id
left join public.entities e on e.id = t.entity_id
left join public.categories g on g.id = t.category_id
left join public.classes s on s.id = t.class_id
where r.status = 'pending';

create view claude.groups as
select r.id as run_id, g.name as group_name, s.name as subgroup_name
from public.classification_runs r
join public.categories g on g.user_id = r.user_id and g.is_active
left join public.category_classes l on l.category_id = g.id
left join public.classes s on s.id = l.class_id and s.is_active
where r.status = 'pending';

create table claude.proposals (
  run_id uuid not null references public.classification_runs(id) on delete cascade,
  rule_title text not null,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  entity_id uuid,
  new_entity_name text,
  category_id uuid,
  class_id uuid,
  autonomy text,
  primary key (run_id, rule_title, transaction_id)
);

-- What one rule of the file gives to the transactions it describes. Calling it
-- again with the same title replaces what it proposed. Returns what happened;
-- a problem is also shown to the user.
create function claude.propose(
  p_run_id uuid,
  p_rule text,
  p_ids uuid[],
  p_group text default null,
  p_subgroup text default null,
  p_entity text default null,
  p_autonomy text default null
) returns text
language plpgsql
set search_path = ''
as $$
declare
  v_run public.classification_runs;
  v_rule text := btrim(p_rule);
  v_group uuid;
  v_subgroup uuid;
  v_entity uuid;
  v_new_entity text;
  v_autonomy text;
  v_problem text;
  v_count integer;
begin
  select * into v_run from public.classification_runs where id = p_run_id and status = 'pending' for update;
  if not found then raise exception 'O pedido não existe ou já foi concluído.'; end if;
  if coalesce(v_rule, '') = '' then raise exception 'Falta o título da regra.'; end if;

  delete from claude.proposals where run_id = p_run_id and rule_title = v_rule;
  update public.classification_runs
  set warnings = array(
    select w from unnest(warnings) with ordinality as x(w, n)
    where not starts_with(w, format('Regra “%s” não aplicada:', v_rule)) order by n
  )
  where id = p_run_id;

  if p_group is not null then
    select id into v_group from public.categories
    where user_id = v_run.user_id and is_active and public.name_key(name) = public.name_key(p_group);
    if v_group is null then v_problem := format('o grupo “%s” não existe', p_group); end if;
  end if;
  if v_problem is null and p_subgroup is not null then
    select s.id into v_subgroup
    from public.classes s join public.category_classes l on l.class_id = s.id
    where l.category_id = v_group and s.is_active and public.name_key(s.name) = public.name_key(p_subgroup);
    if v_group is null then
      v_problem := 'há um subgrupo sem grupo';
    elsif v_subgroup is null then
      v_problem := format('o subgrupo “%s” não existe no grupo “%s”', p_subgroup, p_group);
    end if;
  end if;
  if v_problem is null and p_autonomy is not null then
    v_autonomy := case public.name_key(p_autonomy)
      when 'alta' then 'high' when 'high' then 'high' when 'baixa' then 'low' when 'low' then 'low' end;
    if v_autonomy is null then v_problem := format('a autonomia “%s” não existe', p_autonomy); end if;
  end if;
  if v_problem is null and btrim(coalesce(p_entity, '')) <> '' then
    v_entity := public.find_entity(v_run.user_id, p_entity);
    if v_entity is null then
      v_new_entity := lower(btrim(p_entity));
    elsif not (select is_active from public.entities where id = v_entity) then
      v_problem := format('a entidade “%s” está inativa', p_entity);
    end if;
  end if;
  if v_problem is null and v_group is null and v_entity is null and v_new_entity is null and v_autonomy is null then
    v_problem := 'falta dizer o que preencher';
  end if;

  if v_problem is not null then
    v_problem := format('Regra “%s” não aplicada: %s.', v_rule, v_problem);
    update public.classification_runs set warnings = array_append(warnings, v_problem)
    where id = p_run_id;
    return v_problem;
  end if;

  insert into claude.proposals (run_id, rule_title, transaction_id, entity_id, new_entity_name, category_id, class_id, autonomy)
  select p_run_id, v_rule, r.id, v_entity, v_new_entity, v_group, v_subgroup, v_autonomy
  from claude.records r
  where r.run_id = p_run_id and r.id = any(p_ids);
  get diagnostics v_count = row_count;
  return format('%s registro(s) na proposta.', v_count);
end;
$$;

-- Ends a run: fills in the new transactions, or leaves the bypass list for the
-- user to approve. p_summary is what the user should know, or null.
create function claude.finish(p_run_id uuid, p_summary text default null) returns text
language plpgsql
set search_path = ''
as $$
declare
  v_run public.classification_runs;
  v_conflict record;
  v_count integer;
begin
  select * into v_run from public.classification_runs where id = p_run_id and status = 'pending' for update;
  if not found then raise exception 'O pedido não existe ou já foi concluído.'; end if;

  -- Rules that disagree about a transaction cancel each other out.
  for v_conflict in
    select titles, count(*) as transactions, array_agg(transaction_id) as ids
    from (
      select transaction_id, string_agg('“' || rule_title || '”', ' e ' order by rule_title) as titles
      from claude.proposals where run_id = p_run_id
      group by transaction_id
      having count(distinct (entity_id, public.name_key(new_entity_name), category_id, class_id, autonomy)) > 1
    ) conflicts
    group by titles
    order by titles
  loop
    update public.classification_runs
    set warnings = array_append(warnings, format(
      'As regras %s dão resultados diferentes para %s, que não %s.',
      v_conflict.titles,
      case when v_conflict.transactions = 1 then '1 transação' else v_conflict.transactions || ' transações' end,
      case when v_conflict.transactions = 1 then 'mudou' else 'mudaram' end
    ))
    where id = p_run_id;
    delete from claude.proposals where run_id = p_run_id and transaction_id = any(v_conflict.ids);
  end loop;

  insert into public.classification_changes (
    user_id, run_id, transaction_id, rule_title, origin,
    old_entity_id, old_category_id, old_class_id, old_autonomy,
    new_entity_id, new_entity_name, new_category_id, new_class_id, new_autonomy
  )
  select
    v_run.user_id, p_run_id, c.transaction_id, c.rule_title,
    case
      when not (
        (c.old_entity_id is not null and c.entity_filled_by is null
          and (c.new_entity_name is not null or c.new_entity_id is distinct from c.old_entity_id))
        or (c.old_category_id is not null and c.category_filled_by is null
          and c.new_category_id is distinct from c.old_category_id)
        or (c.old_class_id is not null and c.class_filled_by is null and c.new_class_id is distinct from c.old_class_id)
        or (c.old_autonomy is not null and c.autonomy_filled_by is null
          and c.new_autonomy is distinct from c.old_autonomy)
      ) then 'app'
      -- When migration 0029 added the *_filled_by columns.
      when c.created_at < '2026-12-28T00:00:00Z' then 'unknown'
      else 'hand'
    end,
    c.old_entity_id, c.old_category_id, c.old_class_id, c.old_autonomy,
    c.new_entity_id, c.new_entity_name, c.new_category_id, c.new_class_id, c.new_autonomy
  from (
    select distinct on (p.transaction_id)
      p.transaction_id, p.rule_title, t.created_at,
      t.entity_filled_by, t.category_filled_by, t.class_filled_by, t.autonomy_filled_by,
      t.entity_id as old_entity_id, t.category_id as old_category_id, t.class_id as old_class_id,
      t.autonomy as old_autonomy,
      -- A 'new' run only fills in what is empty.
      case
        when v_run.kind = 'new' and t.entity_id is not null then t.entity_id
        when p.new_entity_name is not null then null
        else coalesce(p.entity_id, t.entity_id)
      end as new_entity_id,
      case when v_run.kind = 'new' and t.entity_id is not null then null else p.new_entity_name end as new_entity_name,
      case when v_run.kind = 'new' then coalesce(t.category_id, p.category_id) else coalesce(p.category_id, t.category_id) end
        as new_category_id,
      case
        when p.category_id is null or (v_run.kind = 'new' and t.category_id is not null) then t.class_id
        when p.category_id = t.category_id then coalesce(p.class_id, t.class_id)
        else p.class_id
      end as new_class_id,
      case when v_run.kind = 'new' then coalesce(t.autonomy, p.autonomy) else coalesce(p.autonomy, t.autonomy) end
        as new_autonomy
    from claude.proposals p
    join public.transactions t on t.id = p.transaction_id
    where p.run_id = p_run_id
    order by p.transaction_id, p.rule_title
  ) c
  where c.new_entity_name is not null
    or (c.new_entity_id, c.new_category_id, c.new_class_id, c.new_autonomy)
      is distinct from (c.old_entity_id, c.old_category_id, c.old_class_id, c.old_autonomy);
  get diagnostics v_count = row_count;
  delete from claude.proposals where run_id = p_run_id;

  update public.classification_runs
  set finished_at = now(), summary = nullif(btrim(p_summary), '')
  where id = p_run_id;

  if v_run.kind = 'new' then
    perform public.apply_classification_changes(
      p_run_id,
      coalesce((select array_agg(id) from public.classification_changes where run_id = p_run_id), '{}')
    );
    return format('Pedido concluído: %s registro(s) preenchido(s).', v_count);
  end if;

  update public.classification_runs set status = case when v_count > 0 then 'ready' else 'done' end where id = p_run_id;
  return format('Pedido concluído: %s mudança(s) na lista. Nada muda até o usuário aprovar.', v_count);
end;
$$;

revoke execute on all functions in schema claude from public;

commit;
