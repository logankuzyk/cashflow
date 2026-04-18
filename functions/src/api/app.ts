import cors from 'cors';
import express from 'express';

import { authMiddleware } from '@src/api/middleware/auth.js';
import { errorHandler } from '@src/api/middleware/errorHandler.js';
import { accountsRouter } from '@src/api/routes/accounts.js';
import { budgetsRouter } from '@src/api/routes/budgets.js';
import { categoriesRouter } from '@src/api/routes/categories.js';
import { dashboardRouter } from '@src/api/routes/dashboard.js';
import { itemsRouter, transactionItemsRouter } from '@src/api/routes/items.js';
import { oauthRouter } from '@src/api/routes/oauth.js';
import { payStatementsRouter } from '@src/api/routes/payStatements.js';
import { receiptsRouter } from '@src/api/routes/receipts.js';
import { statementsRouter } from '@src/api/routes/statements.js';
import { transactionsRouter } from '@src/api/routes/transactions.js';

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN ?? '*' }));
app.use(express.json({ limit: '10mb' }));

app.use(authMiddleware);

app.use('/accounts', accountsRouter);
app.use('/budgets', budgetsRouter);
app.use('/categories', categoriesRouter);
app.use('/dashboard', dashboardRouter);
app.use('/items', itemsRouter);
app.use('/oauth', oauthRouter);
app.use('/pay-statements', payStatementsRouter);
app.use('/receipts', receiptsRouter);
app.use('/statements', statementsRouter);
app.use('/transactions', transactionsRouter);
app.use('/transactions/:transactionId/items', transactionItemsRouter);

app.use(errorHandler);

export { app };
