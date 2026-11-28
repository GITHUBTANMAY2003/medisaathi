// ESLint flat config: Expo's rules + team guardrails (see ANTIGRAVITY_TEAM_RULES.md).
// Owner: Member 1. Changes need Member 1's approval.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

// Only files in src/services may import mock data or Firebase.
const restrictedImports = [
  'error',
  {
    patterns: [
      {
        group: ['**/services/mock', '**/services/mock/**', '**/mock/mock*'],
        message:
          'Only src/services may import mock data. Call a service function from src/services instead.',
      },
      {
        group: ['firebase', 'firebase/*', '@firebase/*'],
        message:
          'Only src/services may use Firebase (initialised once in src/services/firebase.ts). Call a service function instead.',
      },
    ],
  },
];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', '.expo/**', 'node_modules/**', 'android/**', 'ios/**', 'expo-env.d.ts'],
  },
  {
    rules: {
      'no-console': 'error',
      'no-restricted-imports': restrictedImports,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Services and the backend may log, and are the only places that may use mocks and Firebase.
    files: ['src/services/**', 'server/**'],
    rules: {
      'no-console': 'off',
      'no-restricted-imports': 'off',
    },
  },
  {
    // server/ is its own npm package (own package.json + tsconfig); its deps are not
    // installed at the root, so module resolution is checked by server's own tsc.
    files: ['server/**'],
    rules: {
      'import/no-unresolved': 'off',
    },
  },
  {
    // Node config files run outside the app.
    files: ['*.config.js'],
    languageOptions: {
      globals: { require: 'readonly', module: 'writable', __dirname: 'readonly' },
    },
  },
  // Must be last: turns off style rules that Prettier handles.
  prettierConfig,
]);
