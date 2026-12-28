-- Deletes what the rules of migration 0029 replaced, kept until the user had
-- checked the conversion. The app version since then uses none of it.

begin;

drop function public.merge_entities(uuid[], text, text[], uuid, uuid, text);

drop table public.mapped_descriptions;
drop table public.entity_patterns;
drop table public.entity_rules;

-- An entity's defaults are its "if the entity is" rules now.
alter table public.entities
  drop column category_id,
  drop column class_id,
  drop column autonomy;

commit;
