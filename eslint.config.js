// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

/*
 * Module boundaries (BUILD_PLAN.md §3.1)
 *   src/engine/  may import nothing outside src/engine/
 *   src/bots/    may import only src/engine/ (and itself)
 *
 * Enforced with no-restricted-imports regex patterns. A relative import climbs
 * out of a module when it has more "../" segments than the file's depth inside
 * that module, so one config block is generated per depth.
 * Test files may additionally import vitest and fast-check.
 */
const MAX_DEPTH = 6;
const TEST_FILES = ['**/*.test.ts', '**/*.test.tsx'];
const TEST_PACKAGES = ['vitest', 'fast-check'];

/** Matches any import that is not relative (packages, aliases, node: builtins). */
const bareImport = (allowed) =>
  allowed.length === 0
    ? '^(?!\\.)'
    : `^(?!\\.|(?:${allowed.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:/|$))`;

/** Globs for files exactly `depth` folders below `dir` (depth 0 = directly in it). */
const filesAt = (dir, depth, suffix) => [
  `${dir}/${'*/'.repeat(depth)}*${suffix}.ts`,
  `${dir}/${'*/'.repeat(depth)}*${suffix}.tsx`,
];

function boundaryBlocks({ dir, name, message, allowSibling }) {
  const blocks = [];
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    const up = depth + 1; // number of "../" that leaves the module
    const escapes = allowSibling
      ? [
          // Leaving the module is allowed only into src/<allowSibling>/.
          `^(?:\\.\\./){${up}}(?!${allowSibling}(?:/|$))`,
          `^(?:\\.\\./){${up + 1},}`,
        ]
      : [`^(?:\\.\\./){${up},}`];
    const rule = (allowedPackages) => ({
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...escapes.map((regex) => ({ regex, message })),
            { regex: bareImport(allowedPackages), message },
          ],
        },
      ],
    });
    blocks.push(
      {
        name: `boundaries/${name}/depth-${depth}`,
        files: filesAt(dir, depth, ''),
        ignores: TEST_FILES,
        rules: rule([]),
      },
      {
        name: `boundaries/${name}/depth-${depth}/tests`,
        files: filesAt(dir, depth, '.test'),
        rules: rule(TEST_PACKAGES),
      },
    );
  }
  return blocks;
}

export default tseslint.config(
  {
    ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'node_modules'],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat['recommended-latest'],
  },
  {
    files: ['src/**/*.tsx'],
    ...jsxA11y.flatConfigs.recommended,
  },
  {
    files: ['*.{js,ts}', 'scripts/**/*.mjs', 'e2e/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  ...boundaryBlocks({
    dir: 'src/engine',
    name: 'engine',
    message: 'src/engine is pure: it may import only from src/engine (BUILD_PLAN.md §3.1).',
  }),
  ...boundaryBlocks({
    dir: 'src/bots',
    name: 'bots',
    allowSibling: 'engine',
    message: 'src/bots may import only from src/bots and src/engine (BUILD_PLAN.md §3.1).',
  }),
);
