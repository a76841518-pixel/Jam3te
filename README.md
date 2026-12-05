# 🎮 QuizMaster Pro

## المتطلبات
- Node.js 18+
- حساب Firebase
- حساب Cloudflare مع Workers + D1 + KV

## 1. إعداد Firebase
1. أنشئ مشروعاً على https://console.firebase.google.com
2. Authentication → Sign-in method → فعّل:
   - Google
   - Email/Password
   - Anonymous
3. Authentication → Settings → Authorized domains → أضف نطاقك
4. انسخ `firebaseConfig` من Project Settings → Web Apps وضعها في `public/firebase.js`

## 2. إعداد Cloudflare
```bash
npm install -g wrangler
wrangler login

cd worker
wrangler d1 create quiz-db
wrangler kv namespace create CACHE
# انسخ الـ IDs إلى wrangler.toml

wrangler d1 execute quiz-db --file=schema.sql --remote
wrangler deploy