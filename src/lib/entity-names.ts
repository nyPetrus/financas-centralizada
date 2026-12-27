import { comparisonKey, normalizeText } from "@/lib/text-match";
import type { Entity } from "@/lib/supabase/types";

// Finds the entity's name inside a description, for the rules that say "the
// name that comes after the text", and creates the entities it doesn't know.
// Free of the database so it can be tested.

const MIN_LETTERS = 3;

const countDigits = (value: string) => value.replace(/\D/g, "").length;

/**
 * A name as the bank writes it, without what isn't part of it: installment,
 * quotes, CPF or CNPJ, and whatever follows " - " (document, bank, branch).
 * Some banks send "&" as "&amp;".
 */
export function cleanName(raw: string) {
  let name = normalizeText(raw).replaceAll("&amp;", "&").split(/\s+-(?:\s+|$)/)[0];
  name = name.replace(/["“”]/g, "").trim();
  name = name.replace(/\s+\d{1,2}\/\d{1,2}$/, "");
  // Banks put the start of a CNPJ before the name of a sole trader, and the
  // CPF after it.
  name = name.replace(/^\d[\d./ -]*\s(?=\D)/, (match) => (countDigits(match) >= 8 ? "" : match));
  name = name.replace(/\s\d[\d./-]*$/, (match) => ([11, 14].includes(countDigits(match)) ? "" : match));
  return name.replace(/\s+/g, " ").trim();
}

/** The name after `textKey`, which the description starts with. */
export function nameAfter(description: string, textKey: string): string | null {
  // Composed, so that cutting by the length of the text without accents works.
  const text = normalizeText(description).normalize("NFC");
  const name = cleanName(text.slice(textKey.length));
  return (name.match(/\p{L}/gu) ?? []).length < MIN_LETTERS ? null : name;
}

/**
 * Gives the entity of a name, creating it the first time. The name without
 * accents tells one entity from another. Null for an inactive entity, which is
 * neither filled in nor created again.
 */
export class EntityNamer {
  readonly created: Entity[] = [];
  private readonly byKey = new Map<string, Entity>();

  constructor(
    entities: Entity[],
    private readonly userId: string,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {
    // The current name wins over the bank's, which wins over an inherited one.
    for (const entity of entities) for (const name of entity.inherited_names) this.byKey.set(name, entity);
    for (const entity of entities) if (entity.source_name) this.byKey.set(entity.source_name, entity);
    for (const entity of entities) this.byKey.set(comparisonKey(entity.name), entity);
  }

  resolve(name: string): Entity | null {
    const key = comparisonKey(name);
    const known = this.byKey.get(key);
    if (known) {
      // Between spellings, the one with accents is the complete one.
      if (this.created.includes(known) && known.name === key) known.name = name;
      return known.is_active ? known : null;
    }
    const entity: Entity = {
      id: this.newId(),
      user_id: this.userId,
      name,
      category_id: null,
      class_id: null,
      autonomy: null,
      is_active: true,
      is_generated: true,
      source_name: key,
      created_at: new Date().toISOString(),
      inherited_names: [],
    };
    this.created.push(entity);
    this.byKey.set(key, entity);
    return entity;
  }
}
