# Receipts

Receipts are uploaded images or PDFs of purchase receipts. The system uses Gemini to extract structured data (merchant, date, total, line items) and then attempts to match the receipt to an existing transaction.

## Matching Lifecycle

```
draft → matched
      ↘ unmatched → (rematch) → matched
```

1. **draft** — Receipt uploaded, Gemini extraction complete, matching in progress.
2. **matched** — A transaction match has been accepted. Line items promoted to items.
3. **unmatched** — User rejected all suggested matches, or no candidates were found.

### Match Scoring

The system scores candidate transactions using a weighted formula:

| Factor | Weight | Logic |
|--------|--------|-------|
| Date proximity | 0.35 | Decays linearly over a ±3-day window. |
| Amount similarity | 0.45 | Compares `abs(receipt.total)` to `abs(transaction.amount)` within 1% tolerance. |
| Merchant overlap | 0.20 | Exact match (0.20) or substring containment (0.15). |

Candidates are filtered by date window (±3 days) and amount tolerance (1%) before scoring. The top candidates are stored as `suggestedTransactionIds` on the receipt.

---

## POST /receipts/upload

Upload a receipt file for extraction and matching.

### Request Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `fileName` | `string` | yes | Original file name. |
| `mimeType` | `string` | yes | MIME type (e.g., `"image/jpeg"`, `"application/pdf"`). |
| `fileContent` | `string` | yes | Base64-encoded file content. |

### Example Request

```json
{
  "fileName": "receipt-grocery.jpg",
  "mimeType": "image/jpeg",
  "fileContent": "/9j/4AAQ..."
}
```

### Response — `201 Created`

```json
{
  "data": {
    "id": "receipt-uuid",
    "userId": "firebase-uid",
    "fileName": "receipt-grocery.jpg",
    "storageUrl": "drive-file-id",
    "webViewLink": "https://drive.google.com/file/d/.../view",
    "status": "draft",
    "merchant": "Grocery Store",
    "date": "2025-06-15T00:00:00.000Z",
    "total": 42.50,
    "rawLineItems": [
      {
        "description": "Organic Milk 2L",
        "amount": 5.49,
        "quantity": 1,
        "unitPrice": 5.49
      }
    ],
    "matchedTransactionId": null,
    "matchConfidence": 0.85,
    "suggestedTransactionIds": ["txn-1", "txn-2"],
    "itemsPromoted": false,
    "createdAt": "2025-06-15T00:00:00.000Z",
    "updatedAt": "2025-06-15T00:00:00.000Z"
  }
}
```

### Prerequisites

The user must have a `receiptsFolderId` configured in their user profile. The uploaded file is stored in this Drive folder.

### Side Effects

1. File uploaded to the user's receipts Drive folder.
2. Gemini extracts merchant, date, total, and line items.
3. System searches for matching transactions and populates `suggestedTransactionIds`.

---

## GET /receipts

List receipts with optional filters.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | `integer` | 50 | Page size (max 200). |
| `cursor` | `string` | — | Pagination cursor. |
| `dateFrom` | `date` | — | Receipts created on or after this date. |
| `dateTo` | `date` | — | Receipts created on or before this date. |
| `status` | `string` | — | `"draft"`, `"matched"`, or `"unmatched"`. |

### Response — `200 OK`

```json
{
  "data": [ ... ],
  "meta": {
    "pagination": {
      "nextCursor": null
    }
  }
}
```

---

## GET /receipts/:id

Get a single receipt with matched/suggested transaction details.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Receipt ID. |

### Response — `200 OK`

```json
{
  "data": {
    "id": "receipt-uuid",
    "status": "draft",
    "merchant": "Grocery Store",
    "date": "2025-06-15T00:00:00.000Z",
    "total": 42.50,
    "rawLineItems": [ ... ],
    "matchedTransactionId": null,
    "matchConfidence": 0.85,
    "suggestedTransactionIds": ["txn-1"],
    "matchedTransaction": null,
    "suggestedTransactions": [
      {
        "id": "txn-1",
        "amount": -42.50,
        "date": "2025-06-15T00:00:00.000Z",
        "description": "GROCERY STORE #123",
        "merchant": "Grocery Store"
      }
    ]
  }
}
```

---

## PATCH /receipts/:id

Update receipt metadata (e.g., correct merchant, date, or total before matching).

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Receipt ID. |

### Request Body

| Field | Type | Description |
|-------|------|-------------|
| `merchant` | `string` | Corrected merchant name. |
| `date` | `date` | Corrected receipt date. |
| `total` | `number` | Corrected total amount. |
| `matchedTransactionId` | `string \| null` | Manually set or clear the matched transaction. |

### Response — `200 OK`

Returns the updated receipt document.

---

## POST /receipts/:id/accept-match

Accept a transaction match for this receipt. This promotes the receipt's line items into items on the matched transaction.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Receipt ID. |

### Request Body

```json
{
  "transactionId": "txn-uuid"
}
```

### Response — `200 OK`

```json
{
  "data": {
    "receipt": {
      "id": "receipt-uuid",
      "status": "matched",
      "matchedTransactionId": "txn-uuid",
      "matchConfidence": 1,
      "itemsPromoted": true
    },
    "transaction": {
      "id": "txn-uuid",
      "itemCount": 5,
      "itemsTotal": 40.25,
      "receiptId": "receipt-uuid"
    },
    "items": [
      {
        "id": "item-uuid",
        "description": "Organic Milk 2L",
        "amount": 5.49,
        "receiptId": "receipt-uuid",
        "transactionId": "txn-uuid"
      }
    ]
  }
}
```

### Side Effects

1. Each raw line item from the receipt is created as an item linked to the transaction.
2. The receipt is marked `status: "matched"`, `matchConfidence: 1`, `itemsPromoted: true`.
3. The transaction is updated with `receiptId`, `itemCount`, and `itemsTotal`.
4. `suggestedTransactionIds` is cleared.

---

## POST /receipts/:id/reject-match

Reject all suggested matches. Sets the receipt to `"unmatched"`.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Receipt ID. |

### Response — `200 OK`

```json
{
  "data": {
    "id": "receipt-uuid",
    "status": "unmatched",
    "matchedTransactionId": null,
    "matchConfidence": 0,
    "suggestedTransactionIds": []
  }
}
```

---

## POST /receipts/:id/rematch

Re-run the matching algorithm to find new transaction candidates. Useful after new statements have been processed or receipt metadata has been corrected.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Receipt ID. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "transactionId": "txn-uuid",
      "confidence": 0.92
    }
  ]
}
```

Returns an array of candidate matches sorted by confidence (descending). The receipt's `suggestedTransactionIds` and `matchConfidence` are updated in Firestore.

## Item Promotion

When a match is accepted, receipt line items are converted to items. Each promoted item:

- Inherits `accountId` and `date` from the matched transaction.
- Has `receiptId` set to the source receipt.
- Starts with `categoryId: null` (must be categorized separately).
- Promotion is **one-way** — promoted items are independent entities. Modifying or deleting the receipt does not affect them.
