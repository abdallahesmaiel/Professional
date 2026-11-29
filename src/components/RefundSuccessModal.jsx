import Raw from '../components/Raw.jsx';
import html from '../templates/RefundSuccessModal.html?raw';

// RefundSuccessModal: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function RefundSuccessModal() {
  return <Raw html={html} />;
}
