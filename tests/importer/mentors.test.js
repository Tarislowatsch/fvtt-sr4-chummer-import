import { describe, it, expect } from 'vitest';
import {
  parseMentorBonusEntries,
  bonusEntriesToModifiers,
  isParagonRecord,
  toImportMentor,
} from '@importer/mappers/mentors.js';
import { node } from '../helpers/xml-node.js';
import { useFakeSystemApi } from '../helpers/fake-system-api.js';
import { createSystemApiMock } from '../helpers/system-api-mock.js';

useFakeSystemApi();

describe('parseMentorBonusEntries', () => {
  it('returns an empty array for a missing bonus element', () => {
    expect(parseMentorBonusEntries(null)).toEqual([]);
  });

  it.each([
    [
      'a specificskill entry with nested name/bonus',
      node('specificskill', [
        node('name', ' Spellcasting '),
        node('bonus', ' 2 '),
      ]),
      { kind: 'specificskill', name: 'Spellcasting', bonus: 2 },
    ],
    [
      'a spellcategory entry with nested name/val',
      node('spellcategory', [node('name', 'Combat'), node('val', '2')]),
      { kind: 'spellcategory', name: 'Combat', val: 2 },
    ],
    [
      'a negative damageresistance leaf value',
      node('damageresistance', '-1'),
      { kind: 'damageresistance', value: -1 },
    ],
    [
      'selectskill via its skillcategory attribute',
      node('selectskill', [], { skillcategory: 'Social Active' }),
      { kind: 'selectskill', skillcategory: 'Social Active' },
    ],
    ['an empty selecttext', node('selecttext', ''), { kind: 'selecttext' }],
  ])('parses %s', (_label, child, expected) => {
    expect(parseMentorBonusEntries(node('bonus', [child]))).toEqual([expected]);
  });

  it('captures unrecognised tags as unknown entries instead of dropping them', () => {
    const bonus = node('bonus', [node('somethingnew', ' weird ', { x: '1' })]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      {
        kind: 'unknown',
        tag: 'somethingnew',
        text: 'weird',
        attrs: { x: '1' },
      },
    ]);
  });

  it('keeps repeated same-tag bonus children', () => {
    const bonus = node('bonus', [
      node('specificskill', [node('name', 'Spellcasting'), node('bonus', '2')]),
      node('specificskill', [
        node('name', 'Counterspelling'),
        node('bonus', '1'),
      ]),
    ]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      { kind: 'specificskill', name: 'Spellcasting', bonus: 2 },
      { kind: 'specificskill', name: 'Counterspelling', bonus: 1 },
    ]);
  });

  it.each([
    ['specificskill', 'bonus'],
    ['spellcategory', 'val'],
  ])('reads %s name and %s from attributes', (tag, valueKey) => {
    const bonus = node('bonus', [
      node(tag, '', { name: ' Test Name ', [valueKey]: '3' }),
    ]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      { kind: tag, name: 'Test Name', [valueKey]: 3 },
    ]);
  });

  it.each([
    ['specificskill', 'bonus'],
    ['spellcategory', 'val'],
  ])('falls back to the text content of %s for its %s', (tag, valueKey) => {
    const bonus = node('bonus', [node(tag, ' 4 ')]);
    expect(parseMentorBonusEntries(node('bonus', [node(tag, ' ')]))).toEqual([
      { kind: tag, name: '', [valueKey]: 0 },
    ]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      { kind: tag, name: '', [valueKey]: 4 },
    ]);
  });

  it('prefers the child element over the attribute', () => {
    const bonus = node('bonus', [
      node('specificskill', [node('name', 'Test Child'), node('bonus', '1')], {
        name: 'Test Attr',
        bonus: '5',
      }),
    ]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      { kind: 'specificskill', name: 'Test Child', bonus: 1 },
    ]);
  });

  it.each([
    [node('damageresistance', '', { val: '2' }), 2],
    [node('damageresistance', ''), 0],
    [node('damageresistance', ' ', { val: '3' }), 3],
  ])('reads damageresistance from the val attribute or 0', (child, value) => {
    expect(parseMentorBonusEntries(node('bonus', [child]))).toEqual([
      { kind: 'damageresistance', value },
    ]);
  });

  it('defaults selectskill without skillcategory to an empty category', () => {
    const bonus = node('bonus', [node('selectskill', [])]);
    expect(parseMentorBonusEntries(bonus)).toEqual([
      { kind: 'selectskill', skillcategory: '' },
    ]);
  });
});

