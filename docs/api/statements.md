# Statements

Statements represent bank or credit card statement files uploaded to the system. Each statement belongs to an account and goes through an asynchronous processing pipeline that extracts transactions using the Gemini API.

## Processing Lifecycle

```
pending → processing → processed
                    ↘ error
```

1. **pending** — Statement record created, file uploaded to Drive.
2. **processing** — The file is downloaded from Drive and sent to Gemini for extraction.
3. **processed** — Transactions extracted and written to Firestore. The statement records `transactionCount`, `periodStart`, and `periodEnd`.
4. **error** — Processing failed (Drive download error, Gemini parse failure, etc.). The `errorMessage` field contains details.

### Async Processing Note

Statement processing runs **asynchronously** after the upload endpoint returns. The `POST /statements/upload` response includes the statement with `status: "pending"`. Poll `GET /statements/:id` to check progress, or use the list endpoint to find completed statements.

---

## POST /statements/upload

Upload a statement file for processing.

### Request Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `accountId` | `string` | yes | ID of the account this statement belongs to. |
| `fileName` | `string` | yes | Original file name (used for MIME type detection). |
| `fileContent` | `string` | yes | Base64-encoded file content. |

Supported file types (detected from `fileName` extension):

| Extension | MIME Type |
|-----------|-----------|
| `.pdf` | `application/pdf` |
| `.csv` | `text/csv` |
| `.jpg`, `.jpeg` | `image/jpeg` |
| `.png` | `image/png` |

### Example Request

```json
{
  "accountId": "account-uuid",
  "fileName": "june-2025.pdf",
  "fileContent": "JVBERi0xLjQK..."
}
```

### Response — `201 Created`

```json
{
  "data": {
    "id": "statement-uuid",
    "accountId": "account-uuid",
    "driveFileId": "drive-file-id",
    "userId": "firebase-uid",
    "fileName": "june-2025.pdf",
    "status": "pending",
    "transactionCount": 0,
    "periodStart": null,
    "periodEnd": null,
    "errorMessage": null,
    "createdAt": "2025-06-15T00:00:00.000Z",
    "updatedAt": "2025-06-15T00:00:00.000Z"
  }
}
```

### Side Effects

1. The file is uploaded to the account's Google Drive folder.
2. A statement document is created with `status: "pending"`.
3. Processing begins asynchronously — the response returns immediately.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Account does not exist. |
| `VALIDATION_ERROR` | `fileContent` decodes to an empty buffer. |

---

## GET /statements

List statements with optional filters.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | `integer` | 50 | Page size (max 200). |
| `cursor` | `string` | — | Pagination cursor. |
| `accountId` | `string` | — | Filter by account. |
| `status` | `string` | — | Filter by status: `"pending"`, `"processing"`, `"processed"`, or `"error"`. |
| `dateFrom` | `date` | — | Only statements created on or after this date. |
| `dateTo` | `date` | — | Only statements created on or before this date. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "statement-uuid",
      "accountId": "account-uuid",
      "driveFileId": "drive-file-id",
      "userId": "firebase-uid",
      "fileName": "june-2025.pdf",
      "status": "processed",
      "transactionCount": 32,
      "periodStart": "2025-06-01T00:00:00.000Z",
      "periodEnd": "2025-06-30T00:00:00.000Z",
      "errorMessage": null,
      "createdAt": "2025-06-15T00:00:00.000Z",
      "updatedAt": "2025-06-15T12:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "nextCursor": null
    }
  }
}
```

---

## GET /statements/:id

Get a single statement with its associated account name.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Statement ID. |

### Response — `200 OK`

```json
{
  "data": {
    "id": "statement-uuid",
    "accountId": "account-uuid",
    "accountName": "Main Checking",
    "driveFileId": "drive-file-id",
    "userId": "firebase-uid",
    "fileName": "june-2025.pdf",
    "status": "processed",
    "transactionCount": 32,
    "periodStart": "2025-06-01T00:00:00.000Z",
    "periodEnd": "2025-06-30T00:00:00.000Z",
    "errorMessage": null,
    "createdAt": "2025-06-15T00:00:00.000Z",
    "updatedAt": "2025-06-15T12:00:00.000Z"
  }
}
```

---

## POST /statements/:id/reprocess

Reprocess a statement by deleting its draft transactions and running extraction again from scratch.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Statement ID. |

### Behavior

1. All transactions linked to this statement that are still in `"draft"` status are deleted.
2. Confirmed transactions are preserved.
3. The statement is reset to `"pending"` and re-processed synchronously.
4. New transactions are created with deduplication — existing confirmed transactions with the same `dedupeHash` are not duplicated.

### Response — `200 OK`

Returns the reprocessed statement document (with updated `status`, `transactionCount`, etc.).

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Statement does not exist. |
| `DRIVE_ERROR` | Failed to download the file from Google Drive. |
| `GEMINI_ERROR` | Gemini extraction failed after retries. |

## Automatic Statement Processing

Statements are also created automatically when new files appear in an account's Drive folder, detected via the Drive push-notification webhook. The flow is identical to manual upload: a statement record is created, then processing runs asynchronously. Duplicate files (same Drive file ID) are skipped.
