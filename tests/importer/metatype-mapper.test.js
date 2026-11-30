import { describe, it, expect } from 'vitest';
import {
  metatypeLookupNames,
  toImportCharacterMetatype,
  toImportMetatype,
  toImportMetavariant,
} from '@importer/mappers/index.js';
import { useFakeSystemApi } from '../helpers/fake-system-api.js';

useFakeSystemApi();

const testMetatype = {
  name: 'Test Folk',
  category: 'Test Category',
  bp: '20',
  bodmin: '2',
  bodmax: '7',
  bodaug: '10',
  essmax: '6',
  movement: ' 10/25 ',
  qualities: {
    positive: { quality: 'Test Sight' },
    negative: { quality: ['Test Allergy', 'Test Taint'] },
  },
  bonus: { reach: '1', armor: { b: '1', i: '2' } },
  powers: { power: 'Test Hide' },
  optionalpowers: { power: ['Test Claw', { '#text': 'Test Gaze' }] },
  source: 'TST',
  page: '12',
};

describe('toImportMetatype', () => {
  it('builds the import format', () => {
    const data = toImportMetatype(testMetatype);
    expect(data).toEqual({
      itemType: 'metatype',
      name: 'Test Folk',
      category: 'Test Category',
      bp: 20,
      attributes: expect.any(Object),
      movement: '10/25',
      qualities: {
        positive: ['Test Sight'],
        negative: ['Test Allergy', 'Test Taint'],
      },
      reach: 1,
      armorBallistic: 1,
      armorImpact: 2,
      powers: ['Test Hide'],
      optionalPowers: ['Test Claw', 'Test Gaze'],
      source: { book: 'TST', page: '12' },
    });
    expect(Object.keys(data.attributes)).toHaveLength(13);
    expect(data.attributes.BODY).toEqual({ min: 2, max: 7, aug: 10 });
    expect(data.attributes.ESSENCE).toEqual({ min: 0, max: 6, aug: 0 });
    // toEqual ignores undefined properties.
    expect(data).not.toHaveProperty('baseMetatype');
  });

  it('names the base metatype of a variant', () => {
    expect(
      toImportMetavariant({ name: 'Test Variant' }, testMetatype)
    ).toMatchObject({
      itemType: 'metatype',
      name: 'Test Variant',
      baseMetatype: 'Test Folk',
      category: 'Test Category',
      source: { book: '', page: '' },
    });
  });
});

describe('toImportMetatype fields', () => {
  it.each([[{}], [{ category: '  ' }]])(
    'falls back to the Metahuman category for %j',
    (record) => {
      expect(toImportMetatype(record).category).toBe('Metahuman');
    }
  );

  it('falls back to defaults for an empty record', () => {
    expect(toImportMetatype({ category: '  ' })).toMatchObject({
      name: 'Unnamed Metatype',
      category: 'Metahuman',
      bp: 0,
      movement: '',
      qualities: { positive: [], negative: [] },
      reach: 0,
      armorBallistic: 0,
      armorImpact: 0,
      powers: [],
      optionalPowers: [],
      source: { book: '', page: '' },
    });
  });

  it('ignores a bonus without armor', () => {
    expect(
      toImportMetatype({ name: 'Test Folk', bonus: { reach: '2' } })
    ).toMatchObject({ reach: 2, armorBallistic: 0, armorImpact: 0 });
  });
});

