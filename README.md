<p align="center">
  <img src="public/folio-192.png" width="74" alt="Folio">
</p>
<h1 align="center">Folio · Investment Portfolio Tracker</h1>
<p align="center">Track investments in rupees, trace a sale back to its purchases and test a price change before recording a trade.</p>

<p align="center">
  <strong><a href="#watch-the-demo">Watch the video (1:34)</a></strong> &nbsp; · &nbsp;
  <strong><a href="https://folio-e7b45.web.app/?demo=1">Open the interactive demo</a></strong> &nbsp; · &nbsp;
  <a href="https://folio-e7b45.web.app/">Sign in</a> &nbsp; · &nbsp;
  <a href="docs/FOLIO-4-HI.md">Demo guide in Hindi</a>
</p>

**Folio 4.0** · [Developer profile](https://github.com/ayushsharmaa1837490-del) · English and Hindi

## Watch the demo

Follow a 70-share sale through FIFO Replay, simulate a market drop and see the one-page PDF report. The video uses sample data and includes English narration.

https://github.com/user-attachments/assets/6150da9f-4b4b-44f1-9bfe-d0e1c566616b

## Try Folio in three minutes

The [judge demo](https://folio-e7b45.web.app/?demo=1) opens without an account. It uses fictional transactions and prices. Refresh the page to start over.

1. **Overview** — Start with six holdings worth ₹3,71,126. Ask Folio “अगर portfolio 20% गिरता है?” to see the effect of a fall across the portfolio.
2. **Timeline** — Select the RELIANCE sale on 6 April in the sample financial year. Follow 70 shares back to two purchases.
3. **Market & what-if** — Open the crash simulator, choose **Technology** and apply **−30%**. The simulated portfolio falls to ₹3,26,988.20. The saved prices stay unchanged.
4. **Report card** — Download a PDF with the portfolio value, gains, sector exposure and savings goals.

## Where did the ₹14,386.67 gain come from?

Folio uses **first in, first out (FIFO)**. The earliest available shares count towards the sale first. Each share carries its portion of the purchase fees.

| RELIANCE purchase | Bought | Used in the sale | Cost including allocated fees |
| --- | ---: | ---: | ---: |
| January at ₹1,240 | 60 | 60 | ₹74,480.00 |
| July at ₹1,320 | 30 | 10 | ₹13,213.33 |
| **Total** | **90** | **70** | **₹87,693.33** |

The sale brings in 70 × ₹1,460 less ₹120 in fees, or **₹1,02,080**. Subtracting ₹87,693.33 gives a realized gain of **₹14,386.67**. The remaining 20 shares keep their July purchase cost.

Compare the [sample transactions](server/demo.ts) with the [FIFO calculation](server/engine.ts).

## Explore the workspace

| Screen | What you can do |
| --- | --- |
| Overview and holdings | Review cost, current value, unrealized gains and portfolio concentration. |
| Transactions and audit history | Record fees, preview a CSV import, catch overselling and review changes. |
| Timeline | Reconstruct holdings on a selected date. When a price is missing, you can still see the shares and their cost. |
| Market and planning | Preview a sale or simulate a price move across one sector or the portfolio. |
| Finances | Record dividends, savings goals, other assets and debts to calculate net worth. |
| Reports | Review realized gains by financial year, download reports and save a JSON backup. |

Use **Ctrl+K** to find records. Ask Folio answers supported questions in Hindi and English using local rules. No paid AI or broker key is required.

## Run locally

Install [Node.js 24](https://nodejs.org/) and open the project folder. On Windows, double-click **START-FOLIO.cmd** and keep the terminal open. You can also run these commands from the project root.

```sh
npm ci
npm run build
npm start
```

Open the [local app](http://127.0.0.1:4000/) or the [local judge demo](http://127.0.0.1:4000/?demo=1).

## How Folio works

React and TypeScript power the interface. Both editions use the same portfolio calculations.

| Edition | Sign-in and storage |
| --- | --- |
| Local | Node.js and Express serve the application. SQLite stores the records on your computer. |
| Firebase Hosting | Firebase Authentication handles sign-in. Each account’s portfolio stays in that browser on that device. |
| Judge demo | The sample workspace lasts until you refresh. It is separate from saved portfolios. |

**Back up your data** before changing devices or clearing browser storage. Portfolio records do not sync across devices. Prices are manual or synthetic. The optional external chart is for viewing only. Folio does not place trades or file tax returns.

## Development and checks

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite interface and Express API |
| `npm run check` | Check TypeScript |
| `npm test` | Run the Vitest suite |
| `npm run build:demo` | Build and verify the static Firebase Hosting edition |

The [18 December 2026 verification](docs/VERIFICATION.md) recorded **93 passing tests across nine files**. Coverage includes FIFO fees, missing prices, account separation, portfolio backups and sector scenarios.

## Explore the code

- [Screens](src/screens) contain the dashboard, transaction forms, timeline and reports.
- [Server](server) contains the ledger, validation, FIFO calculations and local storage.
- [Shared modules](shared) contain the financial calculations, scenario logic and types.
- [Tests](tests) document expected results and edge cases.

[Code walkthrough in Hindi](docs/CODE-WALKTHROUGH-HI.md) · [Project scope](docs/REQUIREMENTS.md) · [Firebase Hosting guide in Hindi](docs/FIREBASE-FREE-DEPLOY-HI.md)

For a separate deployment, configure your own Firebase project before publishing.
