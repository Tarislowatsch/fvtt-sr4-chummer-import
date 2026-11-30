import {
  guidOf,
  isTrue,
  lower,
  parseNumber,
  trimmed,
} from '../mappers/helpers.js';

/**
 * @param {Record<string, unknown>} record
 * @returns {object}
 */
export function toImportSummoned(record) {
  const name = trimmed(record.crittername) || trimmed(record.name) || 'Unnamed';
  const typeName = trimmed(record.name);
  const level = parseNumber(record.force, 1);
  const services = parseNumber(record.services, 0);
  const bound = isTrue(record.bound);
  const shared = {
    name,
    key: guidOf(record),
    notes: trimmed(record.notes),
  };
  if (lower(record.type) === 'sprite') {
    return {
      ...shared,
      actorType: 'sprite',
      spriteType: typeName,
      rating: level,
      tasks: services,
      registered: bound,
    };
  }
  return {
    ...shared,
    actorType: 'spirit',
    spiritType: typeName,
    force: level,
    services,
    bound,
  };
}
