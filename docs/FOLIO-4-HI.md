# Folio 4.0 का competition demo

अपने कंप्यूटर पर [START-FOLIO.cmd](../START-FOLIO.cmd) खोलें। Node.js 24+ और पहली बार dependencies install करने के लिए internet चाहिए। Terminal खुला रखें और [Local judge demo](http://127.0.0.1:4000/?demo=1) खोलें। [Firebase पर update](FIREBASE-FREE-DEPLOY-HI.md) करने के बाद [ऑनलाइन judge demo](https://folio-e7b45.web.app/?demo=1) साझा कर सकते हैं।

अलग browser profile से presentation दें। Judge demo में कोई account नहीं चाहिए। इसमें sample data है और reload पर edits हट जाते हैं। Exit demo आपको सामान्य website पर लौटाता है, जहाँ पहले से login हो तो वह account खुल सकता है।

## तीन मिनट की प्रस्तुति

| समय | क्या दिखाएँ | क्या समझाएँ |
|---|---|---|
| 0–30 सेकंड | **Presentation mode** और **Ask Folio** | ऊपर चार कोनों वाला बटन दबाएँ। Chat में “अगर portfolio 20% गिरता है?” लिखें। ₹3,71,126 का काल्पनिक मूल्य ₹2,96,900.80 होगा। यह नियमों पर आधारित गणना है। |
| 30–60 सेकंड | **Timeline → Time Machine** | 31 मार्च 2025 पर लागत ₹2,38,220 और सैंपल मूल्य ₹2,46,300 है। 30 मार्च चुनें। पुरानी कीमतें उपलब्ध न होने पर भी shares और लागत मिलेंगे। तारीख और share चुनकर उस दिन की कीमत दर्ज कर सकते हैं। |
| 60–85 सेकंड | **Timeline → P/L heatmap** | अप्रैल 2026 में 6 और 10 को लाभ व 8 को हानि है। तारीख चुनकर FIFO की खरीद और बिक्री देखें। महीने का realized gain ₹15,474.17 है। |
| 85–110 सेकंड | **Market & what-if → Crash simulator** | Sector · Technology चुनें और −30% दबाएँ। अनुमानित portfolio ₹3,26,988.20 होगा। मूल prices और realized profit वही रहेंगे। |
| 110–145 सेकंड | **Finances → Dividends, Goals, Net worth** | Demo में ₹420 dividend, शिक्षा के लिए ₹75,000 की बचत और ₹2,00,000 का लक्ष्य है। प्रगति 37.5% है। ₹3,71,126 के निवेश में ₹50,000 की अन्य संपत्ति जोड़कर और ₹18,000 की देनदारी घटाकर net worth ₹4,03,126 है। |
| 145–180 सेकंड | **Search, Notifications, हिन्दी, Report card** | Ctrl+K से Education loan खोजें। घंटी में reminders देखें। हिं / EN से भाषा बदलें। Report card से PDF डाउनलोड करें। Esc या ऊपर का बटन दबाकर presentation बंद करें। |

## क्या समझना ज़रूरी है

- **Chat** में “Best stock”, “TCS profit”, “20% गिरावट”, “लाभांश” और “लक्ष्य” आज़माएँ। जवाब चुने हुए view पर आधारित हैं। यह सलाह देने वाला AI नहीं है। उपलब्ध होने पर microphone केवल device पर speech recognition का प्रयास करता है। Voice support न हो तो लिखकर पूछें।
- **Time Machine** मौजूदा ledger को चुनी तारीख तक दोबारा पढ़ती है। यह deleted trades का archive नहीं है। पुरानी कीमतें समय के साथ save होती हैं या आप खुद भर सकते हैं। किसी तारीख पर आखिरी दर्ज भाव इस्तेमाल होता है। बाज़ार से historical या live prices स्वतः नहीं आतीं।
- **Heatmap** बिक्री वाले दिन का realized gain/loss दिखाती है। बिना बिक्री वाले दिन कोई दैनिक market return नहीं दिखाया जाता। Demo की trade dates financial year के साथ बदलती हैं। ऊपर के उदाहरण दिसंबर 2026 के sample पर आधारित हैं।
- **Finances** में अलग goals के लिए अपनी बचाई हुई राशि भरें। मुख्य goal सभी portfolios के मूल्य से जुड़ा है। Net worth में लक्ष्य या प्राप्त dividend को अलग से नहीं जोड़ा जाता। Cash balance में जो पहले शामिल है उसे दोबारा न भरें। Dividends को पूरा payment amount मानें, प्रति शेयर दर नहीं। ये अलग records हैं और tax report में नहीं जुड़ते।
- **Language** से navigation, मुख्य labels, forms और नए tools बदलते हैं। PDF के headings, कुछ पुरानी screens के निर्देश और validation messages English में रहते हैं।
- **Notifications** app के अंदर की reminders हैं। Phone पर push notifications नहीं भेजी जातीं। जिस device पर fullscreen उपलब्ध नहीं है वहाँ presentation mode sidebar छिपाता है।
- **Backup** के लिए Settings से Download JSON backup चुनें। पुराने folio-v2 backups स्वीकार होते हैं। Restore एक खाली workspace में करें। Firebase पर portfolio उसी browser में account के हिसाब से रहता है। दूसरे device पर लाने के लिए backup चाहिए।

## Code कहाँ देखें

| File | काम |
|---|---|
| `server/journal.ts`, `server/features.ts` | पिछली तारीख तक का FIFO, financial records, validation और backup |
| `shared/finance.ts`, `shared/scenario.ts` | गणना, सवालों के उत्तर और sector simulation |
| `src/screens/Timeline.tsx`, `Finances.tsx`, `Market.tsx` | Calendar, लक्ष्य, dividend, assets और scenario |
| `src/screens/WorkspaceMenu.tsx`, `src/language.ts` | Search, chat, reminders और भाषा |
| `src/screens/ReportCard.tsx`, `src/reportPdf.ts` | Dashboard से report बनाना और PDF डाउनलोड करना |

