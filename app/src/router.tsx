import { createRouter, createRoute, createRootRoute, Outlet, redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { auth } from '@/lib/firebase';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui/Spinner';
import { lazy } from 'react';

const LoginPage = lazy(() => import('@/pages/Login'));
const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const AccountsListPage = lazy(() => import('@/pages/accounts/AccountsList'));
const AccountDetailPage = lazy(() => import('@/pages/accounts/AccountDetail'));
const TransactionsListPage = lazy(() => import('@/pages/transactions/TransactionsList'));
const TransactionDetailPage = lazy(() => import('@/pages/transactions/TransactionDetail'));
const BudgetsListPage = lazy(() => import('@/pages/budgets/BudgetsList'));
const BudgetDetailPage = lazy(() => import('@/pages/budgets/BudgetDetail'));
const BudgetReportPage = lazy(() => import('@/pages/budgets/BudgetReport'));
const CategoriesPage = lazy(() => import('@/pages/categories/CategoriesPage'));
const CategoryDetailPage = lazy(() => import('@/pages/categories/CategoryDetail'));
const StatementsListPage = lazy(() => import('@/pages/statements/StatementsList'));
const StatementDetailPage = lazy(() => import('@/pages/statements/StatementDetail'));
const ReceiptsListPage = lazy(() => import('@/pages/receipts/ReceiptsList'));
const ReceiptDetailPage = lazy(() => import('@/pages/receipts/ReceiptDetail'));
const SettingsPage = lazy(() => import('@/pages/Settings'));

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <Spinner size="lg" />
    </div>
  );
}

function SuspenseWrapper({ children }: { children: React.ReactNode }) {
  return <React.Suspense fallback={<LoadingFallback />}>{children}</React.Suspense>;
}

import React from 'react';

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: () => (
    <SuspenseWrapper>
      <LoginPage />
    </SuspenseWrapper>
  ),
});

const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'authenticated',
  beforeLoad: () => {
    if (!auth.currentUser) {
      throw redirect({ to: '/login' });
    }
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/',
  component: () => (
    <SuspenseWrapper>
      <DashboardPage />
    </SuspenseWrapper>
  ),
});

const accountsIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/accounts',
  component: () => (
    <SuspenseWrapper>
      <AccountsListPage />
    </SuspenseWrapper>
  ),
});

const accountDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/accounts/$id',
  component: () => (
    <SuspenseWrapper>
      <AccountDetailPage />
    </SuspenseWrapper>
  ),
});

const transactionSearchSchema = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  hasItems: z.coerce.boolean().optional(),
  hasReceipt: z.coerce.boolean().optional(),
  search: z.string().optional(),
  status: z.enum(['confirmed', 'draft']).optional(),
  uncategorized: z.coerce.boolean().optional(),
});

const transactionsIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/transactions',
  validateSearch: transactionSearchSchema,
  component: () => (
    <SuspenseWrapper>
      <TransactionsListPage />
    </SuspenseWrapper>
  ),
});

const transactionDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/transactions/$id',
  component: () => (
    <SuspenseWrapper>
      <TransactionDetailPage />
    </SuspenseWrapper>
  ),
});

const budgetsIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/budgets',
  component: () => (
    <SuspenseWrapper>
      <BudgetsListPage />
    </SuspenseWrapper>
  ),
});

const budgetDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/budgets/$id',
  component: () => (
    <SuspenseWrapper>
      <BudgetDetailPage />
    </SuspenseWrapper>
  ),
});

const budgetReportRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/budgets/report',
  component: () => (
    <SuspenseWrapper>
      <BudgetReportPage />
    </SuspenseWrapper>
  ),
});

const categoriesIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/categories',
  component: () => (
    <SuspenseWrapper>
      <CategoriesPage />
    </SuspenseWrapper>
  ),
});

const categoryDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/categories/$id',
  component: () => (
    <SuspenseWrapper>
      <CategoryDetailPage />
    </SuspenseWrapper>
  ),
});

const statementsSearchSchema = z.object({
  accountId: z.string().optional(),
  status: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  upload: z.coerce.boolean().optional(),
});

const statementsIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/statements',
  validateSearch: statementsSearchSchema,
  component: () => (
    <SuspenseWrapper>
      <StatementsListPage />
    </SuspenseWrapper>
  ),
});

const statementDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/statements/$id',
  component: () => (
    <SuspenseWrapper>
      <StatementDetailPage />
    </SuspenseWrapper>
  ),
});

const receiptsSearchSchema = z.object({
  status: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  upload: z.coerce.boolean().optional(),
});

const receiptsIndexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/receipts',
  validateSearch: receiptsSearchSchema,
  component: () => (
    <SuspenseWrapper>
      <ReceiptsListPage />
    </SuspenseWrapper>
  ),
});

const receiptDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/receipts/$id',
  component: () => (
    <SuspenseWrapper>
      <ReceiptDetailPage />
    </SuspenseWrapper>
  ),
});

const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  component: () => (
    <SuspenseWrapper>
      <SettingsPage />
    </SuspenseWrapper>
  ),
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  authenticatedRoute.addChildren([
    indexRoute,
    accountsIndexRoute,
    accountDetailRoute,
    transactionsIndexRoute,
    transactionDetailRoute,
    budgetsIndexRoute,
    budgetDetailRoute,
    budgetReportRoute,
    categoriesIndexRoute,
    categoryDetailRoute,
    statementsIndexRoute,
    statementDetailRoute,
    receiptsIndexRoute,
    receiptDetailRoute,
    settingsRoute,
  ]),
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
