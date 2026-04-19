import { createRouter, createRoute, createRootRoute, Outlet, redirect } from '@tanstack/react-router';
import React, { lazy } from 'react';
import { z } from 'zod';

import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui/Spinner';
import { auth } from '@/lib/firebase';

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


const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const loginRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <LoginPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => rootRoute,
  path: '/login',
});

const authenticatedRoute = createRoute({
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
  getParentRoute: () => rootRoute,
  id: 'authenticated',
});

const indexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <DashboardPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/',
});

const accountsIndexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <AccountsListPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/accounts',
});

const accountDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <AccountDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/accounts/$id',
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
  component: () => (
    <SuspenseWrapper>
      <TransactionsListPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/transactions',
  validateSearch: transactionSearchSchema,
});

const transactionDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <TransactionDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/transactions/$id',
});

const budgetsIndexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <BudgetsListPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/budgets',
});

const budgetDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <BudgetDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/budgets/$id',
});

const budgetReportRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <BudgetReportPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/budgets/report',
});

const categoriesIndexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <CategoriesPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/categories',
});

const categoryDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <CategoryDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/categories/$id',
});

const statementsSearchSchema = z.object({
  accountId: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: z.string().optional(),
  upload: z.coerce.boolean().optional(),
});

const statementsIndexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <StatementsListPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/statements',
  validateSearch: statementsSearchSchema,
});

const statementDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <StatementDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/statements/$id',
});

const receiptsSearchSchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: z.string().optional(),
  upload: z.coerce.boolean().optional(),
});

const receiptsIndexRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <ReceiptsListPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/receipts',
  validateSearch: receiptsSearchSchema,
});

const receiptDetailRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <ReceiptDetailPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/receipts/$id',
});

const settingsRoute = createRoute({
  component: () => (
    <SuspenseWrapper>
      <SettingsPage />
    </SuspenseWrapper>
  ),
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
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
