import { render } from 'preact';
import { App } from './ui/App';
import './ui/app.css';
// links from the first LITE pointed here
if (location.hash === '#/lab') location.replace('./lab.html');
else render(<App />, document.getElementById('app')!);
