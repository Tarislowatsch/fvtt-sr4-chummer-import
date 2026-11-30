// @ts-nocheck
import { TEMPLATES } from '@ui/templates.js';
import { MODULE_ID } from '@module/module-id.js';
import { extractCharacter } from '@importer/character/parse-character.js';
import { buildImportCharacter } from '@importer/character/build-character.js';
import { systemApi } from '@ui/system-api.js';
import { characterImage } from '@importer/mappers/character.js';
import { ImportReport } from '@importer/character/import-report.js';
import { whisperImportReport } from '@ui/import-report-message.js';
import { notifyError } from '@ui/notify.js';

/**
 * @typedef {import('@domains/import/actor-items.js').InvalidImportItem} InvalidImportItem
 * @typedef {import('@importer/character/import-report.js').ImportProblemKind} ImportProblemKind
 */

/**
 * A problem that createActor or syncActor of the system reports. The kind
 * after an optional field names the problem that carries it.
 *
 * @typedef {object} SyncProblem
 * @property {ImportProblemKind} kind
 * @property {string} [name]
 * @property {string} [message]
 * @property {string} [label] invalidItem
 * @property {boolean} [parentSkipped] invalidItem
 * @property {string} [step] syncFailed
 * @property {'ammo'|'mods'} [link] linkFailed
 * @property {string} [from] critterTypeChanged
 * @property {string} [to] critterTypeChanged
 */

/** @typedef {{ actor: Actor, problems: SyncProblem[] }} ImportOutcome */

/**
 * @param {InvalidImportItem} item
 * @returns {string}
 */
function invalidItemText(item) {
  const text = item.label ?? item.name;
  return item.parentSkipped
    ? game.i18n.format(
        'sr4-chummer-import.characterImporter.invalidItemParentSkipped',
        {
          item: text,
        }
      )
    : text;
}

