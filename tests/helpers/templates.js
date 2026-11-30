import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';

const TEMPLATE_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../templates'
);

/**
 * @param {string} templatePath
 * @returns {Promise<string>}
 */
export function readTemplate(templatePath) {
  return readFile(resolve(TEMPLATE_ROOT, templatePath), 'utf8');
}

const handlebars = Handlebars.create();
// Like Foundry: named arguments switch to format, `{{localize "key" n=1}}`.
handlebars.registerHelper('localize', (key, { hash }) =>
  Object.keys(hash).length
    ? game.i18n.format(key, hash)
    : game.i18n.localize(key)
);

/**
 * Compiles a template the way Foundry renders it, with `localize` resolved
 * through `game.i18n` at render time.
 *
 * @param {string} templatePath
 * @returns {Promise<(context: object) => string>}
 */
export async function compileTemplate(templatePath) {
  return handlebars.compile(await readTemplate(templatePath));
}
