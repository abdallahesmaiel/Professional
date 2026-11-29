import Raw from '../components/Raw.jsx';
import html from '../templates/BarcodeReaderModal.html?raw';

// BarcodeReaderModal: markup kept 1:1 with the original store.
// Behaviour is attached by the legacy runtime (src/hooks/useLegacyRuntime.js).
export default function BarcodeReaderModal() {
  return <Raw html={html} />;
}
