# Accounts

Financial accounts represent bank accounts or credit cards. Each account is backed by a Google Drive folder where statement files are uploaded (manually or detected via a Drive watch).

---

## POST /accounts

Create a new account. This also creates a Google Drive folder named `Cashflow – <name>` and registers a Drive change watch on that folder.

### Request Body

| Field | Type | Required | Default | Constraints |
|-------|------|----------|---------|-------------|
| `name` | `string` | yes | — | 1–100 characters |
| `institution` | `string` | yes | — | 1–100 characters |
| `type` | `string` | yes | — | `"checking"`, `"savings"`, or `"credit_card"` |
| `currency` | `string` | no | `"CAD"` | Exactly 3 characters (ISO 4217) |
| `expenseSign` | `string` | yes | — | `"negative"` or `"positive"` — indicates how expenses appear on the statement |

### Example Request

```json
{
  "name": "Main Checking",
  "institution": "TD",
  "type": "checking",
  "currency": "CAD",
  "expenseSign": "negative"
}
```

### Response — `201 Created`

```json
{
  "data": {
    "id": "uuid",
    "name": "Main Checking",
    "institution": "TD",
    "type": "checking",
    "currency": "CAD",
    "expenseSign": "negative",
    "driveFolderId": "...",
    "driveFolderUrl": "https://drive.google.com/drive/folders/...",
    "userId": "firebase-uid",
    "createdAt": "2025-01-15T00:00:00.000Z",
    "updatedAt": "2025-01-15T00:00:00.000Z"
  }
}
```

### Side Effects

- A new Google Drive folder is created in the user's Drive.
- A Drive push-notification watch is registered on the folder's changes feed. New files dropped into the folder are automatically detected and processed as statements.

---

## GET /accounts

List all accounts for the authenticated user, with aggregate stats.

### Query Parameters

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `limit` | `integer` | 50 | 200 | Page size. |
| `cursor` | `string` | — | — | Cursor from previous page. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Main Checking",
      "institution": "TD",
      "type": "checking",
      "currency": "CAD",
      "expenseSign": "negative",
      "driveFolderId": "...",
      "userId": "firebase-uid",
      "createdAt": "2025-01-15T00:00:00.000Z",
      "updatedAt": "2025-01-15T00:00:00.000Z",
      "statementCount": 5,
      "transactionCount": 142,
      "latestStatementDate": "2025-06-01T00:00:00.000Z"
    }
  ],
  "meta": {
    "nextCursor": null
  }
}
```

Each account in the list includes:

| Field | Type | Description |
|-------|------|-------------|
| `statementCount` | `integer` | Total statements processed for this account. |
| `transactionCount` | `integer` | Total transactions linked to this account. |
| `latestStatementDate` | `string \| null` | `createdAt` of the most recent statement, or `null` if none exist. |

---

## GET /accounts/:id

Get a single account with recent statements and Drive watch status.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Account ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "id": "uuid",
    "name": "Main Checking",
    "institution": "TD",
    "type": "checking",
    "currency": "CAD",
    "expenseSign": "negative",
    "driveFolderId": "...",
    "driveFolderUrl": "https://drive.google.com/drive/folders/...",
    "userId": "firebase-uid",
    "createdAt": "2025-01-15T00:00:00.000Z",
    "updatedAt": "2025-01-15T00:00:00.000Z",
    "recentStatements": [
      {
        "id": "stmt-uuid",
        "fileName": "june-2025.pdf",
        "status": "processed",
        "transactionCount": 32,
        "createdAt": "2025-06-15T00:00:00.000Z"
      }
    ],
    "driveWatch": {
      "active": true,
      "expiresAt": "2025-07-15T00:00:00.000Z"
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `recentStatements` | `array` | Up to 10 most recent statements, newest first. |
| `driveWatch.active` | `boolean` | Whether a Drive watch is currently registered. |
| `driveWatch.expiresAt` | `string \| null` | Watch expiration timestamp. |

---

## PATCH /accounts/:id

Update account metadata. All fields are optional — only provided fields are changed.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Account ID (UUID). |

### Request Body

| Field | Type | Constraints |
|-------|------|-------------|
| `name` | `string` | 1–100 characters |
| `institution` | `string` | 1–100 characters |
| `type` | `string` | `"checking"`, `"savings"`, or `"credit_card"` |
| `currency` | `string` | Exactly 3 characters |
| `expenseSign` | `string` | `"negative"` or `"positive"` |

### Response — `200 OK`

```json
{
  "data": {
    "id": "uuid",
    "name": "Updated Name",
    "...": "..."
  }
}
```

---

## DELETE /accounts/:id

Soft-delete an account. This stops all active Drive watches for the account and marks it as deleted. The Drive folder is **not** deleted from Google Drive.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Account ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "deleted": true,
    "driveFolderUrl": "https://drive.google.com/drive/folders/..."
  }
}
```

### Side Effects

- All active Drive watch channels for this account are stopped via the Google Drive API.
- The account document is updated with `isDeleted: true` and a `deletedAt` timestamp.

---

## GET /accounts/:id/files

List files in the account's Google Drive folder.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Account ID (UUID). |

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "drive-file-id",
      "name": "june-2025.pdf",
      "mimeType": "application/pdf",
      "size": "245632",
      "createdTime": "2025-06-15T10:30:00.000Z",
      "webViewLink": "https://drive.google.com/file/d/.../view"
    }
  ]
}
```

Each file in the response:

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Google Drive file ID. |
| `name` | `string` | File name. |
| `mimeType` | `string` | MIME type of the file. |
| `size` | `string` | File size in bytes. |
| `createdTime` | `string` | ISO 8601 creation timestamp. |
| `webViewLink` | `string` | Link to view the file in Google Drive. |

---

## POST /accounts/:id/refresh-watch

Re-register the Drive push-notification watch for this account. Stops the existing watch channel and creates a new one. Use this when a watch has expired or needs to be reset.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Account ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "id": "new-channel-id",
    "accountId": "account-uuid",
    "channelId": "new-channel-id",
    "folderId": "drive-folder-id",
    "resourceId": "drive-resource-id",
    "userId": "firebase-uid",
    "expiration": "2025-08-15T00:00:00.000Z",
    "pageToken": "...",
    "createdAt": "2025-07-15T00:00:00.000Z"
  }
}
```

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Account does not exist or has no active watch to renew. |
| `DRIVE_ERROR` | Google Drive API call to stop or create the watch failed. |
