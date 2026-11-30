import { describe, it, expect } from 'vitest';
import { toImportArmor } from '@importer/mappers/armor.js';
import {
  toImportArmorMod,
  toImportVehicleMod,
  toImportVehicleModFromCharacter,
} from '@importer/mappers/mods.js';
import { toImportAmmo } from '@importer/mappers/ammo.js';
import { toImportGear } from '@importer/mappers/gear.js';
import { toImportProgram } from '@importer/mappers/programs.js';

const SOURCE = { book: 'TB', page: '9' };

describe('toImportArmor', () => {
  it('produces the armor format', () => {
    expect(
      toImportArmor({
        name: 'Testmantel',
        b: '6',
        i: '4',
        armorcapacity: '3',
        cost: '700',
        avail: '5',
        source: 'TB',
        page: '9',
      })
    ).toEqual({
      itemType: 'armor',
      name: 'Testmantel',
      armor: { ballistic: 6, impact: 4 },
      stackingType: 'standard',
      capacity: 3,
      commerce: { cost: 700, avail: 5, availability: '5' },
      source: SOURCE,
    });
  });
});

describe('toImportVehicleModFromCharacter', () => {
  it('leaves the bonuses to the format defaults', () => {
    const format = toImportVehicleModFromCharacter({
      name: 'Testreifen',
      rating: '1',
      slots: '3',
    });
    expect(format).not.toHaveProperty('bonuses');
    expect(format).toMatchObject({ rating: 1, slotCost: 3 });
  });
});

describe('toImportAmmo', () => {
  it('splits the weapon bonus into bonuses and damageOverride', () => {
    expect(
      toImportAmmo({
        name: 'Ammo: Testpatronen',
        category: 'Ammunition',
        extra: 'Heavy Pistols',
        qty: '10',
        weaponbonus: { damage: '+1', ap: '-1', damagereplace: '6S(e)' },
      })
    ).toMatchObject({
      itemType: 'ammo',
      quantity: 10,
      weaponCategory: 'HEAVY_PISTOLS',
      bonuses: { damage: 1, ap: -1 },
      damageOverride: { value: 6, type: 'ELECTRICITY' },
      gelRounds: false,
    });
  });

  it('has no damage override without a weapon bonus', () => {
    expect(
      toImportAmmo({ name: 'Ammo: Testpatronen', category: 'Ammunition' })
        .damageOverride
    ).toEqual({ value: null, type: '' });
  });
});

describe('fallback names', () => {
  it.each([
    ['armor', () => toImportArmor({}), 'Unnamed Armor'],
    ['armor mod', () => toImportArmorMod({}), 'Unnamed Armor Mod'],
    ['vehicle mod', () => toImportVehicleMod({}), 'Unnamed Vehicle Mod'],
    [
      'character vehicle mod',
      () => toImportVehicleModFromCharacter({}),
      'Unnamed Vehicle Mod',
    ],
    ['ammo', () => toImportAmmo({ weaponbonus: {} }), 'Unnamed Ammo'],
    ['gear', () => toImportGear({}), 'Unnamed Item'],
    [
      'commlink',
      () => toImportGear({ iscommlink: 'True' }),
      'Unnamed Commlink',
    ],
    ['focus', () => toImportGear({ category: 'Foci' }), 'Unnamed Focus'],
    ['fetish', () => toImportGear({ category: 'Fetishes' }), 'Unnamed Fetish'],
    ['program', () => toImportProgram({}), 'Unnamed Program'],
  ])('names a nameless %s', (_label, build, expected) => {
    expect(build().name).toBe(expected);
  });
});

describe('toImportVehicleMod without bonus', () => {
  it('leaves every bonus at 0', () => {
    expect(toImportVehicleMod({ name: 'Testhalterung' }).bonuses).toEqual({
      handling: 0,
      speed: 0,
      accel: 0,
      armor: 0,
      sensor: 0,
      body: 0,
      pilot: 0,
    });
  });
});
