import {
  commerceFields,
  importSourceOf,
  isYes,
  mappedName,
  parseNumber,
  trimmed,
} from './helpers.js';

/**
 * @param {Record<string, unknown>} record
 * @returns {object}
 */
export function toImportProgram(record) {
  return {
    itemType: 'program',
    name: mappedName(record, 'Unnamed Program'),
    rating: parseNumber(record.rating, 0),
    commerce: commerceFields(record),
    category: trimmed(record.category),
    complexForm: isYes(record.complexform),
    maxRating: parseNumber(record.maxrating, 0) || null,
    source: importSourceOf(record),
  };
}
