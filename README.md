# Cashflow

Personal finance app: a **React (Vite)** web client talks to a **Firebase Cloud Functions** HTTP API backed by **Firestore**, with **Google Drive**, **Gemini**, and **Google Sign-In** for OAuth flows.

| Path | Role |
|------|------|
| [`app/`](app/) | Web UI (TanStack Router, React Query, Tailwind) |
| [`functions/`](functions/) | TypeScript API (Express on Cloud Functions), webhooks, scheduled jobs |
| [`docs/`](docs/) | API and architecture notes |
| [`firebase.json`](firebase.json) | Hosting, Functions, Firestore, emulators |

---

## Prerequisites

- **Node.js** 22+ (Functions engine); the web app runs fine on current LTS as well.
- **Firebase CLI**: `npm install -g firebase-tools`
- A **Firebase / Google Cloud project** with **Firestore**, **Authentication** (Google provider), and **Billing** enabled if you use Cloud Functions + secrets in production.

---

## Local development (full stack)

Run the API, Firestore, and the web app against emulators so everything stays on localhost.

### 1. Clone and install

```bash
git clone <repo-url> cashflow
cd cashflow
```

Install Functions and app dependencies:

```bash
cd functions && npm install && cd ..
cd app && npm install && cd ..
```

### 2. Firebase login and project

```bash
firebase login
firebase use --add   # select your Firebase project (see `.firebaserc` for default alias)
```

### 3. Functions environment

From `functions/`:

```bash
cp .env.example .env
cp .env.local.example .env.local
```

Edit **`functions/.env`** for non-secrets (`CORS_ORIGIN`, `GOOGLE_OAUTH_REDIRECT_URI`). Edit **`functions/.env.local`** for API keys and OAuth secrets (see [`functions/README.md`](functions/README.md)). For emulators, set `CORS_ORIGIN` to your Vite origin exactly, e.g. `http://localhost:5173`.

Do not put secret names that match `defineSecret` in `functions/.env`, or **`firebase deploy` will fail** with a secret/non-secret overlap error.

**CORS:** Keep **`CORS_ORIGIN`** in `functions/.env` set to your **production** Hosting URL (e.g. `https://<project>.web.app`). For local Vite, add **`CORS_ORIGIN=http://localhost:5173`** to `functions/.env.local` so the emulator overrides it without changing what you deploy.

Optional: `functions/.secret.local` for additional emulator secret overrides (gitignored; see Firebase docs).

### 4. Web app environment

From `app/`:

```bash
cp .env.example .env
```

Set `VITE_FIREBASE_*` from the Firebase console (Project settings → Your apps). Set `VITE_API_BASE_URL` to the emulated Functions URL:

```text
http://localhost:5001/<YOUR_PROJECT_ID>/us-central1/api
```

Replace `<YOUR_PROJECT_ID>` with the same project ID as in `.firebaserc`. Set `VITE_GOOGLE_CLIENT_ID` to the same OAuth **Web client** ID used by the backend (Google Cloud Console → APIs & Services → Credentials).

### 5. Build Functions once

Emulators load compiled JS from `functions/lib/`:

```bash
cd functions && npm run build
```

### 6. Start emulators and the web app

**Terminal A** — from the **repository root** (so `firebase.json` is found):

```bash
firebase emulators:start --only functions,firestore,auth
```

Ports (see `firebase.json`): Functions **5001**, Firestore **8080**, Auth **9099**, Emulator UI **4000**.

**Terminal B** — web dev server:

```bash
cd app && npm run dev
```

Open the URL Vite prints (typically `http://localhost:5173`). Sign in with Google; the app sends Firebase ID tokens to `http://localhost:5001/.../api`.

---

## Production deployment

### 1. Configure Firebase Secrets (Functions)

The API reads **GEMINI_API_KEY**, **GOOGLE_CLIENT_ID**, **GOOGLE_CLIENT_SECRET**, and **TOKEN_ENCRYPTION_KEY** from [Firebase Secrets](https://firebase.google.com/docs/functions/config-env#secret-manager) (not from `.env` in production):

```bash
cd functions
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set GOOGLE_CLIENT_ID
firebase functions:secrets:set GOOGLE_CLIENT_SECRET
firebase functions:secrets:set TOKEN_ENCRYPTION_KEY
```

Use strong, unique values. Grant the Cloud Functions runtime access to these secrets in the Google Cloud Console if prompted.

### 2. Hosting and CORS

- Set **`CORS_ORIGIN`** to your deployed site origin (e.g. `https://your-project.web.app` or your custom domain). You can set this as an environment variable for Functions in Firebase (see Firebase docs for `firebase functions:config:set` vs parameterized env for v2).

- Build the web app with production env:

```bash
cd app
cp .env.example .env.production.local   # or edit .env used for build
# Set VITE_API_BASE_URL to your live API URL, e.g.:
# https://us-central1-<PROJECT_ID>.cloudfunctions.net/api
# Set VITE_FIREBASE_* and VITE_GOOGLE_CLIENT_ID for production.
npm run build
```

### 3. Deploy

From the **repository root**:

```bash
firebase deploy --only functions,firestore,hosting
```

`firebase.json` runs `lint` and `build` in `functions/` before deploy. Hosting serves `app/dist` with SPA rewrites.

### 4. OAuth redirect URIs

In Google Cloud Console → OAuth client (Web application), add:

- Authorized JavaScript origins: your hosting URL(s).
- Authorized redirect URIs: must match **`GOOGLE_OAUTH_REDIRECT_URI`** used by Functions (exact origin, no path mismatch).

---

## Useful commands

| Command | Where | Purpose |
|---------|--------|---------|
| `npm run dev` | `app/` | Vite dev server |
| `npm run build` | `app/` | Production bundle → `app/dist` |
| `npm run build` | `functions/` | Compile TS → `lib/` |
| `npm test` / `npm run test:unit` | `functions/` | Tests |
| `firebase emulators:start` | repo root | Local Functions + Firestore + Auth |

---

## Documentation

- [`app/README.md`](app/README.md) — web app details and env vars.
- [`functions/README.md`](functions/README.md) — API, tests, secrets, troubleshooting.
- [`docs/`](docs/) — API shapes and architecture.
- [`AGENTS.md`](AGENTS.md) — conventions for contributors and AI assistants.
