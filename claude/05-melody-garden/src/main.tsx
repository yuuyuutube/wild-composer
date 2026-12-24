import { render } from 'preact';
import '@core/ui/styles.css';
import './ui/garden.css';
import './app/testHooks';
import { App } from './ui/App';

document.addEventListener('dragstart', (e) => { if ((e.target as HTMLElement).closest?.('img, svg')) e.preventDefault(); });
render(<App />, document.getElementById('app')!);
