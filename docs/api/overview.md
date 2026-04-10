# API Overview

Cashflow is a standalone REST API for personal finance management. There is no frontend in this repository — the API is consumed by external clients.

## Base URL

```
https://<region>-<project>.cloudfunctions.net/api
```

All endpoints listed in this documentation are relative to the base URL. For example, `POST /accounts` means `POST https://<region>-<project>.cloudfunctions.net/api/accounts`.

## Authentication

Every request must include a valid Firebase ID token in the `Authorization` header:

```
Authorization: Bearer <firebase-id-token>
```

The server verifies the token via Firebase Admin SDK. If the token is missing, malformed, or expired, the API responds with a `401 UNAUTHORIZED` error.

The authenticated user's `uid` is extracted from the token and used to scope all data access — users can only read and write their own resources.

## Response Envelope

### Success

```json
{
  "data": { ... },
  "meta": { ... }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `data` | `object \| array` | The requested resource(s). |
| `meta` | `object` (optional) | Pagination cursors, totals, or other metadata. |

### Error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": { ... }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `error.code` | `string` | Machine-readable error code (see table below). |
| `error.message` | `string` | Human-readable description. |
| `error.details` | `object` (optional) | Additional context — Zod validation issues, conflict metadata, etc. |

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Request body, query, or path params failed Zod validation. |
| `UNAUTHORIZED` | 401 | Missing, malformed, or expired Firebase ID token. |
| `FORBIDDEN` | 403 | Authenticated user lacks permission for the requested resource. |
| `NOT_FOUND` | 404 | Resource does not exist or is not owned by the authenticated user. |
| `ALREADY_EXISTS` | 409 | Attempted to create a resource that already exists. |
| `CONFLICT` | 409 | Operation conflicts with the current state (e.g., reprocessing a non-pending statement, duplicate budget). |
| `DRIVE_ERROR` | 502 | Upstream Google Drive API call failed. |
| `GEMINI_ERROR` | 502 | Upstream Gemini API call failed or returned unparseable output. |
| `OAUTH_ERROR` | 502 | OAuth token refresh or exchange failed. |
| `INTERNAL` | 500 | Unexpected server error. |

## Pagination

All list endpoints use **cursor-based pagination**.

| Query Param | Type | Default | Max | Description |
|-------------|------|---------|-----|-------------|
| `limit` | `integer` | 50 | 200 | Number of items per page. |
| `cursor` | `string` | — | — | Opaque document ID from a previous response's `meta.nextCursor`. |

Paginated responses include a `meta` object with `nextCursor`:

```json
{
  "data": [ ... ],
  "meta": {
    "nextCursor": "abc123"
  }
}
```

When `nextCursor` is `null`, there are no more pages.

## Request Validation

All request bodies, query parameters, and path parameters are validated through Zod schemas via middleware. Invalid requests are rejected with `VALIDATION_ERROR` (400) before reaching route handlers.

The JSON request body limit is **10 MB**.

## CORS

CORS is enabled for all routes. The allowed origin is configurable via the `CORS_ORIGIN` environment variable. When `CORS_ORIGIN` is not set, all origins (`*`) are allowed.

## Route Map

| Prefix | Resource | Documentation |
|--------|----------|---------------|
| `/accounts` | Financial accounts | [accounts.md](./accounts.md) |
| `/budgets` | Budget targets | [budgets.md](./budgets.md) |
| `/categories` | Spending categories | [categories.md](./categories.md) |
| `/dashboard` | Aggregation & forecasting | [dashboard.md](./dashboard.md) |
| `/items` | Line items (cross-transaction) | [items.md](./items.md) |
| `/receipts` | Receipt uploads & matching | [receipts.md](./receipts.md) |
| `/statements` | Statement uploads & processing | [statements.md](./statements.md) |
| `/transactions` | Transactions & bulk ops | [transactions.md](./transactions.md) |
| `/transactions/:transactionId/items` | Transaction-scoped items | [items.md](./items.md) |
