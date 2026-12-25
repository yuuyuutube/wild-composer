import { render } from 'preact';
import { App } from './ui/App';
import { isShare } from './share/link';
import { visit } from './share/visit';
import './ui/app.css';
// links from the first LITE pointed here
if (location.hash === '#/lab') location.replace('./lab.html');
// a shared piece is read first, so its page does not begin with the home screen
else void (async () => { const first = isShare(location.hash) ? await visit(location.hash) : null; render(<App first={first} />, document.getElementById('app')!); })();
