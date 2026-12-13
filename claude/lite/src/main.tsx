import { render } from 'preact';
import { App } from './ui/app';
import './ui/style.css';
import './testHooks';

render(<App />, document.getElementById('app')!);
