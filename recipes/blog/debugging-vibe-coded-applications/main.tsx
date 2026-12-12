// main.tsx: the app's entry. Reporting is switched on first, then the shop is drawn.
import './devtools.ts';
import { createRoot } from 'react-dom/client';
import { App } from './Shop.tsx';

createRoot(document.getElementById('root') as HTMLElement).render(<App />);
