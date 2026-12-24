// ====== مقتطف للوحة التحكم (moderprofessional-) ======
// اللوحة صفحة ثابتة من غير build، فالكود ده plain script: حطه في <script> أو ملف .js.
// مفيش أي مفتاح سري هنا — بنستخدم توكن Firebase ID بتاع الأدمن اللي مسجل دخول بالفعل.

async function notifyCustomerOrderStatus(orderId, status, reason) {
  try {
    // Firebase v8 / compat
    const user = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!user) return { ok: false, reason: 'not_signed_in' };
    const idToken = await user.getIdToken();
    const r = await fetch('https://professional-rose.vercel.app/api/notify-order', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + idToken,
      },
      body: JSON.stringify({ orderId: orderId, status: status, reason: reason || '' }),
    });
    return await r.json();
  } catch (e) {
    console.warn('notify-order failed', e);
    return { ok: false, reason: 'network' };
  }
}

// مثال: بعد ما الحالة تتكتب في Firebase
//   await notifyCustomerOrderStatus(orderId, 'delivering');
//   await notifyCustomerOrderStatus(orderId, 'rejected', 'المنتج خلص من المخزن');

// لو اللوحة بتستخدم Firebase modular (v9+) بدل v8:
//   import { getAuth } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
//   const idToken = await getAuth().currentUser.getIdToken();
// وبعدها نفس الـfetch اللي فوق.

// ملاحظات:
// - الـendpoint بيرفض أي توكن مش أدمن (uid لازم يكون موجود في /admins في قاعدة البيانات).
// - النداء مايوقفش اللوحة لو فشل: رجّع القيمة دي وخلاص.
// - مفيش متغيرات بيئة ولا build مطلوب.
