# Items

Items represent line-level detail within a transaction — for example, individual products on a grocery receipt. Items enable more granular categorization than the transaction level.

## Routing

Items have two sets of routes:

- **Transaction-scoped** — `POST /transactions/:transactionId/items`, `GET /transactions/:transactionId/items`, `PATCH /transactions/:transactionId/items/:itemId`, `DELETE /transactions/:transactionId/items/:itemId`, `POST /transactions/:transactionId/items/bulk-categorize`
- **Cross-transaction** — `GET /items` (search items across all transactions)

## Impact on Aggregation

When a transaction has items (`itemCount > 0`):

- **Category summaries** use item-level categories, not the transaction-level category.
- **Bulk-categorize** at the transaction level is blocked; use item-level categorization instead.
- **Amount discrepancy** is computed as `transaction.amount - sum(item.amount)` and surfaced in the transaction detail view.
- **Budget spending** is calculated from items when present, falling back to transactions without items.

---

## GET /transactions/:transactionId/items

List all items for a specific transaction, ordered by creation time (ascending).

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `transactionId` | `string` | Transaction ID. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "item-uuid",
      "transactionId": "txn-uuid",
      "accountId": "account-uuid",
      "categoryId": "category-uuid",
      "receiptId": null,
      "userId": "firebase-uid",
      "description": "Organic Milk 2L",
      "amount": 5.49,
      "quantity": 1,
      "unitPrice": 5.49,
      "categoryPath": ["Food", "Groceries", "Dairy"],
      "date": "2025-06-15T00:00:00.000Z",
      "createdAt": "2025-06-15T00:00:00.000Z",
      "updatedAt": "2025-06-15T00:00:00.000Z"
    }
  ]
}
```

---

## POST /transactions/:transactionId/items

Create one or more items for a transaction. The parent transaction's `itemCount` and `itemsTotal` are recalculated after creation.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `transactionId` | `string` | Transaction ID. |

### Request Body

```json
{
  "items": [
    {
      "description": "Organic Milk 2L",
      "amount": 5.49,
      "quantity": 1,
      "unitPrice": 5.49,
      "categoryId": "dairy-category-uuid"
    },
    {
      "description": "Bread",
      "amount": 3.99,
      "quantity": null,
      "unitPrice": null,
      "categoryId": null
    }
  ]
}
```

Each item in the `items` array:

| Field | Type | Required | Default | Constraints |
|-------|------|----------|---------|-------------|
| `description` | `string` | yes | — | Min 1 character |
| `amount` | `number` | yes | — | Line total |
| `quantity` | `integer \| null` | no | `null` | Positive integer or null |
| `unitPrice` | `number \| null` | no | `null` | Price per unit or null |
| `categoryId` | `string \| null` | no | `null` | Category ID or null |

### Response — `201 Created`

```json
{
  "data": {
    "createdItems": [ ... ],
    "transaction": {
      "id": "txn-uuid",
      "itemCount": 2,
      "itemsTotal": 9.48,
      "..."
    }
  }
}
```

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Transaction does not exist. |

---

## PATCH /transactions/:transactionId/items/:itemId

Update an existing item. All fields are optional. If `amount` changes, the parent transaction's `itemsTotal` is recalculated.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `transactionId` | `string` | Transaction ID. |
| `itemId` | `string` | Item ID. |

### Request Body

| Field | Type | Description |
|-------|------|-------------|
| `description` | `string` | Item description. |
| `amount` | `number` | Line total. |
| `quantity` | `integer \| null` | Quantity. |
| `unitPrice` | `number \| null` | Unit price. |
| `categoryId` | `string \| null` | Assign or clear category. Also updates `categoryPath`. |

### Response — `200 OK`

Returns the updated item document.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Item or specified category does not exist. |

---

## DELETE /transactions/:transactionId/items/:itemId

Delete an item. The parent transaction's `itemCount` and `itemsTotal` are recalculated.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `transactionId` | `string` | Transaction ID. |
| `itemId` | `string` | Item ID. |

### Response — `200 OK`

Returns the updated parent transaction document (with recalculated `itemCount` and `itemsTotal`).

---

## POST /transactions/:transactionId/items/bulk-categorize

Assign a category to multiple items within a transaction.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `transactionId` | `string` | Transaction ID. |

### Request Body

```json
{
  "categoryId": "category-uuid",
  "itemIds": ["item-1", "item-2"]
}
```

| Field | Type | Constraints |
|-------|------|-------------|
| `categoryId` | `string` | Target category ID. |
| `itemIds` | `string[]` | At least 1 ID required. |

### Response — `200 OK`

```json
{
  "data": {
    "updated": ["item-1", "item-2"],
    "notFound": []
  }
}
```

Items that don't belong to the specified `transactionId` are treated as not found.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Specified `categoryId` does not exist. |

---

## GET /items

List items across all transactions with filtering and pagination.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | `integer` | 50 | Page size (max 200). |
| `cursor` | `string` | — | Pagination cursor. |
| `accountId` | `string` | — | Filter by account. |
| `categoryId` | `string` | — | Filter by category (uses `categoryPath` array-contains). |
| `dateFrom` | `date` | — | Items on or after this date. |
| `dateTo` | `date` | — | Items on or before this date. |
| `uncategorized` | `boolean` | — | `true` for items with `categoryId == null`. |

### Response — `200 OK`

```json
{
  "data": [ ... ],
  "meta": {
    "pagination": {
      "nextCursor": "next-item-uuid"
    }
  }
}
```

## Promotion from Receipts

When a receipt match is accepted (see [receipts.md](./receipts.md)), the receipt's raw line items are promoted to items linked to the matched transaction. These promoted items have their `receiptId` set to the source receipt. Promotion is a one-way operation — the items persist independently even if the receipt is later modified.