export class CharacterImporterApp extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  /** @type {import('@importer/character/parse-character.js').ParsedCharacter | null} */
  #parsed = null;

  /** @type {Actor | null} */
  #targetActor = null;

  /** @type {boolean} */
  #busy = false;

  /**
   * @param {object} [options]
   * @param {Actor} [options.actor]
   */
  constructor(options = {}) {
    super(options);
    this.#targetActor = options.actor ?? null;
  }

  static DEFAULT_OPTIONS = {
    id: 'sr4-character-importer',
    window: {
      title: 'sr4-chummer-import.characterImporter.title',
      icon: 'fas fa-user-plus',
      resizable: true,
    },
    position: { width: 460, height: 'auto' },
    actions: {
      import: CharacterImporterApp.#onImport,
    },
  };

  /** @override */
  get title() {
    return this.#targetActor
      ? game.i18n.localize('sr4-chummer-import.characterImporter.updateTitle')
      : super.title;
  }

  static PARTS = {
    form: {
      template: TEMPLATES.characterImporter,
    },
  };

  /** @override */
  async _prepareContext() {
    const c = this.#parsed?.character;
    const isUpdate = Boolean(this.#targetActor);
    const hint = isUpdate
      ? game.i18n.format('sr4-chummer-import.characterImporter.updateHint', {
          name: this.#targetActor.name,
        })
      : game.i18n.localize('sr4-chummer-import.characterImporter.hint');
    const importLabel = game.i18n.localize(
      isUpdate
        ? 'sr4-chummer-import.characterImporter.updateButton'
        : 'sr4-chummer-import.characterImporter.import'
    );

    if (!c) return { hasData: false, hint, importLabel };

    const attributes = c.attributes ?? {};
    return {
      hasData: true,
      hint,
      importLabel,
      name: c.name,
      metatype: c.metatype,
      attributes: Object.entries(attributes).map(([key, value]) => ({
        key,
        value,
      })),
      itemCount: Object.values(this.#parsed.items ?? {}).reduce(
        (sum, list) => sum + list.length,
        0
      ),
      skillCount: (this.#parsed.skills ?? []).length,
      portrait: characterImage(c) || null,
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element
      .querySelector('[data-file]')
      ?.addEventListener('change', this.#onFileSelected.bind(this));
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async #onFileSelected(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      this.#parsed = extractCharacter(await file.text());
    } catch (err) {
      this.#parsed = null;
      notifyError('sr4-chummer-import.characterImporter.parseError', err, {
        file: file.name,
      });
    }
    await this.render();
  }

  /**
   * @returns {Promise<ImportOutcome | null>} `null` when nothing was created.
   */
  async #create() {
    const { actor, problems } = await systemApi().import.createActor(
      buildImportCharacter(this.#parsed),
      { module: MODULE_ID, renderSheet: true }
    );
    return actor ? { actor, problems } : null;
  }

  /**
   * @returns {Promise<ImportOutcome | null>} `null` when the sync was cancelled.
   */
  async #update() {
    const actor = this.#targetActor;
    const result = await systemApi().import.syncActor(
      actor,
      buildImportCharacter(this.#parsed),
      { module: MODULE_ID }
    );
    return result.cancelled ? null : { actor, problems: result.problems };
  }

  /**
   * @this {CharacterImporterApp}
   * @param {Event} _event
   * @param {HTMLElement} target
   * @returns {Promise<void>}
   */
  static async #onImport(_event, target) {
    if (!this.#parsed || this.#busy) return;
    this.#busy = true;
    systemApi().ui.setButtonBusy(target, true);

    const isUpdate = Boolean(this.#targetActor);
    try {
      let outcome;
      try {
        outcome = await (isUpdate ? this.#update() : this.#create());
      } catch (err) {
        notifyError(
          isUpdate
            ? 'sr4-chummer-import.characterImporter.updateError'
            : 'sr4-chummer-import.characterImporter.createError',
          err
        );
        return;
      }
      if (!outcome) return;

      await CharacterImporterApp.#finish(
        outcome,
        isUpdate
          ? 'sr4-chummer-import.characterImporter.updateSuccess'
          : 'sr4-chummer-import.characterImporter.success'
      );
      this.close();
    } finally {
      this.#busy = false;
      systemApi().ui.setButtonBusy(target, false);
    }
  }

  /**
   * @param {SyncProblem} problem
   * @param {ImportReport} report
   */
  static #reportProblem(problem, report) {
    const { i18n } = game;
    switch (problem.kind) {
      case 'invalidItem':
        report.add('invalidItem', invalidItemText(problem));
        return;
      case 'syncFailed':
        report.add(
          'syncFailed',
          i18n.localize(
            `sr4-chummer-import.characterImporter.report.syncStep.${problem.step}`
          ),
          problem.message
        );
        return;
      case 'linkFailed':
        report.add(
          'linkFailed',
          i18n.localize(
            `sr4-chummer-import.characterImporter.report.${problem.link === 'ammo' ? 'ammoNotLinked' : 'modsNotLinked'}`
          ),
          problem.message
        );
        return;
      case 'critterTypeChanged':
        report.add(
          'critterTypeChanged',
          problem.name,
          `${problem.from} → ${problem.to}`
        );
        return;
      case 'linkedStepFailed':
        report.add('linkedStepFailed', '', problem.message);
        return;
      default:
        report.add(problem.kind, problem.name, problem.message);
    }
  }

  /**
   * @param {ImportOutcome} outcome
   * @param {string} successKey
   * @returns {Promise<void>}
   */
  static async #finish({ actor, problems }, successKey) {
    const report = new ImportReport();
    for (const problem of problems) {
      CharacterImporterApp.#reportProblem(problem, report);
    }
    try {
      await whisperImportReport(actor.name, report);
    } catch (err) {
      console.error(err);
    }
    const { i18n } = game;
    const name = actor.name;
    if (problems.some((problem) => problem.kind === 'linkedStepFailed')) {
      ui.notifications.warn(
        i18n.format('sr4-chummer-import.characterImporter.incomplete', { name })
      );
      return;
    }
    const message = i18n.format(successKey, { name });
    ui.notifications.info(
      report.size
        ? `${message} ${i18n.format('sr4-chummer-import.characterImporter.problemsInChat', { count: report.size })}`
        : message
    );
  }
}
