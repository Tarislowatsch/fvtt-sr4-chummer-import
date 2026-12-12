import { describe, it, expect } from 'vitest';
import {
  toImportCharacterSkill,
  toImportCharacter,
  toImportConnections,
  parseConnectionRating,
} from '@importer/mappers/index.js';
import { useFakeSystemApi } from '../../helpers/fake-system-api.js';

useFakeSystemApi();

const baseCharacter = {
  name: 'Daryl Higgins',
  metatype: 'Dwarf',
  sex: 'M',
  height: '1,23m',
  weight: '58kg',
  eyes: 'Braun',
  hair: 'Braun',
  skin: 'Weiss',
  background: 'A quiet dwarf.',
  gamenotes: '30% discount.',
  nuyen: '25711',
  karma: '17',
  totalkarma: '33',
  totalstreetcred: '7',
  totalnotoriety: '4',
  totalpublicawareness: '3',
  age: '42',
  magician: 'True',
  adept: 'False',
  technomancer: 'False',
  tradition: 'Shamanic',
  drain: 'WIL + CHA (11)',
  physicalcmfilled: '0',
  stuncmfilled: '2',
  attributes: {
    BOD: '3',
    AGI: '2',
    REA: '2',
    STR: '3',
    CHA: '5',
    INT: '3',
    LOG: '1',
    WIL: '5',
    EDG: '3',
    MAG: '5',
    ESS: '6',
  },
};

describe('toImportCharacter details', () => {
  it('leaves the essence attribute out', () => {
    const { attributes } = toImportCharacter(baseCharacter);
    expect(attributes).toMatchObject({ BODY: 3, EDGE: 3, MAGIC: 5 });
    expect(attributes).not.toHaveProperty('ESSENCE');
  });

  it.each([
    [{ magician: 'False', adept: 'True' }, 0],
    [{ adept: 'True', powerpoints: '2' }, 2],
    [{ adept: 'True' }, 0],
    [{ adept: 'True', powerpoints: '9' }, 9],
  ])(
    'passes the Chummer power points of %j on to the system',
    (overrides, powerPoints) => {
      const { magic } = toImportCharacter({ ...baseCharacter, ...overrides });
      expect(magic.powerPoints).toBe(powerPoints);
    }
  );

  it.each([
    ['True', true],
    ['False', false],
  ])('reads technomancer %s as %s', (raw, expected) => {
    expect(
      toImportCharacter({ ...baseCharacter, technomancer: raw }).technomancer
    ).toBe(expected);
  });

  it('leaves the image empty when no mugshot is present', () => {
    expect(toImportCharacter(baseCharacter).image).toBe('');
  });

  it('resolves hermetic drain to logic', () => {
    const { magic } = toImportCharacter({
      ...baseCharacter,
      tradition: 'Hermetic',
      drain: 'WIL + LOG (10)',
    });
    expect(magic.tradition).toBe('HERMETIC');
    expect(magic.drainAttribute).toBe('LOGIC');
  });

  it.each([
    ['Hermetisch', 'HERMETIC'],
    ['Schamanisch', 'SHAMANIC'],
    ['Wicca (Gardner)', 'GARDNERIAN_WICCA'],
    ['Wicca (Göttlich)', 'GODDESS_WICCA'],
    ['Chaosmagie', 'CHAOS_MAGIC'],
    ['Druidisch', 'DRUIDIC'],
    ['Schwarze Magie', 'BLACK_MAGIC'],
    ['Pfad des Rades', 'PATH_OF_THE_WHEEL'],
    ['Shintō', 'SHINTO'],
    ['trad. Hexenkunst', 'WITCHCRAFT'],
    ['Zarathustrisch', 'ZOROASTRIAN'],
    ['Buddistisch', 'BUDDHIST'],
    ['Buddhistisch', 'BUDDHIST'],
  ])('resolves the German tradition name %j to %j', (tradition, expected) => {
    expect(
      toImportCharacter({ ...baseCharacter, tradition }).magic.tradition
    ).toBe(expected);
  });

  it.each([
    ['Shamanic', 'SHAMANIC'],
    ['Goddess Wicca', 'GODDESS_WICCA'],
    ['Path of the Wheel', 'PATH_OF_THE_WHEEL'],
    ['christian theurgy', 'CHRISTIAN_THEURGY'],
    ['  Voodoo  ', 'VOODOO'],
    ['Wuxing', 'WUXING'],
    ['Path  of   the Wheel', 'PATH_OF_THE_WHEEL'],
  ])('resolves the English tradition name %j to %j', (tradition, expected) => {
    expect(
      toImportCharacter({ ...baseCharacter, tradition }).magic.tradition
    ).toBe(expected);
  });

  it('prefers the English tradition field over the localized one', () => {
    const { magic } = toImportCharacter({
      ...baseCharacter,
      tradition: 'Unbekannte Tradition',
      tradition_english: 'Norse',
    });
    expect(magic.tradition).toBe('NORSE');
  });

  it.each(['', 'Test Unknown Tradition', 'None'])(
    'leaves the unknown tradition %j empty',
    (tradition) => {
      expect(
        toImportCharacter({ ...baseCharacter, tradition }).magic.tradition
      ).toBe('');
    }
  );

  it('prefers the alias as the actor name and falls back to the real name', () => {
    expect(toImportCharacter({ ...baseCharacter, alias: 'Jenkins' }).name).toBe(
      'Jenkins'
    );
    expect(toImportCharacter({ ...baseCharacter, alias: '   ' }).name).toBe(
      'Daryl Higgins'
    );
  });

  it('keeps the real name in the description when an alias names the actor', () => {
    expect(
      toImportCharacter({ ...baseCharacter, alias: 'Jenkins' }).description
        .realName
    ).toBe('Daryl Higgins');
  });

  it('defaults essence modifiers to neutral', () => {
    expect(toImportCharacter(baseCharacter).essenceModifiers).toEqual({
      biocompatibility: '',
      sensitiveSystem: false,
    });
  });
});

