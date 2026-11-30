import { normalizeSkillName } from '../helpers.js';
import { GERMAN_SKILL_NAMES } from './de.js';

/**
 * @param {string} name
 * @returns {string | undefined}
 */
export function translateSkillNameToEnglish(name) {
  return GERMAN_SKILL_NAMES[normalizeSkillName(name)];
}
