import { TAG_CONFIGS } from './registry.js';
import { ALL_CRITTER_CATEGORIES } from '../mappers/constants.js';
import { detachMentorBonusAndChoices } from '../mappers/mentors.js';

/** @type {string[]} */
const KNOWN_TAGS = [...new Set(TAG_CONFIGS.map((c) => c.xmlTag))];

/**
 * @param {Element} element
 * @returns {string | Record<string, string>} trimmed text, or `{ '#text', ...attributes }` when the element carries XML attributes
 */
function leafValue(element) {
  const text = element.textContent?.trim() ?? '';
  const attrs = element.attributes;
  if (!attrs?.length) return text;
  /** @type {Record<string, string>} */
  const value = { '#text': text };
  for (const attr of Array.from(attrs)) {
    value[attr.name] = attr.value;
  }
  return value;
}

/**
 * @param {Element} element
 * @returns {Record<string, unknown>}
 */
export function elementToRecord(element) {
  /** @type {Record<string, unknown>} */
  const record = {};
  const assign = (/** @type {string} */ key, /** @type {unknown} */ value) => {
    if (!(key in record)) {
      record[key] = value;
      return;
    }
    const existing = record[key];
    if (Array.isArray(existing)) existing.push(value);
    else record[key] = [existing, value];
  };
  for (const child of element.children) {
    const key = child.tagName;
    const nested = [...child.children];
    if (nested.length === 0) {
      assign(key, leafValue(child));
    } else if (
      nested.length > 1 &&
      new Set(nested.map((n) => n.tagName)).size === 1
    ) {
      assign(key, nested.map(leafValue));
    } else {
      assign(key, elementToRecord(child));
    }
  }
  return record;
}

/**
 * @param {Element} el
 * @param {string} path - Child selector below `el`, e.g. `skills > skill`.
 * @param {(el: Element) => Record<string, unknown>} [map]
 * @returns {Array<Record<string, unknown>>}
 */
export function recordsAt(el, path, map = elementToRecord) {
  return [...el.querySelectorAll(`:scope > ${path}`)].map((child) =>
    map(child)
  );
}

/**
 * @param {Element} root
 * @returns {Array<Record<string, unknown>>}
 */
function extractMetatypeRecords(root) {
  const elements = [...root.querySelectorAll(':scope > metatypes > metatype')];
  /** @type {Array<Record<string, unknown>>} */
  const records = [];
  for (const el of elements) {
    const variantEls = [
      ...el.querySelectorAll(':scope > metavariants > metavariant'),
    ];
    el.querySelector(':scope > metavariants')?.remove();
    const record = elementToRecord(el);
    records.push(record);

    for (const varEl of variantEls) {
      const varRecord = elementToRecord(varEl);
      varRecord._parentRecord = record;
      records.push(varRecord);
    }
  }
  return records;
}

/**
 * Detaches bonus/choices before `elementToRecord` so they are not flattened.
 *
 * @param {Element} el
 * @returns {Record<string, unknown>}
 */
export function toMentorRecord(el) {
  const { bonus, choices } = detachMentorBonusAndChoices(el);
  const record = elementToRecord(el);
  record._bonus = bonus;
  record._choices = choices;
  return record;
}

/**
 * Metavariants inherit the category of their metatype.
 *
 * @param {Element} root
 * @returns {{ metatype: Array<Record<string, unknown>>, critter: Array<Record<string, unknown>> }}
 */
function extractMetatypesAndCritters(root) {
  const metatype = [];
  const critter = [];
  for (const record of extractMetatypeRecords(root)) {
    const category = String(
      record._parentRecord?.category ?? record.category ?? ''
    ).trim();
    (ALL_CRITTER_CATEGORIES.has(category) ? critter : metatype).push(record);
  }
  return { metatype, critter };
}

/**
 * Tags whose records do not sit at `<container>/<tag>`. A Map, so a tag never
 * resolves to an inherited Object.prototype member.
 *
 * @type {Map<string, (root: Element) => Record<string, Array<Record<string, unknown>>>>}
 */
const SPECIAL_EXTRACTORS = new Map([
  ['metatype', extractMetatypesAndCritters],
  // Critters live in metatypes.xml and come out of the metatype extractor, so
  // the registry must list metatype before critter (checked in registry.test.js).
  ['critter', () => ({})],
  [
    'mentor',
    (root) => ({ mentor: recordsAt(root, 'mentors > mentor', toMentorRecord) }),
  ],
]);

/**
 * @param {string} xmlString
 * @returns {Document}
 * @throws {Error} When the XML is malformed.
 */
export function parseXmlDocument(xmlString) {
  const doc = new DOMParser().parseFromString(xmlString, 'application/xml');
  const error = doc.querySelector('parsererror');
  if (error) {
    throw new Error(error.textContent?.trim() || 'Invalid XML document.');
  }
  return doc;
}

/**
 * Parses an XML string into per-tag record arrays. The document root is never
 * inspected, so any container layout is accepted.
 *
 * @param {string} xmlString
 * @returns {Record<string, Array<Record<string, unknown>>>}
 * @throws {Error} When the XML is malformed.
 */
export function extractRecords(xmlString) {
  const doc = parseXmlDocument(xmlString);

  /** @type {Record<string, Array<Record<string, unknown>>>} */
  const result = {};
  const root = doc.documentElement;
  for (const tag of KNOWN_TAGS) {
    const extract =
      SPECIAL_EXTRACTORS.get(tag) ??
      ((el) => ({ [tag]: recordsAt(el, `* > ${tag}`) }));
    for (const [key, records] of Object.entries(extract(root))) {
      if (records.length > 0) result[key] = records;
    }
  }
  return result;
}
