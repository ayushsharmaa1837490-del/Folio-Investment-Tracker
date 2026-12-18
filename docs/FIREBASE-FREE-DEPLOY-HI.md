# Folio को Firebase Hosting पर दोबारा कैसे डालें

Firebase login संभालता है। हर account का portfolio उसी browser में रहता है। पुराने records हैं तो पहले **Settings → Download JSON backup** चुनें और Downloads में फ़ाइल देख लें।

## 1. Firebase Console में एक बार setup

1. [Firebase Console में Folio का Authentication](https://console.firebase.google.com/project/folio-e7b45/authentication/providers) खोलें।
2. पहली बार setup कर रहे हैं तो **Get started** चुनें।
3. **Sign-in method → Email/Password** खोलें। पहला **Email/Password** switch Enable करें और **Save** दबाएँ। Email-link/passwordless sign-in की जरूरत नहीं है।
4. Authentication → Settings → Authorized domains में `folio-e7b45.web.app` और `folio-e7b45.firebaseapp.com` मौजूद होने की पुष्टि करें। अपना custom domain इस्तेमाल करें तो वही hostname भी जोड़ें।

यह email/password sign-in है; phone/SMS sign-in, Cloud Functions, Cloud Run, Firestore या Blaze upgrade की आवश्यकता नहीं है। Firebase की free-plan quotas लागू हैं। Billing plan में बदलाव न करें।

## 2. Updated project deploy करें

इसी कंप्यूटर पर PowerShell में नीचे की commands चलाएँ। सही Google account से CLI में पहले से login हो तो दूसरी लाइन छोड़ दें।

```powershell
# Open PowerShell in the folder that contains package.json
firebase.cmd login
firebase.cmd deploy --only hosting --project folio-e7b45
```

Command अपने-आप `npm run build:demo` चलाकर `dist-demo/` upload करेगी। **Deploy complete!** आने दें। `firebase init` दोबारा न चलाएँ और पुराना ZIP ऊपर overwrite न करें।

ZIP से काम कर रहे हैं तो Node.js 24+ इंस्टॉल करें। ZIP निकालें और उस Folio folder में PowerShell खोलें जिसमें `package.json` है। पहली लाइन की जगह वहीं `npm.cmd ci` चलाएँ। अगर Firebase CLI नहीं है तो `npm.cmd install -g firebase-tools` चलाएँ। फिर ऊपर की login और deploy commands चलाएँ।

## 3. Website पर जाँचें

नया version पहचानने के लिए Timeline, Finances और Report card देखें। [Folio 4 की हिंदी guide](FOLIO-4-HI.md) में सभी 12 improvements का demo है। पुराना version दिखे तो इस site के tabs बंद करके दोबारा खोलें और Ctrl+Shift+R दबाएँ। Backup के बिना site data clear न करें।

**सबसे तेज़ जाँच** — [Judge demo](https://folio-e7b45.web.app/?demo=1) खोलें। Login के बिना Folio Assistant, Portfolio health, Sell simulator, SIP calculator और Bulk prices दिखने चाहिए। [Demo के लिए हिंदी guide](FOLIO-JUDGE-DEMO-HI.md) में sample inputs और expected results हैं। इस लिंक पर changes refresh के साथ मिट जाते हैं। Personal account के लिए नीचे के steps अपनाएँ।

1. [Folio वेबसाइट](https://folio-e7b45.web.app) खोलें, फिर Ctrl+Shift+R दबाएँ।
2. **Create account** से अपना email, नाम और कम से कम 10 characters का password दें। Firebase Console में अधिक मजबूत password policy लगी हो तो उसका पालन करें। Password chat में न भेजें।
3. नया workspace खाली खुलेगा। **Explore sample portfolio** दबाएँ। मूल sample की value ₹3,71,126.00 और realized gain ₹15,474.17 हैं।
4. Sign out करें; फिर उन्हीं credentials से Sign in करें। उसी browser में records बने रहने चाहिए।
5. **Forgot password** → अपना email → **Send reset email**। Inbox/spam में आए Firebase link से नया password सेट करें; फिर Sign in करें। Recovery-key form केवल पुराने local edition के लिए है।
6. Overview में **?** दबाकर calculation देखें। **Investment goal** save करके reload करें। Missing price और sector के लिए [एक मिनट वाला demo](IMPROVEMENTS-HI.md) आज़माएँ।
7. **Guided demo** से screens समझें; Skip और replay दोनों उपलब्ध हैं। Settings से **Download JSON backup** करें। अगला goal/price/trade edit करने पर reminder में saved changes बढ़ने चाहिए।

Firebase Authentication → Users में बनाया हुआ account दिखेगा। Local SQLite account और Firebase account अलग हैं; पुराने localhost credentials hosted site पर अपने-आप migrate नहीं होते।

## पुराने demo का data

पुराना anonymous browser data मिटाया या किसी account को अपने-आप assign नहीं किया गया है। Login के बाद Settings → **Export previous guest demo** से उसी browser और उसी website address का पुराना data export कर सकते हैं। नए empty account में JSON Restore करें। अगर नए account में पहले ही sample/trades हों, पहले उनका backup लें; फिर **Start empty workspace** की confirmation समझकर restore करें। Localhost के records hosted URL पर अपने-आप नहीं पहुँचेंगे।

## सीमाएँ स्पष्ट रखें

- Firebase credentials verify करता है और session संभालता है; application plaintext passwords या अपने authentication tokens save नहीं करती। SDK अपनी session persistence संभालता है।
- Portfolio browser local storage में है, encrypted vault नहीं। इस computer/browser के storage तक सीधी पहुँच रखने वाला व्यक्ति records देख सकता है। Account separation सामान्य app flow में लागू है; इसे server-enforced private cloud storage न कहें।
- अलग device पर वही login काम करेगा लेकिन portfolio अपने-आप नहीं आएगा। JSON backup/restore करें। Browser data clear करने से portfolio हट सकता है; Firebase account अलग से बना रहता है।
- PDF के लिए Tax reports → Print / Save PDF → Save as PDF। CSV सीधे download होता है। Prices sample/manual हैं। Optional external chart अलग display है।

## Troubleshooting

- **Enable Email/Password / configuration not found**: ऊपर Console वाला step पूरा करें। फिर website reload करें; provider enable करने के लिए code दोबारा बदलना जरूरी नहीं।
- **Firebase setup unavailable**: deployed Firebase address या Hosting emulator इस्तेमाल करें। Project settings → General → Your apps में Web app मौजूद होनी चाहिए। Public configuration `/__/firebase/init.json` से आती है; service-account JSON/API secret paste न करें।
- **Email/password incorrect**: hosted Firebase account से sign in करें; local SQLite account अलग है। जरूरत पर Forgot password इस्तेमाल करें।
- **Too many attempts**: थोड़ी देर बाद retry करें; बार-बार submit न करें।
- **Network error**: internet और browser privacy extensions जाँचें। Login/reset email के लिए internet चाहिए।
- **firebase not recognized**: `npm install -g firebase-tools`, नया PowerShell खोलें।
- **CLI login/permission error**: `firebase.cmd login --reauth`, सही Google owner account चुनें, फिर deploy करें।
- **Build error**: deploy hook रुक जाएगा; पहले error ठीक करें। केवल yellow chunk-size/annotation warnings failure नहीं हैं।
- **पुराना welcome page**: सही folder/project से command चलाएँ। firebase.json का public folder `dist-demo` होना चाहिए। Hard refresh/Incognito से जाँचें।

## Local preview और code map

```powershell
npm run build:demo
npm run preview:demo
```

http://127.0.0.1:5000 खोलें। यह सिर्फ Hosting emulator है: authentication असली folio-e7b45 project से होगी, Auth emulator नहीं। Localhost default authorized domain न हो सकता है; केवल local testing चाहिए तो Authentication settings में localhost और 127.0.0.1 जोड़ें। Ctrl+C से preview बंद करें। Plain Vite preview में Firebase की reserved configuration URL नहीं होती। पुराने full-stack local app के लिए START-FOLIO.cmd और port 4000 अब भी उपलब्ध हैं।

- `src/firebase-auth.ts`: official Firebase SDK, public config, login/register/reset/logout और readable errors।
- `src/HostedApp.tsx`: sign-in state के आधार पर Auth या portfolio screen; sign-out पर workspace बंद।
- `src/screens/Auth.tsx`: existing design; hosted reset emails और local recovery keys के अलग flows।
- `src/demo.ts`: वही accounting helpers; signed-in UID के हिसाब से browser storage; guest records untouched।
- `firebase.json`: Hosting-only deployment और Firebase auth network endpoints की CSP अनुमति।
- `tests/hosted-auth.test.ts`: mocked SDK login/reset/logout, denied signed-out access, UID separation और session-change checks। वास्तविक emails/accounts test में नहीं बनाए जाते।

References: [Firebase password sign-in](https://firebase.google.com/docs/auth/web/password-auth), [Hosting public config](https://firebase.google.com/docs/hosting/reserved-urls), [Auth quotas](https://firebase.google.com/docs/auth/limits), [Hosting deployment](https://firebase.google.com/docs/hosting/quickstart).
