import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REQUIRED_FUNCTIONS,
  REQUIRED_VOCABULARY,
} from '@module/system-api-check.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
// Defines systemApi() and does not call it.
const DEFINITION = join('ui', 'system-api.js');

const CALL = /systemApi\(\)/g;
const MEMBER = /^\s*\.(\w+)\s*\.(\w+)/;
const VOCABULARY_KEY = /^\s*\.(\w+)/;
const DESTRUCTURING = /\{([^{}]*)\}\s*=\s*$/;

/**
 * Finds the API members the code reads through systemApi(). A use the scan
 * cannot read, such as `const api = systemApi()`, lands in `unknown`.
 *
 * @param {string} code
 * @returns {{ functions: string[], vocabulary: string[], unknown: string[] }}
 */
function scanApiUsage(code) {
  const functions = new Set();
  const vocabulary = new Set();
  const unknown = [];
  for (const { index } of code.matchAll(CALL)) {
    const rest = code.slice(index + 'systemApi()'.length);
    const member = MEMBER.exec(rest);
    if (!member) {
      unknown.push(code.slice(index, index + 40));
      continue;
    }
    const [match, namespace, name] = member;
    if (namespace !== 'import' || name !== 'vocabulary') {
      functions.add(`${namespace}.${name}`);
      continue;
    }
    const key = VOCABULARY_KEY.exec(rest.slice(match.length));
    const destructured = DESTRUCTURING.exec(code.slice(0, index));
    if (key) vocabulary.add(key[1]);
    else if (destructured) {
      for (const entry of destructured[1].split(',')) {
        const local = entry.split(':')[0].trim();
        if (local) vocabulary.add(local);
      }
    } else unknown.push(code.slice(index, index + 40));
  }
  return {
    functions: [...functions].sort(),
    vocabulary: [...vocabulary].sort(),
    unknown,
  };
}

/**
 * @returns {ReturnType<typeof scanApiUsage>}
 */
function usageInSrc() {
  const files = readdirSync(SRC, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.js') && file !== DEFINITION);
  const all = files.map((file) =>
    scanApiUsage(readFileSync(join(SRC, file), 'utf8'))
  );
  return {
    functions: [...new Set(all.flatMap((u) => u.functions))].sort(),
    vocabulary: [...new Set(all.flatMap((u) => u.vocabulary))].sort(),
    unknown: all.flatMap((u) => u.unknown),
  };
}

describe('scanApiUsage', () => {
  it('finds calls, vocabulary keys and destructured vocabulary', () => {
    const code = [
      'systemApi().ui.setButtonBusy(target, true);',
      'systemApi()',
      '  .import.createActor(data);',
      'if (systemApi().import.vocabulary.traditions.includes(key)) {}',
      'const { skills, spellCategories: categories } =',
      '  systemApi().import.vocabulary;',
    ].join('\n');

    expect(scanApiUsage(code)).toEqual({
      functions: ['import.createActor', 'ui.setButtonBusy'],
      vocabulary: ['skills', 'spellCategories', 'traditions'],
      unknown: [],
    });
  });

  it.each([
    'const api = systemApi();',
    'const vocabulary = systemApi().import.vocabulary;',
  ])('reports a use it cannot read: %s', (code) => {
    expect(scanApiUsage(code).unknown).toHaveLength(1);
  });
});

describe('the API members the check requires', () => {
  const usage = usageInSrc();

  it('come only from uses the scan can read', () => {
    expect(usage.unknown).toEqual([]);
  });

  it('are exactly the functions the code calls', () => {
    const required = Object.entries(REQUIRED_FUNCTIONS)
      .flatMap(([namespace, names]) => names.map((n) => `${namespace}.${n}`))
      .sort();

    expect(usage.functions).toEqual(required);
  });

  it('are exactly the vocabulary lists the code reads', () => {
    expect(usage.vocabulary).toEqual([...REQUIRED_VOCABULARY].sort());
  });
});
