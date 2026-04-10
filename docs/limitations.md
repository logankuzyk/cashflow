# Known Limitations

This document catalogs design trade-offs and known limitations of the Cashflow system.

## Google Drive

### Watch Expiration

Drive push-notification watches expire after a Google-determined period (typically ~7 days). Although a daily cron job renews watches expiring within 2 days, there is a window where:

- A watch could expire between renewal checks.
- Renewal failure (OAuth token revoked, Drive API outage) leaves the watch dead until the next cron run or manual refresh.

Files uploaded during a watch gap are not automatically detected. Users can manually upload statements or use the refresh-watch endpoint.

### Webhook Latency

Google Drive webhooks are **not real-time**. There can be a delay of seconds to minutes between a file appearing in the folder and the webhook firing. The system processes changes using a `pageToken`, so no changes are lost — but there is no SLA on notification speed.

### File Size Limits

The API accepts base64-encoded file content in the JSON body, with a **10 MB body limit**. After base64 encoding overhead (~33%), this effectively limits raw file size to approximately **7.5 MB**. Larger statement files must be uploaded directly to the Drive folder for webhook-based processing.

## Gemini AI

### Non-Determinism

Gemini extraction (statements and receipts) is **non-deterministic**. The same file processed twice may yield:

- Different transaction counts (missed or hallucinated rows).
- Slightly different amounts, dates, or merchant names.
- Different line item granularity on receipts.

The system mitigates this with:

- Zod schema validation on Gemini output (rejects structurally invalid responses).
- Up to 4 attempts with exponential backoff on parse failures.
- Deduplication hashes to prevent duplicate transactions on reprocessing.

However, there is no guarantee of bit-for-bit reproducibility.

### Extraction Quality

Gemini's extraction quality varies with document format:

- **PDFs with selectable text** produce the best results.
- **Scanned images** and **photos of paper statements** have lower accuracy.
- **CSV files** are sent as text, which Gemini handles but a dedicated parser would be more reliable.
- Handwritten receipts or receipts with unusual layouts may produce poor results.

## Deduplication

### Edge Cases

Transaction deduplication uses a SHA-256 hash of `accountId + date + amount + description`. This means:

- **Legitimate duplicates** (two identical purchases on the same day for the same amount with the same description) are incorrectly deduplicated — only the first is kept.
- **Description normalization** is not applied — `"AMAZON.COM"` and `"Amazon.com"` produce different hashes, so near-duplicates with minor text differences are not caught.
- Deduplication only occurs during statement processing. Manually modifying a transaction's description after creation does not update its hash.

## Receipt Matching

### Probabilistic Nature

Receipt-to-transaction matching is **probabilistic**, not deterministic. The scoring weights (date 0.35, amount 0.45, merchant 0.20) are fixed heuristics, not learned from user behavior.

Limitations:

- **Amount tolerance** is 1% of the receipt total. Receipts with tax adjustments, tips, or partial payments may not match.
- **Merchant matching** is case-insensitive substring comparison. "Walmart Supercenter" ↔ "WALMART" matches, but "WMT" ↔ "Walmart" does not.
- **Date window** is ±3 days. Receipts for transactions posted significantly later (common with credit cards) may not find candidates.
- The system does not learn from past accept/reject decisions.

## Forecast

### Simplicity

The forecast model is a **simple linear extrapolation**:

```
dailySpendRate = totalMonthlyBudgetedSpend / elapsedDaysThisMonth
projectedSpend = dailySpendRate × daysUntilTarget
projectedBalance = currentBalance - projectedSpend
```

It does not account for:

- Seasonal spending patterns.
- Upcoming known expenses (bills, subscriptions).
- Income projections.
- Weekend vs. weekday spending differences.
- Category-specific spending velocities.

The forecast is only as accurate as the budget data — if not all spending categories have budgets, `totalMonthlyBudgetedSpend` underestimates actual spend.

## Firestore Pagination

### Cursor Limitations

Pagination uses Firestore document IDs as cursors. This means:

- Cursors are **opaque** — clients should not parse or construct them.
- If the cursor document is deleted between pages, the cursor becomes invalid and pagination resumes from the beginning of the result set (the `startAfter` call is a no-op when the snapshot doesn't exist).
- There is no total count endpoint. The `totalEstimate` field in the pagination schema is optional and not currently populated.
- The `search` filter on transactions is a **post-filter** applied in memory after the Firestore query, which means the actual page may contain fewer results than `limit` when search filters out items.

## OAuth

### Token Revocation

If a user revokes the app's Google OAuth access:

- All Drive API calls fail with auth errors.
- Drive watches continue to fire webhooks, but processing fails.
- The system does not proactively detect revocation — it surfaces `DRIVE_ERROR` or `OAUTH_ERROR` on the next API call that requires Drive/Gemini access.
- The user must re-authenticate through the OAuth flow to restore access.

## Soft Deletes

Account deletion is a **soft delete** — the document is updated with `isDeleted: true` and `deletedAt`. Consequences:

- Soft-deleted accounts still appear in Firestore and could appear in queries if list endpoints don't filter by `isDeleted`.
- Associated statements and transactions are **not** deleted or marked.
- The Drive folder is **not** deleted from the user's Google Drive.
- There is no undelete or purge mechanism.

## Budget Period Alignment

Budget periods are **calendar-aligned**, not rolling:

- Monthly: always 1st to last day of the calendar month.
- Weekly: always Monday to Sunday.
- Yearly: always January 1 to December 31.

The `startDate` field records when the user began tracking, but it does not shift the period boundaries. A budget created on the 15th of the month still reports spending for the entire month.

## No Real-Time Balance

The system does not track account balances. There is no running balance computation across transactions — the `currentBalance` parameter in the forecast endpoint is user-supplied. Implications:

- No automatic balance reconciliation.
- No overdraft or low-balance alerts.
- The forecast accuracy depends entirely on the user providing an accurate current balance.

## Item Amount Discrepancy

When a transaction has items, the sum of item amounts may not equal the transaction amount due to:

- Rounding differences.
- Tax, tips, or fees not captured as line items.
- Partial receipts (only some items extracted).
- Gemini extraction errors.

The `amountDiscrepancy` field on the transaction detail view surfaces this difference, but there is no automatic reconciliation.

## Mixed Granularity

The system supports both transaction-level and item-level categorization, but they cannot be mixed:

- If a transaction has items (`itemCount > 0`), transaction-level categorization is effectively ignored for aggregation.
- Bulk-categorize at the transaction level skips transactions with items.
- There is no enforcement that all items must be categorized when a transaction has items — partially categorized transactions silently contribute uncategorized spending to aggregations.

## Item Promotion (One-Way)

When a receipt match is accepted, line items are promoted to items. This is **irreversible**:

- Promoted items become independent entities.
- Modifying the receipt (e.g., correcting a line item) does not update the promoted items.
- Deleting the receipt does not delete the promoted items.
- There is no "unpromote" operation to revert items back to raw line items.
- If the same receipt is accepted against a different transaction (after rejecting and rematching), items from the first promotion are orphaned.
