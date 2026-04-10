# System Architecture

## Overview

Cashflow is deployed as a set of Firebase Cloud Functions running on Node.js 22:

| Function | Trigger | Purpose |
|----------|---------|---------|
| `api` | HTTP (onRequest) | Express REST API — all CRUD endpoints |
| `driveWebhook` | HTTP (onRequest) | Google Drive push-notification receiver |
| `renewDriveWatches` | Scheduled (every 24h) | Cron job to renew expiring Drive watches |

All three functions share the same TypeScript codebase and are deployed from `functions/src/index.ts`.

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 22 |
| Language | TypeScript (strict) |
| Framework | Express 4 (within Cloud Functions) |
| Database | Cloud Firestore |
| File Storage | Google Drive (user's own Drive via OAuth) |
| AI Extraction | Google Gemini API (`gemini-2.0-flash`) |
| Auth | Firebase Authentication (ID tokens) |
| Validation | Zod |
| Scheduling | Cloud Functions v2 scheduler |

## Project Structure

```
functions/src/
├── index.ts              # Cloud Function entry points
├── api/
│   ├── app.ts            # Express app setup, middleware, route mounting
│   ├── errors.ts         # AppError class and factory methods
│   ├── middleware/
│   │   ├── auth.ts       # Firebase ID token verification
│   │   ├── validate.ts   # Zod validation middleware
│   │   └── errorHandler.ts
│   └── routes/
│       ├── accounts.ts
│       ├── budgets.ts
│       ├── categories.ts
│       ├── dashboard.ts
│       ├── items.ts
│       ├── oauth.ts
│       ├── receipts.ts
│       ├── statements.ts
│       └── transactions.ts
├── services/             # Business logic
│   ├── budget.service.ts
│   ├── category.service.ts
│   ├── drive.service.ts
│   ├── gemini.service.ts
│   ├── item.service.ts
│   ├── oauth.service.ts
│   ├── receipt.service.ts
│   ├── statement.service.ts
│   └── transaction.service.ts
├── schemas/              # Zod schemas (single source of truth)
│   ├── account.schema.ts
│   ├── budget.schema.ts
│   ├── category.schema.ts
│   ├── common.schema.ts
│   ├── config.schema.ts
│   ├── driveWatch.schema.ts
│   ├── gemini.schema.ts
│   ├── item.schema.ts
│   ├── receipt.schema.ts
│   ├── statement.schema.ts
│   ├── transaction.schema.ts
│   ├── user.schema.ts
│   └── index.ts          # Re-exports
├── converters/
│   └── index.ts          # Firestore ↔ Zod converters
├── config/
│   ├── firebase.ts       # Admin SDK init
│   └── secrets.ts        # Secret references
├── webhooks/
│   └── drive.webhook.ts  # Drive change handler
└── scheduled/
    └── renewWatches.ts   # Watch renewal cron
```

## Data Model (Firestore)

```
users/{userId}
├── accounts/{accountId}
├── budgets/{budgetId}
├── categories/{categoryId}
├── items/{itemId}
├── receipts/{receiptId}
├── statements/{statementId}       (subcollection of accounts historically, but stored flat)
└── transactions/{transactionId}

driveWatches/{channelId}           (top-level collection)
```

All user data is scoped under `users/{userId}/`. The `driveWatches` collection is top-level because Drive webhooks arrive without authentication and must be looked up by channel ID.

## Request Flow

```
Client
  │
  ▼
Cloud Functions (HTTP)
  │
  ▼
Express middleware pipeline:
  1. CORS
  2. JSON body parsing (10 MB limit)
  3. Auth middleware (verify Firebase ID token → extract userId)
  4. Route handler
     ├── Zod validation middleware (body / query / params)
     └── Service layer → Firestore / Drive API / Gemini API
  5. Error handler (AppError → JSON envelope)
  │
  ▼
Response: { data, meta? } or { error: { code, message, details? } }
```

## Statement Processing Flow

Statement processing converts an uploaded document into structured transactions.

```
┌─────────────────────────────────────────────────────────────┐
│ Trigger: POST /statements/upload  OR  Drive webhook         │
└──────────────┬──────────────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 1. Upload file to account's Drive   │
│    folder (manual upload only)      │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 2. Create statement record          │
│    status: "pending"                │
└──────────────┬──────────────────────┘
               │
               ▼  (async — returns response here for manual upload)
┌─────────────────────────────────────┐
│ 3. Download file from Drive         │
│    status → "processing"            │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 4. Send to Gemini for extraction    │
│    - Base64-encoded file content    │
│    - MIME type                      │
│    - Retry up to 4 attempts with    │
│      exponential backoff on parse   │
│      failure                        │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 5. Gemini returns:                  │
│    - periodStart, periodEnd         │
│    - transactions[] with date,      │
│      description, amount, type,     │
│      merchant                       │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 6. For each extracted transaction:  │
│    a. Compute dedupeHash            │
│       (SHA-256 of accountId + date  │
│        + amount + description)      │
│    b. Check for existing hash       │
│    c. Apply expenseSign convention  │
│    d. Write to Firestore in batches │
│       (500 per commit)              │
│    status: "draft"                  │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 7. Update statement:                │
│    status → "processed"             │
│    transactionCount, periodStart,   │
│    periodEnd                        │
└─────────────────────────────────────┘

On error at any step → status → "error", errorMessage saved
```

## Receipt Matching Flow

Receipt matching links uploaded receipts to existing transactions.

```
┌─────────────────────────────────────┐
│ 1. POST /receipts/upload            │
│    - File uploaded to receipts      │
│      Drive folder                   │
│    - Receipt record created         │
│      status: "draft"                │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 2. Gemini extracts:                 │
│    - merchant, date, total          │
│    - lineItems[] (description,      │
│      quantity, unitPrice,           │
│      totalPrice)                    │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 3. Match algorithm:                 │
│    a. Find transactions within      │
│       ±3 days of receipt date       │
│    b. Filter by amount tolerance    │
│       (1% of receipt total)         │
│    c. Score candidates:             │
│       - Date proximity (0.35)       │
│       - Amount similarity (0.45)    │
│       - Merchant overlap (0.20)     │
│    d. Sort by score descending      │
│    e. Store top candidates as       │
│       suggestedTransactionIds       │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 4. User reviews suggestions:        │
│    ├── Accept → POST accept-match   │
│    │   - Line items promoted to     │
│    │     transaction items          │
│    │   - Receipt → "matched"        │
│    │   - Transaction updated with   │
│    │     receiptId, itemCount       │
│    ├── Reject → POST reject-match   │
│    │   - Receipt → "unmatched"      │
│    │   - Suggestions cleared        │
│    └── Rematch → POST rematch       │
│        - Re-runs matching with      │
│          current data               │
└─────────────────────────────────────┘
```

## Drive Watch Lifecycle

Drive watches enable automatic detection of new statement files.

```
┌─────────────────────────────────────┐
│ 1. Account created                  │
│    → registerWatch()                │
│    - Get changes startPageToken     │
│    - Call changes.watch             │
│    - Store watch doc in             │
│      driveWatches/{channelId}       │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 2. Google sends notifications to    │
│    DRIVE_WEBHOOK_URL                │
│    Headers: x-goog-channel-id,      │
│    x-goog-resource-id,              │
│    x-goog-resource-state            │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 3. driveWebhook handler:           │
│    a. Ignore "sync" messages        │
│    b. Look up watch by channelId    │
│    c. Fetch changes since pageToken │
│    d. Update pageToken              │
│    e. For each new file:            │
│       - Skip if statement already   │
│         exists for this driveFileId │
│       - Create statement record     │
│       - processStatement() async    │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 4. Watch renewal (cron, every 24h)  │
│    - Query watches expiring within  │
│      2 days                         │
│    - Stop old channel, create new   │
│    - Clean up expired watches       │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 5. Account deleted or manual        │
│    refresh:                         │
│    - stopWatch() / renewWatch()     │
│    - Old channel stopped via        │
│      channels.stop                  │
│    - Firestore doc deleted/replaced │
└─────────────────────────────────────┘
```

## Firestore Data Converters

All Firestore reads go through Zod-parsing converters (`createConverter` in `converters/index.ts`). The converter:

1. Reads the raw document data.
2. Converts Firestore `Timestamp` objects to JavaScript `Date` instances (recursively, including nested objects and arrays).
3. Injects the document `id` from the snapshot.
4. Parses the result through the Zod schema, ensuring type safety at runtime.

This guarantees that application code never handles raw, unvalidated Firestore documents.

## Secrets Management

Secrets are defined as Cloud Functions Secret Manager references and injected as environment variables at runtime:

| Secret | Env Variable | Purpose |
|--------|-------------|---------|
| `GEMINI_API_KEY` | `GEMINI_API_KEY` | Gemini API authentication |
| `GOOGLE_CLIENT_ID` | `GOOGLE_CLIENT_ID` | OAuth 2.0 client |
| `GOOGLE_CLIENT_SECRET` | `GOOGLE_CLIENT_SECRET` | OAuth 2.0 client |
| `TOKEN_ENCRYPTION_KEY` | `TOKEN_ENCRYPTION_KEY` | Encrypts stored OAuth refresh tokens |
| `CORS_ORIGIN` | `CORS_ORIGIN` | Allowed CORS origin |
| `DRIVE_WEBHOOK_URL` | `DRIVE_WEBHOOK_URL` | Public URL for Drive push notifications |
