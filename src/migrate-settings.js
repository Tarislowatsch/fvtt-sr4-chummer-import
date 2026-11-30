import { ENABLED_SOURCES, MODULE_ID } from './module-id.js';
import { SYSTEM_ID } from './system-api-check.js';

const LEGACY_KEY = 'importerEnabledSources';
const MIGRATED = 'enabledSourcesMigrated';

/**
 * @returns {void}
 */
export function registerMigrationSettings() {
  game.settings.register(MODULE_ID, MIGRATED, {
    scope: 'world',
    config: false,
    type: Boolean,
    default: false,
  });
}

/**
 * @param {ClientSettings} settings
 * @returns {Promise<void>}
 */
export async function migrateEnabledSources(settings) {
  if (settings.get(MODULE_ID, MIGRATED)) return;
  const legacy = settings.settings.has(`${SYSTEM_ID}.${LEGACY_KEY}`)
    ? settings.get(SYSTEM_ID, LEGACY_KEY)
    : [];
  const current = settings.get(MODULE_ID, ENABLED_SOURCES);
  if (current.length === 0 && legacy.length > 0) {
    await settings.set(MODULE_ID, ENABLED_SOURCES, [...legacy]);
  }
  await settings.set(MODULE_ID, MIGRATED, true);
}