const NO_TEXT = { advantage: '', disadvantage: '' };

describe('bonusEntriesToModifiers', () => {
  it.each([
    ['Spellcasting', 'spellcasting'],
    ['Exotic Ranged Weapon', 'exoticrangedweapon'],
    ['Exotic-Ranged-Weapon', 'exoticrangedweapon'],
    [' Pilot Ground Craft ', 'pilotgroundcraft'],
    ['Pilot (Ground Craft)', 'pilotgroundcraft'],
  ])('normalises the skill name %j to %s', (name, key) => {
    expect(
      bonusEntriesToModifiers(
        [{ kind: 'specificskill', name, bonus: 1 }],
        NO_TEXT
      )
    ).toEqual([{ target: 'skill', key, value: 1 }]);
  });

  it('drops an unknown skill', () => {
    expect(
      bonusEntriesToModifiers(
        [{ kind: 'specificskill', name: 'Nonexistent Skill', bonus: 2 }],
        NO_TEXT
      )
    ).toEqual([]);
  });

  it('maps a spellcategory to an uppercase spellCategory modifier', () => {
    expect(
      bonusEntriesToModifiers(
        [{ kind: 'spellcategory', name: ' Combat ', val: 2 }],
        NO_TEXT
      )
    ).toEqual([{ target: 'spellCategory', key: 'COMBAT', value: 2 }]);
  });

  it.each([['  '], ['Rituals']])(
    'drops the spell category %j that the vocabulary does not know',
    (name) => {
      expect(
        bonusEntriesToModifiers(
          [{ kind: 'spellcategory', name, val: 1 }],
          NO_TEXT
        )
      ).toEqual([]);
    }
  );

  it.each([
    ['', 'Mag kein Licht.', -1, 'damageResistance'],
    [
      '+2 dice to resist Stun damage',
      '-2 dice when resisting Physical damage.',
      -2,
      'physicalDamageResistance',
    ],
    [
      '+2 dice to resist Stun damage',
      '-2 Würfel für Proben gegen körperlichen Schaden',
      -2,
      'physicalDamageResistance',
    ],
    [
      '+2 dice to resist Stun damage',
      '-2 dés pour résister aux dommages physiques',
      -2,
      'physicalDamageResistance',
    ],
    [
      '+2 dice to resist Stun damage',
      '身体ダメージに対する抵抗にダイス-2',
      -2,
      'physicalDamageResistance',
    ],
    [
      '+1 die to resist Stun damage',
      '-1 die to resist Physical damage',
      1,
      'stunDamageResistance',
    ],
    [
      '+1 die when resisting Stun damage',
      '-1 die to resist Physical damage',
      1,
      'stunDamageResistance',
    ],
    [
      '+1 Würfel gegen geistigen Schaden',
      '-1 die to resist Physical damage',
      1,
      'stunDamageResistance',
    ],
    [
      '+1 dé pour résister aux dommages étourdissants',
      '-1 die to resist Physical damage',
      1,
      'stunDamageResistance',
    ],
    [
      '精神ダメージに対する抵抗にダイス+1',
      '-1 die to resist Physical damage',
      1,
      'stunDamageResistance',
    ],
    [
      '',
      '-1 die to\n  resist  Physical\n damage',
      -1,
      'physicalDamageResistance',
    ],
    [
      '',
      '-1 Würfel gegen\n körperlichen  Schaden',
      -1,
      'physicalDamageResistance',
    ],
    [
      '',
      '-1 dé pour  résister\n aux  dommages\n physiques',
      -1,
      'physicalDamageResistance',
    ],
    ['', '-1 die to\n resist  Stun\n damage', -1, 'stunDamageResistance'],
    ['', '-1 Würfel gegen\n geistigen  Schaden', -1, 'stunDamageResistance'],
    ['', 'Goes berserk when taking Physical damage.', -1, 'damageResistance'],
  ])(
    'reads damageresistance with advantage %j and disadvantage %j',
    (advantage, disadvantage, value, target) => {
      expect(
        bonusEntriesToModifiers([{ kind: 'damageresistance', value }], {
          advantage,
          disadvantage,
        })
      ).toEqual([{ target, value }]);
    }
  );

  it('drops selectskill, selecttext and unknown entries', () => {
    expect(
      bonusEntriesToModifiers(
        [
          { kind: 'selectskill', skillcategory: 'Social Active' },
          { kind: 'selecttext' },
          { kind: 'unknown', tag: 'initiative', text: '1', attrs: {} },
        ],
        NO_TEXT
      )
    ).toEqual([]);
  });
});

