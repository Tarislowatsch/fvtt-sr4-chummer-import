import { describe, it, expect } from 'vitest';
import manifest from '../module.json' with { type: 'json' };

const PUBLIC_REPO = 'https://github.com/Tarislowatsch/fvtt-sr4-chummer-import';

describe('module.json', () => {
  it('points url, manifest and download at the public mirror', () => {
    expect(manifest.url).toBe(PUBLIC_REPO);
    expect(manifest.manifest).toBe(
      `${PUBLIC_REPO}/releases/latest/download/module.json`
    );
    expect(manifest.download).toBe(
      `${PUBLIC_REPO}/releases/download/v${manifest.version}/${manifest.id}.zip`
    );
  });

  it('needs the first system release with system API 1.0.0', () => {
    expect(manifest.relationships.systems).toEqual([
      {
        id: 'shadowrun4e',
        type: 'system',
        compatibility: { minimum: '1.31.0' },
      },
    ]);
  });

  it('loads the built script', () => {
    expect(manifest.esmodules).toEqual([`${manifest.id}.js`]);
  });
});
