// @ts-nocheck
import { TEMPLATES } from '@ui/templates.js';
import { ENABLED_SOURCES, MODULE_ID } from '@module/module-id.js';
import { extractRecords } from '@importer/xml/parse-xml.js';
import { buildImportGroups, buildTypeTree } from '@importer/pack/grouping.js';
import { systemApi } from '@ui/system-api.js';
import { trimmed } from '@importer/mappers/helpers.js';
import { notifyError } from '@ui/notify.js';

/**
 * @typedef {import('@importer/pack/grouping.js').ImportGroup} ImportGroup
 * @typedef {{ created: number, updated: number, skipped: number, invalid: number }} ImportTotals
 */

/**
 * @param {ImportGroup} group
 * @returns {object[]}
 */
function importEntriesOf(group) {
  return group.records.map((record) => ({
    ...group.toImport(record),
    key: trimmed(record.id),
  }));
}

/**
 * @param {ImportGroup[]} groups
 * @returns {Array<ImportGroup[]>}
 */
function groupsByPack(groups) {
  const byPack = new Map();
  for (const group of groups) {
    const packGroups = byPack.get(group.compendiumName);
    if (packGroups) packGroups.push(group);
    else byPack.set(group.compendiumName, [group]);
  }
  return [...byPack.values()];
}

/**
 * @param {ImportGroup[]} groups
 * @returns {number}
 */
function recordCount(groups) {
  return groups.reduce((sum, { records }) => sum + records.length, 0);
}

// Workaround: browsers clear an <input type="file">'s files when it's re-created by render().
/**
 * @param {HTMLInputElement | null | undefined} input
 * @param {File[]} files
 */
function restoreSelectedFiles(input, files) {
  if (!input || files.length === 0) return;
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  input.files = transfer.files;
}

/**
 * @param {string} name
 * @returns {Promise<string|null>}
 */
async function getOrCreateFolder(name) {
  const existing = game.folders.find(
    (f) => f.type === 'Compendium' && f.name === name && !f.folder
  );
  if (existing) return existing.id;
  const folder = await Folder.create({ name, type: 'Compendium' });
  return folder?.id ?? null;
}

/**
 * @param {string} name
 * @param {string} label
 * @param {string|null} [folderId]
 * @returns {Promise<CompendiumCollection>}
 */
async function getOrCreatePack(name, label, folderId = null) {
  let pack = game.packs.get(`world.${name}`);
  if (!pack) {
    pack =
      await foundry.documents.collections.CompendiumCollection.createCompendium(
        { type: 'Item', label, name, package: 'world' }
      );
  }
  if (folderId && pack.folder?.id !== folderId) {
    await pack.configure({ folder: folderId });
  }
  return pack;
}

/**
 * @returns {Promise<boolean>}
 */
function confirmUpdate() {
  return systemApi().ui.confirmDialog({
    window: {
      title: game.i18n.localize('sr4-chummer-import.importer.updateExisting'),
    },
    content: `<p>${game.i18n.localize('sr4-chummer-import.importer.updateExistingConfirm')}</p>`,
  });
}

/**
 * @param {ImportTotals} totals
 */
function notifyResult({ created, updated, skipped, invalid }) {
  ui.notifications.info(
    game.i18n.format('sr4-chummer-import.importer.result', {
      created,
      updated,
      skipped,
    })
  );
  if (invalid) {
    ui.notifications.warn(
      game.i18n.format('sr4-chummer-import.importer.invalidItems', {
        count: invalid,
      })
    );
  }
}

