# Schema Reference

All types are derived from Zod schemas — the schemas are the single source of truth. This document lists every schema with its TypeScript type equivalent, constraints, defaults, and nullable fields.

Source files are in `functions/src/schemas/`.

---

## Common (`common.schema.ts`)

### `paginationParams`

```typescript
type PaginationParams = {
  cursor?: string;         // optional
  limit: number;           // int, min 1, max 200, default 50 (coerced from string)
};
```

### `paginationMeta`

```typescript
type PaginationMeta = {
  nextCursor: string | null;
  totalEstimate?: number;  // int, nonnegative, optional
};
```

### `dateRangeParams`

```typescript
type DateRangeParams = {
  dateFrom?: Date;         // coerced from string, optional
  dateTo?: Date;           // coerced from string, optional
};
```

### `sortParam`

```typescript
type SortParam = {
  sortBy?: string;
  sortOrder: "asc" | "desc";  // default "desc"
};
```

### `apiSuccessEnvelope`

Generic envelope factory:

```typescript
type ApiSuccess<T> = {
  data: T;
  meta?: Record<string, unknown>;
};
```

### `apiErrorEnvelope`

```typescript
type ApiError = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};
```

### `firestoreTimestamp`

Accepts either a `Date` or a Firestore `{ _seconds, _nanoseconds }` object and transforms to `Date`.

---

## Account (`account.schema.ts`)

### `accountBase` / `createAccountRequest`

```typescript
type CreateAccountRequest = {
  currency: string;        // exactly 3 characters, default "CAD"
  expenseSign: "negative" | "positive";
  institution: string;     // min 1, max 100
  name: string;            // min 1, max 100
  type: "checking" | "credit_card" | "savings";
};
```

### `updateAccountRequest`

All fields from `accountBase` made optional via `.partial()`.

### `accountDoc`

```typescript
type Account = CreateAccountRequest & {
  id: string;
  driveFolderId: string;
  userId: string;
  createdAt: Date;         // firestoreTimestamp
  updatedAt: Date;         // firestoreTimestamp
};
```

### `accountResponse`

```typescript
type AccountResponse = Account & {
  driveFolderUrl?: string;               // URL, optional
  driveWatch?: {
    active: boolean;
    expiresAt: Date | null;              // nullable firestoreTimestamp
  };
  latestStatementDate: Date | null;      // nullable firestoreTimestamp
  statementCount: number;                // int, nonnegative
  transactionCount?: number;             // int, nonnegative, optional
};
```

---

## Budget (`budget.schema.ts`)

### `budgetBase` / `createBudgetRequest`

```typescript
type CreateBudgetRequest = {
  categoryId: string;
  amount: number;          // positive
  period: "monthly" | "weekly" | "yearly";
  startDate: Date;         // coerced from string
};
```

### `updateBudgetRequest`

All fields from `budgetBase` made optional via `.partial()`.

### `budgetDoc`

```typescript
type Budget = CreateBudgetRequest & {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
};
```

### `budgetResponse`

```typescript
type BudgetResponse = Budget & {
  categoryName: string;
  categoryPath: string[];
  currentSpend: number;
  dailyRate?: number;
  onTrack: boolean;
  percentUsed: number;
  projectedTotal?: number;
  remaining: number;
};
```

---

## Category (`category.schema.ts`)

### `categoryBase` / `createCategoryRequest`

```typescript
type CreateCategoryRequest = {
  parentId: string | null;     // nullable, default null
  name: string;                // min 1, max 100
};
```

### `updateCategoryRequest`

All fields from `categoryBase` made optional via `.partial()`.

### `categoryDoc`

```typescript
type Category = CreateCategoryRequest & {
  id: string;
  userId: string;
  createdAt: Date;
  depth: number;               // int, nonnegative
  path: string[];              // materialized path (array of category IDs)
  updatedAt: Date;
};
```

### `categoryResponse`

```typescript
type CategoryResponse = Category & {
  childCount: number;                   // int, nonnegative
  descendantUsageCount?: number;        // int, nonnegative, optional
  hasBudget?: boolean;
  itemCount?: number;                   // int, nonnegative, optional
  transactionCount?: number;            // int, nonnegative, optional
};
```

### `categoryTreeNode`

Recursive type:

```typescript
type CategoryTreeNode = CategoryResponse & {
  children: CategoryTreeNode[];         // default []
};
```

---

