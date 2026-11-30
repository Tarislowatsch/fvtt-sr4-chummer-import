import { MODULE_ID } from '@module/module-id.js';

/**
 * @param {string} file
 * @returns {string}
 */
const templatePath = (file) => `modules/${MODULE_ID}/templates/${file}`;

export const TEMPLATES = Object.freeze({
  importer: templatePath('importer.hbs'),
  characterImporter: templatePath('character-importer.hbs'),
  importReport: templatePath('import-report.hbs'),
});

/**
 * @param {string} path
 * @param {object} data
 * @returns {Promise<string>}
 */
export async function renderTemplate(path, data) {
  return foundry.applications.handlebars.renderTemplate(path, data);
}
