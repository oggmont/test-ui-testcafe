// ESLint (flat config): the test code runs in Node; functions passed to ClientFunction / Selector
// run in the browser, so browser globals are allowed too. `fixture` and `test` are TestCafe's.
const js = require('@eslint/js');
const globals = require('globals');
const prettier = require('eslint-config-prettier');

module.exports = [
  { ignores: ['node_modules/', 'reports/', 'stack/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser, fixture: 'readonly', test: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-console': 'off',
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
  { files: ['allurerc.mjs'], languageOptions: { sourceType: 'module' } },
  prettier,
];
