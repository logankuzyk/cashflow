# Cashflow Cloud Functions

Node.js **22** + TypeScript. The HTTP API is an **Express** app mounted on a Firebase **HTTPS** function (`api`). Additional entrypoints: **Drive webhook** and a **scheduled** job for renewing Drive watches.

Secrets (Gemini, Google OAuth, token encryption) use **Firebase `defineSecret`** in production. Locally, put them in **`functions/.env.local`** (not in `functions/.env`). If the same names exist in `.env`, **`firebase deploy` fails** with *Secret environment variable overlaps non secret environment variable* because the CLI pushes `.env` to Cloud Run as plain env vars.

---

## Prerequisites

- **Node.js 22** (matches `engines` in `package.json` and Cloud Functions runtime).
- **Firebase CLI** and a Firebase project with **Firestore** enabled.
- **Google Cloud** APIs as needed: Drive, Gemini (AI Studio API key), OAuth consent screen configured.

---

## Install and build

```bash
cd functions
npm install
npm run build
```

Compiled output is written to `lib/`. The emulator and production both run `lib/index.js`.

---

## Local development

### 1. Environment files

```bash
cp .env.example .env
cp .env.local.example .env.local
```

**`functions/.env`** (deployed as non-secret env vars when you run `firebase deploy`):

| Variable | Purpose |
|----------|---------|
| `CORS_ORIGIN` | Allowed browser **origin** (one URL). For the local Vite app use `http://localhost:5173`. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Exact origin of the page that completes OAuth (no path). Must match an authorized redirect URI on the OAuth client. |

**`functions/.env.local`** (local / emulator only — **not** sent on deploy):

| Variable | Purpose |
|----------|---------|
| `CORS_ORIGIN` | Override to `http://localhost:5173` while `.env` keeps your production `https://…web.app` for deploy. |
| `GEMINI_API_KEY` | Google AI (Gemini) API key. |
| `TOKEN_ENCRYPTION_KEY` | Long random string (32+ characters) for OAuth refresh token encryption at rest. |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Web client ID. |
| `GOOGLE_CLIENT_SECRET` | Matching client secret. |

Never commit `.env` or `.env.local`. Both are gitignored.

### 2. Optional: `service-account-key.json`

For some local flows (e.g. Admin SDK against a real project), you may use a downloaded service account JSON. Keep it **outside git** (gitignored). Point `GOOGLE_APPLICATION_CREDENTIALS` at it when needed:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json
```

### 3. Optional: `.secret.local`

Firebase CLI can read emulator secret overrides from `functions/.secret.local`. This file is **gitignored** and must not be committed.

### 4. Run emulators

From the **repository root** (not only `functions/`):

```bash
npm run build
cd ..
firebase emulators:start --only functions,firestore,auth
```

Or with credentials:

```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json firebase emulators:start --only functions,firestore,auth
```

The Functions emulator listens on port **5001** by default (`firebase.json`). Env vars are merged from `functions/.env` and `functions/.env.local` (local overrides; see [Firebase env docs](https://firebase.google.com/docs/functions/config-env)).

### 5. API base URL

Clients should call:

```text
http://localhost:5001/<PROJECT_ID>/us-central1/api
```

Replace `<PROJECT_ID>` with your Firebase project ID (see `.firebaserc`).

---

## Tests

```bash
npm run test:unit      # Unit tests only (no emulators)
npm test               # Full suite (starts emulators via firebase emulators:exec)
```

```bash
npm run lint           # ESLint
npm run lint:fix       # Auto-fix
```

---

## Production deployment

### 1. Secrets (Secret Manager)

These are **not** read from `.env` in production; they are bound via `defineSecret` in `src/index.ts`. Create them before deploy:

```bash
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set GOOGLE_CLIENT_ID
firebase functions:secrets:set GOOGLE_CLIENT_SECRET
firebase functions:secrets:set TOKEN_ENCRYPTION_KEY
```

Follow prompts to paste values. Ensure the Cloud Functions service account can access Secret Manager.

### 2. Non-secret environment variables

**`CORS_ORIGIN`** (and other non-secrets) must be set for production, e.g. `https://<project>.web.app`. Put them in **`functions/.env`** or **`functions/.env.<projectId>`** only — never duplicate **`defineSecret`** names there.

**Do not** put `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, or `TOKEN_ENCRYPTION_KEY` in `.env` or project-specific `.env.*` deploy files; they come only from **Secret Manager** in production. Duplicates cause deploy error *Secret environment variable overlaps non secret environment variable*.

### 3. Deploy

From the repo root:

```bash
firebase deploy --only functions,firestore
```

`firebase.json` runs `lint` and `build` in `functions/` as `predeploy` hooks.

### 4. Production API URL

Typical HTTPS URL (region `us-central1`, function name `api`):

```text
https://us-central1-<PROJECT_ID>.cloudfunctions.net/api
```

Confirm the exact URL in the Firebase console under Functions after deploy.

---

## Project layout

| Path | Purpose |
|------|---------|
| `src/api/` | Express app, routes, middleware (auth, validation). |
| `src/services/` | Business logic (accounts, transactions, statements, Drive, Gemini, OAuth). |
| `src/schemas/` | Zod schemas (types and validation). |
| `src/converters/` | Firestore converters. |
| `src/webhooks/` | Drive push notifications. |
| `src/scheduled/` | Cron jobs. |
| `src/config/` | Firebase Admin init, secret definitions. |
| `src/__tests__/` | Vitest suites. |

---

## Troubleshooting

- **Emulator loads old code** — Run `npm run build` after TypeScript changes.
- **`GEMINI_API_KEY is not set`** — For emulators, set secrets in `functions/.env.local`. For production, use Secret Manager (`firebase functions:secrets:set`).
- **Secret overlaps non-secret on deploy** — Remove `GEMINI_API_KEY`, `GOOGLE_CLIENT_*`, and `TOKEN_ENCRYPTION_KEY` from `functions/.env` (and from `functions/.env.<projectId>` if you use one). Keep those keys only in `functions/.env.local` locally and in Secret Manager in production.
- **OAuth / redirect errors** — `GOOGLE_OAUTH_REDIRECT_URI` must exactly match an authorized redirect URI and the web app origin used during token exchange.
- **CORS** — `CORS_ORIGIN` must match the web app origin exactly (scheme + host + port).

More detail: [root README](../README.md), [`docs/`](../docs/), and [`AGENTS.md`](../AGENTS.md) (conventions).