## Statement (`statement.schema.ts`)

### `statementStatus`

```typescript
type StatementStatus = "error" | "pending" | "processed" | "processing";
```

### `statementDoc`

```typescript
type Statement = {
  id: string;
  accountId: string;
  driveFileId: string;
  userId: string;
  createdAt: Date;
  errorMessage: string | null;          // nullable, default null
  fileName: string;
  periodEnd: Date | null;               // nullable, default null
  periodStart: Date | null;             // nullable, default null
  status: StatementStatus;              // default "pending"
  transactionCount: number;             // int, nonnegative, default 0
  updatedAt: Date;
};
```

### `statementResponse`

```typescript
type StatementResponse = Statement & {
  accountName?: string;
  driveFileUrl?: string;                // URL, optional
  duplicatesSkipped?: number;           // int, nonnegative, optional
  processingDurationMs?: number | null;
  processingLog?: Array<{
    status: StatementStatus;
    timestamp: Date;
  }>;
};
```

---

## Transaction (`transaction.schema.ts`)

### `transactionStatus`

```typescript
type TransactionStatus = "confirmed" | "draft";
```

### `transactionDoc`

```typescript
type Transaction = {
  id: string;
  accountId: string;
  categoryId: string | null;            // nullable, default null
  receiptId: string | null;             // nullable, default null
  statementId: string;
  userId: string;
  amount: number;
  categoryPath: string[];               // default []
  createdAt: Date;
  date: Date;
  dedupeHash: string;
  description: string;
  itemCount: number;                    // int, nonnegative, default 0
  itemsTotal: number | null;            // nullable, default null
  merchant: string;                     // default ""
  notes: string;                        // default ""
  rawAmount: number;
  status: TransactionStatus;            // default "draft"
  updatedAt: Date;
};
```

### `updateTransactionRequest`

```typescript
type UpdateTransactionRequest = {
  categoryId?: string | null;           // nullable, optional
  merchant?: string;
  notes?: string;
  status?: TransactionStatus;
};
```

### `transactionResponse`

```typescript
type TransactionResponse = Transaction & {
  accountName?: string;
  amountDiscrepancy?: number | null;
  categoryName?: string | null;
  itemsCategorized?: number;            // int, nonnegative, optional
  receiptStatus?: string | null;
  statementFileName?: string;
};
```

### `transactionFilters`

```typescript
type TransactionFilters = {
  accountId?: string;
  categoryId?: string;
  dateFrom?: Date;                      // coerced
  dateTo?: Date;                        // coerced
  hasItems?: boolean;                   // coerced
  hasReceipt?: boolean;                 // coerced
  search?: string;
  status?: TransactionStatus;
  uncategorized?: boolean;              // coerced
};
```

### `bulkConfirmRequest`

```typescript
type BulkConfirmRequest = {
  transactionIds: string[];             // min 1
};
```

### `bulkCategorizeRequest`

```typescript
type BulkCategorizeRequest = {
  categoryId: string;
  transactionIds: string[];             // min 1
};
```

### `transactionSummaryParams`

```typescript
type TransactionSummaryParams = {
  accountId?: string;
  dateFrom?: Date;                      // coerced
  dateTo?: Date;                        // coerced
  groupBy: "account" | "category" | "day" | "month" | "week";
  status?: TransactionStatus;
};
```

---

## Item (`item.schema.ts`)

### `itemBase` / `createItemRequest`

```typescript
type CreateItemRequest = {
  categoryId: string | null;            // nullable, default null
  amount: number;
  description: string;                  // min 1
  quantity: number | null;              // int, positive, nullable, default null
  unitPrice: number | null;             // nullable, default null
};
```

### `createItemsRequest`

```typescript
type CreateItemsRequest = {
  items: CreateItemRequest[];           // min 1
};
```

### `updateItemRequest`

All fields from `itemBase` made optional via `.partial()`.

### `itemDoc`

```typescript
type Item = CreateItemRequest & {
  id: string;
  accountId: string;
  receiptId: string | null;            // nullable, default null
  transactionId: string;
  userId: string;
  categoryPath: string[];              // default []
  createdAt: Date;
  date: Date;
  updatedAt: Date;
};
```

### `itemResponse`

```typescript
type ItemResponse = Item & {
  categoryName?: string | null;
  categoryPath: string[];
  transactionAmount?: number;
  transactionDescription?: string;
};
```

