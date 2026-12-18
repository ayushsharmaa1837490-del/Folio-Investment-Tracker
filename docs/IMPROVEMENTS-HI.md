# नए improvements कैसे दिखाएँ और समझाएँ

1. **Calculation explanation:** Dashboard के चार numbers के पास `?` खोलें। Portfolio value = remaining shares × saved price; invested capital = remaining FIFO cost; unrealized = value − cost; realized = current financial year की sales के net proceeds − matched cost। Table वही accounting-engine records दिखाती है, अलग अनुमान नहीं बनाती।
2. **Data quality check:** Missing prices, सात दिन से पुरानी/गलत तारीख वाली prices, saved errors और missing sectors पहचानता है। Review में sector save करें या holding खोलकर manual price डालें। यह data completeness check है, investment risk score नहीं।
3. **Guided demo:** First visit पर छह steps; Next वास्तविक page खोलता है। Back, Skip और replay हैं। Guide अपने-आप sample या transaction नहीं बनाता।
4. **Investment goal:** नाम और target amount save करें। Progress पूरे workspace के saved market value से बनती है। किसी एक portfolio के filter पर View all portfolios दें। Missing price हो तो progress नहीं दिखाई जाती। यह forecast नहीं है।
5. **Backup reminder:** JSON export के समय उसी snapshot का revision याद रहता है। बाद के saved changes और सात दिन की अवधि reminder बनाते हैं। File Downloads में पहुँची है, इसकी पुष्टि user करता है। Goal भी backup/restore होता है; पुराने backups अभी भी स्वीकार होते हैं।
6. **Faster loading:** React lazy और Suspense से login पहले आता है। Dashboard sign-in के बाद, charts dashboard खुलने पर और reports/settings जैसी screens navigation पर load होती हैं। नई dependency नहीं जोड़ी गई।

## छोटा code map

| File | काम |
|---|---|
| `shared/insights.ts` | Price review, decimal goal progress और backup freshness के छोटे pure functions |
| `src/screens/OverviewTools.tsx` | Number explanations, data fixes और goal form |
| `src/WorkspaceAssistant.tsx` | Guided demo और reusable backup reminder |
| `src/preferences.ts` | Guide/reminder preferences, account और device के अनुसार |
| `server/features.ts` | Validated goal endpoint और backward-compatible backup; browser edition भी इसे reuse करती है |
| `src/main.tsx`, `src/HostedApp.tsx`, `src/App.tsx` | Screen loading boundaries |
| `src/screens/OverviewCharts.tsx` | Dashboard charts का अलग downloadable हिस्सा |

**Data कहाँ रहता है:** Hosted version में Firebase login है, लेकिन portfolio browser storage में रहता है। Local version SQLite इस्तेमाल करता है। Device sync नहीं जोड़ा गया; दूसरे device के लिए JSON backup/restore करें। No paid API, broker key, Cloud Functions या Cloud Run setup आवश्यक नहीं। Firebase free quotas लागू हैं।

## Judges के सामने एक मिनट का demo

1. अलग demo account में **Explore sample portfolio** चुनें। **Portfolio value** का `?` खोलकर ₹3,71,126 का हिसाब दिखाएँ।
2. **All portfolios** में ₹5,00,000 का goal बनाएँ। Progress **74.2%** होगी और ₹1,28,874 बाकी होंगे। Settings से JSON backup डाउनलोड करें।
3. Demo में **TEST.BSE** की एक काल्पनिक BUY जोड़ें। मात्रा 2 और कीमत ₹100 रखें। Overview में **Data quality check** दिखाएँ। खरीद भाव और valuation price अलग हैं।
4. **Review** में sector **Technology** सेव करें और **Set price** से ₹120 डालें। अब 2 × ₹120 जुड़ेंगे। कुल value **₹3,71,366**, progress **74.3%** और बाकी रकम **₹1,28,634** होगी।
5. Settings में backup के बाद हुए तीन बदलाव दिखाएँ। इस demo में कीमतें खुद भरी गई हैं।

[Firebase पर दोबारा deploy करने के steps](FIREBASE-FREE-DEPLOY-HI.md)
