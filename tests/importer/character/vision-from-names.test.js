import { describe, it, expect } from 'vitest';
import { useFakeSystemApi } from '../../helpers/fake-system-api.js';
import {
  NAME_VISION_PATTERNS,
  visionFromNames,
} from '@importer/character/vision-from-names.js';

describe('visionFromNames', () => {
  it.each([[undefined], [['Testlink Mk1', '']], [[null]]])(
    'yields no modes for %j',
    (names) => {
      expect(visionFromNames(/** @type {any} */ (names))).toEqual([]);
    }
  );

  it.each([
    ['Lowlight Testlens', 'lowLight'],
    ['Low Light Testlens', 'lowLight'],
    ['Low-Light Testlens', 'lowLight'],
    ['Restlicht-Testlinse', 'lowLight'],
    ['Cats Eyes Testmod', 'lowLight'],
    ["cat's eyes testmod", 'lowLight'],
    ['Katzenaugen-Testmod', 'lowLight'],
    ['Cats  Eyes Testmod', 'lowLight'],
    ['Thermographic Testlens', 'thermographic'],
    ['Thermografie-Testlinse', 'thermographic'],
    ['Infrared Testlens', 'thermographic'],
    ['Infrarot-Testlinse', 'thermographic'],
    ['Ultrasound Testsensor', 'ultrasound'],
    ['Ultraschall-Testsensor', 'ultrasound'],
    ['Sonar Testsensor', 'ultrasound'],
    ['Flare Compensation Testmod', 'flareCompensation'],
    ['Flare  Compensation Testmod', 'flareCompensation'],
    ['Blitzkompensation-Testmod', 'flareCompensation'],
    ['Blendschutz-Testmod', 'flareCompensation'],
  ])('maps %s to %s', (name, mode) => {
    expect(visionFromNames([name])).toEqual([mode]);
  });

  it('collects modes across several names', () => {
    expect(visionFromNames(['Infrarot-Testlinse', 'Sonar Testsensor'])).toEqual(
      ['thermographic', 'ultrasound']
    );
  });

  it('lists each mode once, in the order it first matches', () => {
    expect(
      visionFromNames(['Sonar Testsensor', 'Restlicht/Infrarot', 'Sonar Mk2'])
    ).toEqual(['ultrasound', 'lowLight', 'thermographic']);
  });

  describe('with the system vocabulary', () => {
    useFakeSystemApi();

    it('only yields vocabulary vision modes', () => {
      for (const [mode] of NAME_VISION_PATTERNS) {
        expect(game.system.api.import.vocabulary.visionModes).toContain(mode);
      }
    });
  });
});
