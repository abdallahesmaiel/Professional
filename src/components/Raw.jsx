// Renders a block of static markup exactly as written.
// `display: contents` means the wrapper adds no box, so CSS and layout stay identical to the original page.
export default function Raw({ html }) {
  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
