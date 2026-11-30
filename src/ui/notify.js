/**
 * @param {unknown} err
 * @returns {string}
 */
export function errorText(err) {
  const message = /** @type {{ message?: unknown }} */ (err)?.message;
  return typeof message === 'string' ? message : String(err);
}

/**
 * `key` stays a full literal at the call site and is not built from a prefix:
 * the language test only finds keys that are written out.
 *
 * @param {string} key
 * @param {unknown} err
 * @param {Record<string, unknown>} [data]
 * @param {'error'|'warn'} [level]
 */
export function notifyError(key, err, data = {}, level = 'error') {
  ui.notifications[level](
    game.i18n.format(key, { ...data, error: errorText(err) })
  );
}
