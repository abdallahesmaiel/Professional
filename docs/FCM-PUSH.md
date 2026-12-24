# إشعارات حالة الطلب على الموبايل (FCM)

التطبيق بياخد توكن FCM من Firebase وبيبعته مع الطلب، والسيرفر بيبعت إشعار للعميل
لما حالة الطلب تتغير — والتطبيق مقفول أو في الخلفية.

## اللي اتغير في الريبو ده

| الملف | التغيير |
| --- | --- |
| `api/place-order.js` | بيقرا `customerFcmToken` (و`platform`) من الطلب ويخزّنهم جوه الطلب. لو التوكن مش موجود أو مش صالح، الطلب بيكمل عادي. |
| `api/_fcm.js` | **جديد.** إرسال FCM HTTP v1 من غير أي مكتبة زيادة (توقيع JWT بـ`crypto`). فيه رسالة عربية لكل حالة. |
| `api/notify-order.js` | **جديد.** `POST { orderId, status }` → بيقرا توكن الطلب ويبعت الإشعار. محمي بتوكن Firebase ID بتاع الأدمن. |

مفيش تغيير في `api/_push.js` (إشعارات المتصفح لصاحب المتجر) ولا في `api/_telegram.js`.

## ١) في Firebase / Google Cloud

1. Firebase Console → المشروع `rashfa-9d95d` → ⚙️ Project settings → **Service accounts**
   → **Generate new private key** → بينزل ملف JSON.
2. Google Cloud Console → نفس المشروع → APIs & Services → تأكد إن
   **Firebase Cloud Messaging API** مفعّل.

## ٢) متغيرات البيئة على Vercel (Production + Preview)

| الاسم | القيمة |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | محتوى ملف الـservice account كامل، **سطر واحد** (JSON كامل بين قوسين `{}`). |

بديل مقسّم لو مريح أكتر (بدل `FIREBASE_SERVICE_ACCOUNT`):
`FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`.

المتغيرات القديمة (`ORDER_BOT_EMAIL`, `ORDER_BOT_PASSWORD`, VAPID) بتفضل زي ما هي.
**مفيش أي مفتاح جديد مطلوب** — لا في Vercel ولا في صفحة اللوحة.

## ٣) من لوحة التحكم

اللوحة مسجّلة دخول بـFirebase Auth أصلًا، فمفيش أي إعداد: عند أي تغيير لحالة طلب نادي

```js
await notifyCustomerOrderStatus(orderId, status, reason);
```

(الكود الجاهز في `docs/admin-panel-notify.js`). الدالة بتاخد توكن الأدمن من
`firebase.auth().currentUser.getIdToken()` وبتبعته في هيدر `Authorization: Bearer`.

السيرفر بيتحقق من التوكن عن طريق Google، وبعدين يتأكد إن الـuid موجود في عقدة
`/admins` في قاعدة البيانات (نفس اللي قواعد Firebase بتعتبره أدمن) — أي حد تاني بياخد 403.
النتيجة: أي حد يفتح صفحة اللوحة من غير تسجيل دخول أدمن مايقدرش يضرب الـendpoint،
ومفيش أي سر مكتوب في الصفحة.

`status` من: `pending, accepted, rejected, delivering, shipped, delivered, cancelled, returned`.
`reason` اختياري (بيتضاف لرسالة الرفض).
النداء مايوقفش أي حاجة في اللوحة لو فشل — لفه في `try/catch` أو `.catch(() => {})`.

## ٤) فحص سريع بعد النشر

```bash
curl -s https://professional-rose.vercel.app/api/notify-order
# {"ok":true,"fcmConfigured":true,"auth":"firebase-id-token","statuses":[...]}
```

لو `fcmConfigured:false` يبقى `FIREBASE_SERVICE_ACCOUNT` مش مضبوط.

نشر اللوحة: كفاية ترفع الملف الجديد (صفحة ثابتة، مفيش build ولا متغيرات).

## ملاحظات

- التوكن مخزّن جوه الطلب (`orders/{id}/customerFcmToken`) عشان يتكتب في نفس الكتابة
  الذرية بتاعة الطلب، ومحدش يقدر يقراه غير اللي معاه رقم الطلب (زي بيانات الطلب نفسها).
- `orderPushTokens` مش مستخدم، فمش محتاج أي تعديل في قواعد Firebase.
- التوكن بيتغير لما التطبيق يتثبت من جديد أو البيانات تتمسح؛ الإشعارات بعد كده
  بترجع تشتغل مع أول طلب جديد من نفس الجهاز.
