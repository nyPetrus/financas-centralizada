-- Entities: who a transaction's money went to or came from (a shop, a company,
-- a person). Only adds things; nothing existing changes, so the app version
-- before this one keeps working after it runs.
--
-- - entities: a name and an optional default classification.
-- - entity_patterns: the ways the bank writes that name, matched like
--   mapped_descriptions. A text belongs to one entity only.
-- - transactions.entity_id: optional. Deleting an entity in use is refused
--   (NO ACTION, see migration 0018 for why not RESTRICT).

begin;

create table public.entities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  category_id uuid references public.categories(id),
  class_id uuid references public.classes(id),
  autonomy text check (autonomy in ('high', 'low')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint entities_class_requires_category
    check (class_id is null or category_id is not null),
  constraint entities_category_class_fkey
    foreign key (category_id, class_id)
    references public.category_classes(category_id, class_id)
);

create unique index entities_user_name_idx on public.entities (user_id, lower(name));

alter table public.entities enable row level security;

create policy "entities_owner" on public.entities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.entity_patterns (
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_id uuid not null references public.entities(id) on delete cascade,
  -- Stored trimmed and lowercase, like transactions.description.
  text text not null check (btrim(text) <> ''),
  check_type text not null default 'equal_to'
    check (check_type in ('equal_to', 'starts_with', 'contains')),
  created_at timestamptz not null default now(),
  primary key (user_id, text)
);

create index entity_patterns_entity_idx on public.entity_patterns (entity_id);

alter table public.entity_patterns enable row level security;

create policy "entity_patterns_owner" on public.entity_patterns
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.transactions
  add column entity_id uuid references public.entities(id);

create index transactions_entity_idx on public.transactions (entity_id);

commit;
