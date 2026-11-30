import { describe, it, expect } from 'vitest';
import {
  checkSystemApi,
  REQUIRED_API,
  REQUIRED_FUNCTIONS,
  REQUIRED_VOCABULARY,
  SYSTEM_ID,
} from '@module/system-api-check.js';
import { createSystemApiMock } from './helpers/system-api-mock.js';

const VOCABULARY = Object.fromEntries(
  REQUIRED_VOCABULARY.map((name) => [name, []])
);

/** @type {Record<string, Record<string, unknown>>} */
const NAMESPACES = Object.fromEntries(
  Object.entries(REQUIRED_FUNCTIONS).map(([namespace, names]) => [
    namespace,
    Object.fromEntries(names.map((name) => [name, () => {}])),
  ])
);
NAMESPACES.import.vocabulary = VOCABULARY;

const FUNCTION_PATHS = Object.entries(REQUIRED_FUNCTIONS).flatMap(
  ([namespace, names]) => names.map((name) => [namespace, name])
);

/**
 * @param {string | undefined} version
 * @param {object} [api]
 * @returns {{ system: { id: string, api?: object } }}
 */
const gameWith = (version, api = NAMESPACES) => ({
  system: {
    id: SYSTEM_ID,
    api: version === undefined ? undefined : { ...api, version },
  },
});

