// ============================================================
// جافا سكريبت كامل - الجزء الثاني (Firebase + Logic + Returns)
// ============================================================
import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage, isSupported as isMessagingSupported } from "firebase/messaging";
import { getDatabase, ref, onValue, push, set, get, remove, update, increment } from "firebase/database";

const firebaseConfig = { 
  apiKey: "AIzaSyARX12v1lvgKaFhIoYWRtv1Nqxpt8zz8HE", 
  authDomain: "rashfa-9d95d.firebaseapp.com", 
  databaseURL: "https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app", 
  projectId: "rashfa-9d95d", 
  storageBucket: "rashfa-9d95d.firebasestorage.app", 
  messagingSenderId: "973516999258", 
  appId: "1:973516999258:web:e71f8d42efd8e461e0a663" 
};

let app, database;

// ============================================================
// ===== Firebase Cloud Messaging (FCM) — additive integration =====
// ============================================================
const FCM_VAPID_KEY = 'BBewszrMAow4Jtcb1B8TxTQRKsWgaTTHJYT1z-73DqlUkpnsMeMuoEE7qHLaoELdM68RgSjAu7aZcwqCvjuRHqs';
const FCM_TOKEN_STORAGE_KEY = 'professional_store_fcm_token_v1';
let fcmMessaging = null;
let fcmServiceWorkerRegistration = null;
let fcmReady = false;

function saveFcmTokenLocally(token) {
  try { if (token) localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token); } catch (_) {}
}
function getSavedFcmToken() {
  try { return localStorage.getItem(FCM_TOKEN_STORAGE_KEY) || ''; } catch (_) { return ''; }
}

function setFcmButtonState() {
  const btn = document.getElementById('phoneNotificationBtn');
  const state = document.getElementById('phoneNotificationState');
  if (!btn || !state) return;
  const permission = ('Notification' in window) ? Notification.permission : 'unsupported';
  if (permission === 'granted' && getSavedFcmToken()) {
    btn.classList.add('enabled');
    btn.classList.remove('denied');
    state.textContent = 'مفعلة ✓';
  } else if (permission === 'denied') {
    btn.classList.remove('enabled');
    btn.classList.add('denied');
    state.textContent = 'مرفوضة';
  } else if (permission === 'granted') {
    btn.classList.add('enabled');
    btn.classList.remove('denied');
    state.textContent = 'مفعلة ✓';
  }
}

async function ensureFcmServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    if (fcmServiceWorkerRegistration) return fcmServiceWorkerRegistration;
    if (window.__professionalServiceWorkerRegistration) {
      fcmServiceWorkerRegistration = window.__professionalServiceWorkerRegistration;
      return fcmServiceWorkerRegistration;
    }
    fcmServiceWorkerRegistration = await (window.__registerStoreSW ? window.__registerStoreSW() : navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }));
    await navigator.serviceWorker.ready;
    return fcmServiceWorkerRegistration;
  } catch (e) {
    console.warn('FCM service worker:', e);
    try {
      fcmServiceWorkerRegistration = await navigator.serviceWorker.ready;
      return fcmServiceWorkerRegistration;
    } catch (_) { return null; }
  }
}

async function initFirebaseWebPush() {
  try {
    if (!app || !('Notification' in window) || !('serviceWorker' in navigator)) return false;
    if (!(await isMessagingSupported())) return false;
    fcmServiceWorkerRegistration = await ensureFcmServiceWorker();
    if (!fcmServiceWorkerRegistration) return false;
    fcmMessaging = getMessaging(app);
    onMessage(fcmMessaging, payload => {
      const n = payload?.notification || {};
      const d = payload?.data || {};
      const title = n.title || d.title || 'سوق بروفيشنال';
      const body = n.body || d.body || 'لديك إشعار جديد';
      NotificationSystem.info(body, title);
    });
    fcmReady = true;
    setFcmButtonState();
    return true;
  } catch (e) {
    console.warn('FCM initialization:', e);
    fcmReady = false;
    return false;
  }
}

async function activateFirebaseWebPush(showMessage = true) {
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      if (showMessage) NotificationSystem.warning('هذا المتصفح لا يدعم إشعارات الهاتف.');
      return '';
    }
    const permission = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
    if (permission !== 'granted') {
      setFcmButtonState();
      if (showMessage) NotificationSystem.warning('لم يتم السماح بإشعارات الهاتف.');
      return '';
    }
    if (!fcmReady) await initFirebaseWebPush();
    if (!fcmMessaging || !fcmServiceWorkerRegistration) {
      if (showMessage) NotificationSystem.error('تعذر تجهيز خدمة إشعارات Firebase حالياً.');
      return '';
    }
    const token = await getToken(fcmMessaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: fcmServiceWorkerRegistration
    });
    if (!token) throw new Error('FCM token was not returned');
    saveFcmTokenLocally(token);
    setFcmButtonState();
    if (showMessage) NotificationSystem.success('🔔 تم تفعيل إشعارات الهاتف وحفظ رمز الجهاز.');
    console.log('FCM registration token:', token);
    return token;
  } catch (e) {
    console.warn('FCM activation:', e);
    setFcmButtonState();
    if (showMessage) NotificationSystem.error('تعذر تفعيل إشعارات Firebase. تأكد من HTTPS وWeb Push/VAPID.');
    return '';
  }
}

