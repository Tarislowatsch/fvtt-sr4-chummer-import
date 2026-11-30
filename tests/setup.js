import { vi } from 'vitest';

globalThis.foundry = {
  documents: { collections: {} },
};

globalThis.game = {
  i18n: {
    format: (key, params) => `${key}:${JSON.stringify(params ?? {})}`,
    localize: (key) => key,
  },
};

globalThis.ui = {
  notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
};
