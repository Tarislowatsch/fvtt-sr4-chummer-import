import { describe, it, expect } from 'vitest';
import {
  toImportCritter,
  toImportCritterVariant,
} from '@importer/mappers/index.js';
import { useFakeSystemApi } from '../helpers/fake-system-api.js';

useFakeSystemApi();

/**
 * @param {string} name
 * @param {{ rating?: number, ratingFormula?: string, specialization?: string }} [overrides]
 * @returns {{ name: string, rating: number, ratingFormula: string, specialization: string }}
 */
const skill = (name, overrides = {}) => ({
  name,
  rating: 0,
  ratingFormula: '',
  specialization: '',
  ...overrides,
});

describe('toImportCritter', () => {
  it('builds the import format of a spirit', () => {
    const data = toImportCritter({
      name: 'Testgeist',
      category: 'Spirits',
      bodmin: 'F+1',
      edgmin: '2',
      skills: { skill: [{ '#text': 'Testkunde', rating: 'floor(F/2)' }] },
      complexforms: { complexform: 'Testform' },
      source: 'TST',
      page: '7',
    });
    expect(data).toEqual({
      itemType: 'critter',
      name: 'Testgeist',
      category: 'Spirits',
      actorType: 'spirit',
      bp: 0,
      attributes: expect.any(Object),
      movement: '',
      qualities: { positive: [], negative: [] },
      reach: 0,
      armorBallistic: 0,
      armorImpact: 0,
      powers: [],
      optionalPowers: [],
      complexForms: ['Testform'],
      optionalComplexForms: [],
      skills: [skill('Testkunde', { ratingFormula: 'floor(F/2)' })],
      source: { book: 'TST', page: '7' },
    });
    expect(data.attributes.BODY).toEqual({ value: 0, formula: 'F+1' });
    expect(data.attributes.EDGE).toEqual({ value: 2, formula: '' });
  });

  it('turns a formula of an npc critter into a value', () => {
    const data = toImportCritter({
      name: 'Testdrache',
      category: 'Dracoforms',
      bodmin: '6+1D6',
      skills: { skill: { '#text': 'Testkunde', rating: 'F' } },
    });
    expect(data.actorType).toBe('npc');
    expect(data.attributes.BODY).toEqual({ value: 6, formula: '' });
    expect(data.skills).toEqual([skill('Testkunde')]);
  });

  it('lets a variant override qualities, optional complex forms and skills', () => {
    const data = toImportCritterVariant(
      {
        name: 'Testvariante',
        qualities: { positive: { quality: 'Testsinn' } },
        optionalcomplexforms: { complexform: 'Testoption' },
        skills: { skill: { '#text': 'Testflug', rating: 'F+1' } },
      },
      {
        name: 'Testgeist',
        category: 'Spirits',
        qualities: { positive: { quality: 'Testblick' } },
        skills: { skill: 'Testkunde' },
      }
    );
    expect(data.qualities.positive).toEqual(['Testsinn']);
    expect(data.optionalComplexForms).toEqual(['Testoption']);
    expect(data.skills).toEqual([skill('Testflug', { ratingFormula: 'F+1' })]);
  });

  it('names the base template of a variant', () => {
    expect(
      toImportCritterVariant(
        { name: 'Testvariante' },
        { name: 'Testgeist', category: 'Sprites' }
      )
    ).toMatchObject({
      itemType: 'critter',
      name: 'Testvariante',
      baseTemplate: 'Testgeist',
      actorType: 'sprite',
    });
  });
});

describe('toImportCritter fields', () => {
  it.each(['F*1.5', 'F+2 (max 6)', 'floor(2)'])(
    'hands the spirit formula %s to the system unchanged',
    (bodmin) => {
      expect(
        toImportCritter({ name: 'Testgeist', category: 'Spirits', bodmin })
          .attributes.BODY
      ).toEqual({ value: 0, formula: bodmin });
    }
  );

  it('hands negative values to the system unchanged', () => {
    const data = toImportCritter({
      name: 'Testkatze',
      category: 'Mundane Critters',
      bodmin: '-1',
      skills: { skill: { '#text': 'Testkunde', rating: '-2' } },
    });
    expect(data.attributes.BODY).toEqual({ value: -1, formula: '' });
    expect(data.skills[0].rating).toBe(-2);
  });

  it('reads every attribute from its min field', () => {
    const item = toImportCritter({
      name: 'Test Beast',
      category: 'Mundane Critters',
      bodmin: '1',
      agimin: '2',
      reamin: '3',
      strmin: '4',
      chamin: '5',
      intmin: '6',
      logmin: '7',
      wilmin: '8',
      inimin: '9',
      edgmin: '10',
      magmin: '11',
      resmin: '12',
      essmin: '13',
      movement: '12/40',
    });

    expect(item.actorType).toBe('npc');
    expect(item.movement).toBe('12/40');
    expect(item.attributes).toEqual({
      BODY: { value: 1, formula: '' },
      AGILITY: { value: 2, formula: '' },
      REACTION: { value: 3, formula: '' },
      STRENGTH: { value: 4, formula: '' },
      CHARISMA: { value: 5, formula: '' },
      INTUITION: { value: 6, formula: '' },
      LOGIC: { value: 7, formula: '' },
      WILLPOWER: { value: 8, formula: '' },
      INITIATIVE: { value: 9, formula: '' },
      EDGE: { value: 10, formula: '' },
      MAGIC: { value: 11, formula: '' },
      RESONANCE: { value: 12, formula: '' },
      ESSENCE: { value: 13, formula: '' },
    });
  });

  it('keeps the formulas of a force-based spirit', () => {
    const item = toImportCritter({
      name: 'Test Spirit',
      category: 'Spirits',
      bodmin: 'F+3',
      strmin: 'F-1',
      inimin: '(F*2)+2',
      resmin: '0',
    });

    expect(item.actorType).toBe('spirit');
    expect(item.attributes.BODY).toEqual({ value: 0, formula: 'F+3' });
    expect(item.attributes.STRENGTH).toEqual({ value: 0, formula: 'F-1' });
    expect(item.attributes.INITIATIVE).toEqual({
      value: 0,
      formula: '(F*2)+2',
    });
    expect(item.attributes.RESONANCE).toEqual({ value: 0, formula: '' });
  });

  it('maps a sprite category to sprite actorType', () => {
    const item = toImportCritter({
      name: 'Test Sprite',
      category: 'Sprites',
      agimin: 'F+1',
    });

    expect(item.actorType).toBe('sprite');
    expect(item.attributes.AGILITY).toEqual({ value: 0, formula: 'F+1' });
  });

  it('parses powers from critter record', () => {
    const item = toImportCritter({
      name: 'Test Paranormal Beast',
      category: 'Paranormal Critters',
      powers: {
        power: ['Test Power A', 'Test Power B', 'Test Power C', 'Test Power D'],
      },
    });

    expect(item.powers).toEqual([
      'Test Power A',
      'Test Power B',
      'Test Power C',
      'Test Power D',
    ]);
  });
});

