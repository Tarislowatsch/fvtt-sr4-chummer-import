import {
  damageTypeFromCode,
  englishOr,
  importGearBase,
  lower,
  parseNumber,
  trimmed,
} from './helpers.js';
import { XML_CATEGORY_TO_ENUM, dt } from './constants.js';

/**
 * @param {unknown} [raw]
 * @returns {string}
 */
function parseAmmoDamageType(raw) {
  const str = trimmed(raw);
  if (!str) return '';
  if (/\(e\)/i.test(str)) return dt.ELECTRICITY;
  const letter = str
    .replace(/\([^)]*\)/g, '')
    .match(/^[+-]?\d*\s*([a-z])(?![a-z])/i)?.[1];
  return letter ? damageTypeFromCode(letter) || dt.PHYSICAL : '';
}

/**
 * @param {unknown} [raw]
 * @returns {number|null}
 */
function parseDamageReplace(raw) {
  const match = String(raw ?? '').match(/^\s*(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
function isGelAmmo(record) {
  return /\bgel\b/i.test(englishOr(record, 'name'));
}

/**
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
function hasWeaponBonus(record) {
  const b = record.weaponbonus;
  return !!b && typeof b === 'object' && !Array.isArray(b);
}

/**
 * Character exports flatten `<weaponbonus>` into `weaponbonusdamage`/`weaponbonusap`.
 *
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
function hasFlatWeaponBonus(record) {
  return !!(trimmed(record.weaponbonusdamage) || trimmed(record.weaponbonusap));
}

/**
 * @typedef {{ bonuses: { damage: number, ap: number }, damageOverride: { value: number|null, type: string } }} WeaponBonus
 */

/**
 * @param {Record<string, unknown>} record
 * @returns {WeaponBonus}
 */
function weaponBonusOf(record) {
  if (hasWeaponBonus(record)) {
    const bonus = /** @type {Record<string, unknown>} */ (record.weaponbonus);
    return {
      bonuses: {
        damage: parseNumber(bonus.damage, 0),
        ap: parseNumber(bonus.ap, 0),
      },
      damageOverride: {
        value: parseDamageReplace(bonus.damagereplace),
        type:
          parseAmmoDamageType(bonus.damagereplace) ||
          parseAmmoDamageType(bonus.damagetype),
      },
    };
  }
  // A flat damage without a leading number keeps no damage type.
  const damage = trimmed(record.weaponbonusdamage).match(/^([+-]?\d+)\s*(.*)$/);
  return {
    bonuses: {
      damage: parseNumber(damage?.[1], 0),
      ap: parseNumber(trimmed(record.weaponbonusap), 0),
    },
    damageOverride: { value: null, type: parseAmmoDamageType(damage?.[2]) },
  };
}

/** @type {Record<string, string>} */
const LOADABLE_PREFIX_TO_WEAPON_CATEGORY = {
  ammo: '',
  minigrenade: 'Grenade Launchers',
  missile: 'Missile Launchers',
  rocket: 'Missile Launchers',
  'mortar round': 'Mortar Launchers',
};

/**
 * @param {Record<string, unknown>} record
 * @returns {string}
 */
function namePrefix(record) {
  return lower(englishOr(record, 'name').match(/^([^:]+):/)?.[1]);
}

/**
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
function hasAmmunitionCategory(record) {
  return englishOr(record, 'category').toLowerCase() === 'ammunition';
}

/**
 * Chummer only loads entries of the Ammunition category whose English name
 * starts with Ammo:, Minigrenade:, Missile:, Rocket: or Mortar Round:.
 *
 * @param {Record<string, unknown>} record
 * @returns {boolean}
 */
export function isAmmunition(record) {
  if (hasWeaponBonus(record) || hasFlatWeaponBonus(record)) return true;
  return (
    hasAmmunitionCategory(record) &&
    Object.hasOwn(LOADABLE_PREFIX_TO_WEAPON_CATEGORY, namePrefix(record))
  );
}

/**
 * Subcategory for non-loadable gear of the raw "Ammunition" XML category; it
 * must never be "Ammunition", or grouping.js would compute the same compendium
 * name as the real Ammunition group and collide.
 *
 * @param {Record<string, unknown>} record
 * @returns {string}
 */
export function nonLoadableAmmunitionSubcategory(record) {
  if (!hasAmmunitionCategory(record) || isAmmunition(record)) return '';
  return namePrefix(record) ? 'Explosives & Ordnance' : 'Ammo Accessories';
}

/**
 * Ammo's `extra` field has no `_english` sibling in Chummer exports.
 * @param {Record<string, unknown>} record
 * @param {Map<string, string>} [weaponCategoryTranslations]
 * @returns {string}
 */
function resolveAmmoWeaponCategory(record, weaponCategoryTranslations) {
  const raw = englishOr(record, 'extra');
  if (!raw) return LOADABLE_PREFIX_TO_WEAPON_CATEGORY[namePrefix(record)] ?? '';
  if (XML_CATEGORY_TO_ENUM[raw]) return raw;
  return weaponCategoryTranslations?.get(raw) ?? raw;
}

/**
 * @param {Record<string, unknown>} record
 * @param {Map<string, string>} [weaponCategoryTranslations]
 * @returns {object}
 */
export function toImportAmmo(record, weaponCategoryTranslations) {
  return {
    ...importGearBase(record, 'ammo', 'Unnamed Ammo'),
    weaponCategory:
      XML_CATEGORY_TO_ENUM[
        resolveAmmoWeaponCategory(record, weaponCategoryTranslations)
      ] ?? '',
    ...weaponBonusOf(record),
    gelRounds: isGelAmmo(record),
  };
}
