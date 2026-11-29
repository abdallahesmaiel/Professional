// Offline banner + back-to-top button (shown/hidden by public/legacy/04-inline-5.js).
export default function FloatingControls() {
  return (
    <>
      <div id="offlineBanner" role="status" aria-live="polite">
        <i className="fa-solid fa-wifi"></i> لا يوجد اتصال بالإنترنت — بعض الميزات قد لا تعمل
      </div>
      <button id="backToTop" type="button" aria-label="العودة للأعلى">
        <i className="fa-solid fa-arrow-up"></i>
      </button>
    </>
  );
}
