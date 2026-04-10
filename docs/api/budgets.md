# Budgets

Budgets set spending targets for categories over recurring periods. Each budget tracks actual spend against a target amount and projects whether spending is on track.

## Period Alignment

Budgets operate on fixed calendar periods:

| Period | Bounds |
|--------|--------|
| `weekly` | Monday 00:00:00 → Sunday 23:59:59 |
| `monthly` | 1st of month 00:00:00 → last day of month 23:59:59 |
| `yearly` | January 1 00:00:00 → December 31 23:59:59 |

The current period is determined from the server's current date. The `startDate` field on a budget records when the user started tracking this budget, not the start of the current period.

A category can have at most **one budget per period** (e.g., one monthly budget and one yearly budget for "Groceries", but not two monthly budgets). Attempting to create a duplicate raises a `CONFLICT` error.

## Spend Calculation

Actual spend is computed by summing amounts across both items and transactions categorized under the budget's category (including all descendant categories):

1. **Items** with `categoryId` matching the budget category or any descendant, dated within the period.
2. **Transactions** with `itemCount == 0` and `categoryId` matching, dated within the period.

This avoids double-counting: transactions with items contribute their item-level spend, while transactions without items contribute their transaction-level amount.

---

## POST /budgets

Create a new budget.

### Request Body

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `categoryId` | `string` | yes | Must reference an existing category. |
| `amount` | `number` | yes | Positive number (budget target). |
| `period` | `string` | yes | `"weekly"`, `"monthly"`, or `"yearly"`. |
| `startDate` | `date` | yes | When tracking begins. |

### Example Request

```json
{
  "categoryId": "groceries-uuid",
  "amount": 600,
  "period": "monthly",
  "startDate": "2025-01-01"
}
```

### Response — `200 OK`

```json
{
  "data": {
    "id": "budget-uuid",
    "categoryId": "groceries-uuid",
    "amount": 600,
    "period": "monthly",
    "startDate": "2025-01-01T00:00:00.000Z",
    "userId": "firebase-uid",
    "createdAt": "2025-01-15T00:00:00.000Z",
    "updatedAt": "2025-01-15T00:00:00.000Z",
    "categoryName": "Groceries",
    "categoryPath": ["groceries-uuid"],
    "currentSpend": 245.50,
    "remaining": 354.50,
    "percentUsed": 40.92,
    "onTrack": true,
    "dailyRate": 16.37,
    "projectedTotal": 507.33
  }
}
```

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Category does not exist. |
| `CONFLICT` | A budget already exists for this category and period. |

---

## GET /budgets

List all budgets with current-period stats.

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "budget-uuid",
      "categoryId": "groceries-uuid",
      "amount": 600,
      "period": "monthly",
      "startDate": "2025-01-01T00:00:00.000Z",
      "categoryName": "Groceries",
      "categoryPath": ["groceries-uuid"],
      "currentSpend": 245.50,
      "remaining": 354.50,
      "percentUsed": 40.92,
      "onTrack": true,
      "dailyRate": 16.37,
      "projectedTotal": 507.33
    }
  ]
}
```

### Budget Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `categoryName` | `string` | Resolved name of the target category. |
| `categoryPath` | `string[]` | Materialized path of the target category. |
| `currentSpend` | `number` | Actual spend in the current period (absolute value). |
| `remaining` | `number` | `amount - currentSpend`. Can be negative if overspent. |
| `percentUsed` | `number` | `(currentSpend / amount) * 100`. |
| `onTrack` | `boolean` | `true` if projected spend ≤ budget amount. |
| `dailyRate` | `number` | `currentSpend / elapsed days in period`. |
| `projectedTotal` | `number` | `dailyRate * total days in period`. |

---

## GET /budgets/report

Budget-vs-actual report across all budgets for the current month.

### Response — `200 OK`

```json
{
  "data": {
    "budgets": [ ... ],
    "totals": {
      "budgetedAmount": 2500,
      "totalActual": 1200.50,
      "projectedTotal": 2450.75,
      "onTrackCount": 3
    },
    "unbudgetedSpend": 350.25
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `budgets` | `array` | All budgets with their current-period stats (same shape as list). |
| `totals.budgetedAmount` | `number` | Sum of all budget amounts. |
| `totals.totalActual` | `number` | Sum of actual spend across all budgets. |
| `totals.projectedTotal` | `number` | Sum of projected totals across all budgets. |
| `totals.onTrackCount` | `integer` | Number of budgets that are on track. |
| `unbudgetedSpend` | `number` | Spend in the current month on items/transactions that are uncategorized or categorized under categories without a budget. |

---

## GET /budgets/:id

Get a single budget with detailed stats and spending history.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Budget ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "id": "budget-uuid",
    "categoryId": "groceries-uuid",
    "amount": 600,
    "period": "monthly",
    "categoryName": "Groceries",
    "currentSpend": 245.50,
    "remaining": 354.50,
    "percentUsed": 40.92,
    "onTrack": true,
    "dailyRate": 16.37,
    "projectedTotal": 507.33,
    "spendingHistory": [
      { "start": "2025-01-01T...", "end": "2025-01-31T...", "spend": 580.00 },
      { "start": "2025-02-01T...", "end": "2025-02-28T...", "spend": 520.00 },
      { "start": "2025-03-01T...", "end": "2025-03-31T...", "spend": 610.00 },
      { "start": "2025-04-01T...", "end": "2025-04-30T...", "spend": 490.00 },
      { "start": "2025-05-01T...", "end": "2025-05-31T...", "spend": 560.00 },
      { "start": "2025-06-01T...", "end": "2025-06-30T...", "spend": 245.50 }
    ]
  }
}
```

The `spendingHistory` array contains the last 6 periods (oldest first), showing actual spend per period.

---

## PATCH /budgets/:id

Update a budget. All fields are optional.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Budget ID (UUID). |

### Request Body

| Field | Type | Constraints |
|-------|------|-------------|
| `categoryId` | `string` | Must reference an existing category. |
| `amount` | `number` | Positive number. |
| `period` | `string` | `"weekly"`, `"monthly"`, or `"yearly"`. |
| `startDate` | `date` | When tracking begins. |

### Response — `200 OK`

Returns the updated budget with current-period stats.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Budget or specified category does not exist. |
| `CONFLICT` | Changing category/period would create a duplicate budget. |

---

## DELETE /budgets/:id

Delete a budget permanently.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Budget ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "deleted": true
  }
}
```
