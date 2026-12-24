import { render } from 'preact';
import { Lab } from './Lab';
import './lab.css';

document.addEventListener('dragstart', (e) => e.preventDefault());
render(<Lab />, document.getElementById('lab')!);
