import { render } from 'preact';
import { App } from './App.tsx';
import './fonts/fonts.css';

const root = document.getElementById('app');
if (root === null) {
  throw new Error('index.html has no #app element');
}
render(<App version={__APP_VERSION__} />, root);
