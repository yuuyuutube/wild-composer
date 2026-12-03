import { render } from 'preact';
import { App } from './ui/App';
import './app/testHooks';
import '@core/ui/styles.css';
import './ui/collage.css';

render(<App />, document.getElementById('app')!);
