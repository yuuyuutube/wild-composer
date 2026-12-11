import { render } from 'preact';
import { App } from './ui/App';
import './app/testHooks';
import '@core/ui/styles.css';
import './ui/garden.css';

render(<App />, document.getElementById('app')!);
