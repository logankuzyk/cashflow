import { cashflowEslintFlatConfig } from '../eslint.config.shared.mjs';

/** Same rules as `functions/`; React event handlers use async without explicit void. */
export default [
  ...cashflowEslintFlatConfig({
    files: ['**/*.{ts,tsx}'],
    tsconfigRootDir: import.meta.dirname,
  }),
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-misused-promises': [
        'warn',
        {
          checksVoidReturn: { attributes: false, properties: false },
        },
      ],
    },
  },
];
