// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { importerInstances, CharacterImporterApp, XmlImporterApp } = vi.hoisted(
  () => {
    const instances = [];
    const appClass = (name) =>
      class {
        constructor(options) {
          this.app = name;
          this.options = options;
          this.render = vi.fn();
          instances.push(this);
        }
      };
    return {
      importerInstances: instances,
      CharacterImporterApp: appClass('character'),
      XmlImporterApp: appClass('xml'),
    };
  }
);

vi.mock('@ui/character-importer-app.js', () => ({
  CharacterImporterApp,
}));
vi.mock('@ui/importer-app.js', () => ({ XmlImporterApp }));

import { registerImporterUi } from '@ui/register.js';

/** @type {Map<string, Function>} */
let handlers;

beforeEach(() => {
  handlers = new Map();
  globalThis.Hooks = { on: vi.fn((name, fn) => handlers.set(name, fn)) };
  game.settings = { register: vi.fn(), registerMenu: vi.fn() };
  game.user = { isGM: true };
  importerInstances.length = 0;
  registerImporterUi();
});

afterEach(() => {
  delete globalThis.Hooks;
  delete game.settings;
  delete game.user;
});

/**
 * @param {string} [inner]
 * @returns {HTMLElement}
 */
function directory(inner = '<header class="directory-header"></header>') {
  const root = document.createElement('section');
  root.innerHTML = inner;
  return root;
}

describe('registerImporterUi – settings', () => {
  it('keeps the enabled sources per world, hidden from the settings', () => {
    expect(game.settings.register).toHaveBeenCalledWith(
      'sr4-chummer-import',
      'enabledSources',
      { scope: 'world', config: false, type: Array, default: [] }
    );
  });

  it('opens the XML importer from the settings for GMs only', () => {
    expect(game.settings.registerMenu).toHaveBeenCalledWith(
      'sr4-chummer-import',
      'xmlImporter',
      {
        name: 'sr4-chummer-import.settings.xmlImporter.name',
        label: 'sr4-chummer-import.settings.xmlImporter.label',
        hint: 'sr4-chummer-import.settings.xmlImporter.hint',
        icon: 'fas fa-file-import',
        type: XmlImporterApp,
        restricted: true,
      }
    );
  });
});

describe('registerImporterUi – character sheet header', () => {
  /**
   * @returns {HTMLElement}
   */
  function header() {
    const el = document.createElement('header');
    el.innerHTML = '<button class="header-control"></button>';
    return el;
  }

  it('prepends the update button synchronously', () => {
    const el = header();

    handlers.get('sr4.renderCharacterSheetHeader')({ actor: {} }, el);

    const button = el.firstElementChild;
    expect(button.classList).toContain('import-update-button');
    expect(button.dataset.tooltip).toBe(
      'sr4-chummer-import.characterImporter.updateTooltip'
    );
    expect(button.querySelector('i.fas.fa-file-import')).not.toBeNull();
  });

  it('opens the character importer for the sheet actor on click', () => {
    const actor = { name: 'Runner' };
    const el = header();

    handlers.get('sr4.renderCharacterSheetHeader')({ actor }, el);
    el.querySelector('.import-update-button').click();

    expect(importerInstances).toHaveLength(1);
    expect(importerInstances[0]).toMatchObject({
      app: 'character',
      options: { actor },
    });
    expect(importerInstances[0].render).toHaveBeenCalledWith(true);
  });
});

describe.each([
  [
    'renderActorDirectory',
    '[data-sr4-character-import]',
    'sr4-chummer-import.characterImporter.button',
    'fa-user-plus',
    'character',
  ],
  [
    'renderCompendiumDirectory',
    '[data-sr4-xml-import]',
    'sr4-chummer-import.importer.button',
    'fa-file-import',
    'xml',
  ],
])('registerImporterUi – %s', (hook, selector, label, icon, app) => {
  const render = (root) => handlers.get(hook)({}, root);

  it('adds the import button to the directory header', () => {
    const root = directory();

    render(root);

    const button = root.querySelector(`.directory-header > ${selector}`);
    expect(button.type).toBe('button');
    expect(button.textContent.trim()).toBe(label);
    expect(button.querySelector(`i.fas.${icon}`)).not.toBeNull();
  });

  it('prefers the header actions', () => {
    const root = directory(
      '<header class="directory-header"><div class="header-actions"></div></header>'
    );

    render(root);

    expect(root.querySelector(`.header-actions > ${selector}`)).not.toBeNull();
  });

  it('puts the button first without a header', () => {
    const root = directory('<ol></ol>');

    render(root);

    expect(root.firstElementChild.matches(selector)).toBe(true);
  });

  it('accepts a jQuery-wrapped directory', () => {
    const root = directory();

    render([root]);

    expect(root.querySelector(selector)).not.toBeNull();
  });

  it('ignores a render without an element', () => {
    expect(() => handlers.get(hook)({}, undefined)).not.toThrow();
  });

  it('adds the button only once on re-render', () => {
    const root = directory();

    render(root);
    render(root);

    expect(root.querySelectorAll(selector)).toHaveLength(1);
  });

  it('marks the button with an empty data attribute', () => {
    const root = directory();

    render(root);

    const button = root.querySelector(selector);
    expect(button.getAttributeNames().filter((n) => n !== 'type')).toEqual([
      selector.slice(1, -1),
    ]);
    expect(button.getAttribute(selector.slice(1, -1))).toBe('');
  });

  it.each([
    ['before a user is known', null],
    ['to players', { isGM: false }],
  ])('shows no button %s', (_label, user) => {
    game.user = user;
    const root = directory();

    render(root);

    expect(root.querySelector(selector)).toBeNull();
  });

  it('opens the importer on click', () => {
    const root = directory();

    render(root);
    root.querySelector(selector).click();

    expect(importerInstances).toHaveLength(1);
    expect(importerInstances[0].app).toBe(app);
    expect(importerInstances[0].options).toBeUndefined();
    expect(importerInstances[0].render).toHaveBeenCalledWith(true);
  });
});

describe('registerImporterUi – compendium directory next to the system buttons', () => {
  it('puts the XML import button before the system translate button', () => {
    const root = directory(
      '<header class="directory-header"><button data-create></button><button data-sr4-translate-pack></button><button data-sr4-purge-packs></button></header>'
    );

    handlers.get('renderCompendiumDirectory')({}, root);

    const order = [...root.querySelector('.directory-header').children].map(
      (el) => el.getAttributeNames().find((name) => name.startsWith('data-'))
    );
    expect(order).toEqual([
      'data-create',
      'data-sr4-xml-import',
      'data-sr4-translate-pack',
      'data-sr4-purge-packs',
    ]);
  });
});
