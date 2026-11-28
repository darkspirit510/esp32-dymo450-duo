import { render } from 'preact';
import { App } from './App.tsx';
import { loadBundledFonts } from './fonts/loadBundledFonts.ts';
import { BrowserSettings } from './persistence/BrowserSettings.ts';

const root = document.getElementById('app');
if (root === null) {
  throw new Error('index.html has no #app element');
}

// Text is measured in the bundled fonts, so the Workbench waits for them.
await loadBundledFonts();
render(
  <App
    version={__APP_VERSION__}
    fetch={(input, init) => window.fetch(input, init)}
    settings={new BrowserSettings(() => window.localStorage)}
    languages={navigator.languages}
  />,
  root,
);
