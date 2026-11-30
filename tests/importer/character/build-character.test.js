import { describe, it, expect, vi } from 'vitest';
import { buildImportCharacter } from '@importer/character/build-character.js';
import { useFakeSystemApi } from '../../helpers/fake-system-api.js';

useFakeSystemApi();

const CHARACTER = { name: 'Testlaeufer', metatype: 'Testtyp' };
const NO_WEAPON = '00000000-0000-0000-0000-000000000000';

/**
 * @param {Record<string, Array<Record<string, unknown>>>} [items]
 * @param {object} [overrides]
 * @returns {Array<Record<string, any>>}
 */
function entries(items, overrides = {}) {
  return buildImportCharacter({
    character: CHARACTER,
    ...(items ? { items } : {}),
    skills: [],
    ...overrides,
  }).items;
}

/**
 * @param {Array<Record<string, any>>} list
 * @param {string} itemType
 * @returns {Array<Record<string, any>>}
 */
const ofType = (list, itemType) => list.filter((e) => e.itemType === itemType);

/**
 * @param {Array<Record<string, any>>} list
 * @param {string} name
 * @returns {Record<string, any> | undefined}
 */
const named = (list, name) => list.find((e) => e.name === name);

describe('buildImportCharacter – character', () => {
  const parsed = {
    character: CHARACTER,
    items: {
      weapon: [
        { name: 'Testflinte', type: 'Ranged', category: 'Shotguns' },
        { name: 'Testklinge', type: 'Melee', category: 'Blades' },
      ],
      spell: [{ name: 'Testblitz', category: 'Combat', type: 'M' }],
    },
    skills: [
      { name: 'Spellcasting', knowledge: 'False', rating: '5' },
      { name: 'Longarms', knowledge: 'False', rating: '2', spec: 'Shotguns' },
      { name: 'Testwissen', knowledge: 'True', rating: '2' },
    ],
  };

  it('produces the character with its items and skills', () => {
    const data = buildImportCharacter(parsed);

    expect(data).toMatchObject({
      actorType: 'character',
      name: 'Testlaeufer',
      linkedActors: [],
    });
    expect(named(data.items, 'Testflinte')).toMatchObject({
      itemType: 'weapon',
      kind: 'ranged',
    });
    expect(named(data.items, 'Testklinge')).toMatchObject({
      itemType: 'weapon',
      kind: 'melee',
    });
    expect(named(data.items, 'Testblitz').itemType).toBe('spell');
    expect(named(data.items, 'Spellcasting')).toMatchObject({
      skillType: 'active',
      rating: 5,
    });
    expect(named(data.items, 'Longarms')).toMatchObject({
      rating: 2,
      specialization: 'Shotguns',
    });
    expect(named(data.items, 'Testwissen')).toMatchObject({
      skillType: 'knowledge',
      rating: 2,
    });
  });

  it('puts the metatype first and the skills last', () => {
    expect(buildImportCharacter(parsed).items.map((i) => i.itemType)).toEqual([
      'metatype',
      'weapon',
      'weapon',
      'spell',
      'skill',
      'skill',
      'skill',
    ]);
  });

  it('builds only the metatype without items', () => {
    expect(entries().map((e) => e.itemType)).toEqual(['metatype']);
    expect(
      buildImportCharacter({ character: CHARACTER }).items.map(
        (e) => e.itemType
      )
    ).toEqual(['metatype']);
  });

  it('builds a character without metatype or skills', () => {
    expect(buildImportCharacter({ character: {} }).items).toEqual([]);
  });

  it('reads biocompatibility and keeps the exported cyberware essence', () => {
    const data = buildImportCharacter({
      character: CHARACTER,
      items: {
        quality: [{ name: 'Biokompatibilität (Cyberware)' }],
        cyberware: [
          { name: 'Testreflexe', ess: '1.8', improvementsource: 'Cyberware' },
        ],
      },
    });

    expect(data.essenceModifiers.biocompatibility).toBe('CYBERWARE');
    expect(named(data.items, 'Testreflexe')).toMatchObject({
      implantType: 'CYBERWARE',
      essence: 1.8,
    });
  });
});

