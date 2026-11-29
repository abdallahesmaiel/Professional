import Raw from '../components/Raw.jsx';
import html from '../templates/CheckoutModal.html?raw';

// CheckoutModal: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function CheckoutModal() {
  return <Raw html={html} />;
}