export class XmlImporterApp extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  /** @type {ImportGroup[]} */
  #groups = [];

  /** @type {string[]} */
  #availableSources = [];

  /** @type {Set<string>} */
  #enabledSources = new Set();

  /** @type {boolean} */
  #importing = false;

  /** @type {import('@domains/translation/parse-name-translations.js').TranslationData | null} */
  #translationData = null;

  /** @type {File[]} */
  #selectedFiles = [];

  /** @type {File | null} */
  #selectedTranslationFile = null;

  /** @type {string | null} */
  #translationLang = null;

  /** @type {string} */
  #referencePackId = '';

  /** @type {Map<string, import('@domains/translation/reference-pack-translation.js').GuidTranslation> | null} */
  #guidMap = null;

  static DEFAULT_OPTIONS = {
    id: 'sr4-xml-importer',
    window: {
      title: 'sr4-chummer-import.importer.title',
      icon: 'fas fa-file-import',
      resizable: true,
    },
    position: { width: 640, height: 720 },
    actions: {
      import: XmlImporterApp.#onImport,
      translateExisting: XmlImporterApp.#onTranslateExisting,
    },
  };

  static PARTS = {
    form: {
      template: TEMPLATES.importer,
      scrollable: ['', '.preview'],
    },
  };

  /** @override */
  async _prepareContext() {
    const filtered = this.#groups.filter((g) =>
      this.#enabledSources.has(g.source)
    );
    return {
      types: buildTypeTree(filtered),
      hasData: filtered.some((g) => g.records.length > 0),
      sources: this.#availableSources.map((code) => ({
        code,
        enabled: this.#enabledSources.has(code),
      })),
      hasSources: this.#availableSources.length > 0,
      translationData: Boolean(this.#translationData),
      translationCount: this.#translationData?.names.size ?? 0,
      translationLang: this.#translationLang ?? '',
      referencePacks: game.packs
        .filter(
          (p) =>
            p.metadata.type === 'Item' && p.metadata.packageType === 'world'
        )
        .map((p) => ({
          id: p.collection,
          label: p.metadata.label,
          selected: p.collection === this.#referencePackId,
        })),
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender?.(context, options);

    const filesInput = this.element.querySelector('[data-files]');
    filesInput?.addEventListener('change', this.#onFilesSelected.bind(this));
    restoreSelectedFiles(filesInput, this.#selectedFiles);

    const translationInput = this.element.querySelector(
      '[data-translation-file]'
    );
    translationInput?.addEventListener(
      'change',
      this.#onTranslationFileSelected.bind(this)
    );
    restoreSelectedFiles(
      translationInput,
      this.#selectedTranslationFile ? [this.#selectedTranslationFile] : []
    );

    const translationLangInput = this.element.querySelector(
      '[data-translation-lang]'
    );
    translationLangInput?.addEventListener('change', (event) => {
      this.#translationLang = systemApi().translation.normalizeLang(
        event.target.value
      );
    });

    const referencePackSelect = this.element.querySelector(
      '[data-reference-pack]'
    );
    referencePackSelect?.addEventListener(
      'change',
      this.#onReferencePackSelected.bind(this)
    );

    const el = this.element;

    for (const cb of el.querySelectorAll('[data-source-filter]')) {
      cb.addEventListener('change', () => {
        if (cb.checked) {
          this.#enabledSources.add(cb.dataset.sourceFilter);
        } else {
          this.#enabledSources.delete(cb.dataset.sourceFilter);
        }
        this.render();
      });
    }

    for (const toggle of el.querySelectorAll('[data-type-toggle]')) {
      toggle.addEventListener('change', () => {
        const typeId = toggle.dataset.typeToggle;
        for (const sub of el.querySelectorAll(
          `[data-subcat-toggle][data-type="${typeId}"]`
        )) {
          sub.checked = toggle.checked;
          sub.indeterminate = false;
        }
        for (const cb of el.querySelectorAll(
          `[data-group][data-type="${typeId}"]`
        )) {
          if (!cb.disabled) cb.checked = toggle.checked;
        }
      });
    }

    for (const toggle of el.querySelectorAll('[data-subcat-toggle]')) {
      toggle.addEventListener('change', () => {
        const subcatId = toggle.dataset.subcatToggle;
        for (const cb of el.querySelectorAll(`[data-subcat="${subcatId}"]`)) {
          if (!cb.disabled) cb.checked = toggle.checked;
        }
        this.#refreshTypeToggle(toggle.dataset.type);
      });
    }

    for (const cb of el.querySelectorAll('[data-group]')) {
      cb.addEventListener('change', () => {
        if (cb.dataset.subcat) this.#refreshSubcatToggle(cb.dataset.subcat);
        this.#refreshTypeToggle(cb.dataset.type);
      });
    }
  }

  /**
   * @param {string} subcatId
   */
  #refreshSubcatToggle(subcatId) {
    this.#refreshToggle(
      `[data-subcat-toggle="${subcatId}"]`,
      `[data-subcat="${subcatId}"]:not(:disabled)`
    );
  }

  /**
   * @param {string} typeId
   */
  #refreshTypeToggle(typeId) {
    this.#refreshToggle(
      `[data-type-toggle="${typeId}"]`,
      `[data-group][data-type="${typeId}"]:not(:disabled)`
    );
  }

  /**
   * @param {string} toggleSelector
   * @param {string} childSelector
   */
  #refreshToggle(toggleSelector, childSelector) {
    const toggle = this.element.querySelector(toggleSelector);
    if (!toggle) return;
    const siblings = [...this.element.querySelectorAll(childSelector)];
    const checked = siblings.filter((s) => s.checked).length;
    toggle.checked = checked > 0;
    toggle.indeterminate = checked > 0 && checked < siblings.length;
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async #onFilesSelected(event) {
    const files = [...(event.target.files ?? [])];
    if (files.length === 0) return;
    this.#selectedFiles = files;

    /** @type {Record<string, Array<Record<string, unknown>>>} */
    const aggregated = {};
    for (const file of files) {
      try {
        const records = extractRecords(await file.text());
        for (const [tag, entries] of Object.entries(records)) {
          aggregated[tag] = (aggregated[tag] ?? []).concat(entries);
        }
      } catch (err) {
        notifyError('sr4-chummer-import.importer.parseError', err, {
          file: file.name,
        });
      }
    }

    this.#groups = buildImportGroups(aggregated);
    this.#availableSources = [
      ...new Set(this.#groups.map((g) => g.source)),
    ].sort();

    const saved = game.settings.get(MODULE_ID, ENABLED_SOURCES);
    if (saved.length > 0) {
      const available = new Set(this.#availableSources);
      this.#enabledSources = new Set(saved.filter((s) => available.has(s)));
    } else {
      this.#enabledSources = new Set(this.#availableSources);
    }

    await this.render();
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async #onTranslationFileSelected(event) {
    const file = event.target.files?.[0];
    this.#selectedTranslationFile = file ?? null;
    if (!file) {
      this.#translationData = null;
      this.#translationLang = null;
      await this.render();
      return;
    }

    this.#translationLang = systemApi().translation.detectLanguage(file.name);
    if (!this.#translationLang) {
      ui.notifications.warn(
        game.i18n.format('sr4-chummer-import.importer.translationLangUnknown', {
          file: file.name,
        })
      );
    }

    try {
      this.#translationData = systemApi().translation.parse(await file.text());
      ui.notifications.info(
        game.i18n.format('sr4-chummer-import.importer.translationLoaded', {
          count: this.#translationData.names.size,
          file: file.name,
        })
      );
    } catch (err) {
      notifyError(
        'sr4-chummer-import.importer.translationParseError',
        err,
        { file: file.name },
        'warn'
      );
      this.#translationData = null;
    }

    await this.render();
  }

  /**
   * @this {XmlImporterApp}
   * @returns {Promise<void>}
   */
  static async #onTranslateExisting() {
    await systemApi().translation.openTranslateDialog(
      this.#translationData && this.#translationLang
        ? {
            file: this.#selectedTranslationFile,
            translations: this.#translationData,
            lang: this.#translationLang,
          }
        : undefined
    );
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async #onReferencePackSelected(event) {
    this.#referencePackId = event.target.value ?? '';
    const pack = this.#referencePackId
      ? game.packs.get(this.#referencePackId)
      : null;
    if (!pack) {
      this.#guidMap = null;
      return;
    }

    this.#guidMap = await systemApi().translation.loadReferencePack(pack);
    ui.notifications.info(
      game.i18n.format('sr4-chummer-import.importer.referencePackLoaded', {
        count: this.#guidMap.size,
        pack: pack.metadata.label,
      })
    );
  }

  /** @returns {ImportGroup[]} */
  #selectedGroups() {
    const checked = new Set(
      [...this.element.querySelectorAll('[data-group]:checked')].map(
        (input) => input.dataset.group
      )
    );
    return this.#groups.filter(
      (group) => checked.has(group.id) && group.records.length > 0
    );
  }

  /**
   * @param {ImportGroup[]} selected
   * @param {{ updateExisting: boolean, skipDuplicates: boolean }} options
   * @param {(percent: number) => void} onProgress
   * @returns {Promise<ImportTotals>}
   */
  async #importPacks(selected, options, onProgress) {
    /** @type {ImportTotals} */
    const totals = { created: 0, updated: 0, skipped: 0, invalid: 0 };
    const total = recordCount(selected);
    let processed = 0;
    onProgress(0);

    /** @type {Map<string, string|null>} */
    const folderIds = new Map();
    const itemNames = [];
    try {
      for (const groups of groupsByPack(selected)) {
        const [group] = groups;
        if (!folderIds.has(group.typeLabel)) {
          folderIds.set(
            group.typeLabel,
            await getOrCreateFolder(group.typeLabel)
          );
        }
        const pack = await getOrCreatePack(
          group.compendiumName,
          group.compendiumLabel,
          folderIds.get(group.typeLabel)
        );

        const result = await systemApi().import.importToPack(
          pack,
          groups.flatMap(importEntriesOf),
          {
            ...options,
            translations: this.#translationData,
            lang: this.#translationLang,
            referenceNames: this.#guidMap,
          }
        );
        totals.created += result.created;
        totals.updated += result.updated;
        totals.skipped += result.skipped;
        totals.invalid += result.problems.length;
        itemNames.push(...result.itemNames);
        processed += recordCount(groups);
        // Selected groups all have records, so total > 0 here.
        onProgress(Math.round((processed / total) * 100));
      }
    } catch (err) {
      // Not a finally: a failing register must not hide the original error.
      await systemApi().itemNames.register(itemNames).catch(console.error);
      throw err;
    }
    await systemApi().itemNames.register(itemNames);
    return totals;
  }

  /**
   * @this {XmlImporterApp}
   * @returns {Promise<void>}
   */
  static async #onImport() {
    if (this.#importing) return;

    if (this.#translationData && !this.#translationLang) {
      ui.notifications.error(
        game.i18n.format('sr4-chummer-import.importer.translationLangUnknown', {
          file: this.#selectedTranslationFile?.name ?? '',
        })
      );
      return;
    }

    const updateExisting =
      this.element.querySelector('[data-update-existing]')?.checked ?? false;
    if (updateExisting && !(await confirmUpdate())) return;

    this.#importing = true;

    // Looked up after the dialog, not taken from the click: a render while the
    // dialog is open replaces the button. setButtonBusy has no label, so the
    // percentage is written here.
    const button = this.element.querySelector('[data-action="import"]');
    const originalLabel = button?.innerHTML;
    const setProgress = (percent) => {
      if (!button) return;
      button.disabled = true;
      button.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${game.i18n.format(
        'sr4-chummer-import.importer.importing',
        { percent }
      )}`;
    };

    try {
      await game.settings.set(MODULE_ID, ENABLED_SOURCES, [
        ...this.#enabledSources,
      ]);
      const skipDuplicates =
        this.element.querySelector('[name="skipDuplicates"]')?.checked ?? true;
      notifyResult(
        await this.#importPacks(
          this.#selectedGroups(),
          { updateExisting, skipDuplicates },
          setProgress
        )
      );
    } catch (err) {
      notifyError('sr4-chummer-import.importer.importError', err);
    } finally {
      this.#importing = false;
      if (button) {
        button.disabled = false;
        button.innerHTML = originalLabel;
      }
    }
  }
}