describe('buildImportCharacter – collections', () => {
  it('turns adept powers and programs into their item types', () => {
    const list = entries({
      power: [{ name: 'Testkraft' }],
      program: [{ name: 'Testprogramm' }],
    });

    expect(ofType(list, 'power').map((e) => e.name)).toEqual(['Testkraft']);
    expect(ofType(list, 'program').map((e) => e.name)).toEqual([
      'Testprogramm',
    ]);
  });

  it('leaves built-in mods to the character attachments', () => {
    const list = entries({
      weapon: [{ name: 'Testkarabiner', accessories: ['Testschaft'] }],
    });

    expect(named(list, 'Testkarabiner').builtInMods).toEqual([]);
  });

  it('names unnamed and padded weapons like the created items', () => {
    const list = entries({
      weapon: [{ name: '' }, { name: undefined }, { name: ' Test ' }],
    });

    expect(ofType(list, 'weapon').map((e) => e.name)).toEqual([
      'Unnamed Weapon',
      'Unnamed Weapon',
      'Test',
    ]);
  });

  it('adds an attribute maximum modifier to an "Exceptional Attribute" quality', () => {
    const list = entries({
      quality: [{ name: 'Exceptional Attribute (BOD)' }],
    });

    expect(named(list, 'Exceptional Attribute (BOD)').modifiers).toEqual([
      { target: 'attributeMaximum', key: 'BODY', value: 1 },
    ]);
  });
});