### `bulkCategorizeItemsRequest`

```typescript
type BulkCategorizeItemsRequest = {
  categoryId: string;
  itemIds: string[];                    // min 1
};
```

### `itemFilters`

```typescript
type ItemFilters = {
  accountId?: string;
  categoryId?: string;
  dateFrom?: Date;                      // coerced
  dateTo?: Date;                        // coerced
  uncategorized?: boolean;              // coerced
};
```

---

## Receipt (`receipt.schema.ts`)

### `receiptStatus`

```typescript
type ReceiptStatus = "draft" | "matched" | "unmatched";
```

### `rawLineItem`

```typescript
type RawLineItem = {
  amount: number;
  description: string;
  quantity: number | null;              // int, positive, nullable, default null
  unitPrice: number | null;             // nullable, default null
};
```

### `receiptDoc`

```typescript
type Receipt = {
  id: string;
  matchedTransactionId: string | null;  // nullable, default null
  userId: string;
  createdAt: Date;
  date: Date | null;                    // nullable, default null
  fileName: string;
  itemsPromoted: boolean;              // default false
  matchConfidence: number;             // min 0, max 1, default 0
  merchant: string;                    // default ""
  rawLineItems: RawLineItem[];         // default []
  status: ReceiptStatus;               // default "draft"
  storageUrl: string;
  suggestedTransactionIds: string[];   // default []
  total: number | null;                // nullable, default null
  updatedAt: Date;
};
```

### `updateReceiptRequest`

```typescript
type UpdateReceiptRequest = {
  matchedTransactionId?: string | null;
  date?: Date;                          // coerced
  merchant?: string;
  total?: number;
};
```

### `receiptResponse`

```typescript
type ReceiptResponse = Receipt & {
  matchedTransaction?: unknown;
  promotedItems?: unknown[];
  suggestedTransactions?: Array<{
    transactionId: string;
    amount: number;
    confidence: number;
    date: Date;
    merchant: string;
  }>;
};
```

### `acceptMatchRequest`

```typescript
type AcceptMatchRequest = {
  transactionId: string;
};
```

---

## Drive Watch (`driveWatch.schema.ts`)

### `driveWatchDoc`

```typescript
type DriveWatch = {
  id: string;
  accountId: string;
  channelId: string;
  folderId: string;
  resourceId: string;
  userId: string;
  createdAt: Date;
  expiration: Date;
  pageToken: string;                    // default ""
};
```

---

## Gemini (`gemini.schema.ts`)

These schemas validate Gemini API responses, not user-facing data.

### `geminiStatementExtraction`

```typescript
type GeminiStatementExtraction = {
  periodEnd: string | null;             // nullable, default null
  periodStart: string | null;           // nullable, default null
  transactions: Array<{
    amount: number;
    date: string;
    description: string;
    merchant: string;                   // default ""
    type: "credit" | "debit";
  }>;
};
```

### `geminiReceiptExtraction`

```typescript
type GeminiReceiptExtraction = {
  date: string | null;                  // nullable, default null
  lineItems: Array<{
    description: string;
    quantity: number | null;            // int, positive, nullable, default null
    totalPrice: number;
    unitPrice: number | null;           // nullable, default null
  }>;
  merchant: string;                     // default ""
  total: number | null;                 // nullable, default null
};
```

### `geminiCategorySuggestion`

```typescript
type GeminiCategorySuggestion = {
  categoryId: string;
  confidence: number;                   // min 0, max 1
  description: string;
};
```

### `geminiBatchCategorySuggestions`

```typescript
type GeminiBatchCategorySuggestions = {
  suggestions: Array<{
    categoryId: string | null;          // nullable
    confidence: number;                 // min 0, max 1
    itemIndex: number;                  // int, nonnegative
  }>;
};
```

---

## User (`user.schema.ts`)

### `userDoc`

```typescript
type User = {
  userId: string;
  createdAt: Date;
  displayName: string;
  email: string;                        // email format
  hasRefreshToken: boolean;             // default false
};
```

---

## Config (`config.schema.ts`)

### `appConfig`

```typescript
type AppConfig = {
  googleClientId: string;               // min 1
  corsOrigin: string;                   // URL, min 1
  geminiApiKey: string;                 // min 1
  googleClientSecret: string;           // min 1
  tokenEncryptionKey: string;           // min 32
};
```

This schema validates environment variables at startup via `parseConfig()`.
