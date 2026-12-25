import { dt } from './constants.js';

/**
 * @param {unknown} value
 * @returns {string}
 */
export function trimmed(value) {
  return String(value ?? '').trim();
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} field
 * @returns {string}
 */
export function englishOr(record, field) {
  return trimmed(record[`${field}_english`]) || trimmed(record[field]);
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} fallback
 * @returns {string}
 */
export function mappedName(record, fallback) {
  return trimmed(record.name) || fallback;
}

/**
 * @param {unknown} value
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function parseNumber(value, fallback = 0) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return fallback;
  const match = value.match(/[+-]?\d+/);
  return match ? parseInt(match[0], 10) : fallback;
}

/**
 * @param {unknown} value
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function parseDecimal(value, fallback = 0) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return fallback;
  const normalized = value.replace(/,/g, '.');
  const match = normalized.match(/\d*\.\d+|\d+/);
  return match ? parseFloat(match[0]) : fallback;
}

/**
 * @param {Record<string, unknown>} record
 * @returns {{ book: string, page: string }}
 */
export function importSourceOf(record) {
  return { book: trimmed(record.source), page: trimmed(record.page) };
}

/**
 * @param {Record<string, unknown>} record
 * @returns {string}
 */
export function guidOf(record) {
  return trimmed(record.guid);
}

/**
 * @param {Record<string, unknown>} record
 * @returns {{ key: string } | {}}
 */
export function keyOf(record) {
  const key = guidOf(record);
  return key ? { key } : {};
}

/**
 * @param {string[]} tokens
 * @returns {number}
 */
function evaluateArithmetic(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const factor = () => {
    const token = next();
    if (token === '(') {
      const value = sum();
      return next() === ')' ? value : NaN;
    }
    if (token === '-') return -factor();
    if (token === '+') return factor();
    return Number(token);
  };
  const product = () => {
    let value = factor();
    while (peek() === '*' || peek() === '/') {
      value = next() === '*' ? value * factor() : value / factor();
    }
    return value;
  };
  const sum = () => {
    let value = product();
    while (peek() === '+' || peek() === '-') {
      value += next() === '-' ? -product() : product();
    }
    return value;
  };
  const result = sum();
  return pos === tokens.length && Number.isFinite(result) ? result : NaN;
}

/**
 * Replaces a leading `FixedValues(a,b,…)` with the value for `rating` and
 * keeps the rest, so `FixedValues(1,2)*2` at rating 2 becomes `2*2`. Values
 * are split only at top-level commas; a rating below 1 or not a whole number
 * picks the value for its whole part, at least the first one.
 *
 * @param {string} expression
 * @param {number} rating
 * @returns {string}
 */
