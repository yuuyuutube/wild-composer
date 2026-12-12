import { render } from 'preact';
import { App } from './ui/App';
import { Postcards } from './ui/Postcards';
import './app/testHooks';
import '@core/ui/styles.css';
import './ui/garden.css';

render(import.meta.env.DEV && location.search.includes('postcards') ? <Postcards /> : <App />, document.getElementById('app')!);
