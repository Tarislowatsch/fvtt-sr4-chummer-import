import { TEMPLATES, renderTemplate } from '@ui/templates.js';

/**
 * @param {string} actorName
 * @param {import('@importer/character/import-report.js').ImportReport} report
 * @returns {Promise<void>}
 */
export async function whisperImportReport(actorName, report) {
  if (!report.size) return;
  const content = await renderTemplate(TEMPLATES.importReport, {
    title: game.i18n.format(
      'sr4-chummer-import.characterImporter.report.title',
      {
        name: actorName,
      }
    ),
    groups: report.groups().map(({ kind, entries }) => ({
      heading: game.i18n.localize(
        `sr4-chummer-import.characterImporter.report.${kind}`
      ),
      entries,
    })),
  });
  const gmIds = game.users.filter((user) => user.isGM).map((user) => user.id);
  await ChatMessage.create({
    content,
    whisper: [...new Set([...gmIds, game.user.id])],
  });
}
