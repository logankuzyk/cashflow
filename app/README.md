# Cashflow web app

Vite + React 19 + TypeScript SPA. Routing via **TanStack Router**, server state via **TanStack Query**, styling with **Tailwind CSS**. It uses **Firebase Auth** (Google sign-in) and calls the Cashflow HTTP API with the user’s ID token.

---

## Prerequisites

- **Node.js** (18+ or current LTS; matches your team’s standard)
- A running **Cashflow API** (local emulator or deployed Cloud Function) — see the [root README](../README.md) and [`functions/README.md`](../functions/README.md).

---

## Local setup

### 1. Install dependencies

```bash
cd app
npm install
```

### 2. Environment variables

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | Description |
|----------|-------------|
| `VITE_FIREBASE_API_KEY` | Firebase Web API key (Project settings → General). |
| `VITE_FIREBASE_AUTH_DOMAIN` | Usually `<project-id>.firebaseapp.com`. |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID. |
| `VITE_API_BASE_URL` | Base URL for the HTTP API **including** the `/api` function path. |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth **Web client** ID (same as backend OAuth client). |

**Local emulator example** (replace `YOUR_PROJECT_ID`):

```env
VITE_API_BASE_URL=http://localhost:5001/YOUR_PROJECT_ID/us-central1/api
```

**Production example:**

```env
VITE_API_BASE_URL=https://us-central1-YOUR_PROJECT_ID.cloudfunctions.net/api
```

Vite only exposes variables prefixed with `VITE_`. After changing `.env`, restart `npm run dev`.

### 3. Run the dev server

```bash
npm run dev
```

Default URL: `http://localhost:5173`. Ensure the Functions emulator (or production API) is up and `CORS_ORIGIN` on the backend includes this origin.

---

## Production build

Set production values in `.env` or `.env.production` / `.env.production.local`, then:

```bash
npm run build
```

Output goes to `app/dist/`. Firebase Hosting (see root `firebase.json`) serves this folder.

```bash
npm run preview   # optional: local preview of the production build
```

---

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Vite dev server with HMR. |
| `npm run build` | Typecheck (`tsc -b`) and bundle to `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run lint` | ESLint on `src/`. |

---

## Project layout

| Path | Purpose |
|------|---------|
| `src/api/` | API client modules (accounts, transactions, statements, …). |
| `src/components/` | Shared UI and layout. |
| `src/pages/` | Route screens. |
| `src/lib/` | Firebase init, formatting, constants. |
| `src/router.tsx` | Route definitions. |

The HTTP client attaches `Authorization: Bearer <Firebase ID token>` from `auth.currentUser` — see `src/api/client.ts`.

---

## Troubleshooting

- **CORS errors** — Backend must allow your exact origin (`http://localhost:5173` in dev). See `CORS_ORIGIN` in `functions/.env` or production env.
- **401 on every request** — Sign in with Google; confirm Firebase Auth is enabled and `VITE_FIREBASE_*` match the project used by Functions.
- **Wrong API** — Double-check `VITE_API_BASE_URL` includes the full path ending in `/api` (emulator and production URLs differ).
