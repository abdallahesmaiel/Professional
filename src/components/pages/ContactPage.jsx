import Raw from '../../components/Raw.jsx';
import html from '../../templates/ContactPage.html?raw';

// ContactPage: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function ContactPage() {
  return <Raw html={html} />;
}
