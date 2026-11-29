import Raw from '../../components/Raw.jsx';
import html from '../../templates/SearchPage.html?raw';

// SearchPage: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function SearchPage() {
  return <Raw html={html} />;
}
