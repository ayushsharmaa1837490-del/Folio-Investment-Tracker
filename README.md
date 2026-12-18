# Folio | Investment Portfolio Tracker

Folio is an INR portfolio tracker for reviewing trades, tracing FIFO gains and exploring price scenarios. It includes a temporary judge demo with sample data, English and Hindi controls, and downloadable report cards.

## Run on Windows

Install Node.js 24 or later. Open the project directory and double-click **START-FOLIO.cmd**. The launcher installs dependencies on the first run and builds the app. Keep the terminal open.

- [Open the local app](http://127.0.0.1:4000/)
- [Explore the judge demo](http://127.0.0.1:4000/?demo=1) without an account. Refresh to reset the sample.

## Run from the terminal

```sh
npm ci
npm run build
npm start
```

## What to try

- Replay a sale across multiple FIFO purchase lots and check the gain or loss.
- Use Timeline to reconstruct past holdings from recorded trades and dated prices.
- Simulate a market drop for one sector, compare savings goals and track dividends.
- Ask a rule-based assistant about your portfolio in English or Hindi.
- Download a PDF report card and a JSON backup.

## Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and the Express API |
| `npm run check` | Check TypeScript |
| `npm test` | Run the Vitest suite |
| `npm run build:demo` | Build and verify the static Firebase Hosting app |

The local edition uses React, TypeScript, Express and SQLite. The Firebase Hosting edition uses Firebase Authentication and per-account browser storage. Portfolios do not sync across devices. Save a backup before clearing site data.

Prices are manual or synthetic. An external chart is optional. The application does not place orders or file tax returns.

## Guides

- [Three-minute competition demo in Hindi](docs/FOLIO-4-HI.md)
- [Code walkthrough in Hindi](docs/CODE-WALKTHROUGH-HI.md)
- [Feature scope](docs/REQUIREMENTS.md)
- [Verification notes](docs/VERIFICATION.md)
- [Firebase Hosting setup in Hindi](docs/FIREBASE-FREE-DEPLOY-HI.md)

Firebase configuration refers to the original Folio project. For a separate deployment, use your own Firebase project ID.
