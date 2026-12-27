-- Rules that create entities from a transaction's description. Only adds
-- things; nothing existing changes, so the app version before this one keeps
-- working after it runs.
--
-- - entity_rules: "name_after" says the name comes after `text`; "ignore" says
--   descriptions matching `text` never create an entity.
-- - entities.is_generated: created by a rule and not edited by the user yet.
-- - entities.source_name: the name as the bank writes it, lowercase and without
--   accents, so a renamed entity is still found. Unique, so two syncs at the
--   same time can't create the same entity twice.

begin;

create table public.entity_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('name_after', 'ignore')),
  -- Stored trimmed and lowercase, like transactions.description.
  text text not null check (btrim(text) <> ''),
  check_type text not null default 'starts_with'
    check (check_type in ('equal_to', 'starts_with', 'contains')),
  created_at timestamptz not null default now(),
  constraint entity_rules_name_after_starts_with
    check (kind <> 'name_after' or check_type = 'starts_with')
);

create unique index entity_rules_user_kind_text_idx on public.entity_rules (user_id, kind, text);

alter table public.entity_rules enable row level security;

create policy "entity_rules_owner" on public.entity_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.entities
  add column is_generated boolean not null default false,
  add column source_name text;

create unique index entities_user_source_name_idx on public.entities (user_id, source_name);

commit;
