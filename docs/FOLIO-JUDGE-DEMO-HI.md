# Folio का competition demo

**Deploy के बाद सीधा लिंक** [Judge demo खोलें](https://folio-e7b45.web.app/?demo=1) · [Personal login](https://folio-e7b45.web.app/)

बिना Firebase deploy किए भी इसे दिखा सकते हैं। Node.js 24+ वाले कंप्यूटर पर Folio folder में `START-FOLIO.cmd` खोलें। Server शुरू होने पर [Local judge demo](http://127.0.0.1:4000/?demo=1) खोलें।

## दो मिनट का presentation

1. **Explore judge demo** चुनें। Account की ज़रूरत नहीं है। इस temporary workspace में केवल sample records हैं। Refresh पर बदलाव मिट जाएँगे। Presentation के लिए अलग browser profile इस्तेमाल करें ताकि Exit demo के बाद किसी पहले से खुले personal session में न लौटें।
2. **Overview** पर ₹3,71,126 की sample value और ₹22,326.83 का unrealized gain दिखाएँ। **Folio Assistant** समझाता है कि सबसे बड़ी holding कौन-सी है और उसमें कितना capital है। यह तय नियमों से चलता है। किसी external AI को data नहीं भेजा जाता।
3. **Portfolio health → How it works** खोलें। मूल sample में 77/100 मिलते हैं। 40 अंक सबसे बड़ी holding के बाहर लगे capital के अनुपात पर, 30 सबसे बड़े sector के बाहर बाकी पहचाने गए sectors के हिस्से पर और 30 data quality पर हैं। हर holding के लिए दो checks हैं, सही तारीख वाली सात दिन तक पुरानी कीमत और भरा हुआ sector। यह शैक्षिक score है। इससे भविष्य का return या सुरक्षा तय नहीं होती।
4. **Sell simulator** में `TCS.BSE` चुनें। 18 shares, ₹3,900 प्रति share और ₹18 sale fees भरें। **Preview sale** पर 16 और 2 shares के दो purchase lots दिखेंगे। Net proceeds ₹70,182 और FIFO cost ₹61,948.33 घटाने पर estimated gain ₹8,233.67 है। 10 shares बचेंगे। Modal बंद करने पर मूल position 28 shares ही रहेगी। कोई order या transaction दर्ज नहीं हुआ।
5. **SIP calculator** में ₹5,000 हर महीने, 10% अनुमानित सालाना दर और 10 साल रखें। ₹6,00,000 जमा करने पर illustrative value ₹10,24,224.89 है। हर महीने पहले annual rate का 1/12 लागू होता है, फिर किस्त जुड़ती है। 0% करके दिखाएँ कि value ₹6,00,000 रह जाती है। वास्तविक return बदल सकता है।
6. **Bulk prices** में नीचे का sample paste करें या [sample CSV](judge-prices.csv) चुनें।

```csv
symbol,price
TCS.BSE,4000
INFY.BSE,1500
```

**Preview prices → Apply 2 prices** चुनें। नई sample value **₹3,73,500** होगी। अगर कोई symbol दो बार हो, holding खुली न हो या price गलत हो, तो कोई row save नहीं होगी। अपने account में लगाने से पहले backup लें। Updated price उसी symbol वाले सभी portfolios पर लागू होती है।

7. ऊपर चाँद से **Dark Mode**, आँख से **Privacy Mode** और **Show portfolio** से वापसी दिखाएँ। Privacy केवल screen छिपाती है। कंप्यूटर छोड़ने से पहले sign out करें।
8. **Install Folio** दबाएँ। Browser के अनुसार Install app या Safari में Share → Add to Home Screen चुनें। पहले online रहते हुए site खोलकर app files को load होने दें। फिर offline में sample demo आज़माएँ। Firebase login, reset emails और external chart के लिए internet चाहिए।

## Code समझाने का आसान तरीका

| File | मुख्य काम |
|---|---|
| `src/screens/Brief.tsx` और `shared/planning.ts` | Dashboard insights, score और SIP की गणना |
| `src/screens/Planning.tsx` | Sale और CSV preview, SIP form |
| `server/planning.ts` और `server/features.ts` | Local और hosted दोनों editions में वही FIFO और price validation |
| `src/api.ts` और `src/demo.ts` | Personal और temporary judge workspace को अलग रखना |
| `src/DisplayButtons.tsx` और `src/studio.css` | Theme, privacy और responsive layout |
| `public/manifest.webmanifest`, `scripts/build-offline.mjs` और `scripts/offline-worker.js` | Install icons और offline sample के लिए public files |

[Firebase पर update करने के steps](FIREBASE-FREE-DEPLOY-HI.md)
