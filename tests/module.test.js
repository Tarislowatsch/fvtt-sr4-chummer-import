import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { registerImporterUi, migrateEnabledSources, registerMigrationSettings } =
  vi.hoisted(() => ({
    registerImporterUi: vi.fn(),
    migrateEnabledSources: vi.fn(async () => {}),
    registerMigrationSettings: vi.fn(),
  }));

vi.mock('@ui/register.js', () => ({ registerImporterUi }));
vi.mock('@module/migrate-settings.js', () => ({
  migrateEnabledSources,
  registerMigrationSettings,
}));

import { registerModule } from '@module/module.js';
import { MODULE_ID } from '@module/module-id.js';
import { createSystemApiMock } from './helpers/system-api-mock.js';

/** @type {Map<string, Function>} */
let callbacks;
let previousSystem;

beforeEach(() => {
  callbacks = new Map();
  globalThis.Hooks = {
    once: vi.fn((hook, callback) => callbacks.set(hook, callback)),
  };
  previousSystem = game.system;
  game.settings = { id: 'settings' };
});

afterEach(() => {
  delete globalThis.Hooks;
  delete game.user;
  delete game.settings;
  game.system = previousSystem;
});

/**
 * @param {object} system
 * @param {{ isGM: boolean } | null} [user]
 * @returns {Promise<void>}
 */
async function startWith(system, user = { isGM: true }) {
  game.system = system;
  game.user = user;
  registerModule();
  callbacks.get('init')();
  await callbacks.get('ready')();
}

const SUPPORTED = { id: 'shadowrun4e', api: createSystemApiMock() };
const OUTDATED = { id: 'shadowrun4e', api: { version: '0.9.0' } };

describe('registerModule', () => {
  it('uses the module id from module.json', async () => {
    const manifest = await import('../module.json', {
      with: { type: 'json' },
    });
    expect(MODULE_ID).toBe(manifest.default.id);
  });

  it('registers the importer and migrates the settings with a supported system API', async () => {
    await startWith(SUPPORTED);

    expect(registerImporterUi).toHaveBeenCalledOnce();
    expect(registerMigrationSettings).toHaveBeenCalledOnce();
    expect(migrateEnabledSources).toHaveBeenCalledWith(game.settings);
    expect(ui.notifications.error).not.toHaveBeenCalled();
  });

  it('leaves the migration to the GM', async () => {
    await startWith(SUPPORTED, { isGM: false });

    expect(registerImporterUi).toHaveBeenCalledOnce();
    expect(migrateEnabledSources).not.toHaveBeenCalled();
  });

  it('registers nothing with an outdated system API', async () => {
    await startWith(OUTDATED);

    expect(registerImporterUi).not.toHaveBeenCalled();
    expect(registerMigrationSettings).not.toHaveBeenCalled();
    expect(migrateEnabledSources).not.toHaveBeenCalled();
  });

  it('tells the GM permanently which API it needs and found', async () => {
    await startWith(OUTDATED);

    expect(ui.notifications.error).toHaveBeenCalledWith(
      'sr4-chummer-import.apiUnsupported:{"required":"1.0.0","found":"0.9.0"}',
      { permanent: true }
    );
  });

  it('does not notify non-GM users', async () => {
    await startWith(OUTDATED, { isGM: false });

    expect(ui.notifications.error).not.toHaveBeenCalled();
  });

  it('does nothing on ready before a user is known', async () => {
    await startWith(OUTDATED, null);

    expect(migrateEnabledSources).not.toHaveBeenCalled();
    expect(ui.notifications.error).not.toHaveBeenCalled();
  });

  it('names the missing API members when the version fits', async () => {
    const api = createSystemApiMock();
    const incomplete = {
      id: 'shadowrun4e',
      api: { ...api, ui: { ...api.ui, setButtonBusy: undefined } },
    };

    await startWith(incomplete);

    expect(registerImporterUi).not.toHaveBeenCalled();
    expect(ui.notifications.error).toHaveBeenCalledWith(
      `sr4-chummer-import.apiIncomplete:{"found":"${api.version}","missing":"ui.setButtonBusy"}`,
      { permanent: true }
    );
  });

  it('shows a dash when no API was found', async () => {
    await startWith({ id: 'shadowrun4e' });

    expect(ui.notifications.error).toHaveBeenCalledWith(
      'sr4-chummer-import.apiUnsupported:{"required":"1.0.0","found":"–"}',
      { permanent: true }
    );
  });
});
