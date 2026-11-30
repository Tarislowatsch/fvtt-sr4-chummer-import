import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: ['node_modules', 'dist', 'coverage', 'reports', '.stryker-tmp'],
  },

  js.configs.recommended,

  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        CONFIG: 'readonly',
        CONST: 'readonly',
        foundry: 'readonly',
        game: 'readonly',
        Hooks: 'readonly',
        ui: 'readonly',
        Actor: 'readonly',
        Item: 'readonly',
        Folder: 'readonly',
        ChatMessage: 'readonly',
      },
    },
    rules: {
      eqeqeq: 'error',
      'no-console': 'off',
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },

  {
    files: ['src/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[object.name="game"][property.name="sr4"]',
          message:
            'game.sr4 is no public API. Use game.system.api, which is versioned.',
        },
      ],
    },
  },
];
