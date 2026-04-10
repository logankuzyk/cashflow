# Dashboard

The dashboard provides aggregated views over financial data. All endpoints default to the **current calendar month** when no date range is specified.

---

## GET /dashboard/overview

High-level financial summary for a date range.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `dateFrom` | `date` | 1st of current month | Start of date range. |
| `dateTo` | `date` | Last day of current month | End of date range. |

### Response — `200 OK`

```json
{
  "data": {
    "totalIncome": 3200.00,
    "totalExpenses": 1850.75,
    "net": 1349.25,
    "transactionCount": 45,
    "averageTransactionAmount": 56.12,
    "draftTransactionCount": 12,
    "unmatchedReceiptCount": 0
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `totalIncome` | `number` | Sum of all positive-amount transactions. |
| `totalExpenses` | `number` | Sum of absolute negative-amount transactions. |
| `net` | `number` | `totalIncome - totalExpenses`. |
| `transactionCount` | `integer` | Total transactions in range. |
| `averageTransactionAmount` | `number` | Mean of absolute transaction amounts. |
| `draftTransactionCount` | `integer` | Transactions still in `"draft"` status. |
| `unmatchedReceiptCount` | `integer` | Receipts awaiting match. |

---

## GET /dashboard/spending-by-category

Spending breakdown grouped by category for a date range.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `dateFrom` | `date` | 1st of current month | Start of date range. |
| `dateTo` | `date` | Last day of current month | End of date range. |

### Response — `200 OK`

```json
{
  "data": [
    {
      "categoryId": "groceries-uuid",
      "categoryName": "Groceries",
      "totalIncome": 0,
      "totalExpenses": 450.25,
      "net": -450.25,
      "transactionCount": 12
    },
    {
      "categoryId": "uncategorized",
      "categoryName": "Uncategorized",
      "totalIncome": 0,
      "totalExpenses": 120.00,
      "net": -120.00,
      "transactionCount": 5
    }
  ]
}
```

This endpoint uses the most-granular-data rule: transactions with items contribute at the item category level, not the transaction level. Transactions/items without a category appear under `"uncategorized"`.

---

## GET /dashboard/spending-over-time

Time-series spending data, optionally filtered by account or category.

### Query Parameters

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `dateFrom` | `date` | 1st of current month | Start of date range. |
| `dateTo` | `date` | Last day of current month | End of date range. |
| `bucket` | `string` | `"day"` | Time bucket: `"day"`, `"week"`, or `"month"`. |
| `accountId` | `string` | — | Filter by account. |
| `categoryId` | `string` | — | Filter by category (when provided, uses item-level data). |

### Response — `200 OK`

```json
{
  "data": [
    {
      "groupKey": "2025-06-01",
      "groupLabel": "2025-06-01",
      "totalIncome": 0,
      "totalExpenses": 85.50,
      "net": -85.50,
      "transactionCount": 3
    },
    {
      "groupKey": "2025-06-02",
      "groupLabel": "2025-06-02",
      "totalIncome": 200.00,
      "totalExpenses": 42.00,
      "net": 158.00,
      "transactionCount": 2
    }
  ]
}
```

When `categoryId` is provided, the endpoint queries items by category and returns a single aggregate row rather than a time series, reflecting item-level amounts for that category.

---

## GET /dashboard/forecast

Simple spending forecast based on current monthly budget spending rates.

### Query Parameters

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `currentBalance` | `number` | yes | The user's current account balance. |
| `targetDate` | `date` | no | Forecast to this date (defaults to today). |

### Formula

```
dailySpendRate = totalMonthlyBudgetedSpend / elapsedDaysThisMonth
projectedSpend = dailySpendRate × daysUntilTarget
projectedBalance = currentBalance - projectedSpend
```

Where:
- `totalMonthlyBudgetedSpend` is the sum of `currentSpend` across all monthly budgets.
- `elapsedDaysThisMonth` is the number of days from the 1st of the month to today (minimum 1).
- `daysUntilTarget` is the number of days from now to `targetDate` (minimum 1).

### Response — `200 OK`

```json
{
  "data": {
    "currentBalance": 5000.00,
    "targetDate": "2025-07-01T00:00:00.000Z",
    "daysUntilTarget": 15,
    "dailySpendRate": 65.33,
    "projectedSpend": 979.95,
    "projectedBalance": 4020.05
  }
}
```

---

## GET /dashboard/accounts-overview

Per-account spending summary for the current month.

### Response — `200 OK`

```json
{
  "data": [
    {
      "accountId": "account-uuid",
      "accountName": "Main Checking",
      "totalIncome": 3200.00,
      "totalExpenses": 1200.50,
      "net": 1999.50,
      "transactionCount": 28
    },
    {
      "accountId": "credit-uuid",
      "accountName": "Visa",
      "totalIncome": 0,
      "totalExpenses": 650.25,
      "net": -650.25,
      "transactionCount": 17
    }
  ]
}
```