describe('isParagonRecord', () => {
  it.each([
    ['Resonance', true],
    ['Disonance', true],
    ['Dissonance', true],
    ['Animal', false],
    ['Other', false],
    ['Toxic', false],
  ])('category "%s" -> isParagon %s', (category, expected) => {
    expect(isParagonRecord({ category })).toBe(expected);
  });

  describe('with other paragon categories', () => {
    useFakeSystemApi(() => ({
      import: {
        vocabulary: {
          ...createSystemApiMock().import.vocabulary,
          paragonCategories: ['Toxic'],
        },
      },
    }));

    it('takes the paragon categories from the system vocabulary', () => {
      expect(isParagonRecord({ category: 'Toxic' })).toBe(true);
      expect(isParagonRecord({ category: 'Resonance' })).toBe(false);
    });
  });
});

describe('toImportMentor', () => {
  it('builds the import format from a mentor record', () => {
    expect(
      toImportMentor({
        name: 'Testkauz',
        category: 'Tier',
        advantage: ' +2 dice for Detection spells ',
        disadvantage: ' -1 die to resist Physical damage ',
        source: 'TB',
        page: '60',
        _bonus: [
          { kind: 'spellcategory', name: 'Detection', val: 2 },
          { kind: 'damageresistance', value: -1 },
        ],
        _choices: [
          {
            set: '2',
            name: ' +2 Perception ',
            bonus: [{ kind: 'specificskill', name: 'Perception', bonus: 2 }],
          },
        ],
      })
    ).toEqual({
      itemType: 'mentor',
      name: 'Testkauz',
      category: 'Animal',
      advantage: '+2 dice for Detection spells',
      disadvantage: '-1 die to resist Physical damage',
      modifiers: [
        { target: 'spellCategory', key: 'DETECTION', value: 2 },
        { target: 'physicalDamageResistance', value: -1 },
      ],
      choices: [
        {
          set: 2,
          name: '+2 Perception',
          modifiers: [{ target: 'skill', key: 'perception', value: 2 }],
        },
      ],
      source: { book: 'TB', page: '60' },
    });
  });

  it('reads a damage type from the choice name', () => {
    const mentor = toImportMentor({
      name: 'Testkauz',
      _choices: [
        {
          name: '+1 die to resist Stun damage',
          bonus: [{ kind: 'damageresistance', value: 1 }],
        },
      ],
    });
    expect(mentor.choices).toEqual([
      {
        set: 1,
        name: '+1 die to resist Stun damage',
        modifiers: [{ target: 'stunDamageResistance', value: 1 }],
      },
    ]);
  });

  it('drops choices without a name', () => {
    const mentor = toImportMentor({
      name: 'Testkauz',
      _choices: [{ set: '1', name: '  ', bonus: [] }, {}],
    });
    expect(mentor.choices).toEqual([]);
  });

  it('keeps only the first of the same choice in one set', () => {
    const mentor = toImportMentor({
      name: 'Testkauz',
      _choices: [
        {
          set: '1',
          name: 'Doppelt',
          bonus: [{ kind: 'specificskill', name: 'Arcana', bonus: 2 }],
        },
        { set: '2', name: 'Doppelt', bonus: [] },
        {
          set: '1',
          name: ' Doppelt ',
          bonus: [{ kind: 'specificskill', name: 'Perception', bonus: 1 }],
        },
      ],
    });
    expect(mentor.choices).toEqual([
      {
        set: 1,
        name: 'Doppelt',
        modifiers: [{ target: 'skill', key: 'arcana', value: 2 }],
      },
      { set: 2, name: 'Doppelt', modifiers: [] },
    ]);
  });

  it('defaults name, texts and lists', () => {
    expect(toImportMentor({})).toMatchObject({
      name: 'Unnamed Mentor Spirit',
      category: 'Other',
      advantage: '',
      disadvantage: '',
      modifiers: [],
      choices: [],
    });
  });

  it.each([
    ['animal', 'Animal'],
    ['Andere', 'Other'],
    ['Toxisch', 'Toxic'],
    ['Resonanz', 'Resonance'],
    ['Disonance', 'Dissonance'],
    ['Dissonanz', 'Dissonance'],
    ['Dissonance', 'Dissonance'],
    ['Tier', 'Animal'],
    ['Schatten', 'Other'],
    ['', 'Other'],
    [undefined, 'Other'],
  ])('maps the category %j to %s', (category, expected) => {
    expect(toImportMentor({ category }).category).toBe(expected);
  });
});
