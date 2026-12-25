import { render } from 'preact';
import '@core/ui/styles.css';
import '@kit/ui/kit.css';
import './ui/app.css';
import './app/testHooks';
import { App } from './ui/App';

document.addEventListener('dragstart', (e) => { if ((e.target as HTMLElement).closest?.('img, svg, canvas')) e.preventDefault(); });
render(<App />, document.getElementById('app')!);
