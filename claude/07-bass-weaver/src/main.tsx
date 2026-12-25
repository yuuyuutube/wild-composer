import { render } from 'preact';
import '@core/ui/styles.css';
import '@kit/ui/kit.css';
import './ui/bass.css';
import { App } from './ui/App';
import { store } from './app/store';

document.addEventListener('dragstart', (e) => { if ((e.target as HTMLElement).closest?.('img, svg, canvas')) e.preventDefault(); });
// the end-to-end checks read the real state instead of guessing from pixels
if (new URLSearchParams(location.search).has('test')) void import('./app/testing').then((t) => t.open(store));
render(<App />, document.getElementById('app')!);
