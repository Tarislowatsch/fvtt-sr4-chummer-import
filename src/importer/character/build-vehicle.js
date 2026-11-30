import {
  guidOf,
  keyOf,
  mappedName,
  parseNumber,
  trimmed,
} from '../mappers/helpers.js';
import { toImportVehicleModFromCharacter } from '../mappers/mods.js';

/**
 * @param {Record<string, unknown>} record
 * @returns {object}
 */
export function toImportVehicle(record) {
  const mods = /** @type {Array<Record<string, unknown>>} */ (
    record._mods ?? []
  );
  return {
    actorType: 'vehicle',
    name: mappedName(record, 'Unnamed Vehicle'),
    key: guidOf(record),
    vehicleType: trimmed(record.category),
    body: parseNumber(record.body, 3),
    pilot: parseNumber(record.pilot, 1),
    response: parseNumber(record.response, 1),
    armor: parseNumber(record.armor, 0),
    sensor: parseNumber(record.sensor, 1),
    handling: parseNumber(record.handling, 3),
    speed: parseNumber(record.speed, 3),
    accel: parseNumber(record.accel, 2),
    commerce: {
      cost: parseNumber(record.cost, 0),
      availability: trimmed(record.avail),
    },
    items: mods.map((mod) => ({
      ...toImportVehicleModFromCharacter(mod),
      ...keyOf(mod),
    })),
  };
}
