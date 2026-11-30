import { CharacterImporterApp } from '@ui/character-importer-app.js';
import { XmlImporterApp } from '@ui/importer-app.js';
import { ENABLED_SOURCES, MODULE_ID } from '@module/module-id.js';

/**
 * @param {{ actor: Actor }} sheet
 * @param {HTMLElement} header
 * @returns {void}
 */
function addUpdateButton(sheet, header) {
  const button = document.createElement('a');
  button.classList.add('import-update-button');
  button.dataset.tooltip = game.i18n.localize(
    `${MODULE_ID}.characterImporter.updateTooltip`
  );
  button.innerHTML = '<i class="fas fa-file-import"></i>';
  button.addEventListener('click', () => {
    new CharacterImporterApp({ actor: sheet.actor }).render(true);
  });
  header.prepend(button);
}

/**
 * @param {HTMLElement | JQuery} html
 * @returns {HTMLElement | undefined}
 */
const rootOf = (html) => (html instanceof HTMLElement ? html : html?.[0]);

/**
 * @param {HTMLElement} root
 * @returns {HTMLElement | null}
 */
const headerOf = (root) =>
  root.querySelector('.header-actions') ??
  root.querySelector('.directory-header');

/**
 * Builds a hook that adds a GM-only button opening `App` to a directory,
 * before the `before` element if present, else at the end of the header.
 *
 * @param {object} options
 * @param {string} options.marker data attribute that marks the button
 * @param {string} options.icon
 * @param {string} options.labelKey
 * @param {new () => { render: (force: boolean) => unknown }} options.App
 * @param {string} [options.before] selector of the element to insert before
 * @returns {(app: Application, html: HTMLElement | JQuery) => void}
 */
function directoryButtonHook({ marker, icon, labelKey, App, before }) {
  return (_app, html) => {
    const root = rootOf(html);
    if (!game.user?.isGM || !root) return;
    if (root.querySelector(`[${marker}]`)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(marker, '');
    button.innerHTML = `<i class="fas ${icon}"></i> ${game.i18n.localize(
      labelKey
    )}`;
    button.addEventListener('click', () => new App().render(true));
    const anchor = before && root.querySelector(before);
    const header = headerOf(root);
    if (anchor) anchor.before(button);
    else if (header) header.append(button);
    else root.prepend(button);
  };
}

const addCharacterImportButton = directoryButtonHook({
  marker: 'data-sr4-character-import',
  icon: 'fa-user-plus',
  labelKey: `${MODULE_ID}.characterImporter.button`,
  App: CharacterImporterApp,
});

const addXmlImportButton = directoryButtonHook({
  marker: 'data-sr4-xml-import',
  icon: 'fa-file-import',
  labelKey: `${MODULE_ID}.importer.button`,
  App: XmlImporterApp,
  before: '[data-sr4-translate-pack]',
});

/**
 * @returns {void}
 */
function registerSettings() {
  game.settings.register(MODULE_ID, ENABLED_SOURCES, {
    scope: 'world',
    config: false,
    type: Array,
    default: [],
  });
  game.settings.registerMenu(MODULE_ID, 'xmlImporter', {
    name: `${MODULE_ID}.settings.xmlImporter.name`,
    label: `${MODULE_ID}.settings.xmlImporter.label`,
    hint: `${MODULE_ID}.settings.xmlImporter.hint`,
    icon: 'fas fa-file-import',
    type: XmlImporterApp,
    restricted: true,
  });
}

/**
 * @returns {void}
 */
export function registerImporterUi() {
  registerSettings();
  Hooks.on('sr4.renderCharacterSheetHeader', addUpdateButton);
  Hooks.on('renderActorDirectory', addCharacterImportButton);
  Hooks.on('renderCompendiumDirectory', addXmlImportButton);
}