describe('toImportMetavariant fields', () => {
  it('inherits everything the variant does not override', () => {
    const data = toImportMetavariant(
      { name: 'Test Variant', source: 'TST2', page: '3' },
      testMetatype
    );
    expect(data).toMatchObject({
      name: 'Test Variant',
      baseMetatype: 'Test Folk',
      bp: 20,
      qualities: {
        positive: ['Test Sight'],
        negative: ['Test Allergy', 'Test Taint'],
      },
      reach: 1,
      armorBallistic: 1,
      armorImpact: 2,
      powers: ['Test Hide'],
      optionalPowers: ['Test Claw', 'Test Gaze'],
      source: { book: 'TST2', page: '3' },
    });
    expect(data.attributes.BODY).toEqual({ min: 2, max: 7, aug: 10 });
  });

  it('lets the variant override qualities, bonus and powers', () => {
    const data = toImportMetavariant(
      {
        name: 'Test Variant',
        bp: '25',
        qualities: { negative: { quality: 'Test Curse' } },
        bonus: { reach: '0' },
        powers: { power: 'Test Shell' },
        optionalpowers: { power: 'Test Spike' },
      },
      testMetatype
    );
    expect(data).toMatchObject({
      bp: 25,
      qualities: { positive: ['Test Sight'], negative: ['Test Curse'] },
      reach: 0,
      armorBallistic: 0,
      armorImpact: 0,
      powers: ['Test Shell'],
      optionalPowers: ['Test Spike'],
    });
  });

  it.each([[{}], [{ name: '  ' }]])(
    'falls back to a default name for %j',
    (variant) => {
      expect(toImportMetavariant(variant, testMetatype).name).toBe(
        'Unnamed Metavariant'
      );
    }
  );

  it('keeps the base bonus when the variant bonus has no fields', () => {
    expect(
      toImportMetavariant(
        { name: 'Test Variant', bonus: 'Test Text' },
        testMetatype
      )
    ).toMatchObject({ reach: 1, armorBallistic: 1, armorImpact: 2 });
  });
});

describe('metatypeLookupNames', () => {
  it.each([
    {
      label: 'prefers the metavariant over the base metatype',
      character: { metatype: 'Elf', metavariant: 'Test Metavariant' },
      expected: ['Test Metavariant', 'Elf'],
    },
    {
      label: 'tries the English export name before the localized one',
      character: { metatype: 'Zwerg', metatype_english: 'Dwarf' },
      expected: ['Dwarf', 'Zwerg'],
    },
    {
      label: 'maps German base metatypes without an English export name',
      character: { metatype: 'Zwerg' },
      expected: ['Dwarf', 'Zwerg'],
    },
    {
      label: 'skips empty names',
      character: { metatype: 'Troll', metavariant: '' },
      expected: ['Troll'],
    },
  ])('$label', ({ character, expected }) => {
    expect(metatypeLookupNames(character)).toEqual(expected);
  });
});

describe('toImportCharacterMetatype', () => {
  it('leaves qualities and powers to the template lookup', () => {
    const source = toImportCharacterMetatype({ metatype: 'Elf' });
    expect(source).not.toHaveProperty('qualities');
    expect(source).not.toHaveProperty('powers');
    expect(source).not.toHaveProperty('optionalPowers');
  });

  it('names the template lookup candidates', () => {
    expect(
      toImportCharacterMetatype({ metatype: 'Zwerg' }).templateNames
    ).toEqual(['Dwarf', 'Zwerg']);
  });

  it('maps uppercase attribute limits onto attribute keys', () => {
    expect(
      toImportCharacterMetatype({
        metatype: 'Elf',
        attributeLimits: {
          BOD: { min: '1', max: '6', aug: '9' },
          ESS: { min: '0', max: '6', aug: '6' },
          bod: { min: '9', max: '9', aug: '9' },
        },
      }).attributes
    ).toEqual({
      BODY: { min: 1, max: 6, aug: 9 },
      ESSENCE: { min: 0, max: 6, aug: 6 },
    });
  });

  it('keeps the character guid out of the metatype', () => {
    expect(
      toImportCharacterMetatype({ metatype: 'Elf', guid: 'g-char' })
    ).not.toHaveProperty('key');
  });

  it('builds the import format', () => {
    expect(
      toImportCharacterMetatype({
        metatype: 'Testmensch',
        metavariant: 'Testkauz',
        movement: '10/25',
        attributeLimits: { AGI: { min: '2', max: '7', aug: '10' } },
      })
    ).toEqual({
      itemType: 'metatype',
      name: 'Testkauz',
      baseMetatype: 'Testmensch',
      attributes: { AGILITY: { min: 2, max: 7, aug: 10 } },
      movement: '10/25',
      templateNames: ['Testkauz', 'Testmensch'],
    });
  });

  it.each([[{ metatype: ' ' }], [{}]])('returns null for %j', (character) => {
    expect(toImportCharacterMetatype(character)).toBeNull();
  });
});
