import {
  asList,
  importSourceOf,
  mappedName,
  parseNumber,
  parseQualities,
  parsePowerList,
  trimmed,
  textOf,
} from './helpers.js';
import { critterActorType, ATTRIBUTE_MAP } from './constants.js';

/**
 * @typedef {object} ImportTemplate
 * @property {string} name
 * @property {number} bp
 * @property {{ positive: string[], negative: string[] }} qualities
 * @property {number} reach
 * @property {number} armorBallistic
 * @property {number} armorImpact
 * @property {string[]} powers
 * @property {string[]} optionalPowers
 * @property {{ book: string, page: string }} source
 */

/**
 * @typedef {ImportTemplate & { itemType: 'metatype', category: string, baseMetatype?: string, attributes: Record<string, { min: number, max: number, aug: number }>, movement: string }} ImportMetatypeData
 * @typedef {{ name: string, rating: number, ratingFormula: string, specialization: string }} ImportCritterSkill
 * @typedef {ImportTemplate & { itemType: 'critter', category: string, actorType: 'npc'|'spirit'|'sprite', baseTemplate?: string, attributes: Record<string, { value: number, formula: string }>, movement: string, complexForms: string[], optionalComplexForms: string[], skills: ImportCritterSkill[] }} ImportCritterData
 */

/**
 * @template T
 * @param {T[]} own
 * @param {T[]} base
 * @returns {T[]}
 */
function orBase(own, base) {
  return own.length ? own : base;
}

/**
 * @param {Record<string, unknown>} record
 * @returns {{ reach: number, armorBallistic: number, armorImpact: number }}
 */
function parseBonus(record) {
  const b = /** @type {Record<string, unknown>} */ (record.bonus ?? {});
  const a = /** @type {Record<string, unknown>} */ (b.armor ?? {});
  return {
    reach: parseNumber(b.reach, 0),
    armorBallistic: parseNumber(a.b, 0),
    armorImpact: parseNumber(a.i, 0),
  };
}

/**
 * Lists the variant leaves empty fall back to the base; its own `<bonus>` replaces the base bonus.
 *
 * @template {ImportTemplate} T
 * @param {Record<string, unknown>} variant
 * @param {Record<string, unknown>} parent
 * @param {(record: Record<string, unknown>) => T} toImportBase
 * @param {{ unnamedFallback: string, baseNameField: string, extraFields?: (variant: Record<string, unknown>, base: T) => Partial<T> }} options
 * @returns {T}
 */
function mergeVariantOverBase(
  variant,
  parent,
  toImportBase,
  { unnamedFallback, baseNameField, extraFields }
) {
  const base = toImportBase(parent);
  const qualities = parseQualities(variant);
  const hasOwnBonus = variant.bonus && typeof variant.bonus === 'object';
  const bonus = hasOwnBonus ? parseBonus(variant) : base;

  return {
    ...base,
    name: trimmed(variant.name) || unnamedFallback,
    bp: parseNumber(variant.bp, base.bp),
    [baseNameField]: base.name,
    qualities: {
      positive: orBase(qualities.positive, base.qualities.positive),
      negative: orBase(qualities.negative, base.qualities.negative),
    },
    reach: bonus.reach,
    armorBallistic: bonus.armorBallistic,
    armorImpact: bonus.armorImpact,
    powers: orBase(parsePowerList(variant, 'powers'), base.powers),
    optionalPowers: orBase(
      parsePowerList(variant, 'optionalpowers'),
      base.optionalPowers
    ),
    ...(extraFields ? extraFields(variant, base) : {}),
    source: importSourceOf(variant),
  };
}

/**
 * @param {Record<string, unknown>} record
 * @returns {Record<string, { min: number, max: number, aug: number }>}
 */
function parseAttributes(record) {
  return Object.fromEntries(
    ATTRIBUTE_MAP.map(([prefix, key]) => [
      key,
      {
        min: parseNumber(record[`${prefix}min`], 0),
        max: parseNumber(record[`${prefix}max`], 0),
        aug: parseNumber(record[`${prefix}aug`], 0),
      },
    ])
  );
}

