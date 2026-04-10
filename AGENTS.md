# AGENTS.md

Persistent context for AI assistants working on this repository.

## Project overview

Standalone Firebase Cloud Functions API for personal finance (cashflow). There is no frontend, no Next.js, and no SSR.

**Tech stack:** Firebase Cloud Functions (Node.js 22 / TypeScript), Firestore, Google Drive API, Gemini API, Express, Zod, `cors`.

## Project structure

| Path | Purpose |
|------|---------|
| `functions/src/api/` | Express app, routes, middleware |
| `functions/src/services/` | Business logic |
| `functions/src/schemas/` | Zod schemas (single source of truth for types) |
| `functions/src/converters/` | Firestore data converters |
| `functions/src/webhooks/` | Drive webhook handler |
| `functions/src/scheduled/` | Cron jobs |
| `functions/src/config/` | Firebase Admin init, secrets |
| `functions/src/__tests__/` | All tests |
| `docs/` | API documentation |

## Quick start commands

| Command | Description |
|---------|-------------|
| `cd functions && npm install` | Install dependencies |
| `cd functions && npm run build` | Compile TypeScript |
| `cd functions && npm test` | Full test suite (emulators started automatically) |
| `cd functions && npm run test:unit` | Unit tests only (no emulators) |
| `cd functions && npm run lint` | ESLint check |
| `cd functions && npm run lint:fix` | ESLint auto-fix |
| `firebase deploy --only functions,firestore` | Deploy functions and Firestore rules/indexes |

## Coding patterns and best practices

- **Zod-first types:** Do not write standalone `type` or `interface` declarations for domain models. Derive everything with `z.infer<typeof schema>`. Schemas are the single source of truth.
- **Type syntax:** Prefer `type` over `interface` (`consistent-type-definitions: type`).
- **Type imports:** Use `import type` with inline style (`consistent-type-imports: inline-type-imports`).
- **Import paths:** Use the `@src/...` alias for all cross-directory imports. Use relative paths only for sibling files.
- **Logging:** Use `functions.logger` instead of `console.log` (`no-console` is enforced).
- **Service APIs:** Prefer a single object parameter for service functions.
- **Purity:** Prefer pure functions; when mutation is unavoidable, return the mutated object.
- **Booleans:** Prefix with `is`, `has`, `can`, or `should`.
- **Errors:** Always use the `AppError` class; never throw raw `Error`. A centralized error handler formats HTTP responses.
- **Firestore:** All reads go through Zod-parsing converters. Never trust raw Firestore documents.
- **Sorting:** Object keys sorted alphabetically (enforced by perfectionist). In schema files, put `id` / `*Id` fields first.

## Testing

- Tests live in `src/__tests__/`.
- Every feature ships with tests; testing is not a separate phase.
- **Unit tests:** Mock external dependencies; exercise pure logic.
- **Integration tests:** Use Firebase Emulators and supertest.
- **Critical paths:** Dedicated suites for financial flows where correctness matters most.
- **Fixtures:** Use factory helpers such as `makeAccount()`, `makeTransaction()`, etc.
- **Cleanup:** Tests must clean up after themselves (data, mocks, timers).

## API conventions

- **Success envelope:** `{ data, meta }`
- **Error envelope:** `{ error: { code, message, details } }`
- **Validation:** All request validation goes through Zod middleware; routes do not validate manually.
- **Pagination:** Cursor-based with `limit` and `cursor` query parameters; responses include `nextCursor` when applicable.

## Commit guidelines

- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`
- Lowercase first letter in the subject line
- Scope is optional; when used, it should match the module name