export function pickFixedValue(expression, rating) {
  const rest = /^FixedValues\((.*)/is.exec(expression)?.[1];
  if (rest === undefined) return expression;
  const values = [];
  let depth = 1;
  let start = 0;
  for (const { 0: char, index } of rest.matchAll(/[(),]/g)) {
    depth += { '(': 1, ')': -1, ',': 0 }[char];
    if (depth !== 0 && (depth !== 1 || char !== ',')) continue;
    values.push(rest.slice(start, index));
    start = index + 1;
    if (depth === 0) {
      const position = Math.max(Math.floor(rating) || 1, 1);
      return values[Math.min(position, values.length) - 1] + rest.slice(start);
    }
  }
  return expression;
}

/**
 * @param {string} value
 * @param {number} rating
 * @returns {number}
 */
function evaluateRatingExpression(value, rating) {
  const expression = pickFixedValue(value.trim(), rating)
    .replace(/[[\]]/g, '')
    .replace(/rating/gi, String(rating));
  const tokens = Array.from(
    expression.matchAll(/[\d.]+|\S/g),
    (match) => match[0]
  );
  const result = evaluateArithmetic(tokens);
  return Math.ceil(Math.round(result * 1e6) / 1e6);
}

/**
 * @param {unknown} value
 * @param {number} rating
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function resolveRatingExpression(value, rating, fallback = 0) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return fallback;
  const result = evaluateRatingExpression(value, rating);
  return Number.isNaN(result) ? parseNumber(value, fallback) : result;
}

/**
 * @param {unknown} value
 * @param {number} rating
 * @returns {string}
 */
export function resolveAvailability(value, rating) {
  const raw = trimmed(value);
  const plus = raw.startsWith('+') ? '+' : '';
  const picked = pickFixedValue(raw.slice(plus.length).trim(), rating).trim();
  const [, body, suffix] = picked.match(/(.*?)([RF]?)$/);
  const result = evaluateRatingExpression(body, rating);
  return Number.isNaN(result) ? raw : `${plus}${result}${suffix}`;
}

/**
 * @param {Record<string, unknown>} record
 * @param {number} [rating]
 * @returns {{ cost: number, avail: number, availability: string }}
 */
export function commerceFields(record, rating) {
  if (rating === undefined) {
    return {
      cost: parseNumber(record.cost, 0),
      avail: parseNumber(record.avail, 0),
      availability: trimmed(record.avail),
    };
  }
  const availability = resolveAvailability(record.avail, rating);
  return {
    cost: resolveRatingExpression(record.cost, rating),
    avail: parseNumber(availability, 0),
    availability,
  };
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} itemType
 * @param {string} fallbackName
 * @returns {object}
 */
export function importGearBase(record, itemType, fallbackName) {
  return {
    itemType,
    name: mappedName(record, fallbackName),
    rating: parseNumber(record.rating, 0),
    quantity: parseNumber(record.qty, 0),
    commerce: commerceFields(record),
    source: importSourceOf(record),
  };
}

/**
 * @param {string} name
 * @returns {string}
 */
export function normalizeSkillName(name) {
  return trimmed(name).normalize('NFC').toLowerCase().replace(/-/g, ' ');
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeSkillKey(value) {
  return lower(value).replace(/[^a-z0-9]/g, '');
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function upper(value) {
  return trimmed(value).toUpperCase();
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function lower(value) {
  return trimmed(value).toLowerCase();
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isTrue(value) {
  return upper(value) === 'TRUE';
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isYes(value) {
  return upper(value) === 'YES';
}

/**
 * Localized codes (en/jp P/S, de K/G, fr P/E) never collide across languages.
 *
 * @type {Record<string, string>}
 */
const DAMAGE_CODE_TYPES = {
  P: dt.PHYSICAL,
  K: dt.PHYSICAL,
  S: dt.STUN,
  G: dt.STUN,
  E: dt.STUN,
};

/** @type {Record<string, string>} */
const DAMAGE_TAG_TYPES = {
  e: dt.ELECTRICITY,
  fire: dt.FIRE,
  acid: dt.ACID,
  cold: dt.ICE,
};

/**
 * @param {unknown} code
 * @returns {string}
 */
export function damageTypeFromCode(code) {
  return DAMAGE_CODE_TYPES[upper(code)] ?? '';
}

/**
 * @typedef {object} ParsedDamage
 * @property {number} damage
 * @property {string} damageType - One of PHYSICAL, STUN, ELECTRICITY, FIRE, ACID, ICE.
 * @property {boolean} strengthBased - True for Strength-scaling melee damage.
 */

/**
 * @param {string} [raw]
 * @returns {ParsedDamage}
 */
export function parseDamage(raw) {
  const str = (raw ?? '').trim();
  if (!str) return { damage: 0, damageType: dt.PHYSICAL, strengthBased: false };

  const strengthBased = /STR/i.test(str);
  let damage;
  if (strengthBased) {
    const offset = str.match(/STR\s*\/\s*2\s*([+-]\s*\d+)/i);
    damage = offset ? parseInt(offset[1].replace(/\s+/g, ''), 10) : 0;
  } else {
    const match = str.match(/\d+/);
    damage = match ? parseInt(match[0], 10) : 0;
  }

  const tag = str.match(/\(\s*(e|fire|cold|acid)\s*\)/i)?.[1]?.toLowerCase();
  const code = str.match(/(?:\d|\))\s*([PKSGE])\b/i)?.[1];
  const damageType =
    DAMAGE_TAG_TYPES[tag] ?? (damageTypeFromCode(code) || dt.PHYSICAL);

  return { damage, damageType, strengthBased };
}

/**
 * @typedef {object} ParsedAmmo
 * @property {number} capacity
 * @property {string} feed - Magazine feed abbreviation (e.g. "c", "m", "cy").
 */

/**
 * @param {string} [raw]
 * @returns {ParsedAmmo}
 */
export function parseAmmo(raw) {
  const str = (raw ?? '').trim();
  const multi = str.match(/(\d+)\s*x\s*(\d+)/i);
  const capacity = multi
    ? parseInt(multi[1], 10) * parseInt(multi[2], 10)
    : parseNumber(str, 0);
  const feed = str.match(/\(([a-z]+)\)/i);
  return { capacity, feed: feed ? feed[1].toLowerCase() : '' };
}

/** @type {Record<string, string>} */
const CHUMMER_MODE_MAP = {
  SS: 'SINGLE_SHOT',
  SA: 'SEMI_AUTOMATIC',
  BF: 'BURST_FIRE',
  FA: 'FULL_AUTO',
  'SS/SA': 'SINGLE_SEMI',
  'SS/SA/BF': 'SINGLE_SEMI_BURST',
  'SS/SA/BF/FA': 'SINGLE_SEMI_BURST_FULL_AUTO',
  'BF/FA': 'BURST_FULL_AUTO',
  'SA/BF': 'SEMI_BURST',
  'SA/BF/FA': 'SEMI_BURST_FULL_AUTO',
};

/** @type {Record<string, string>} */
const DE_MODE_LETTER_MAP = { EM: 'SS', HM: 'SA', SM: 'BF', AM: 'FA' };

/**
 * @param {string} [raw]
 * @returns {string}
 */
export function normalizeMode(raw) {
  const str = (raw ?? '').trim();
  if (str === '0' || str === '') return '';
  const translated = str
    .split('/')
    .map((token) => DE_MODE_LETTER_MAP[token] ?? token)
    .join('/');
  return CHUMMER_MODE_MAP[translated] ?? translated;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function textOf(value) {
  return value !== null && typeof value === 'object'
    ? trimmed(/** @type {Record<string, unknown>} */ (value)['#text'])
    : trimmed(value);
}

/**
 * @param {unknown} container
 * @param {...string} tags
 * @returns {unknown[]}
 */
export function asList(container, ...tags) {
  if (Array.isArray(container)) return container;
  if (container === undefined || container === null) return [];
  if (typeof container !== 'object') return [container];
  const record = /** @type {Record<string, unknown>} */ (container);
  return tags.flatMap((tag) => {
    const value = record[tag];
    if (value === undefined || value === null) return [];
    return Array.isArray(value) ? value : [value];
  });
}

/**
 * @param {unknown} container
 * @param {string} tag
 * @returns {string[]}
 */
function textList(container, tag) {
  return asList(container, tag).map(textOf).filter(Boolean);
}

/**
 * @param {Record<string, unknown>} record
 * @returns {{ positive: string[], negative: string[] }}
 */
export function parseQualities(record) {
  const q = /** @type {Record<string, unknown>} */ (record.qualities ?? {});
  return {
    positive: textList(q.positive, 'quality'),
    negative: textList(q.negative, 'quality'),
  };
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} field
 * @param {string} [tag]
 * @returns {string[]}
 */
export function parsePowerList(record, field, tag = 'power') {
  const toName = tag === 'power' ? powerName : textOf;
  return asList(record[field], tag).map(toName).filter(Boolean);
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function powerName(value) {
  const name = textOf(value);
  const entry = /** @type {Record<string, unknown>} */ (value ?? {});
  const details = [entry.select, entry.rating]
    .map((detail) => String(detail ?? '').trim())
    .filter(Boolean);
  return name && details.length ? `${name} (${details.join(', ')})` : name;
}