window.getProfessionalFCMToken = getSavedFcmToken;
window.enableProfessionalPushNotifications = () => activateFirebaseWebPush(true);

try {
  app = initializeApp(firebaseConfig);
  database = getDatabase(app);
  console.log('✅ Firebase متصل بنجاح');
} catch (e) { 
  console.warn('⚠️ فشل اتصال Firebase، سيتم استخدام البيانات المحلية:', e); 
}


// ============================================================
// ===== Terms consent (first order only) =====
// ============================================================
let auth = null;
let pendingAuthAction = null;
let authUser = null;
const AUTH_RESUME_KEY = 'professional_auth_resume_v3';
const STORE_ORIGIN = 'https://professional-rose.vercel.app';

function setAuthResume(payload) {
  try { sessionStorage.setItem(AUTH_RESUME_KEY, JSON.stringify(payload || {})); } catch(e) {}
}
function getAuthResume() {
  try {
    const raw = sessionStorage.getItem(AUTH_RESUME_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch(e) { return null; }
}
function clearAuthResume() {
  try { sessionStorage.removeItem(AUTH_RESUME_KEY); } catch(e) {}
}



function setAuthFeedback(msg, type='error') {
  const el = document.getElementById('authFeedback');
  if (!el) return;
  el.textContent = msg || '';
  el.className = 'auth-feedback ' + type;
  el.style.display = msg ? 'block' : 'none';
}

const AUTH_TERMS_VERSION = 'professional_auth_terms_v1';

const LEGAL_CONTENT = {
  privacy: {
    title: 'سياسة الخصوصية',
    html: `
      <p>نحن نستخدم تسجيل الدخول بحساب Google لتسهيل إنشاء الحساب والدخول إلى المتجر وربط طلباتك بحسابك.</p>
      <h3>ما البيانات التي نستخدمها؟</h3>
      <ul>
        <li>البيانات الأساسية اللازمة من حساب Google لتسجيل الدخول مثل الاسم والبريد الإلكتروني.</li>
        <li>بيانات الطلب التي تدخلها عند الشراء واللازمة للفـاتورة والتوصيل مثل الاسم والعنوان ورقم الهاتف وتفاصيل المنتجات والطلب.</li>
      </ul>
      <h3>ما الذي لا نجمعه؟</h3>
      <p>لا نطلب بيانات إضافية غير اللازمة لتسجيل الدخول أو تنفيذ الطلب، ولا نطلب كلمات مرور Google أو رموز التحقق الخاصة بحسابك.</p>
      <p>تُستخدم البيانات لتسجيل الدخول، حفظ الحساب، تسهيل إتمام الطلبات، متابعة الطلبات والمرتجعات، وإظهار البيانات اللازمة في الفاتورة والخدمات المرتبطة بالطلب.</p>
    `
  },
  terms: {
    title: 'الشروط والأحكام',
    html: `
      <h3>فحص المنتج عند الاستلام</h3>
      <p>يحق للعميل تجربة المنتج وفحصه وقت الاستلام للتأكد من أنه يعمل وبالحالة المناسبة قبل قبول الاستلام.</p>
      <h3>المرتجعات والمنتجات التالفة</h3>
      <p>إذا تم تسليم المنتج للعميل بحالة جيدة وسليمة، ثم تم إرجاعه ووجد أنه تعرض لتلف بعد التسليم، فلا يُقبل إرجاع المنتج ولا يتم رد قيمة المنتج.</p>
      <p>لذلك يُرجى فحص وتجربة المنتج عند الاستلام والتأكد من حالته قبل إتمام الاستلام.</p>
      <h3>رسوم الشحن وإثبات الجدية (للشحن خارج مركز أدفو)</h3>
      <p>عند طلب شحن إلى إحدى المحافظات (خارج مركز أدفو) مع الدفع عند الاستلام، يلتزم العميل بتحويل <strong>رسوم الشحن أولاً</strong> كإثبات للجدية، وإرسال لقطة شاشة التحويل عبر واتساب.</p>
      <p>يتم <strong>خصم المبلغ المحوَّل من إجمالي الفاتورة</strong>، ويدفع العميل المتبقي عند الاستلام. مثال: منتجات 100 ج + شحن 50 ج = 150 ج؛ يحوّل العميل 50 ج مقدماً ويدفع 100 ج عند الاستلام.</p>
      <p><strong>لا يتم استرداد رسوم الشحن</strong> في حالة عدم الرد على المتجر أو شركة الشحن، أو عدم استلام الطلب.</p>
      <h3>مدة طلب الاسترجاع</h3>
      <p>تظل إمكانية طلب الاسترجاع مرتبطة بالمدة المحددة في المتجر، وهي خلال 24 ساعة من وقت تسليم الطلب، وفقاً لحالة المنتج وشروط الاسترجاع.</p>
    `
  }
};

function isAuthTermsAccepted(){
  try { return localStorage.getItem(AUTH_TERMS_VERSION) === 'accepted'; } catch(e) { return false; }
}
function setAuthTermsAccepted(){
  try { localStorage.setItem(AUTH_TERMS_VERSION,'accepted'); } catch(e) {}
}
function syncAuthConsentState(){
  const cb=document.getElementById('authTermsConsent');
  const btn=document.getElementById('authConsentBtn');
  if(!cb || !btn) return;
  btn.disabled=!cb.checked;
}
function openLegalPage(type){
  const data=LEGAL_CONTENT[type] || LEGAL_CONTENT.privacy;
  const overlay=document.getElementById('legalOverlay');
  const title=document.getElementById('legalTitle');
  const content=document.getElementById('legalContent');
  if(!overlay || !title || !content) return;
  title.textContent=data.title;
  content.innerHTML=data.html;
  overlay.classList.add('show');
  overlay.setAttribute('aria-hidden','false');
  document.body.style.overflow='hidden';
}
function closeLegalPage(){
  const overlay=document.getElementById('legalOverlay');
  if(!overlay) return;
  overlay.classList.remove('show');
  overlay.setAttribute('aria-hidden','true');
  if(!document.querySelector('.modal-overlay.show,.legal-overlay.show')) document.body.style.overflow='';
}

document.getElementById('authTermsConsent')?.addEventListener('change', syncAuthConsentState);
document.querySelectorAll('[data-legal-page]').forEach(btn=>btn.addEventListener('click',e=>{
  e.preventDefault();
  e.stopPropagation();
  openLegalPage(btn.dataset.legalPage);
}));
document.getElementById('legalCloseBtn')?.addEventListener('click',closeLegalPage);
document.getElementById('legalOverlay')?.addEventListener('click',e=>{if(e.target.id==='legalOverlay') closeLegalPage();});

function showAuthChoice() {
  const title = document.getElementById('authTitle');
  const subtitle = document.getElementById('authSubtitle');
  if (title) title.textContent = 'الموافقة على الشروط';
  if (subtitle) subtitle.textContent = 'للمتابعة في أول طلب، يرجى الموافقة على سياسة الخصوصية والشروط والأحكام.';
  setAuthFeedback('');
  const consent=document.getElementById('authTermsConsent');
  if(consent) consent.checked=false;
  syncAuthConsentState();
}

// تظهر الموافقة مرة واحدة فقط (عند أول طلب)، وبعد القبول لا تظهر مجدداً.
function openAuthModal({resume=null}={}) {
  if (isAuthTermsAccepted()) { resumeAfterConsent(resume); return; }
  if (resume) setAuthResume(resume);
  const modal = document.getElementById('authModalOverlay');
  modal?.classList.add('show');
  modal?.setAttribute('aria-hidden','false');
  showAuthChoice();
}

function closeAuthModal() {
  const m = document.getElementById('authModalOverlay');
  if (!m) return;
  m.classList.remove('show');
  m.setAttribute('aria-hidden','true');
  setAuthFeedback('');
}

function confirmTermsConsent() {
  const consent=document.getElementById('authTermsConsent');
  if(!consent?.checked){
    setAuthFeedback('يجب الموافقة على سياسة الخصوصية والشروط والأحكام أولاً.');
    syncAuthConsentState();
    return;
  }
  setAuthTermsAccepted();
  const resume = getAuthResume();
  clearAuthResume();
  closeAuthModal();
  setTimeout(() => resumeAfterConsent(resume), 100);
}

function resumeAfterConsent(resume) {
  try {
    if (resume && resume.type === 'checkout') openCheckoutModal({skipAuth:true});
  } catch(e) { console.error('resumeAfterConsent:', e); }
}

document.getElementById('authConsentBtn')?.addEventListener('click', confirmTermsConsent);
document.getElementById('authCloseBtn')?.addEventListener('click',()=>{ pendingAuthAction=null; clearAuthResume(); closeAuthModal(); });
document.getElementById('authModalOverlay')?.addEventListener('click',e=>{if(e.target.id==='authModalOverlay'){pendingAuthAction=null; clearAuthResume(); closeAuthModal();}});

