import { toImportSummoned } from './build-summoned.js';
import { toImportVehicle } from './build-vehicle.js';
import {
  toImportArmor,
  toImportArmorMod,
  toImportCharacter,
  toImportCharacterMetatype,
  toImportCharacterSkill,
  toImportGear,
  toImportImplant,
  toImportMentor,
  toImportPower,
  toImportProgram,
  toImportQuality,
  toImportSpell,
  toImportWeapon,
  toImportWeaponMod,
  guidOf,
  isTrue,
  keyOf,
  lower,
  textOf,
  resolveEssenceModifiers,
  translateSkillNameToEnglish,
  trimmed,
} from '../mappers/index.js';
import { visionFromNames } from './vision-from-names.js';

/**
 * @typedef {Record<string, unknown>} ImportRecord
 * @typedef {Record<string, any>} ImportEntry
 */

const NO_WEAPON_GUID = /^[0-]*$/;

/**
 * @param {ImportRecord} record
 * @returns {'CYBERWARE'|'BIOWARE'}
 */
function implantTypeOf(record) {
  return lower(record.improvementsource) === 'bioware'
    ? 'BIOWARE'
    : 'CYBERWARE';
}

/**
 * @param {ImportEntry} entry
 * @param {ImportRecord} record
 * @returns {ImportEntry}
 */
function withVision(entry, record) {
  const vision = visionFromNames([
    String(record.name ?? ''),
    String(record.name_english ?? ''),
  ]);
  return vision.length ? { ...entry, vision } : entry;
}

/**
 * @type {Array<[string, (record: ImportRecord, weaponCategoryTranslations: Map<string, string>) => ImportEntry]>}
 */
const COLLECTIONS = [
  ['weapon', (record) => ({ ...toImportWeapon(record), builtInMods: [] })],
  ['armor', toImportArmor],
  ['gear', toImportGear],
  ['spell', toImportSpell],
  ['quality', toImportQuality],
  ['power', toImportPower],
  [
    'cyberware',
    (record) =>
      withVision(
        toImportImplant(record, implantTypeOf(record), { strictEssence: true }),
        record
      ),
  ],
  [
    'bioware',
    (record) => toImportImplant(record, 'BIOWARE', { strictEssence: true }),
  ],
  ['program', toImportProgram],
  ['mentorspirit', toImportMentor],
];

/**
 * @type {RegExp}
 */
const MENTOR_QUALITY_NAME =
  /^(Mentor Spirit|Schutzpatron|Paragon)\s*(?:\((.+)\))?$/i;

/**
 * @param {ImportRecord} record
 * @returns {{ name: string, isParagon: boolean } | null}
 */
function mentorFromQuality(record) {
  const match = trimmed(record.name).match(MENTOR_QUALITY_NAME);
  if (!match) return null;
  const name = trimmed(match[2] ?? record.extra);
  return name ? { name, isParagon: /paragon/i.test(match[1]) } : null;
}

/**
 * @param {import('./parse-character.js').ParsedCharacter} parsed
 * @returns {ImportEntry | null}
 */
function fallbackMentorEntry(parsed) {
  if (parsed.items?.mentorspirit?.length) return null;

  const leaf = parsed.character?.mentorspirit;
  const leafName = textOf(leaf);
  if (leafName) {
    return { itemType: 'mentor', name: leafName, category: 'Other' };
  }

  const fromQuality = (parsed.items?.quality ?? [])
    .map(mentorFromQuality)
    .find(Boolean);
  if (!fromQuality) return null;
  return {
    itemType: 'mentor',
    name: fromQuality.name,
    category: fromQuality.isParagon ? 'Resonance' : 'Other',
  };
}

/**
 * @param {ImportRecord[]} weapons
 * @returns {Map<string, string>}
 */
function buildWeaponCategoryTranslations(weapons) {
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const record of weapons) {
    const de = trimmed(record.category);
    const en = trimmed(record.category_english);
    if (de && en && de !== en) map.set(de, en);
  }
  return map;
}

/**
 * @param {Array<Record<string, any>>} skills
 * @returns {ImportEntry[]}
 */
function skillEntries(skills) {
  return skills.flatMap((record) => {
    const guid = guidOf(record);
    const entry = {
      ...toImportCharacterSkill(record),
      ...(guid ? { key: guid } : {}),
    };
    if (isTrue(record.knowledge)) return [entry];
    const name = trimmed(record.name);
    if (!name || (entry.rating <= 0 && !entry.specialization)) return [];
    const canonicalName = translateSkillNameToEnglish(name);
    return [{ ...entry, ...(canonicalName ? { canonicalName } : {}) }];
  });
}

/**
 * @param {ImportRecord} record
 * @returns {ImportRecord[]}
 */
function cyberwareOptions(record) {
  const children = /** @type {ImportRecord[]} */ (record._children ?? []);
  return children.filter((child) =>
    NO_WEAPON_GUID.test(String(child.weaponguid ?? ''))
  );
}