describe('toImportCritterVariant fields', () => {
  it('inherits parent attributes and overrides variant-specific data', () => {
    const item = toImportCritterVariant(
      {
        name: 'Test Variant',
        powers: { power: ['Test Power C', 'Test Power B'] },
      },
      {
        name: 'Test Hive Spirit',
        category: 'Insect Spirits',
        bodmin: 'F+3',
        powers: { power: ['Test Power A', 'Test Power B'] },
      }
    );

    expect(item.name).toBe('Test Variant');
    expect(item.baseTemplate).toBe('Test Hive Spirit');
    expect(item.actorType).toBe('spirit');
    expect(item.attributes.BODY).toEqual({ value: 0, formula: 'F+3' });
    expect(item.powers).toEqual(['Test Power C', 'Test Power B']);
  });
});

describe('toImportCritter skills', () => {
  it.each([
    ['no skills', 'Mundane Critters', undefined, []],
    ['a bare name', 'Mundane Critters', 'Test Skill', [skill('Test Skill')]],
    [
      'a single rated skill',
      'Mundane Critters',
      { skill: { '#text': 'Test Skill', rating: '3' } },
      [skill('Test Skill', { rating: 3 })],
    ],
    [
      'a list with a spec and an empty entry',
      'Mundane Critters',
      [
        'Test Skill',
        { '#text': 'Test Craft', rating: '2', spec: 'Test Spec' },
        '',
      ],
      [
        skill('Test Skill'),
        skill('Test Craft', { rating: 2, specialization: 'Test Spec' }),
      ],
    ],
    [
      'skill and group containers with repeated skills',
      'Mundane Critters',
      {
        skill: [
          { '#text': 'Test Skill', rating: '2' },
          { '#text': 'Test Craft', rating: '5' },
        ],
        group: { '#text': 'Test Group', rating: '1' },
        other: 'x',
      },
      [
        skill('Test Skill', { rating: 2 }),
        skill('Test Craft', { rating: 5 }),
        skill('Test Group', { rating: 1 }),
      ],
    ],
    [
      'force ratings and specs of a spirit',
      'Spirits',
      [
        { '#text': 'Test Skill', rating: 'F' },
        { '#text': 'Test Craft', rating: 'F', spec: 'Test Spec' },
        'Test Dodge',
      ],
      [
        skill('Test Skill', { ratingFormula: 'F' }),
        skill('Test Craft', {
          ratingFormula: 'F',
          specialization: 'Test Spec',
        }),
        skill('Test Dodge'),
      ],
    ],
  ])('normalises %s', (_label, category, skills, expected) => {
    const item = toImportCritter({ name: 'Test Critter', category, skills });
    expect(item.skills).toEqual(expected);
  });
});

describe('toImportCritter complex forms', () => {
  it('keeps a single complex form and optional complex form', () => {
    const item = toImportCritter({
      name: 'Test Sprite',
      category: 'Sprites',
      complexforms: { complexform: { '#text': 'Test Form', rating: 'F' } },
      optionalcomplexforms: { complexform: 'Test Option' },
    });
    expect(item.complexForms).toEqual(['Test Form']);
    expect(item.optionalComplexForms).toEqual(['Test Option']);
  });

  it('lets a variant override a single complex form', () => {
    const item = toImportCritterVariant(
      { name: 'Test Variant', complexforms: { complexform: 'Test Form' } },
      { name: 'Test Sprite', category: 'Sprites' }
    );
    expect(item.complexForms).toEqual(['Test Form']);
  });
});

describe('toImportCritter skill entry shapes', () => {
  it('trims names and specs and skips null or nameless entries', () => {
    const item = toImportCritter({
      name: 'Test Beast',
      category: 'Mundane Critters',
      skills: [
        null,
        ' Test Skill ',
        { rating: '2' },
        { '#text': 'Test Craft', spec: ' Test Spec ' },
      ],
    });
    expect(item.skills).toEqual([
      skill('Test Skill'),
      skill('Test Craft', { specialization: 'Test Spec' }),
    ]);
  });
});
