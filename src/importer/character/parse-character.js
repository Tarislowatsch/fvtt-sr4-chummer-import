import {
  elementToRecord,
  parseXmlDocument,
  recordsAt,
  toMentorRecord,
} from '../xml/parse-xml.js';

/** @type {Array<[string, string, ((el: Element) => Record<string, unknown>)?]>} [child, container, recordMapper] */
const COLLECTIONS = [
  ['weapon', 'weapons', parseWeaponRecord],
  ['armor', 'armors', parseArmorRecord],
  ['gear', 'gears'],
  ['spell', 'spells'],
  ['quality', 'qualities'],
  ['power', 'powers'],
  ['cyberware', 'cyberwares', parseCyberwareRecord],
  ['bioware', 'biowares'],
  ['program', 'techprograms'],
  ['mentorspirit', 'mentorspirits', toMentorRecord],
];

/**
 * @typedef {object} ParsedCharacter
 * @property {Record<string, unknown>} character - Leaf fields plus `attributes`.
 * @property {Record<string, Array<Record<string, unknown>>>} items
 * @property {Array<Record<string, unknown>>} skills
 * @property {Array<Record<string, unknown>>} spirits - Both spirits and sprites (`type` field distinguishes them).
 * @property {Array<Record<string, unknown>>} vehicles - Each record has a `_mods` array of `<mods><mod>` children.
 */

/**
 * @param {Element} characterEl
 * @returns {Record<string, string>}
 */
function parseLeafFields(characterEl) {
  /** @type {Record<string, string>} */
  const fields = {};
  for (const child of characterEl.children) {
    if (child.children.length === 0) {
      fields[child.tagName] = child.textContent.trim();
    }
  }
  return fields;
}

/**
 * @param {Element} el
 * @param {string} tag
 * @returns {string | undefined} `undefined` when the child is missing, `''` when it is empty.
 */
function childText(el, tag) {
  return el.querySelector(`:scope > ${tag}`)?.textContent.trim();
}

/**
 * @param {Element} characterEl
 * @returns {{ attributes: Record<string, string>, attributeLimits: Record<string, { min: string, max: string, aug: string }> }}
 */
function parseAttributes(characterEl) {
  /** @type {Record<string, string>} */
  const attributes = {};
  /** @type {Record<string, { min: string, max: string, aug: string }>} */
  const attributeLimits = {};
  for (const attr of characterEl.querySelectorAll(
    ':scope > attributes > attribute'
  )) {
    const name = childText(attr, 'name');
    const total = childText(attr, 'total');
    const base = childText(attr, 'base');
    if (name) attributes[name] = base ?? total ?? '0';
    const min = childText(attr, 'min');
    const max = childText(attr, 'max');
    const aug = childText(attr, 'aug');
    if (name && (min || max || aug)) {
      attributeLimits[name] = {
        min: min ?? '0',
        max: max ?? '0',
        aug: aug ?? '0',
      };
    }
  }
  return { attributes, attributeLimits };
}

/**
 * @param {Element} weaponEl
 * @returns {Record<string, unknown>}
 */
function parseWeaponRecord(weaponEl) {
  const record = elementToRecord(weaponEl);
  const mods = [
    ...recordsAt(weaponEl, 'mods > weaponmod'),
    ...recordsAt(weaponEl, 'accessories > accessory'),
  ];
  if (mods.length) record._weaponMods = mods;
  return record;
}

/**
 * @param {Element} cyberwareEl
 * @returns {Record<string, unknown>}
 */
function parseCyberwareRecord(cyberwareEl) {
  const record = elementToRecord(cyberwareEl);
  const children = collectChildCyberware(cyberwareEl);
  if (children.length) record._children = children;
  return record;
}

/**
 * @param {Element} cyberwareEl
 * @param {Array<Record<string, unknown>>} [records]
 * @returns {Array<Record<string, unknown>>}
 */
function collectChildCyberware(cyberwareEl, records = []) {
  for (const childEl of cyberwareEl.querySelectorAll(
    ':scope > children > cyberware'
  )) {
    records.push(elementToRecord(childEl));
    collectChildCyberware(childEl, records);
  }
  return records;
}

/**
 * @param {Element} armorEl
 * @returns {Record<string, unknown>}
 */
function parseArmorRecord(armorEl) {
  const record = elementToRecord(armorEl);
  const mods = recordsAt(armorEl, 'armormods > armormod');
  if (mods.length) record._armorMods = mods;
  return record;
}

/**
 * @param {Element} vehicleEl
 * @returns {Record<string, unknown>}
 */
function parseVehicleRecord(vehicleEl) {
  const record = elementToRecord(vehicleEl);
  record._mods = recordsAt(vehicleEl, 'mods > mod');
  return record;
}

/**
 * Breadth-first, so gear indices follow the nesting depth.
 *
 * @param {Element} characterEl
 * @returns {Array<Record<string, unknown>>} `<children><gear>` below the top-level gear.
 */
function nestedGear(characterEl) {
  const records = [];
  const queue = [...characterEl.querySelectorAll(':scope > gears > gear')];
  while (queue.length > 0) {
    const parentEl = /** @type {Element} */ (queue.shift());
    for (const childEl of parentEl.querySelectorAll(
      ':scope > children > gear'
    )) {
      records.push(elementToRecord(childEl));
      queue.push(childEl);
    }
  }
  return records;
}

/**
 * @param {Element} characterEl
 * @returns {Record<string, Array<Record<string, unknown>>>}
 */
function parseItemCollections(characterEl) {
  /** @type {Record<string, Array<Record<string, unknown>>>} */
  const items = {};
  for (const [child, container, mapRecord] of COLLECTIONS) {
    const records = recordsAt(
      characterEl,
      `${container} > ${child}`,
      mapRecord
    );
    if (records.length > 0) items[child] = records;
  }
  items.gear?.push(...nestedGear(characterEl));
  return items;
}

/**
 * @param {string} xmlString
 * @returns {ParsedCharacter}
 * @throws {Error} When the XML is malformed or contains no `<character>`.
 */
export function extractCharacter(xmlString) {
  const doc = parseXmlDocument(xmlString);
  const characterEl = doc.querySelector('character');
  if (!characterEl) throw new Error('No <character> element found.');

  return {
    character: {
      ...parseLeafFields(characterEl),
      ...parseAttributes(characterEl),
      contacts: recordsAt(characterEl, 'contacts > contact'),
    },
    items: parseItemCollections(characterEl),
    skills: recordsAt(characterEl, 'skills > skill'),
    spirits: recordsAt(characterEl, 'spirits > spirit'),
    vehicles: recordsAt(characterEl, 'vehicles > vehicle', parseVehicleRecord),
  };
}
