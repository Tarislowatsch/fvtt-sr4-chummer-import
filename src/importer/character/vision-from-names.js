/** @type {ReadonlyArray<[mode: string, pattern: RegExp]>} */
export const NAME_VISION_PATTERNS = Object.freeze([
  ['lowLight', /low[\s-]?light|restlicht|cat'?s\s+eyes|katzenaugen/i],
  ['thermographic', /thermogra(?:ph|f)|infrared|infrarot/i],
  ['ultrasound', /ultrasound|ultraschall|sonar/i],
  ['flareCompensation', /flare\s+compensation|blitzkompensation|blendschutz/i],
]);

/**
 * Modes in the order they first match across the names.
 *
 * @param {Iterable<string> | undefined} names
 * @returns {string[]}
 */
export function visionFromNames(names) {
  /** @type {Set<string>} */
  const modes = new Set();
  for (const name of names ?? []) {
    for (const [mode, pattern] of NAME_VISION_PATTERNS) {
      if (pattern.test(String(name))) modes.add(mode);
    }
  }
  return [...modes];
}
