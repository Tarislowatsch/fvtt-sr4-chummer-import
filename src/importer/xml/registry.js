import {
  toImportArmor,
  toImportCritter,
  toImportCritterVariant,
  toImportGear,
  toImportImplant,
  toImportMentor,
  toImportMetatype,
  toImportMetavariant,
  toImportMod,
  toImportPower,
  toImportProgram,
  toImportQuality,
  toImportSkill,
  toImportSpell,
  toImportWeapon,
  toImportWeaponMod,
  modKind,
  isAmmunition,
  nonLoadableAmmunitionSubcategory,
  isCommlink,
  isParagonRecord,
  trimmed,
  lower,
} from '../mappers/index.js';

const MOD_TYPE_LABEL = {
  armor: 'Armor Mods',
  weapon: 'Weapon Mods',
  vehicle: 'Vehicle Mods',
};

/**
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
const isMelee = (record) => lower(record.type) === 'melee';

/**
 * @param {Record<string, unknown>} record
 * @returns {string}
 */
const weaponLabel = (record) =>
  isMelee(record) ? 'Melee Weapons' : 'Ranged Weapons';

/**
 * @param {Record<string, unknown>} record
 * @returns {string}
 */
const modLabel = (record) => MOD_TYPE_LABEL[modKind(record)];

/**
 * @param {string | ((record: Record<string, unknown>) => string)} fallback
 * @returns {(record: Record<string, unknown>) => string}
 */
function categoryOr(fallback) {
  return (record) =>
    trimmed(record.category) ||
    (typeof fallback === 'function' ? fallback(record) : fallback);
}

/**
 * Variants carry their base record in `_parentRecord` and take its category.
 *
 * @param {string} fallback
 * @returns {(record: Record<string, unknown>) => string}
 */
function parentCategoryOr(fallback) {
  const category = categoryOr(fallback);
  return (record) => category(record._parentRecord ?? record);
}

/**
 * @param {(record: Record<string, unknown>) => object} toBase
 * @param {(record: Record<string, unknown>, base: Record<string, unknown>) => object} toVariant
 * @returns {(record: Record<string, unknown>) => object}
 */
function withVariant(toBase, toVariant) {
  return (record) =>
    record._parentRecord
      ? toVariant(record, record._parentRecord)
      : toBase(record);
}

/**
 * @typedef {object} TagConfig
 * @property {string} xmlTag
 * @property {(record: Record<string, unknown>) => object} toImport
 * @property {(record: Record<string, unknown>) => string} typeLabel
 * @property {(record: Record<string, unknown>) => string} subcategory
 */

/** @type {TagConfig[]} */
export const TAG_CONFIGS = [
  {
    xmlTag: 'weapon',
    toImport: toImportWeapon,
    typeLabel: weaponLabel,
    subcategory: categoryOr(weaponLabel),
  },
  {
    xmlTag: 'armor',
    toImport: toImportArmor,
    typeLabel: () => 'Armor',
    subcategory: categoryOr('Armor'),
  },
  {
    xmlTag: 'gear',
    toImport: (record) => toImportGear(record),
    typeLabel: (record) =>
      isAmmunition(record)
        ? 'Ammunition'
        : isCommlink(record)
          ? 'Commlinks'
          : 'Gear',
    subcategory: (record) =>
      isAmmunition(record)
        ? 'Ammunition'
        : isCommlink(record)
          ? 'Commlink'
          : nonLoadableAmmunitionSubcategory(record) ||
            trimmed(record.category) ||
            'Gear',
  },
  {
    xmlTag: 'accessory',
    toImport: toImportWeaponMod,
    typeLabel: () => 'Weapon Mods',
    subcategory: () => 'Weapon Accessories',
  },
  {
    xmlTag: 'mod',
    toImport: toImportMod,
    typeLabel: modLabel,
    subcategory: categoryOr(modLabel),
  },
  {
    xmlTag: 'cyberware',
    toImport: (record) => toImportImplant(record, 'CYBERWARE'),
    typeLabel: () => 'Cyberware',
    subcategory: categoryOr('Cyberware'),
  },
  {
    xmlTag: 'bioware',
    toImport: (record) => toImportImplant(record, 'BIOWARE'),
    typeLabel: () => 'Bioware',
    subcategory: categoryOr('Bioware'),
  },
  {
    xmlTag: 'spell',
    toImport: toImportSpell,
    typeLabel: () => 'Spells',
    subcategory: categoryOr('Spells'),
  },
  {
    xmlTag: 'power',
    toImport: toImportPower,
    typeLabel: () => 'Adept Powers',
    subcategory: categoryOr('Adept Powers'),
  },
  {
    xmlTag: 'program',
    toImport: toImportProgram,
    typeLabel: () => 'Programs',
    subcategory: categoryOr('Programs'),
  },
  {
    xmlTag: 'quality',
    toImport: toImportQuality,
    typeLabel: () => 'Qualities',
    subcategory: categoryOr('Qualities'),
  },
  {
    xmlTag: 'mentor',
    toImport: toImportMentor,
    typeLabel: (record) =>
      isParagonRecord(record) ? 'Paragons' : 'Mentor Spirits',
    subcategory: categoryOr('Other'),
  },
  {
    xmlTag: 'skill',
    toImport: toImportSkill,
    typeLabel: () => 'Skills',
    subcategory: categoryOr('Skills'),
  },
  {
    xmlTag: 'metatype',
    toImport: withVariant(toImportMetatype, toImportMetavariant),
    typeLabel: () => 'Metatypes',
    subcategory: parentCategoryOr('Metahuman'),
  },
  {
    xmlTag: 'critter',
    toImport: withVariant(toImportCritter, toImportCritterVariant),
    typeLabel: () => 'Critters',
    subcategory: parentCategoryOr('Critters'),
  },
];
