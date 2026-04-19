import { cashflowEslintFlatConfig } from '../eslint.config.shared.mjs';

export default cashflowEslintFlatConfig({
  files: ['**/*.ts'],
  ignores: ['lib/**'],
  includeSchemaObjectSort: true,
  tsconfigRootDir: import.meta.dirname,
});
