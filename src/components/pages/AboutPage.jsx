import Raw from '../../components/Raw.jsx';
import html from '../../templates/AboutPage.html?raw';

// AboutPage: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function AboutPage() {
  return <Raw html={html} />;
}
