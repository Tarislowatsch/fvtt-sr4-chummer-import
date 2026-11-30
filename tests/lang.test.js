import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../lang/en.json' with { type: 'json' };
import de from '../lang/de.json' with { type: 'json' };
import manifest from '../module.json' with { type: 'json' };

/**
 * @param {object} node
 * @param {string} [prefix]
 * @returns {string[]}
 */
function keysOf(node, prefix = '') {
  return Object.entries(node).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? keysOf(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  );
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * @param {string} dir
 * @returns {string[]}
 */
function filesIn(dir) {
  return readdirSync(join(ROOT, dir), { recursive: true })
    .filter((file) => /\.(js|hbs)$/.test(file))
    .map((file) => join(ROOT, dir, file));
}

/**
 * @returns {string[]}
 */
function usedKeys() {
  const pattern =
    /(?:sr4-chummer-import|\$\{MODULE_ID\})((?:\.\w+)+)(\.\$\{)?/g;
  const keys = new Set();
  for (const file of [...filesIn('src'), ...filesIn('templates')]) {
    for (const [, path, dynamic] of readFileSync(file, 'utf8').matchAll(
      pattern
    )) {
      if (!dynamic) keys.add(`${manifest.id}${path}`);
    }
  }
  return [...keys].sort();
}

describe('language files', () => {
  it('have the same keys in every language', () => {
    expect(keysOf(de).sort()).toEqual(keysOf(en).sort());
  });

  it.each([
    ['en', en],
    ['de', de],
  ])('keep every %s key under the module id', (_lang, file) => {
    expect(Object.keys(file)).toEqual([manifest.id]);
  });

  it.each([
    ['en', en],
    ['de', de],
  ])('have every key the code and templates use in %s', (_lang, file) => {
    const known = new Set(keysOf(file));
    const missing = usedKeys().filter((key) => !known.has(key));
    expect(missing).toEqual([]);
  });

  it('finds the keys the code and templates use', () => {
    expect(usedKeys()).toEqual(
      expect.arrayContaining([
        `${manifest.id}.apiIncomplete`,
        `${manifest.id}.apiUnsupported`,
        `${manifest.id}.importer.button`,
        `${manifest.id}.characterImporter.updateTooltip`,
        `${manifest.id}.settings.xmlImporter.name`,
      ])
    );
  });

  it('are all listed in module.json', () => {
    expect(manifest.languages.map(({ lang }) => lang).sort()).toEqual([
      'de',
      'en',
    ]);
  });
});
