import { describe, it, expect } from 'vitest';
import { buildImportGroups, buildTypeTree } from '@importer/pack/grouping.js';
import { TAG_CONFIGS } from '@importer/xml/registry.js';
import { useFakeSystemApi } from '../../helpers/fake-system-api.js';

useFakeSystemApi();

/**
 * @param {string} name
 * @param {string} category
 * @param {string} [source]
 * @returns {Record<string, unknown>}
 */
const weapon = (name, category, source = 'SR4') => ({
  name,
  category,
  type: 'Ranged',
  source,
});

describe('buildImportGroups', () => {
  it('groups records by typeLabel, subcategory and source', () => {
    const groups = buildImportGroups({
      weapon: [
        weapon('Test Pistol', 'Heavy Pistols'),
        weapon('Test Holdout', 'Holdouts'),
        weapon('Test Revolver', 'Heavy Pistols', 'AR'),
      ],
    });

    expect(
      groups.map(({ typeLabel, subcategory, source }) => [
        typeLabel,
        subcategory,
        source,
      ])
    ).toEqual([
      ['Ranged Weapons', 'Heavy Pistols', 'AR'],
      ['Ranged Weapons', 'Heavy Pistols', 'SR4'],
      ['Ranged Weapons', 'Holdouts', 'SR4'],
    ]);
  });

  it('collects records of the same type, category and source in one group, ignoring case', () => {
    const groups = buildImportGroups({
      weapon: [
        weapon('Test Pistol', 'Heavy Pistols', 'TST'),
        weapon('Test Pistol Two', 'heavy pistols', 'tst'),
      ],
    });

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      subcategory: 'Heavy Pistols',
      source: 'TST',
    });
    expect(groups[0].records.map((r) => r.name)).toEqual([
      'Test Pistol',
      'Test Pistol Two',
    ]);
  });

  it('reads every configured tag into its own group', () => {
    const parsed = Object.fromEntries(
      TAG_CONFIGS.map(({ xmlTag }) => [xmlTag, [{ name: `Test ${xmlTag}` }]])
    );

    expect(buildImportGroups(parsed)).toHaveLength(TAG_CONFIGS.length);
  });

  it('falls back to source "Unknown" when record has no source', () => {
    const [group] = buildImportGroups({ armor: [{ name: 'Test Vest' }] });

    expect(group.source).toBe('Unknown');
  });

  it('shares compendium names across sources', () => {
    const groups = buildImportGroups({
      weapon: [
        weapon('Test Pistol', 'Heavy Pistols'),
        weapon('Test Revolver', 'Heavy Pistols', 'AR'),
      ],
      armor: [{ name: 'Test Vest', source: 'SR4' }],
    });

    expect(
      groups.map(({ id, compendiumName, compendiumLabel }) => [
        id,
        compendiumName,
        compendiumLabel,
      ])
    ).toEqual([
      ['sr4-armor-armor', 'sr4-armor-armor', 'Armor'],
      ['ar-weapon-heavy-pistols', 'sr4-weapon-heavy-pistols', 'Heavy Pistols'],
      ['sr4-weapon-heavy-pistols', 'sr4-weapon-heavy-pistols', 'Heavy Pistols'],
    ]);
  });

  it('keeps non-loadable ammunition out of the ammunition compendium', () => {
    const groups = buildImportGroups({
      gear: [
        { name: 'Ammo: Test Rounds', category: 'Ammunition', source: 'SR4' },
        { name: 'Spare Clip', category: 'Ammunition', source: 'SR4' },
      ],
    });

    expect(groups.map((g) => g.compendiumName)).toEqual([
      'sr4-gear-ammunition',
      'sr4-gear-ammo-accessories',
    ]);
  });

  it('hands each group the import mapper of its tag', () => {
    const [group] = buildImportGroups({
      weapon: [weapon('Test Pistol', 'Heavy Pistols')],
    });

    expect(group.toImport).toBe(
      TAG_CONFIGS.find((c) => c.xmlTag === 'weapon').toImport
    );
  });
});

describe('buildTypeTree', () => {
  it('nests groups under type and subcategory, sorted alphabetically', () => {
    const tree = buildTypeTree(
      buildImportGroups({
        weapon: [
          weapon('Test Holdout', 'Holdouts'),
          weapon('Test Pistol', 'Heavy Pistols'),
        ],
      })
    );

    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('Ranged Weapons');
    expect(tree[0].typeId).toBe('ranged-weapons');
    expect(tree[0].subcategories.map((s) => s.name)).toEqual([
      'Heavy Pistols',
      'Holdouts',
    ]);
  });

  it('shows a subcategory header and indents groups two levels', () => {
    const [subcat] = buildTypeTree(
      buildImportGroups({ weapon: [weapon('Test Pistol', 'Heavy Pistols')] })
    )[0].subcategories;

    expect(subcat.showHeader).toBe(true);
    expect(subcat.subcategoryId).toBe('ranged-weapons--heavy-pistols');
    expect(subcat.groups[0]).toMatchObject({
      typeId: 'ranged-weapons',
      subcategoryId: 'ranged-weapons--heavy-pistols',
      indent: 48,
      source: 'SR4',
      count: 1,
    });
  });

  it('flattens a subcategory equal to its type (no header, single indent)', () => {
    const [subcat] = buildTypeTree(
      buildImportGroups({ armor: [{ name: 'Test Vest', source: 'SR4' }] })
    )[0].subcategories;

    expect(subcat.name).toBe('Armor');
    expect(subcat.showHeader).toBe(false);
    expect(subcat.groups[0]).toMatchObject({ subcategoryId: null, indent: 24 });
  });
});
