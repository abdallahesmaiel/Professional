import Raw from '../../components/Raw.jsx';
import html from '../../templates/CartPage.html?raw';

// CartPage: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function CartPage() {
  return <Raw html={html} />;
}
