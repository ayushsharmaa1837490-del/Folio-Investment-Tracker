# Folio को आसानी से कैसे समझाएँ

## 30-second introduction

“Folio एक investment portfolio tracker है। User अपनी completed buy/sell transactions record करता है। System FIFO से remaining shares, cost और realized gains निकालता है। Dashboard, explainable gain/loss reports, CSV import और audit trail एक जगह मिलते हैं। Basic edition में data local SQLite में save होता है और broker/API key की जरूरत नहीं है।”

## Technology का काम

| Technology | आसान explanation |
|---|---|
| React | Reusable screen components |
| TypeScript | JavaScript में data types की checking |
| CSS | Colours, spacing, responsive layout |
| Node.js + Express | Browser की requests receive करके operations |
| SQLite | Accounts और ledger की local persistence |
| Decimal.js | Money calculations में decimal precision |
| Zod | User input validation |
| PDFKit | Actual downloadable reports |

## एक transaction का पूरा रास्ता

1. src/screens/Transactions.tsx: user form भरता है।
2. src/api.ts: JSON को /api/transactions पर भेजता है; login cookie साथ जाती है।
3. server/auth.ts: signed session और database registry से user verify करता है।
4. server/app.ts: input validate करके उसी user का ledger पढ़ता है।
5. server/engine.ts: ledger date/sequence order में calculate करता है; oversell reject करता है।
6. server/repository.ts: revision check के साथ SQLite में save करता है।
7. React summary फिर load करता है; holdings और reports update होते हैं।

## FIFO example

पहले **10 shares × ₹100**, फिर **5 shares × ₹120** खरीदे। बाद में **12 shares × ₹150** बेचे। Fees शून्य मानें।

- First In, First Out: पहले lot के 10, दूसरे के 2 shares बिकेंगे।
- Cost = 10×100 + 2×120 = **₹1,240**।
- Proceeds = 12×150 = **₹1,800**।
- Realized gain = 1,800 − 1,240 = **₹560**।
- बाकी 3 shares का cost = 3×120 = **₹360**।
- Manual price ₹160 पर remaining value ₹480, unrealized gain **₹120**। पुराने sale का ₹560 realized gain नहीं बदलेगा।

Actual code fees proportionally allocate करता है, 6 decimal-place quantities स्वीकार करता है और report values paise तक round करता है। Same-date trades original sequence में रहते हैं।

## Files किस क्रम में पढ़ें

1. shared/types.ts — data shapes।
2. server/engine.ts — मुख्य calculation।
3. server/app.ts — routes/validation।
4. server/repository.ts — read/save/revision conflicts।
5. src/App.tsx — navigation और state।
6. संबंधित src/screens/ file — form/table।

node_modules, dist और dist-server generated/installed output हैं; इन्हें handwritten source न बताएँ।

## Viva questions

**Realized/unrealized?** Realized completed sale से; unrealized held shares की valuation minus remaining cost से।

**क्या prices live हैं?** नहीं। Samples synthetic, user prices MANUAL-labelled। Optional BSE chart end-of-day है और accounting को auto-update नहीं करता।

**Oversell?** Save से पहले chronological ledger check होता है; गलत change reject और पुराना data सुरक्षित।

**Data कहाँ?** data/folio.sqlite में। Browser/server restart से नहीं मिटता; computers के बीच auto-sync नहीं होता।

**Security?** Salted scrypt password hashes, expiring signed HttpOnly cookies, revocable sessions, validation और ownership checks। Recovery key का digest रखा जाता है।

**Revision क्यों?** दो tabs साथ बदलें तो stale save reject करके lost updates रोकता है।

**Tax liability?** Report gain/loss और configured holding-period classification दिखाता है, tax payable नहीं। Default >365 days educational assumption है।

**What-if forecast है?** नहीं; चुने हुए price change का mathematical impact है, ledger unchanged।

**Future scope?** Actual deployment, licensed quote feeds, corporate actions—cost/access/scope तय होने के बाद। Presentation अभी working features पर रखें।
# Hosted login update

Firebase वाला hosted version अब `src/HostedApp.tsx` से sign-in check करता है। `src/firebase-auth.ts` official SDK से login, signup, logout और password-reset email करवाता है। Password portfolio storage में नहीं जाता। `src/demo.ts` account के UID से अलग browser key चुनता है; FIFO logic वही है। Firebase login को portfolio cloud sync या encrypted storage न कहें। Local edition नीचे बताए गए Express/SQLite flow पर चलता रहता है।