describe('parseConnectionRating', () => {
  it.each([
    ['1 (3)', 1, 3],
    ['4', 4, 0],
  ])('parses "%s"', (raw, connection, groupConnection) => {
    expect(parseConnectionRating(raw)).toEqual({ connection, groupConnection });
  });
});

describe('toImportConnections', () => {
  it('splits the archetype and maps the connection type', () => {
    expect(
      toImportConnections([
        {
          name: 'Testschieber (Schieber)',
          connection: '1 (3)',
          loyalty: '2',
          type: 'Contact',
        },
        { name: 'Testfeind', connection: '1', loyalty: '1', type: 'Enemy' },
      ])
    ).toEqual([
      {
        name: 'Testschieber',
        archetype: 'Schieber',
        connection: 1,
        groupConnection: 3,
        loyalty: 2,
        type: 'Contact',
      },
      {
        name: 'Testfeind',
        archetype: '',
        connection: 1,
        groupConnection: 0,
        loyalty: 1,
        type: 'Enemy',
      },
    ]);
  });

  it('returns an empty list when there are no contacts', () => {
    expect(toImportConnections(undefined)).toEqual([]);
    expect(toImportConnections([])).toEqual([]);
  });
});

describe('toImportCharacter', () => {
  it('builds the import format', () => {
    expect(
      toImportCharacter(
        { ...baseCharacter, mugshotbase64: 'QUJD', powerpoints: '2' },
        { biocompatibility: 'BIOWARE', sensitiveSystem: true }
      )
    ).toEqual({
      actorType: 'character',
      name: 'Daryl Higgins',
      image: 'data:image/jpeg;base64,QUJD',
      attributes: {
        BODY: 3,
        AGILITY: 2,
        REACTION: 2,
        STRENGTH: 3,
        CHARISMA: 5,
        INTUITION: 3,
        LOGIC: 1,
        WILLPOWER: 5,
        EDGE: 3,
        MAGIC: 5,
      },
      metadata: {
        nuyen: 25711,
        karma: 17,
        totalKarma: 33,
        streetCred: 7,
        notoriety: 4,
        publicAwareness: 3,
        age: 42,
      },
      description: {
        realName: 'Daryl Higgins',
        metatype: 'Dwarf',
        gender: 'M',
        height: '1,23m',
        weight: '58kg',
        eyes: 'Braun',
        hair: 'Braun',
        skin: 'Weiss',
        bio: 'A quiet dwarf.',
        notes: '30% discount.',
      },
      magic: {
        magician: true,
        adept: false,
        tradition: 'SHAMANIC',
        drainAttribute: 'CHARISMA',
        powerPoints: 2,
      },
      technomancer: false,
      essenceModifiers: { biocompatibility: 'BIOWARE', sensitiveSystem: true },
      connections: [],
      damage: { physical: 0, stun: 2 },
    });
  });

  it('leaves the drain attribute to the system when the source names none', () => {
    expect(
      toImportCharacter({ ...baseCharacter, drain: '' }).magic.drainAttribute
    ).toBe('');
  });

  it('falls back to placeholder texts and the default age', () => {
    const data = toImportCharacter({});
    expect(data.name).toBe('Imported Character');
    expect(data.image).toBe('');
    expect(data.description).toMatchObject({
      metatype: 'Human',
      gender: 'Unknown',
    });
    expect(data.metadata.age).toBe(25);
    expect(data.magic.powerPoints).toBe(0);
  });
});

describe('toImportCharacterSkill', () => {
  it('maps a knowledge skill with rating and category', () => {
    const skill = toImportCharacterSkill({
      name: 'Moonshine',
      knowledge: 'True',
      skillcategory: 'Interest',
      attribute: 'INT',
      rating: '2',
      spec: '',
    });
    expect(skill).toEqual({
      itemType: 'skill',
      name: 'Moonshine',
      skillType: 'knowledge',
      attribute: 'INTUITION',
      category: 'HOBBY',
      group: '',
      rating: 2,
      specialization: '',
      source: { book: '', page: '' },
    });
  });

  it('fills defaults for an empty record', () => {
    expect(toImportCharacterSkill({})).toEqual({
      itemType: 'skill',
      name: 'Unnamed Skill',
      skillType: 'active',
      attribute: '',
      category: 'MISC',
      group: '',
      rating: 0,
      specialization: '',
      source: { book: '', page: '' },
    });
  });

  it('keeps the specialization and source of a skill', () => {
    expect(
      toImportCharacterSkill({
        name: 'Testkunde',
        knowledge: 'True',
        spec: 'Testgebiet',
        source: 'TB',
        page: '5',
      })
    ).toMatchObject({
      specialization: 'Testgebiet',
      source: { book: 'TB', page: '5' },
    });
  });
});
