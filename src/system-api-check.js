export const SYSTEM_ID = 'shadowrun4e';
export const REQUIRED_API = '1.0.0';
/** The API functions the importer calls, by namespace. */
export const REQUIRED_FUNCTIONS = {
  import: ['createActor', 'importToPack', 'syncActor'],
  itemNames: ['register'],
  translation: [
    'detectLanguage',
    'loadReferencePack',
    'normalizeLang',
    'openTranslateDialog',
    'parse',
  ],
  ui: ['confirmDialog', 'setButtonBusy'],
};
/** The lists in `import.vocabulary` the importer reads. */
export const REQUIRED_VOCABULARY = [
  'ammoCategories',
  'attributes',
  'mentorCategories',
  'paragonCategories',
  'shootingModes',
  'skills',
  'spellCategories',
  'traditions',
];

const NUMBER = '0|[1-9]\\d*';
const PRERELEASE_ID = `${NUMBER}|\\d*[a-zA-Z-][0-9a-zA-Z-]*`;
const SEMVER = new RegExp(
  `^(${NUMBER})\\.(${NUMBER})\\.(${NUMBER})` +
    `(?:-((?:${PRERELEASE_ID})(?:\\.(?:${PRERELEASE_ID}))*))?` +
    '(?:\\+[0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*)?$'
);

/**
 * @typedef {{ numbers: number[], prerelease: string[] }} Version
 */

/**
 * @param {unknown} version
 * @returns {Version | null}
 */
function parseVersion(version) {
  const match = SEMVER.exec(String(version));
  if (!match) return null;
  return {
    numbers: match.slice(1, 4).map(Number),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
  };
}

/**
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Numeric ids have no leading zeros, so the longer one is larger. Comparing
 * the digit strings avoids the precision loss of Number above 2^53.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function comparePrereleaseId(a, b) {
  const aNumeric = /^\d+$/.test(a);
  const bNumeric = /^\d+$/.test(b);
  if (aNumeric && bNumeric) return a.length - b.length || compareText(a, b);
  if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
  return compareText(a, b);
}

/**
 * SemVer 2.0.0 precedence; build metadata is ignored.
 *
 * @param {Version} a
 * @param {Version} b
 * @returns {number}
 */
function compareVersions(a, b) {
  const numberOrder = a.numbers.map((n, i) => n - b.numbers[i]).find(Boolean);
  if (numberOrder) return numberOrder;
  if (!a.prerelease.length || !b.prerelease.length) {
    return b.prerelease.length - a.prerelease.length;
  }
  for (let i = 0; i < Math.min(a.prerelease.length, b.prerelease.length); i++) {
    const order = comparePrereleaseId(a.prerelease[i], b.prerelease[i]);
    if (order) return order;
  }
  return a.prerelease.length - b.prerelease.length;
}

/**
 * @param {Record<string, any>} api
 * @returns {string[]} the required members the API lacks, as dotted paths
 */
function missingMembers(api) {
  const functions = Object.entries(REQUIRED_FUNCTIONS).flatMap(
    ([namespace, names]) =>
      names
        .filter((name) => typeof api[namespace]?.[name] !== 'function')
        .map((name) => `${namespace}.${name}`)
  );
  const vocabulary = REQUIRED_VOCABULARY.filter(
    (name) => !Array.isArray(api.import?.vocabulary?.[name])
  ).map((name) => `import.vocabulary.${name}`);
  return [...functions, ...vocabulary];
}

/**
 * `missing` is set when the version fits but the API lacks members.
 *
 * @param {{ system?: { id?: string, api?: Record<string, unknown> } }} game
 * @param {string} [required]
 * @returns {{ ok: true } | { ok: false, found: string, missing?: string[] }}
 */
export function checkSystemApi(game, required = REQUIRED_API) {
  if (game.system?.id !== SYSTEM_ID) return { ok: false, found: '' };
  const api = game.system.api;
  const found = String(api?.version ?? '');
  const actual = parseVersion(found);
  const minimum = parseVersion(required);
  const compatible =
    actual &&
    minimum &&
    actual.numbers[0] === minimum.numbers[0] &&
    compareVersions(actual, minimum) >= 0;
  if (!compatible || !api) return { ok: false, found };
  const missing = missingMembers(api);
  return missing.length ? { ok: false, found, missing } : { ok: true };
}
