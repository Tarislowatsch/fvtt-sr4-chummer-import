import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  migrateEnabledSources,
  registerMigrationSettings,
} from '@module/migrate-settings.js';

/**
 * @param {Record<string, unknown>} values
 * @returns {{ settings: Map<string, object>, get: Function, set: Function, values: Map<string, unknown> }}
 */
function settingsWith(values) {
  const stored = new Map(Object.entries(values));
  return {
    values: stored,
    settings: new Map([...stored.keys()].map((key) => [key, {}])),
    get: vi.fn((namespace, key) => stored.get(`${namespace}.${key}`)),
    set: vi.fn(async (namespace, key, value) => {
      stored.set(`${namespace}.${key}`, value);
    }),
  };
}

/**
 * @param {string[]} [legacy]
 * @returns {Record<string, unknown>}
 */
const fresh = (legacy) => ({
  'sr4-chummer-import.enabledSourcesMigrated': false,
  'sr4-chummer-import.enabledSources': [],
  ...(legacy && { 'shadowrun4e.importerEnabledSources': legacy }),
});

describe('migrateEnabledSources', () => {
  it.each([
    [
      'takes over the sources the system importer saved',
      fresh(['TST', 'ALT']),
      ['TST', 'ALT'],
    ],
    [
      'keeps sources the module already has',
      { ...fresh(['TST']), 'sr4-chummer-import.enabledSources': ['OWN'] },
      ['OWN'],
    ],
    ['keeps the module sources without a system setting', fresh(), []],
  ])('%s', async (_label, values, expected) => {
    const settings = settingsWith(values);

    await migrateEnabledSources(settings);

    expect(settings.values.get('sr4-chummer-import.enabledSources')).toEqual(
      expected
    );
    expect(
      settings.values.get('sr4-chummer-import.enabledSourcesMigrated')
    ).toBe(true);
  });

  it('copies the list instead of sharing it with the system setting', async () => {
    const legacy = ['TST'];
    const settings = settingsWith(fresh(legacy));

    await migrateEnabledSources(settings);

    expect(settings.values.get('sr4-chummer-import.enabledSources')).not.toBe(
      legacy
    );
  });

  it('only marks the migration when the system saved no sources', async () => {
    const settings = settingsWith(fresh([]));

    await migrateEnabledSources(settings);

    expect(settings.set).toHaveBeenCalledOnce();
    expect(settings.set).toHaveBeenCalledWith(
      'sr4-chummer-import',
      'enabledSourcesMigrated',
      true
    );
  });

  it('does not read the system setting once the system stopped registering it', async () => {
    const settings = settingsWith(fresh());

    await migrateEnabledSources(settings);

    expect(settings.get).not.toHaveBeenCalledWith(
      'shadowrun4e',
      'importerEnabledSources'
    );
  });

  it('runs only once', async () => {
    const settings = settingsWith({
      ...fresh(['TST']),
      'sr4-chummer-import.enabledSourcesMigrated': true,
    });

    await migrateEnabledSources(settings);

    expect(settings.set).not.toHaveBeenCalled();
  });
});

describe('registerMigrationSettings', () => {
  beforeEach(() => {
    game.settings = { register: vi.fn() };
  });

  afterEach(() => {
    delete game.settings;
  });

  it('remembers the migration per world, hidden from the settings', () => {
    registerMigrationSettings();

    expect(game.settings.register).toHaveBeenCalledWith(
      'sr4-chummer-import',
      'enabledSourcesMigrated',
      { scope: 'world', config: false, type: Boolean, default: false }
    );
  });
});
