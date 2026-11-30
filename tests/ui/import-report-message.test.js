// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { compileTemplate } from '../helpers/templates.js';

const renderTemplateMock = vi.fn();

vi.mock('@ui/templates.js', async (importOriginal) => ({
  ...(await importOriginal()),
  renderTemplate: (...args) => renderTemplateMock(...args),
}));

import { TEMPLATES } from '@ui/templates.js';
import { ImportReport } from '@importer/character/import-report.js';
import { whisperImportReport } from '@ui/import-report-message.js';

const reportTemplate = await compileTemplate('import-report.hbs');

/**
 * The HTML of the one report the test rendered.
 *
 * @returns {Promise<string>}
 */
function renderedContent() {
  expect(renderTemplateMock).toHaveBeenCalledOnce();
  return renderTemplateMock.mock.results[0].value;
}

/**
 * @returns {Promise<HTMLElement>}
 */
async function renderedReport() {
  const root = document.createElement('div');
  root.innerHTML = await renderedContent();
  return root;
}

/**
 * @param {Element} el
 * @returns {string}
 */
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

beforeEach(() => {
  renderTemplateMock
    .mockReset()
    .mockImplementation(async (_path, data) => reportTemplate(data));
  globalThis.ChatMessage = { create: vi.fn() };
  Object.assign(globalThis.game, {
    user: { id: 'gm1', isGM: true },
    users: [
      { id: 'gm1', isGM: true },
      { id: 'player', isGM: false },
      { id: 'gm2', isGM: true },
    ],
  });
});

afterEach(() => {
  delete globalThis.ChatMessage;
  delete globalThis.game.user;
});

describe('whisperImportReport', () => {
  it('posts nothing for an empty report', async () => {
    await whisperImportReport('Test Runner', new ImportReport());

    expect(renderTemplateMock).not.toHaveBeenCalled();
    expect(ChatMessage.create).not.toHaveBeenCalled();
  });

  it('renders the grouped problems with localized headings', async () => {
    const report = new ImportReport();
    report.add('linkedActorFailed', 'Testdrohne', 'locked');
    report.add('invalidItem', 'Testwaffe');

    await whisperImportReport('Test Runner', report);

    expect(renderTemplateMock).toHaveBeenCalledWith(TEMPLATES.importReport, {
      title:
        'sr4-chummer-import.characterImporter.report.title:{"name":"Test Runner"}',
      groups: [
        {
          heading: 'sr4-chummer-import.characterImporter.report.invalidItem',
          entries: [{ name: 'Testwaffe', message: '' }],
        },
        {
          heading:
            'sr4-chummer-import.characterImporter.report.linkedActorFailed',
          entries: [{ name: 'Testdrohne', message: 'locked' }],
        },
      ],
    });
  });

  it('shows title, headings, names and messages in the shipped template', async () => {
    const report = new ImportReport();
    report.add('linkedActorFailed', 'Testdrohne', 'locked');
    report.add('invalidItem', 'Testwaffe');
    report.add('invalidItem', '', 'no name');

    await whisperImportReport('Test Runner', report);

    const root = await renderedReport();
    expect(text(root.querySelector('.report-title'))).toBe(
      'sr4-chummer-import.characterImporter.report.title:{"name":"Test Runner"}'
    );
    expect(
      [...root.querySelectorAll('.report-group')].map((group) => [
        text(group.querySelector('.report-heading')),
        [...group.querySelectorAll('.report-entry')].map(text),
      ])
    ).toEqual([
      [
        'sr4-chummer-import.characterImporter.report.invalidItem',
        ['Testwaffe', 'no name'],
      ],
      [
        'sr4-chummer-import.characterImporter.report.linkedActorFailed',
        ['Testdrohne: locked'],
      ],
    ]);
  });

  it('escapes markup in actor names, item names and messages', async () => {
    const report = new ImportReport();
    report.add('invalidItem', '<b>Testwaffe</b>', '<i>locked</i>');

    await whisperImportReport('<img src=x>', report);

    const root = await renderedReport();
    expect(root.querySelector('b, i, img')).toBeNull();
    expect(text(root.querySelector('.report-title'))).toContain('<img src=x>');
    expect(text(root.querySelector('.report-entry'))).toBe(
      '<b>Testwaffe</b>: <i>locked</i>'
    );
  });

  it('whispers the rendered report to all GMs', async () => {
    const report = new ImportReport();
    report.add('invalidItem', 'Testwaffe');

    await whisperImportReport('Test Runner', report);

    expect(ChatMessage.create).toHaveBeenCalledWith({
      content: await renderedContent(),
      whisper: ['gm1', 'gm2'],
    });
  });

  it('also whispers to a player who ran the import', async () => {
    game.user = { id: 'player', isGM: false };
    const report = new ImportReport();
    report.add('invalidItem', 'Testwaffe');

    await whisperImportReport('Test Runner', report);

    const [[{ whisper }]] = ChatMessage.create.mock.calls;
    expect(whisper).toEqual(['gm1', 'gm2', 'player']);
  });
});