describe('buildImportCharacter – implants', () => {
  it('imports bioware as bioware without vision', () => {
    const [gland] = ofType(
      entries({ bioware: [{ name: 'Testauge Restlicht', ess: '0.1' }] }),
      'implant'
    );

    expect(gland).toMatchObject({ implantType: 'BIOWARE', essence: 0.1 });
    expect(gland).not.toHaveProperty('vision');
  });

  it.each([
    ['Bioware', 'BIOWARE'],
    ['BIOWARE', 'BIOWARE'],
    ['Cyberware', 'CYBERWARE'],
    ['Gear', 'CYBERWARE'],
  ])(
    'imports cyberware from improvement source %s as %s',
    (improvementsource, implantType) => {
      const [implant] = ofType(
        entries({ cyberware: [{ name: 'Testdruese', improvementsource }] }),
        'implant'
      );

      expect(implant.implantType).toBe(implantType);
    }
  );

  it('puts vision modes on the implant that grants them', () => {
    const list = entries({
      cyberware: [
        { name: "Cat's Eyes" },
        {
          name: 'Testauge',
          _children: [
            { name: 'Testoptik' },
            { name: 'Testsicht', name_english: 'Thermographic Vision' },
          ],
        },
      ],
    });

    expect(
      ofType(list, 'implant').map(({ name, vision }) => [name, vision])
    ).toEqual([
      ["Cat's Eyes", ['lowLight']],
      ['Testauge', undefined],
      ['Testoptik', undefined],
      ['Testsicht', ['thermographic']],
    ]);
  });

  it('imports cyberware options as implants without own essence', () => {
    const implants = ofType(
      entries({
        cyberware: [
          {
            name: 'Testauge',
            ess: '0.3',
            capacity: '8',
            grade: 'Alpha',
            guid: 'g-eyes',
            _children: [
              {
                name: 'Testoptik',
                ess: '0.1',
                capacity: '[2]',
                grade: 'Alpha',
                rating: '0',
                guid: 'g-optic',
                weaponguid: NO_WEAPON,
              },
            ],
          },
        ],
      }),
      'implant'
    );

    expect(implants.map((i) => i.name)).toEqual(['Testauge', 'Testoptik']);
    expect(implants[0]).toMatchObject({
      key: 'g-eyes',
      essence: 0.3,
      grade: 'ALPHA',
    });
    expect(implants[1]).toMatchObject({
      key: 'g-optic',
      essence: 0,
      capacity: 2,
      grade: 'ALPHA',
      implantType: 'CYBERWARE',
      attachedTo: 'g-eyes',
      installed: true,
    });
  });

  it.each(['cyberware', 'bioware'])(
    'marks the essence of %s with an unknown essence as missing',
    (tag) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const list = entries({
        [tag]: [{ name: 'Testware', ess: 'Rating * ?', guid: 'g-odd' }],
      });

      expect(named(list, 'Testware')).toMatchObject({
        key: 'g-odd',
        essence: null,
      });
    }
  );

  it.each(['cyberware', 'bioware'])(
    'imports %s without essence field with essence 0',
    (tag) => {
      const warn = vi.spyOn(console, 'warn');
      const list = entries({ [tag]: [{ name: 'Testware' }] });

      expect(named(list, 'Testware').essence).toBe(0);
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it('ignores the essence of an option, even an unknown one', () => {
    const list = entries({
      cyberware: [
        {
          name: 'Testauge',
          ess: '0.2',
          guid: 'g-eyes',
          _children: [
            { name: 'Testoptik', ess: 'Rating * ?', weaponguid: NO_WEAPON },
          ],
        },
      ],
    });

    expect(named(list, 'Testoptik').essence).toBe(0);
  });

  it('skips cyberware options that are already imported as weapons', () => {
    const list = entries({
      cyberware: [
        {
          name: 'Testarm',
          _children: [
            { name: 'Testklinge', weaponguid: 'g-blade' },
            { name: 'Testpanzerung' },
          ],
        },
      ],
    });

    expect(ofType(list, 'implant').map((i) => i.name)).toEqual([
      'Testarm',
      'Testpanzerung',
    ]);
  });
});

describe('buildImportCharacter – references', () => {
  it('keys items by their trimmed guid', () => {
    const [weapon] = ofType(
      entries({ weapon: [{ name: 'Testblaster', guid: ' pistol-guid ' }] }),
      'weapon'
    );

    expect(weapon.key).toBe('pistol-guid');
    expect(weapon).not.toHaveProperty('ref');
  });

  it('gives items without guid and without attachments neither key nor ref', () => {
    const [weapon] = ofType(
      entries({ weapon: [{ name: 'Testblaster' }] }),
      'weapon'
    );

    expect(weapon).not.toHaveProperty('key');
    expect(weapon).not.toHaveProperty('ref');
  });

  it.each([
    ['armor', { _armorMods: [{ name: 'Testfutter' }] }, 'armorMod'],
    ['cyberware', { _children: [{ name: 'Testoptik' }] }, 'implant'],
    ['weapon', { _weaponMods: [{ name: 'Testvisier' }] }, 'weaponMod'],
  ])(
    'links the mods of %s without guid through a ref',
    (tag, attachments, modType) => {
      const list = entries({
        [tag]: [
          { name: 'Testgeraet' },
          { name: 'Testtraeger', ...attachments },
        ],
      });

      const hosts = list.filter((e) => e.name === 'Testtraeger');
      expect(hosts).toEqual([expect.objectContaining({ ref: `${tag}#1` })]);
      const [mod] = ofType(list, modType).filter((e) => e.attachedTo);
      expect(mod).toMatchObject({ attachedTo: `${tag}#1`, installed: true });
      expect(mod).not.toHaveProperty('key');
    }
  );

  it.each(['armor', 'cyberware', 'weapon'])(
    'attaches nothing to %s without mods',
    (tag) => {
      expect(
        entries({ [tag]: [{ name: 'Testgeraet' }] }).some((e) => e.attachedTo)
      ).toBe(false);
    }
  );

  it('orders keyed entries, positional hosts and their mods', () => {
    const list = entries(
      {
        gear: [{ name: 'Testlampe', guid: 'gear-guid' }, { name: 'Testlampe' }],
        weapon: [
          {
            name: 'Testblaster',
            _weaponMods: [{ name: 'Testvisier', guid: 'mod-guid' }],
          },
        ],
      },
      { skills: [{ name: 'Testwissen', knowledge: 'True', rating: '2' }] }
    );

    expect(
      list.map(({ itemType, key, ref, attachedTo }) => ({
        itemType,
        key,
        ref,
        attachedTo,
      }))
    ).toEqual([
      { itemType: 'metatype' },
      { itemType: 'weapon', ref: 'weapon#0' },
      { itemType: 'gear', key: 'gear-guid' },
      { itemType: 'gear' },
      { itemType: 'weaponMod', key: 'mod-guid', attachedTo: 'weapon#0' },
      { itemType: 'skill' },
    ]);
  });

  it('attaches the weapon mods of each weapon to it', () => {
    const list = entries({
      weapon: [
        {
          name: 'Testgewehr',
          _weaponMods: [
            { name: 'Testventil', slots: '1' },
            { name: 'Testgriff' },
          ],
        },
        {
          name: 'Testmaschinenpistole',
          _weaponMods: [{ name: 'Testventil', slots: '1' }],
        },
      ],
    });

    expect(ofType(list, 'weapon').map(({ name, ref }) => [name, ref])).toEqual([
      ['Testgewehr', 'weapon#0'],
      ['Testmaschinenpistole', 'weapon#1'],
    ]);
    expect(
      ofType(list, 'weaponMod').map(({ name, slotCost, attachedTo }) => [
        name,
        slotCost,
        attachedTo,
      ])
    ).toEqual([
      ['Testventil', 1, 'weapon#0'],
      ['Testgriff', 0, 'weapon#0'],
      ['Testventil', 1, 'weapon#1'],
    ]);
    expect(ofType(list, 'weaponMod').every((m) => m.installed)).toBe(true);
  });

  it('attaches the mods of same-named weapons to their own weapon', () => {
    const twin = { name: 'Testblaster', _weaponMods: [{ name: 'Testvisier' }] };

    expect(
      ofType(entries({ weapon: [twin, twin] }), 'weaponMod').map(
        (m) => m.attachedTo
      )
    ).toEqual(['weapon#0', 'weapon#1']);
  });

  it('attaches all options of each cyberware to their own parent', () => {
    const list = entries({
      cyberware: [
        {
          name: 'Testauge',
          guid: 'g-eyes',
          _children: [
            { name: 'Testoptik', guid: 'g-optic' },
            { name: 'Testzoom', guid: 'g-zoom' },
          ],
        },
        { name: 'Testohr', guid: 'g-ears' },
        {
          name: 'Testarm',
          guid: 'g-arm',
          _children: [{ name: 'Testpanzerung', guid: 'g-plating' }],
        },
      ],
    });

    expect(
      list
        .filter((e) => e.attachedTo)
        .map(({ key, attachedTo }) => [key, attachedTo])
    ).toEqual([
      ['g-optic', 'g-eyes'],
      ['g-zoom', 'g-eyes'],
      ['g-plating', 'g-arm'],
    ]);
  });

  it('imports armor mods and attaches them to their armor', () => {
    const coat = (guid, modGuid) => ({
      name: 'Testmantel',
      guid,
      _armorMods: [
        {
          name: 'Testfutter',
          b: '1',
          i: '2',
          armorcapacity: '[2]',
          rating: '1',
          maxrating: '3',
          guid: modGuid,
        },
      ],
    });
    const mods = ofType(
      entries({
        armor: [coat('g-coat-1', 'g-lining-1'), coat('g-coat-2', 'g-lining-2')],
      }),
      'armorMod'
    );

    expect(mods[0]).toMatchObject({
      bonuses: { ballistic: 1, impact: 2 },
      capacityCost: 2,
      rating: 1,
    });
    expect(mods.map(({ key, attachedTo }) => [key, attachedTo])).toEqual([
      ['g-lining-1', 'g-coat-1'],
      ['g-lining-2', 'g-coat-2'],
    ]);
  });

  it('installs only equipped armor mods', () => {
    const list = entries({
      armor: [
        {
          name: 'Testmantel',
          guid: 'g-coat',
          _armorMods: [
            { name: 'Testfutter', equipped: 'True' },
            { name: 'Testpolster', equipped: 'False' },
            { name: 'Testsiegel' },
          ],
        },
      ],
    });

    expect(
      ofType(list, 'armorMod').map(({ name, installed }) => [name, installed])
    ).toEqual([
      ['Testfutter', true],
      ['Testpolster', false],
      ['Testsiegel', true],
    ]);
  });

  it.each([
    [
      'weapon',
      { type: 'Ranged', _weaponMods: [{ guid: 'm1' }] },
      'Unnamed Weapon',
      'Unnamed Weapon Mod',
    ],
    [
      'armor',
      { _armorMods: [{ guid: 'm1' }] },
      'Unnamed Armor',
      'Unnamed Armor Mod',
    ],
    [
      'cyberware',
      { ess: '0.1', _children: [{ guid: 'm1', weaponguid: NO_WEAPON }] },
      'Unnamed Implant',
      'Unnamed Implant',
    ],
  ])(
    'uses fallback names for a nameless %s and its mods',
    (tag, host, hostName, modName) => {
      const list = entries({ [tag]: [{ ...host, guid: 'h1' }] });

      expect(
        list
          .slice(1)
          .map(({ name, key, attachedTo }) => ({ name, key, attachedTo }))
      ).toEqual([
        { name: hostName, key: 'h1', attachedTo: undefined },
        { name: modName, key: 'm1', attachedTo: 'h1' },
      ]);
    }
  );
});

describe('buildImportCharacter – ammunition', () => {
  const ammo = {
    name: 'Ammo: Testpatronen',
    category: 'Ammunition',
    extra: 'Schwere Pistolen',
  };

  it('translates the weapon category of ammunition through the weapons', () => {
    const [rounds] = ofType(
      entries({
        weapon: [
          {
            name: 'Testflinte',
            category: 'Testflinten',
            category_english: 'Shotguns',
          },
          {
            name: 'Testblaster',
            category: 'Schwere Pistolen',
            category_english: 'Heavy Pistols',
          },
          { name: 'Testlos' },
        ],
        gear: [ammo],
      }),
      'ammo'
    );

    expect(rounds.weaponCategory).toBe('HEAVY_PISTOLS');
  });

  it.each([
    ['no English category', { category: 'Schwere Pistolen' }],
    ['no localized category', { category_english: 'Heavy Pistols' }],
  ])('does not translate a weapon with %s', (_label, weapon) => {
    const [rounds] = ofType(
      entries({ weapon: [{ name: 'Testblaster', ...weapon }], gear: [ammo] }),
      'ammo'
    );

    expect(rounds.weaponCategory).toBe('');
  });

  it('never loads weapons', () => {
    const list = entries({
      weapon: [{ name: 'Testblaster', guid: 'pistol-guid' }],
      gear: [{ ...ammo, guid: 'ammo-guid' }],
    });

    for (const entry of list) {
      expect(entry).not.toHaveProperty('loadedAmmo');
      expect(entry).not.toHaveProperty('loadedRounds');
    }
  });
});

describe('buildImportCharacter – skills', () => {
  const skills = (list) => ofType(entries({}, { skills: list }), 'skill');

  it('keys skills by their guid', () => {
    expect(
      skills([{ name: 'Testwissen', knowledge: 'True', guid: ' k1 ' }])[0].key
    ).toBe('k1');
  });

  it('keeps knowledge skills without rating', () => {
    expect(
      skills([{ name: 'Testwissen', knowledge: 'True', rating: '0' }]).map(
        (s) => s.name
      )
    ).toEqual(['Testwissen']);
  });

  it.each([
    ['with a blank name', { name: ' ', rating: '3' }],
    ['without name', { rating: '3' }],
    ['without rating', { name: 'Pistols' }],
    ['with rating 0 and no specialization', { name: 'Pistols', rating: '0' }],
  ])('drops an active skill %s', (_label, record) => {
    expect(entries({}, { skills: [record] })).toEqual([
      expect.objectContaining({ itemType: 'metatype' }),
    ]);
  });

  it.each([
    ['rating 1', { name: 'Pistols', rating: '1' }, { rating: 1 }],
    [
      'rating 0 with a specialization',
      { name: 'Pistols', rating: '0', spec: ' Revolvers ' },
      { rating: 0, specialization: 'Revolvers' },
    ],
  ])('keeps an active skill with %s', (_label, record, expected) => {
    expect(skills([record])).toEqual([expect.objectContaining(expected)]);
  });

  it.each([
    ['Schnellfeuerwaffen', 'Automatics'],
    ['Klingenwaffen', 'Blades'],
  ])('names the English skill %2$s of %1$s', (name, canonicalName) => {
    expect(skills([{ name, rating: '2' }])[0]).toMatchObject({
      name,
      canonicalName,
    });
  });

  it.each([
    ['an English name', { name: 'Pistols', rating: '2' }],
    ['an untranslated name', { name: 'Bogenschützerei', rating: '4' }],
    [
      'a space-separated Chummer name',
      { name: 'Pilot Ground Craft', rating: '4' },
    ],
    [
      'a knowledge skill',
      { name: 'Mafiastrukturen', knowledge: 'True', rating: '5' },
    ],
  ])('keeps the name and leaves canonicalName out for %s', (_label, record) => {
    const [skill] = skills([record]);

    expect(skill.name).toBe(record.name);
    expect(skill).not.toHaveProperty('canonicalName');
  });
});

describe('buildImportCharacter – mentors', () => {
  const mentors = (character, items) =>
    ofType(
      buildImportCharacter({
        character: { ...CHARACTER, ...character },
        items,
        skills: [],
      }).items,
      'mentor'
    );

  it('maps a <mentorspirit> collection entry to a mentor', () => {
    const [mentor] = mentors(
      {},
      {
        mentorspirit: [
          {
            name: 'Testsonne',
            category: 'Other',
            advantage: '+2 dice for Combat spells',
            _bonus: [{ kind: 'spellcategory', name: 'Combat', val: 2 }],
            _choices: [],
          },
        ],
      }
    );

    expect(mentor).toMatchObject({
      name: 'Testsonne',
      advantage: '+2 dice for Combat spells',
    });
    expect(mentor.modifiers).toHaveLength(1);
  });

  it('resolves German mentorspirit categories', () => {
    const [mentor] = mentors(
      {},
      { mentorspirit: [{ name: 'Testwolf', category: 'Tier' }] }
    );

    expect(mentor.category).toBe('Animal');
  });

  it.each([
    ['a plain mentorspirit leaf', { mentorspirit: ' Testbaer ' }],
    [
      'a mentorspirit leaf with text',
      { mentorspirit: { '#text': ' Testbaer ' } },
    ],
  ])('takes the mentor from %s', (_label, character) => {
    expect(mentors(character, {})).toEqual([
      { itemType: 'mentor', name: 'Testbaer', category: 'Other' },
    ]);
  });

  it.each([
    [{ name: ' Mentor Spirit (Testbaer) ' }, 'Other'],
    [{ name: 'Schutzpatron (Testbaer)' }, 'Other'],
    [{ name: 'Paragon (Testbaer)' }, 'Resonance'],
    [{ name: 'Mentor Spirit', extra: ' Testbaer ' }, 'Other'],
    [{ name: ' Schutzpatron ', extra: 'Testbaer' }, 'Other'],
    [{ name: 'Paragon', extra: ' Testbaer ' }, 'Resonance'],
  ])('takes the mentor from the quality %j', (quality, category) => {
    expect(mentors({}, { quality: [{ name: 'Testgabe' }, quality] })).toEqual([
      { itemType: 'mentor', name: 'Testbaer', category },
    ]);
  });

  it.each([
    ['no quality', {}],
    ['an empty extra', { quality: [{ name: 'Mentor Spirit', extra: '' }] }],
    ['a blank extra', { quality: [{ name: 'Mentor Spirit', extra: '   ' }] }],
    ['no extra', { quality: [{ name: 'Mentor Spirit' }] }],
    ['no name', { quality: [{ extra: 'Testbaer' }] }],
    [
      'a name that only starts with it',
      { quality: [{ name: 'Paragon Rivalry', extra: 'X' }] },
    ],
    [
      'a name that only ends with it',
      { quality: [{ name: 'Ex-Mentor Spirit', extra: 'X' }] },
    ],
  ])('creates no mentor from %s', (_label, items) => {
    expect(mentors({}, items)).toEqual([]);
  });

  it('adds no fallback when the character has a mentor entry', () => {
    const list = mentors(
      { mentorspirit: 'Testbaer' },
      {
        mentorspirit: [{ name: 'Testeule' }],
        quality: [{ name: 'Mentor Spirit (Testfuchs)' }],
      }
    );

    expect(list.map((m) => m.name)).toEqual(['Testeule']);
  });
});

describe('buildImportCharacter linked actors', () => {
  it('lists spirits before vehicles', () => {
    expect(
      buildImportCharacter({
        character: CHARACTER,
        skills: [],
        spirits: [{ type: 'spirit', name: 'Testelementar' }],
        vehicles: [{ name: 'Testdrohne' }],
      }).linkedActors.map((entry) => entry.actorType)
    ).toEqual(['spirit', 'vehicle']);
  });

  it('returns nothing for a character without spirits and vehicles', () => {
    expect(
      buildImportCharacter({ character: CHARACTER, skills: [] }).linkedActors
    ).toEqual([]);
  });
});
