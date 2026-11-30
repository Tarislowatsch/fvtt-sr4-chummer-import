import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TEMPLATES, renderTemplate } from '@ui/templates.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

describe('TEMPLATES', () => {
  it('points at the templates the module ships', () => {
    expect(TEMPLATES).toEqual({
      importer: 'modules/sr4-chummer-import/templates/importer.hbs',
      characterImporter:
        'modules/sr4-chummer-import/templates/character-importer.hbs',
      importReport: 'modules/sr4-chummer-import/templates/import-report.hbs',
    });
  });

  it.each(Object.entries(TEMPLATES))(
    'finds %s in templates/',
    (_name, path) => {
      const file = path.replace('modules/sr4-chummer-import/', '');
      expect(existsSync(`${ROOT}${file}`)).toBe(true);
    }
  );
});

describe('renderTemplate', () => {
  afterEach(() => {
    delete foundry.applications;
  });

  it('renders through Foundry', async () => {
    const render = vi.fn(async () => '<p>done</p>');
    foundry.applications = { handlebars: { renderTemplate: render } };

    const html = await renderTemplate(TEMPLATES.importReport, { a: 1 });

    expect(html).toBe('<p>done</p>');
    expect(render).toHaveBeenCalledWith(TEMPLATES.importReport, { a: 1 });
  });
});
