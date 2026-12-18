# Folio 4.0 verification · 18 December 2026

- `npm.cmd test` passed 93 tests in nine files. The new tests cover cut-off dates and absent prices, separate account ledgers, archived quotes, duplicate IDs, stale revisions, legacy backups, sector scenarios, multilingual answers and FIFO heatmap totals.
- `npm.cmd run check`, `npm.cmd run build` and `npm.cmd run build:demo` passed. The browser build verified 40 files and separated the PDF, Timeline, Finances and Report card code from sign-in. Vite warned about the 540 kB PDF module. It runs on demand and is included in the offline asset list.
- Both compiled editions passed a simulated DOM exercise covering old and new judge flows, PDF downloads, savings edits and search, date-specific valuations, Hindi replies, a sector decline, read-only sales and sample isolation. Simulated worker checks covered 36 local and 38 hosted assets, offline navigation, old-cache cleanup and account/API bypass.
- The compiled Hosting app also ran in a real local browser. Checked the sample dashboard, historical valuation, heatmap, Hindi assistant at mobile width, 30% sector decline, search results opening the matching liability, report card, presentation toggle and PDF download event. Rendered the downloaded sample layout and a separate Hindi name test with Poppler.
- No public deployment or billing change. Real Firebase sign-in, on-device voice recognition and installation on a physical phone were not tested in this update. Older notes below describe earlier releases.

