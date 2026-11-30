import { describe, it, expect, vi } from 'vitest';
import { toImportImplant } from '@importer/mappers/implants.js';
import { useFakeSystemApi } from '../helpers/fake-system-api.js';

useFakeSystemApi();

const KNOWN_ESSENCES = [
  ['0,25', 0, 0.25],
  ['Rating * 0.1', 3, 0.3],
  ['0.2 * Rating', 2, 0.4],
  ['Rating * 0.1', 0, 0.1],
  ['FixedValues(0.1,0.2)', 0, 0.1],
  ['FixedValues(0.1,0.2)', 1, 0.1],
  ['FixedValues(0.1,0.2)', 2, 0.2],
  ['FixedValues(0.1,0.2)', 5, 0.2],
  ['fixedvalues(0.3, 0.6)', 2, 0.6],
  ['', 1, 0],
  ['1', 0, 1],
  ['.5', 0, 0.5],
  [' 0.5 ', 0, 0.5],
  ['Rating*0.1', 2, 0.2],
  ['Rating * 2', 3, 6],
  ['2 * Rating', 3, 6],
  ['Rating * 0.25', 2, 0.5],
  ['Rating*.5', 2, 1],
  ['0.25*Rating', 2, 0.5],
  ['.5 * Rating', 2, 1],
  ['Rating * 0.3', 0, 0.3],
  ['Rating * 0.3', 3, 0.9],
];

const UNKNOWN_ESSENCES = [
  'Max Rating * 0.1',
  'Rating * 0.1 + 1',
  'x 0.1 * Rating',
  '0.1 * Rating + 1',
  'FixedValues(a,b)',
];

describe('toImportImplant', () => {
  it('produces the implant format with the exported final essence', () => {
    expect(
      toImportImplant(
        {
          name: 'Testauge',
          grade: 'Alphaware',
          ess: '0.4',
          rating: '2',
          capacity: '4',
          cost: '1000',
          avail: '6',
          source: 'TB',
          page: '3',
        },
        'CYBERWARE'
      )
    ).toEqual({
      itemType: 'implant',
      name: 'Testauge',
      implantType: 'CYBERWARE',
      grade: 'ALPHA',
      adapsin: false,
      essence: 0.4,
      rating: 2,
      capacity: 4,
      commerce: { cost: 1000, avail: 6, availability: '6' },
      source: { book: 'TB', page: '3' },
    });
  });

  // strictEssence and the implant type only matter for unknown essences.
  it.each(KNOWN_ESSENCES)(
    'resolves essence "%s" at rating %i to %s without warning',
    (ess, rating, expected) => {
      const warn = vi.spyOn(console, 'warn');
      expect(
        toImportImplant(
          { name: 'Test', ess, rating: String(rating) },
          'BIOWARE'
        ).essence
      ).toBe(expected);
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it.each(UNKNOWN_ESSENCES)(
    'leaves the unknown essence "%s" for the system to reject',
    (ess) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const source = toImportImplant(
        { name: 'Testniere', ess, rating: '2' },
        'BIOWARE',
        { strictEssence: true }
      );

      expect(source.essence).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        `Implant "Testniere": unknown essence "${ess}"`
      );
    }
  );

  it.each(UNKNOWN_ESSENCES)(
    'imports the unknown essence "%s" as 0 unless strict',
    (ess) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(
        toImportImplant({ name: 'Testniere', ess, rating: '2' }, 'BIOWARE')
          .essence
      ).toBe(0);
    }
  );

  it('falls back to "Unnamed Implant"', () => {
    expect(toImportImplant({}, 'CYBERWARE').name).toBe('Unnamed Implant');
  });
});

describe('compendium implant entries', () => {
  it.each([
    ['cyberware', 'CYBERWARE'],
    ['bioware', 'BIOWARE'],
  ])(
    'imports a %s entry with an unknown essence as 0 and warns',
    (_label, implantType) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const item = toImportImplant(
        { name: 'Testdrüse', ess: 'Rating * ?' },
        implantType
      );
      expect(item).toMatchObject({ essence: 0, implantType });
      expect(warn).toHaveBeenCalledWith(
        'Implant "Testdrüse": unknown essence "Rating * ?", imported with 0'
      );
    }
  );
});
