/**
 * Shared ESLint flat config for cashflow packages (functions API, Vite app).
 * Import from each package's eslint.config.mjs and pass options.
 */
import eslint from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import importPlugin from 'eslint-plugin-import';
import perfectionist from 'eslint-plugin-perfectionist';

const importRecommended = importPlugin.flatConfigs.recommended;

const sortObjectsBaseOptions = {
  partitionByComment: true,
  partitionByNewLine: true,
  type: 'natural',
};

/**
 * @param {{
 *   files: string[];
 *   ignores?: string[];
 *   tsconfigRootDir: string;
 *   includeSchemaObjectSort?: boolean;
 *   sortImportsInternalPatterns?: string[];
 * }} options
 */
export function cashflowEslintFlatConfig({
  files,
  ignores = [],
  tsconfigRootDir,
  includeSchemaObjectSort = false,
  sortImportsInternalPatterns = ['^@/', '^@src/'],
}) {
  const sortImportsOptions = {
    groups: [
      ['type-builtin', 'value-builtin'],
      ['type-external', 'value-external'],
      ['type-internal', 'value-internal'],
      ['type-parent', 'value-parent'],
      ['type-sibling', 'value-sibling'],
      ['type-index', 'value-index'],
    ],
    internalPattern: sortImportsInternalPatterns,
    newlinesBetween: 1,
    order: 'asc',
    type: 'natural',
  };

  return [
    {
      ignores,
    },
    eslint.configs.recommended,
    ...tsPlugin.configs['flat/recommended-type-checked'].map((entry) =>
      entry.files ? entry : { ...entry, files },
    ),
    {
      files,
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          tsconfigRootDir,
        },
      },
    },
    {
      files,
      languageOptions: {
        ...importRecommended.languageOptions,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      name: importRecommended.name,
      plugins: {
        ...importRecommended.plugins,
        perfectionist,
      },
      settings: {
        'import/resolver': {
          typescript: {
            alwaysTryTypes: true,
            project: './tsconfig.json',
          },
        },
      },
      rules: {
        ...importRecommended.rules,
        '@typescript-eslint/array-type': ['error', { default: 'array' }],
        '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
        ],
        '@typescript-eslint/naming-convention': [
          'warn',
          {
            format: null,
            prefix: ['is', 'has', 'can', 'should'],
            selector: 'variable',
            types: ['boolean'],
          },
        ],
        '@typescript-eslint/no-unused-vars': 'off',
        '@typescript-eslint/strict-boolean-expressions': 'warn',
        // type-checked preset defaults are error; warn keeps `npm run lint` green while tightening types incrementally
        '@typescript-eslint/no-base-to-string': 'warn',
        '@typescript-eslint/no-floating-promises': 'warn',
        '@typescript-eslint/no-misused-promises': 'warn',
        '@typescript-eslint/no-redundant-type-constituents': 'warn',
        '@typescript-eslint/no-unnecessary-condition': 'warn',
        '@typescript-eslint/no-unnecessary-type-assertion': 'warn',
        '@typescript-eslint/no-unsafe-argument': 'warn',
        '@typescript-eslint/no-unsafe-assignment': 'warn',
        '@typescript-eslint/no-unsafe-call': 'warn',
        '@typescript-eslint/no-unsafe-member-access': 'warn',
        '@typescript-eslint/no-unsafe-return': 'warn',
        '@typescript-eslint/only-throw-error': 'warn',
        '@typescript-eslint/prefer-promise-reject-errors': 'warn',
        '@typescript-eslint/restrict-template-expressions': 'warn',
        // Allow `!= null` / `== null` for null+undefined checks (common in TS)
        eqeqeq: ['error', 'always', { null: 'ignore' }],
        'id-length': [
          'warn',
          {
            exceptions: ['_', 'a', 'b', 'i', 'j', 'k', 'n', 'x', 'y', 'z'],
            min: 2,
          },
        ],
        'import/newline-after-import': 'error',
        'import/namespace': 'error',
        'no-await-in-loop': 'warn',
        'no-console': 'error',
        'no-unused-vars': 'off',
        'perfectionist/sort-imports': ['warn', sortImportsOptions],
        'perfectionist/sort-objects': ['warn', sortObjectsBaseOptions],
        'prefer-destructuring': ['warn', { array: false, object: true }],
      },
    },
    ...(includeSchemaObjectSort
      ? [
          {
            files: ['**/schemas/**/*.ts'],
            plugins: {
              perfectionist,
            },
            rules: {
              'perfectionist/sort-objects': [
                'warn',
                {
                  ...sortObjectsBaseOptions,
                  customGroups: [
                    {
                      elementNamePattern: '^id$',
                      groupName: 'identifiers',
                      selector: 'property',
                    },
                    {
                      elementNamePattern: '^.+Id$',
                      groupName: 'idSuffix',
                      selector: 'property',
                    },
                  ],
                  groups: ['identifiers', 'idSuffix', 'unknown'],
                },
              ],
            },
          },
        ]
      : []),
  ];
}
