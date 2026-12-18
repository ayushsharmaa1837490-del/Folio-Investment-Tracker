# Folio competition edition scope

The user-selected investment-tracker SRS remains the reference. This edition restores the 27 October feature baseline and intentionally excludes broker/cloud integrations; it does not claim full cloud/live-feed SRS compliance.

| Requirement | Implementation |
|---|---|
| Accounts/recovery | server/auth.ts: local users, password/recovery hashes, revocable sessions |
| Trade CRUD | server/app.ts and server/engine.ts: input, chronology, oversell checks |
| FIFO | server/engine.ts: decimal arithmetic, fees, stable same-day sequence |
| Persistence | server/repository.ts: SQLite and revision checks |
| Reports | server/reports.ts and src/screens/Reports.tsx: PDF/CSV and replay |
| Portfolios/policies/sectors | server/workspace.ts and server/features.ts |
| CSV/backup | server/imports.ts and server/features.ts: validate before saving |
| Audit/undo | server/workspace.ts: conflict and oversell protection |
| Analytics/scenarios | src/screens/Analytics.tsx and shared/scenario.ts |
| Market context | server/market.ts: isolated optional BSE chart |

The hosted edition uses Firebase Hosting and Firebase Authentication with browser-local portfolios. The local edition uses Express and SQLite. Both support dated price snapshots, manual dividend entries, a daily realized-gain calendar, savings goals, net worth, sector scenarios, rule-based questions, search, reminders, Hindi controls, presentation mode and PDF report cards. See [the demo guide](FOLIO-4-HI.md). The series uses user-saved and synthetic prices. Broker feeds, automatic quote APIs, cross-device portfolio sync, automated corporate actions, derivatives, order placement, tax payable and filing are outside scope. The holding-period threshold is a user assumption.
