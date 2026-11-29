# تشغيل ونشر المتجر (نسخة React) , شرح بسيط

## الفكرة
المشروع ده نفس المتجر بالظبط (نفس الشكل، الوضع الفاتح والداكن، نفس Firebase)، لكن متقسم لمشروع React حقيقي. دي **المرحلة الأولى**: شكل الصفحة اتقسم لمكونات React، لكن منطق المتجر (السلة، الدفع، الطلبات...) لسه شغال بنفس الكود القديم جوه الملفات `src/legacy` و `public/legacy`. ومفيش حاجة اتغيرت في الأسعار أو طرق الدفع أو بيانات Firebase.

## الطريقة 1: تنشر المتجر بدون ما تثبّت حاجة (الأسهل)
1. افتح مجلد **dist** (المبني جاهز).
2. انسخ جواه الملفات الناقصة: `manifest.json` و `sw.js` و `favicon-32.png` و `icon-192.png` و `apple-touch-icon.png` ومجلد `pay-logos` و `robots.txt` و `sitemap.xml` (من استضافتك الحالية).
3. ارفع محتوى **dist** كله على استضافتك (Vercel أو Firebase Hosting). الموقع الحالي في الكود على Vercel (`professional-rose.vercel.app`).

## الطريقة 2: تبني بنفسك على الكمبيوتر
1. نزّل Node.js (النسخة LTS) من nodejs.org.
2. افتح الـ Terminal داخل مجلد المشروع واكتب:
   ```
   npm install
   npm run build
   ```
3. هيطلع مجلد `dist`، ارفعه زي الطريقة 1.
للتجربة المحلية: `npm run dev` وافتح http://localhost:5173

## النشر على Firebase Hosting (خطوة بخطوة)
1. `npm install -g firebase-tools` ثم `firebase login`
2. جوه مجلد المشروع: `firebase init hosting`
   - اختار مشروعك (rashfa-9d95d)
   - Public directory: اكتب `dist`
   - Single-page app: اكتب `No`
   - لا تكتب فوق index.html لو سألك
3. `npm run build` ثم `firebase deploy --only hosting`
(لو هتفضل على Vercel: اربط المشروع بـ GitHub، أمر البناء `npm run build` ومجلد الإخراج `dist`.)

## مهم
- لازم تنسخ الملفات الناقصة في `public/` قبل البناء (القائمة فوق).
- لو غيرت أي حاجة في Firebase Rules فمن عندك، المشروع مش بيغيّرها.
- تفاصيل المطوّر في `README.md`.
