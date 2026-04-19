import { v4 } from 'uuid';

export function makeAccount(overrides: Record<string, unknown> = {}) {
  return {
    createdAt: new Date(),
    currency: 'CAD',
    driveFolderId: `folder-${v4()}`,
    expenseSign: 'negative' as const,
    id: v4(),
    institution: 'Test Bank',
    name: 'Test Checking',
    type: 'checking' as const,
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeCategory(overrides: Record<string, unknown> = {}) {
  const id = (overrides.id as string) ?? v4();
  return {
    createdAt: new Date(),
    depth: 0,
    id,
    name: 'Test Category',
    parentId: null,
    path: [id],
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeTransaction(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'test-account-1',
    amount: -25.50,
    categoryId: null,
    categoryPath: [],
    counterpartTransactionId: null,
    createdAt: new Date(),
    date: new Date('2025-01-15'),
    dedupeHash: `hash-${v4()}`,
    description: 'Test Transaction',
    id: v4(),
    isTransfer: false,
    itemCount: 0,
    itemsTotal: null,
    merchant: 'Test Merchant',
    notes: '',
    processingPhase: 'idle' as const,
    rawAmount: 25.50,
    receiptId: null,
    statementId: 'test-statement-1',
    status: 'draft' as const,
    transferGroupId: null,
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeItem(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'test-account-1',
    amount: 10.00,
    categoryId: null,
    categoryPath: [],
    createdAt: new Date(),
    date: new Date('2025-01-15'),
    description: 'Test Item',
    id: v4(),
    quantity: null,
    receiptId: null,
    transactionId: 'test-transaction-1',
    unitPrice: null,
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeStatement(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'test-account-1',
    balanceCheck: 'unknown' as const,
    balanceDelta: null,
    closingBalance: null,
    createdAt: new Date(),
    driveFileId: `file-${v4()}`,
    errorMessage: null,
    fileName: 'statement-2025-01.pdf',
    id: v4(),
    openingBalance: null,
    periodEnd: new Date('2025-01-31'),
    periodStart: new Date('2025-01-01'),
    processingCancelRequested: false,
    status: 'pending' as const,
    transactionCount: 0,
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeReceipt(overrides: Record<string, unknown> = {}) {
  return {
    createdAt: new Date(),
    date: new Date('2025-01-15'),
    fileName: 'receipt.jpg',
    id: v4(),
    itemsPromoted: false,
    matchConfidence: 0,
    matchedTransactionId: null,
    merchant: 'Test Store',
    rawLineItems: [],
    status: 'draft' as const,
    storageUrl: 'https://storage.example.com/receipt.jpg',
    suggestedTransactionIds: [],
    total: 25.50,
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeBudget(overrides: Record<string, unknown> = {}) {
  return {
    amount: 500,
    categoryId: 'test-category-1',
    createdAt: new Date(),
    id: v4(),
    period: 'monthly' as const,
    startDate: new Date('2025-01-01'),
    updatedAt: new Date(),
    userId: 'test-user-1',
    ...overrides,
  };
}

export function makeDriveWatch(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'test-account-1',
    channelId: v4(),
    createdAt: new Date(),
    expiration: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    folderId: `folder-${v4()}`,
    id: v4(),
    pageToken: '1',
    resourceId: `resource-${v4()}`,
    userId: 'test-user-1',
    ...overrides,
  };
}
