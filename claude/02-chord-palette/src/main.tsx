import { render } from 'preact';
import { App } from './ui/App';
import '@core/ui/styles.css';
import './ui/palette.css';

render(<App />, document.getElementById('app')!);
