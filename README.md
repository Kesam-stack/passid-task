# PASSID All-in-One Local Sandbox (Raw Data Edition)

This package is bundled for local sandbox testing.

Included:
- demo users
- login credentials
- profiles
- linked items
- accounts
- transactions
- webhook events
- raw_summaries.csv
- a local web UI

Important:
- There is NO precomputed PASSID score in this package.
- PASSID should calculate the score itself from transactions/accounts/raw signals.
- /api/score is intentionally removed.
- /api/raw-summary is included only as a convenience summary of raw, non-score signals.

Start:
- Windows: double-click start-local.bat
- Manual: npm install && npm run dev

Open:
http://localhost:3000

Demo password for all users:
PassidDemo!2026


Transaction update:
- transactions now use more realistic bank-statement style descriptions
- examples include ACH CREDIT PAYROLL, CARD PURCHASE AMAZON 03/12 BOSTON, UBER TRIP 02/14 CHICAGO
- no precomputed PASSID score is included


Overdraft update:
- explicit overdraft scenarios were injected into a subset of checking-style accounts
- added posted transactions that push balances below zero
- added OVERDRAFT FEE rows and some NSF FEE rows
- raw_summaries.csv now reflects overdraft_fee_count and nsf_fee_count from the transaction stream
