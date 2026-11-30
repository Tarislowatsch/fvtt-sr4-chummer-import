import { describe, it, expect } from 'vitest';
import { useFakeSystemApi } from '../helpers/fake-system-api.js';
import {
  ATTRIBUTE_ABBR_TO_KEY,
  ATTRIBUTE_MAP,
  CATEGORY_TO_DAMAGETYPE,
  XML_CATEGORY_TO_ENUM,
  dt,
} from '@importer/mappers/constants.js';
import { GERMAN_TRADITION_NAMES } from '@importer/mappers/character.js';

/**
 * @returns {Record<string, readonly string[]>}
 */
function vocabulary() {
  return game.system.api.import.vocabulary;
}

describe('importer literals stay within the system vocabulary', () => {
  useFakeSystemApi();

  // The table names the vocabulary list: the vocabulary exists only after beforeEach.
  it.each([
    [
      'weapon categories',
      Object.values(XML_CATEGORY_TO_ENUM),
      'weaponCategories',
    ],
    [
      'damage types',
      [...Object.values(dt), ...Object.values(CATEGORY_TO_DAMAGETYPE)],
      'damageTypes',
    ],
    [
      'attribute abbreviations',
      Object.values(ATTRIBUTE_ABBR_TO_KEY),
      'attributes',
    ],
    [
      'template attributes',
      ATTRIBUTE_MAP.map(([, key]) => key),
      'templateAttributes',
    ],
    [
      'german tradition names',
      Object.values(GERMAN_TRADITION_NAMES),
      'traditions',
    ],
  ])('maps %s into the vocabulary list %s', (_label, keys, list) => {
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(vocabulary()[list]).toContain(key);
  });

  it('keys damage types by their own name', () => {
    for (const [name, key] of Object.entries(dt)) {
      expect(key).toBe(name);
    }
  });
});
