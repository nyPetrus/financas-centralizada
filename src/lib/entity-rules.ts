import { isFollowUp } from "@/lib/match-original";
import { comparisonKey, findBestMatch, normalizeText, textMatches, type Matcher } from "@/lib/text-match";
import type { Entity, EntityRule, Transaction } from "@/lib/supabase/types";

// Finds the entity's name inside a description, following the user's rules,
// and decides which entities to create. Free of the database so it can be
// tested, and shared by the classification and the rule dialog's preview so
// both give the same names. See entities.md in the
// transaction-description-rules skill.

export const RULE_KIND_LABELS: Record<EntityRule["kind"], string> = {
  name_after: "O nome vem depois de",
  ignore: "Não gerar entidade",
};

export function isRuleKind(value: unknown): value is EntityRule["kind"] {
  return typeof value === "string" && value in RULE_KIND_LABELS;
}

// A name seen only once doesn't become an entity.
export const MIN_TRANSACTIONS = 2;
const MIN_LETTERS = 3;

const countDigits = (value: string) => value.replace(/\D/g, "").length;

/**
 * A name as the bank writes it, without what isn't part of it: installment,
 * quotes, CPF or CNPJ, and whatever follows " - " (document, bank, branch).
 */
export function cleanName(raw: string) {
  let name = normalizeText(raw).split(/\s+-(?:\s+|$)/)[0];
  name = name.replace(/["“”]/g, "").trim();
  name = name.replace(/\s+\d{1,2}\/\d{1,2}$/, "");
  // Banks put the start of a CNPJ before the name of a sole trader, and the
  // CPF after it.
  name = name.replace(/^\d[\d./ -]*\s(?=\D)/, (match) => (countDigits(match) >= 8 ? "" : match));
  name = name.replace(/\s\d[\d./-]*$/, (match) => ([11, 14].includes(countDigits(match)) ? "" : match));
  return name.replace(/\s+/g, " ").trim();
}

/** The "name comes after" rule for a description, and the name it gives. */
export function extractName(description: string, rules: EntityRule[]): { name: string; rule: EntityRule } | null {
  // Composed, so that cutting by the length of the text without accents works.
  const text = normalizeText(description).normalize("NFC");
  const rule = findBestMatch(
    comparisonKey(text),
    rules
      .filter((candidate) => candidate.kind === "name_after")
      .map((candidate): Matcher<EntityRule> => ({
        text: comparisonKey(candidate.text),
        checkType: "starts_with",
        target: candidate,
      })),
  );
  if (!rule) return null;
  const name = cleanName(text.slice(comparisonKey(rule.text).length));
  if ((name.match(/\p{L}/gu) ?? []).length < MIN_LETTERS) return null;
  return { name, rule };
}

/** The "don't create an entity" rule for a description, if any. */
export function findIgnoreRule(description: string, rules: EntityRule[]): EntityRule | null {
  const key = comparisonKey(description);
  return (
    rules.find((rule) => rule.kind === "ignore" && textMatches(key, comparisonKey(rule.text), rule.check_type)) ?? null
  );
}

export function entityMatchers(entities: Entity[]): Matcher<Entity>[] {
  return entities
    .filter((entity) => entity.is_active)
    .flatMap((entity) =>
      entity.patterns.map((pattern) => ({
        text: comparisonKey(pattern.text),
        checkType: pattern.check_type,
        target: entity,
      })),
    );
}

export type NameGroup = {
  /** The name without accents, which tells one entity from another. */
  key: string;
  name: string;
  rules: EntityRule[];
  transactionIds: string[];
  /** The entity that already has this name, active or not. */
  entity: Entity | null;
};

/**
 * The transactions without an entity whose name a rule finds, by name. Texts
 * of existing entities come first, so what they recognize is left out, as are
 * refunds and taxes, which follow another transaction.
 */
export function groupByName(
  transactions: Pick<Transaction, "id" | "description" | "entity_id">[],
  entities: Entity[],
  rules: EntityRule[],
): NameGroup[] {
  if (rules.length === 0) return [];
  const matchers = entityMatchers(entities);
  const entitiesByKey = new Map<string, Entity>();
  for (const entity of entities) if (entity.source_name) entitiesByKey.set(entity.source_name, entity);
  // The current name wins over the one another entity came from.
  for (const entity of entities) entitiesByKey.set(comparisonKey(entity.name), entity);

  const groups = new Map<string, NameGroup>();
  for (const { id, description, entity_id } of transactions) {
    if (entity_id || isFollowUp(description)) continue;
    if (findBestMatch(comparisonKey(description), matchers) || findIgnoreRule(description, rules)) continue;
    const found = extractName(description, rules);
    if (!found) continue;

    const key = comparisonKey(found.name);
    const group = groups.get(key);
    if (!group) {
      groups.set(key, {
        key,
        name: found.name,
        rules: [found.rule],
        transactionIds: [id],
        entity: entitiesByKey.get(key) ?? null,
      });
      continue;
    }
    group.transactionIds.push(id);
    if (!group.rules.includes(found.rule)) group.rules.push(found.rule);
    // Between spellings, the one with accents is the complete one.
    if (group.name === key) group.name = found.name;
  }
  return [...groups.values()];
}

export type NameOutcome = "new" | "existing" | "inactive" | "waiting";

export function nameOutcome(group: NameGroup): NameOutcome {
  if (group.entity) return group.entity.is_active ? "existing" : "inactive";
  return group.transactionIds.length >= MIN_TRANSACTIONS ? "new" : "waiting";
}

/**
 * The entities to create, and the entity of each transaction whose name was
 * found. Inactive entities are neither filled in nor created again.
 */
export function planGeneratedEntities(
  groups: NameGroup[],
  userId: string,
  newId: () => string = () => crypto.randomUUID(),
): { created: Entity[]; entityByTransaction: Map<string, Entity> } {
  const created: Entity[] = [];
  const entityByTransaction = new Map<string, Entity>();
  for (const group of groups) {
    const outcome = nameOutcome(group);
    if (outcome === "waiting" || outcome === "inactive") continue;
    let entity = group.entity;
    if (!entity) {
      entity = {
        id: newId(),
        user_id: userId,
        name: group.name,
        category_id: null,
        class_id: null,
        autonomy: null,
        is_active: true,
        is_generated: true,
        source_name: group.key,
        created_at: new Date().toISOString(),
        patterns: [],
      };
      created.push(entity);
    }
    for (const id of group.transactionIds) entityByTransaction.set(id, entity);
  }
  return { created, entityByTransaction };
}
