import Raw from '../components/Raw.jsx';
import html from '../templates/TopBar.html?raw';

// TopBar: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function TopBar() {
  return <Raw html={html} />;
}