/**
 * @param {Record<string, unknown>} record
 * @returns {Omit<ImportMetatypeData, 'itemType' | 'name' | 'category' | 'attributes' | 'source'>}
 */
function sharedTemplateFields(record) {
  return {
    bp: parseNumber(record.bp, 0),
    movement: trimmed(record.movement),
    qualities: parseQualities(record),
    ...parseBonus(record),
    powers: parsePowerList(record, 'powers'),
    optionalPowers: parsePowerList(record, 'optionalpowers'),
  };
}

/**
 * @param {Record<string, unknown>} record
 * @returns {ImportMetatypeData}
 */
export function toImportMetatype(record) {
  return {
    itemType: 'metatype',
    name: mappedName(record, 'Unnamed Metatype'),
    category: trimmed(record.category) || 'Metahuman',
    attributes: parseAttributes(record),
    ...sharedTemplateFields(record),
    source: importSourceOf(record),
  };
}

/**
 * @param {Record<string, unknown>} variant
 * @param {Record<string, unknown>} parent
 * @returns {ImportMetatypeData}
 */
export function toImportMetavariant(variant, parent) {
  return mergeVariantOverBase(variant, parent, toImportMetatype, {
    unnamedFallback: 'Unnamed Metavariant',
    baseNameField: 'baseMetatype',
  });
}

/**
 * @param {string} value
 * @returns {boolean}
 */
function isForceFormula(value) {
  return /F/i.test(value);
}

/**
 * @param {Record<string, unknown>} record
 * @param {boolean} forceBased
 * @returns {Record<string, { value: number, formula: string }>}
 */
function parseCritterAttributes(record, forceBased) {
  return Object.fromEntries(
    ATTRIBUTE_MAP.map(([prefix, key]) => {
      const raw = trimmed(record[`${prefix}min`]);
      return [
        key,
        forceBased && isForceFormula(raw)
          ? { value: 0, formula: raw }
          : { value: parseNumber(raw, 0), formula: '' },
      ];
    })
  );
}

/**
 * @param {Record<string, unknown>} record
 * @param {boolean} forceBased
 * @returns {ImportCritterSkill[]}
 */
function parseSkills(record, forceBased) {
  const entries = [];
  for (const entry of asList(record.skills, 'skill', 'group')) {
    const name = textOf(entry);
    if (!name) continue;
    const rawRating = trimmed(entry.rating);
    const specialization = trimmed(entry.spec);
    const formula = forceBased && isForceFormula(rawRating);
    entries.push({
      name,
      rating: formula ? 0 : parseNumber(rawRating, 0),
      ratingFormula: formula ? rawRating : '',
      specialization,
    });
  }
  return entries;
}

/**
 * @param {Record<string, unknown>} record
 * @returns {ImportCritterData}
 */
export function toImportCritter(record) {
  const category = trimmed(record.category);
  const actorType = critterActorType(category);
  const forceBased = actorType !== 'npc';

  return {
    itemType: 'critter',
    name: mappedName(record, 'Unnamed Critter'),
    category,
    actorType,
    attributes: parseCritterAttributes(record, forceBased),
    ...sharedTemplateFields(record),
    complexForms: parsePowerList(record, 'complexforms', 'complexform'),
    optionalComplexForms: parsePowerList(
      record,
      'optionalcomplexforms',
      'complexform'
    ),
    skills: parseSkills(record, forceBased),
    source: importSourceOf(record),
  };
}

/**
 * @param {Record<string, unknown>} variant
 * @param {Record<string, unknown>} parent
 * @returns {ImportCritterData}
 */
export function toImportCritterVariant(variant, parent) {
  return mergeVariantOverBase(variant, parent, toImportCritter, {
    unnamedFallback: 'Unnamed Variant',
    baseNameField: 'baseTemplate',
    extraFields: (variantRecord, base) => ({
      complexForms: orBase(
        parsePowerList(variantRecord, 'complexforms', 'complexform'),
        base.complexForms
      ),
      optionalComplexForms: orBase(
        parsePowerList(variantRecord, 'optionalcomplexforms', 'complexform'),
        base.optionalComplexForms
      ),
      skills: orBase(
        parseSkills(variantRecord, base.actorType !== 'npc'),
        base.skills
      ),
    }),
  });
}
