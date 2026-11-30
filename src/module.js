import { checkSystemApi, REQUIRED_API } from './system-api-check.js';
import { MODULE_ID } from './module-id.js';
import {
  migrateEnabledSources,
  registerMigrationSettings,
} from './migrate-settings.js';
import { registerImporterUi } from '@ui/register.js';

/**
 * @returns {void}
 */
export function registerModule() {
  /** @type {ReturnType<typeof checkSystemApi>} */
  let result;
  Hooks.once('init', () => {
    result = checkSystemApi(game);
    if (!result.ok) return;
    registerImporterUi();
    registerMigrationSettings();
  });
  Hooks.once('ready', async () => {
    if (!game.user?.isGM) return;
    if (result.ok) {
      await migrateEnabledSources(game.settings);
      return;
    }
    const message = result.missing
      ? game.i18n.format(`${MODULE_ID}.apiIncomplete`, {
          found: result.found,
          missing: result.missing.join(', '),
        })
      : game.i18n.format(`${MODULE_ID}.apiUnsupported`, {
          required: REQUIRED_API,
          found: result.found || '–',
        });
    ui.notifications.error(message, { permanent: true });
  });
}
