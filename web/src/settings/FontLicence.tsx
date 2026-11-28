import { useState } from 'preact/hooks';

interface FontLicenceProps {
  family: string;
  /** The folder under `public/licences/`. */
  slug: string;
  fetch: typeof globalThis.fetch;
}

/** One bundled family's OFL.txt, fetched when first opened. */
export function FontLicence({ family, slug, fetch }: FontLicenceProps) {
  const [text, setText] = useState<string | null>(null);
  const load = async () => {
    if (text !== null) {
      return;
    }
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}licences/${slug}/OFL.txt`);
      setText(response.ok ? await response.text() : '');
    } catch {
      setText('');
    }
  };
  return (
    <details class="licence" onToggle={(event) => event.currentTarget.open && void load()}>
      <summary>{family}</summary>
      {text !== null && <pre>{text}</pre>}
    </details>
  );
}