describe('checkSystemApi', () => {
  it('needs API 1.0.0', () => {
    expect(REQUIRED_API).toBe('1.0.0');
  });

  it('accepts the API mock of the system', () => {
    expect(
      checkSystemApi({ system: { id: SYSTEM_ID, api: createSystemApiMock() } })
    ).toEqual({ ok: true });
  });

  it.each([
    '1.0.0',
    '1.0.3',
    '1.0.10',
    '1.20.1',
    '1.1.0-rc.1',
    '1.0.1-beta',
    '1.0.0+build.5',
    '1.1.0-rc.1+build.2',
  ])('accepts API %s against the default requirement', (version) => {
    expect(checkSystemApi(gameWith(version))).toEqual({ ok: true });
  });

  it.each([
    ['1.14.2', '1.14.2'],
    ['1.14.3', '1.14.2'],
    ['1.15.0', '1.14.2'],
    ['10.2.0', '10.1.0'],
    ['1.1.0-rc.1', '1.1.0-rc.1'],
    ['1.1.0-rc.2', '1.1.0-rc.1'],
    ['1.1.0-rc.10', '1.1.0-rc.9'],
    ['1.1.0-rc.1.1', '1.1.0-rc.1'],
    ['1.1.0-rc', '1.1.0-1'],
    ['1.1.0-beta', '1.1.0-alpha'],
    ['1.1.0-b1', '1.1.0-a'],
    ['1.1.0-100', '1.1.0-20'],
    ['1.1.0-1b', '1.1.0-1a'],
    ['1.1.0-b', '1.1.0-a.1'],
    ['1.1.0', '1.1.0-rc.1'],
    ['1.1.0-9007199254740993', '1.1.0-9007199254740992'],
    ['1.1.0-100000000000000000001', '1.1.0-99999999999999999999'],
  ])('accepts API %s against %s', (version, required) => {
    expect(checkSystemApi(gameWith(version), required)).toEqual({ ok: true });
  });

  it.each([
    ['2.0.0', 'a newer major version'],
    ['2.20.0', 'a newer major version'],
    ['0.9.0', 'an older major version'],
    ['0.20.0', 'an older major version'],
    ['1.0.0-beta', 'a prerelease of the required version'],
    ['1.0.0-rc.1+build.2', 'a prerelease of the required version'],
    ['1.13', 'no semver'],
    ['v1.0.0', 'a prefix'],
    ['1.0.0beta', 'a suffix without separator'],
    ['01.0.0', 'a leading zero'],
    ['1.0.0-01', 'a numeric prerelease with a leading zero'],
    ['1.0.1-not a version!', 'invalid prerelease characters'],
    ['1.0.1-..', 'empty prerelease identifiers'],
    ['1.0.1+', 'empty build metadata'],
    ['1.14.1', 'older than 1.14.2', '1.14.2'],
    ['1.13.5', 'older than 1.14.2', '1.14.2'],
    ['1.14.1-rc.1', 'a prerelease older than 1.14.2', '1.14.2'],
    ['1.1.0-rc.1', 'an earlier prerelease', '1.1.0-rc.2'],
    ['1.1.0-rc.9', 'a numerically earlier prerelease', '1.1.0-rc.10'],
    ['1.1.0-rc', 'a shorter prerelease', '1.1.0-rc.1'],
    ['1.1.0-1', 'a numeric before an alphanumeric id', '1.1.0-rc'],
    ['1.1.0-alpha', 'an alphabetically earlier id', '1.1.0-beta'],
    ['1.1.0-a', 'an id ending in a digit compared as text', '1.1.0-b1'],
    ['1.1.0-1a', 'an id starting with a digit compared as text', '1.1.0-1b'],
    ['1.1.0-9', 'a numeric id before one starting with a digit', '1.1.0-1a'],
    ['1.1.0-20', 'a numerically smaller multi-digit id', '1.1.0-100'],
    ['1.1.0-1', 'a numeric id before the hyphen id', '1.1.0--'],
    [
      '1.1.0-9007199254740992',
      'a numeric id just below a large one',
      '1.1.0-9007199254740993',
    ],
  ])(
    'rejects API %s (%s) and reports it',
    (version, _label, required = REQUIRED_API) => {
      expect(checkSystemApi(gameWith(version), required)).toEqual({
        ok: false,
        found: version,
      });
    }
  );

  describe.each([
    ['missing', undefined],
    ['null', null],
    ['not a function', {}],
  ])('with a function that is %s', (_label, value) => {
    it.each(FUNCTION_PATHS)('rejects the API and names %s.%s', (ns, name) => {
      const api = { ...NAMESPACES, [ns]: { ...NAMESPACES[ns], [name]: value } };

      expect(checkSystemApi(gameWith('1.5.0', api))).toEqual({
        ok: false,
        found: '1.5.0',
        missing: [`${ns}.${name}`],
      });
    });
  });

  describe.each([
    ['missing', undefined],
    ['null', null],
    ['not an array', {}],
  ])('with a vocabulary list that is %s', (_label, value) => {
    it.each(REQUIRED_VOCABULARY)(
      'rejects the API and names import.vocabulary.%s',
      (name) => {
        const api = {
          ...NAMESPACES,
          import: {
            ...NAMESPACES.import,
            vocabulary: { ...VOCABULARY, [name]: value },
          },
        };

        expect(checkSystemApi(gameWith('1.5.0', api))).toEqual({
          ok: false,
          found: '1.5.0',
          missing: [`import.vocabulary.${name}`],
        });
      }
    );
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['not an object', 'import'],
    ['empty', {}],
  ])('names every member of a namespace that is %s', (_label, namespace) => {
    expect(
      checkSystemApi(gameWith('1.5.0', { ...NAMESPACES, import: namespace }))
    ).toEqual({
      ok: false,
      found: '1.5.0',
      missing: [
        'import.createActor',
        'import.importToPack',
        'import.syncActor',
        ...REQUIRED_VOCABULARY.map((name) => `import.vocabulary.${name}`),
      ],
    });
  });

  it('accepts a namespace that is a class with static members', () => {
    class Ui {
      static confirmDialog() {}
      static setButtonBusy() {}
    }

    expect(
      checkSystemApi(gameWith('1.5.0', { ...NAMESPACES, ui: Ui }))
    ).toEqual({ ok: true });
  });

  it('reports only the version when it does not fit', () => {
    expect(checkSystemApi(gameWith('2.0.0', {}))).toEqual({
      ok: false,
      found: '2.0.0',
    });
  });

  it.each([
    ['no API', gameWith(undefined)],
    ['an API without version', { system: { id: SYSTEM_ID, api: {} } }],
  ])('rejects %s', (_label, game) => {
    expect(checkSystemApi(game)).toEqual({ ok: false, found: '' });
  });

  it.each(['1.0', '', 'latest'])(
    'rejects instead of throwing for the invalid requirement %j',
    (required) => {
      expect(checkSystemApi(gameWith('1.0.0'), required)).toEqual({
        ok: false,
        found: '1.0.0',
      });
    }
  );

  it('rejects another system without looking at its API', () => {
    expect(
      checkSystemApi({ system: { id: 'dnd5e', api: { version: '1.13.0' } } })
    ).toEqual({ ok: false, found: '' });
    expect(checkSystemApi({})).toEqual({ ok: false, found: '' });
  });
});
