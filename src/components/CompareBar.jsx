import Raw from '../components/Raw.jsx';
import html from '../templates/CompareBar.html?raw';

// CompareBar: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function CompareBar() {
  return <Raw html={html} />;
}
