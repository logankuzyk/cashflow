# Transactions

Transactions are the core financial records. They are created automatically during statement processing and represent individual debits or credits on a financial account.

## Status

| Status | Description |
|--------|-------------|
| `draft` | Freshly extracted from a statement. Not yet reviewed by the user. |
| `confirmed` | User has reviewed and accepted the transaction. |

## Most-Granular-Data Rule

When a transaction has **items** (line-level detail), the items take precedence for categorization and aggregation:

- Transaction-level `categoryId` applies only when `itemCount == 0`.
- Bulk-categorize operations skip transactions that have items (those must be categorized at the item level).
- Summary/dashboard endpoints use item-level amounts and categories when items exist, falling back to transaction-level data otherwise.

---

## GET /transactions

List transactions with filtering and pagination.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | `integer` | 50 | Page size (max 200). |
| `cursor` | `string` | — | Pagination cursor. |
| `accountId` | `string` | — | Filter by account. |
| `categoryId` | `string` | — | Filter by category (uses `categoryPath` array-contains, so this matches transactions assigned to this category or any descendant). |
| `status` | `string` | — | `"draft"` or `"confirmed"`. |
| `dateFrom` | `date` | — | Transactions on or after this date. |
| `dateTo` | `date` | — | Transactions on or before this date. |
| `hasItems` | `boolean` | — | `true` to include only transactions with items. |
| `hasReceipt` | `boolean` | — | `true` to include only transactions with a linked receipt. |
| `uncategorized` | `boolean` | — | `true` to include only transactions with no category and no items. |
| `search` | `string` | — | Case-insensitive substring match against `description` or `merchant`. Applied as a post-filter after Firestore query. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "txn-uuid",
      "accountId": "account-uuid",
      "statementId": "statement-uuid",
      "categoryId": "category-uuid",
      "receiptId": null,
      "userId": "firebase-uid",
      "amount": -42.50,
      "rawAmount": 42.50,
      "date": "2025-06-15T00:00:00.000Z",
      "description": "GROCERY STORE #123",
      "merchant": "Grocery Store",
      "status": "draft",
      "notes": "",
      "dedupeHash": "sha256-hex",
      "categoryPath": ["Food", "Groceries"],
      "itemCount": 0,
      "itemsTotal": null,
      "createdAt": "2025-06-15T00:00:00.000Z",
      "updatedAt": "2025-06-15T00:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "nextCursor": "next-txn-uuid"
    }
  }
}
```

---

## GET /transactions/summary

Aggregate transaction data grouped by a dimension.

### Query Parameters

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `groupBy` | `string` | yes | `"day"`, `"week"`, `"month"`, `"account"`, or `"category"`. |
| `dateFrom` | `date` | no | Start of date range. |
| `dateTo` | `date` | no | End of date range. |
| `accountId` | `string` | no | Filter by account. |
| `status` | `string` | no | Filter by transaction status. |

When `groupBy` is `"category"`, the summary respects the most-granular-data rule: itemized transactions contribute their item-level amounts and categories rather than the transaction-level category.

### Response — `200 OK`

```json
{
  "data": [
    {
      "groupKey": "2025-06",
      "groupLabel": "2025-06",
      "totalIncome": 3200.00,
      "totalExpenses": 1850.75,
      "net": 1349.25,
      "transactionCount": 45
    }
  ]
}
```

| Field | Type | Description |
|-------|------|-------------|
| `groupKey` | `string` | Machine-readable bucket key (date string, account ID, or category ID). |
| `groupLabel` | `string` | Human-readable label (date string, account name, or category name). |
| `totalIncome` | `number` | Sum of positive amounts. |
| `totalExpenses` | `number` | Sum of absolute negative amounts. |
| `net` | `number` | `totalIncome - totalExpenses`. |
| `transactionCount` | `integer` | Number of transactions in this bucket. |

---

## GET /transactions/:id

Get a single transaction with enriched metadata.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Transaction ID. |

### Response — `200 OK`

```json
{
  "data": {
    "id": "txn-uuid",
    "accountId": "account-uuid",
    "accountName": "Main Checking",
    "statementId": "statement-uuid",
    "statementFileName": "june-2025.pdf",
    "categoryId": "category-uuid",
    "receiptId": "receipt-uuid",
    "receiptStatus": "matched",
    "amount": -42.50,
    "rawAmount": 42.50,
    "date": "2025-06-15T00:00:00.000Z",
    "description": "GROCERY STORE #123",
    "merchant": "Grocery Store",
    "status": "confirmed",
    "notes": "Weekly groceries",
    "itemCount": 5,
    "itemsTotal": 40.25,
    "amountDiscrepancy": -2.25,
    "items": [ ... ]
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `accountName` | `string` | Resolved account name. |
| `statementFileName` | `string` | Name of the source statement file. |
| `receiptStatus` | `string \| null` | Status of the linked receipt, if any. |
| `amountDiscrepancy` | `number \| null` | `transaction.amount - sum(item.amount)` when items exist. `null` when no items. |
| `items` | `array` | Full list of items belonging to this transaction. |

---

## PATCH /transactions/:id

Update a transaction.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Transaction ID. |

### Request Body

| Field | Type | Description |
|-------|------|-------------|
| `categoryId` | `string \| null` | Assign or clear a category. Also updates `categoryPath`. |
| `merchant` | `string` | Override the merchant name. |
| `notes` | `string` | Free-text notes. |
| `status` | `string` | `"draft"` or `"confirmed"`. |

### Response — `200 OK`

Returns the updated transaction document.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Transaction or specified category does not exist. |

---

## POST /transactions/bulk-confirm

Confirm multiple transactions in a single request.

### Request Body

```json
{
  "transactionIds": ["txn-1", "txn-2", "txn-3"]
}
```

| Field | Type | Constraints |
|-------|------|-------------|
| `transactionIds` | `string[]` | At least 1 ID required. |

### Response — `200 OK`

```json
{
  "data": {
    "confirmed": ["txn-1", "txn-3"],
    "alreadyConfirmed": ["txn-2"],
    "notFound": []
  }
}
```

---

## POST /transactions/bulk-categorize

Assign a category to multiple transactions in a single request. Transactions that already have items are skipped (categorize at the item level instead).

### Request Body

```json
{
  "categoryId": "category-uuid",
  "transactionIds": ["txn-1", "txn-2", "txn-3"]
}
```

| Field | Type | Constraints |
|-------|------|-------------|
| `categoryId` | `string` | Target category ID. |
| `transactionIds` | `string[]` | At least 1 ID required. |

### Response — `200 OK`

```json
{
  "data": {
    "updated": ["txn-1"],
    "skippedHasItems": ["txn-2"],
    "notFound": ["txn-3"]
  }
}
```

| Field | Description |
|-------|-------------|
| `updated` | IDs that were successfully categorized. |
| `skippedHasItems` | IDs skipped because they have items (must be categorized per-item). |
| `notFound` | IDs that do not exist. |

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Specified `categoryId` does not exist. |

## Deduplication

Each transaction has a `dedupeHash` computed from `accountId + date + amount + description` using SHA-256. During statement processing, a transaction is skipped if another transaction with the same hash already exists in the user's collection.