/**
 * @param {string} field
 * @returns {(record: ImportRecord) => ImportRecord[]}
 */
function recordList(field) {
  return (record) => /** @type {ImportRecord[]} */ (record[field] ?? []);
}

/**
 * @param {ImportRecord} mod
 * @returns {boolean}
 */
function isEquipped(mod) {
  return lower(mod.equipped) !== 'false';
}

/**
 * @param {ImportRecord} mod
 * @returns {ImportEntry}
 */
function weaponModEntry(mod) {
  return toImportWeaponMod(
    mod.slots === undefined ? { ...mod, slots: '0' } : mod
  );
}

/**
 * @param {ImportRecord} child
 * @returns {ImportEntry}
 */
function implantOptionEntry(child) {
  return withVision(
    toImportImplant({ ...child, ess: '0' }, implantTypeOf(child)),
    child
  );
}

/**
 * Attachments are emitted in this order, after all collection entries.
 *
 * @type {Array<{ tag: string, modsOf: (record: ImportRecord) => ImportRecord[], toEntry: (mod: ImportRecord) => ImportEntry, isInstalled?: (mod: ImportRecord) => boolean }>}
 */
const ATTACHMENTS = [
  { tag: 'cyberware', modsOf: cyberwareOptions, toEntry: implantOptionEntry },
  { tag: 'weapon', modsOf: recordList('_weaponMods'), toEntry: weaponModEntry },
  {
    tag: 'armor',
    modsOf: recordList('_armorMods'),
    toEntry: toImportArmorMod,
    isInstalled: isEquipped,
  },
];

const COLLECTION_MAPPERS = new Map(COLLECTIONS);

/**
 * Collection tags first, so entries keep the COLLECTIONS order. A tag may
 * carry several attachments, or attachments without a collection entry.
 */
const ITEM_TAGS = [
  ...new Set([...COLLECTION_MAPPERS.keys(), ...ATTACHMENTS.map((a) => a.tag)]),
];

/**
 * @param {Record<string, Array<ImportRecord>>} items
 * @returns {{ collectionEntries: ImportEntry[], attachmentEntries: ImportEntry[] }}
 */
function itemEntries(items) {
  const weaponCategoryTranslations = buildWeaponCategoryTranslations(
    items.weapon ?? []
  );
  /** @type {ImportEntry[]} */
  const collectionEntries = [];
  /** @type {Array<{ attachment: (typeof ATTACHMENTS)[number], mod: ImportRecord, attachedTo: string }>} */
  const pending = [];

  for (const tag of ITEM_TAGS) {
    const toEntry = COLLECTION_MAPPERS.get(tag);
    const attachments = ATTACHMENTS.filter((a) => a.tag === tag);
    for (const [index, record] of (items[tag] ?? []).entries()) {
      const key = guidOf(record);
      const ref = `${tag}#${index}`;
      const mods = attachments.flatMap((attachment) =>
        attachment
          .modsOf(record)
          .map((mod) => ({ attachment, mod, attachedTo: key || ref }))
      );
      if (toEntry) {
        collectionEntries.push({
          ...toEntry(record, weaponCategoryTranslations),
          ...(key ? { key } : mods.length ? { ref } : {}),
        });
      }
      pending.push(...mods);
    }
  }

  // Mappers run after all collection entries, in ATTACHMENTS order.
  const attachmentEntries = ATTACHMENTS.flatMap((attachment) =>
    pending
      .filter((p) => p.attachment === attachment)
      .map(({ mod, attachedTo }) => ({
        ...attachment.toEntry(mod),
        ...keyOf(mod),
        attachedTo,
        installed: attachment.isInstalled?.(mod) ?? true,
      }))
  );
  return { collectionEntries, attachmentEntries };
}

/**
 * @param {import('./parse-character.js').ParsedCharacter} parsed
 * @returns {ImportEntry}
 */
export function buildImportCharacter(parsed) {
  const essenceModifiers = resolveEssenceModifiers(parsed.items?.quality);
  const { collectionEntries, attachmentEntries } = itemEntries(
    parsed.items ?? {}
  );
  const metatype = parsed.character
    ? toImportCharacterMetatype(parsed.character)
    : null;
  const fallbackMentor = fallbackMentorEntry(parsed);

  return {
    ...toImportCharacter(parsed.character, essenceModifiers),
    items: [
      ...(metatype ? [metatype] : []),
      ...collectionEntries,
      ...(fallbackMentor ? [fallbackMentor] : []),
      ...attachmentEntries,
      ...skillEntries(parsed.skills ?? []),
    ],
    linkedActors: [
      ...(parsed.spirits ?? []).map(toImportSummoned),
      ...(parsed.vehicles ?? []).map(toImportVehicle),
    ],
  };
}
