import {
  commerceFields,
  englishOr,
  importSourceOf,
  mappedName,
  parseNumber,
  trimmed,
} from './helpers.js';

const UNNAMED_ARMOR = 'Unnamed Armor';

const ACCESSORY_CATEGORY = 'Helmets and Shields';

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlusSigned(value) {
  return trimmed(value).startsWith('+');
}

/**
 * @param {Record<string, unknown>} record
 * @returns {'standard'|'accessory'|'formFitting'}
 */
function resolveStackingType(record) {
  const name = englishOr(record, 'name');
  if (/form-fitting/i.test(name)) return 'formFitting';
  if (isPlusSigned(record.b) || isPlusSigned(record.i)) return 'accessory';
  if (englishOr(record, 'category') === ACCESSORY_CATEGORY) return 'accessory';
  return 'standard';
}

/**
 * @param {Record<string, unknown>} record
 * @returns {object}
 */
export function toImportArmor(record) {
  return {
    itemType: 'armor',
    name: mappedName(record, UNNAMED_ARMOR),
    armor: {
      ballistic: parseNumber(record.b, 0),
      impact: parseNumber(record.i, 0),
    },
    stackingType: resolveStackingType(record),
    capacity: parseNumber(record.armorcapacity, 0),
    commerce: commerceFields(record),
    source: importSourceOf(record),
  };
}
