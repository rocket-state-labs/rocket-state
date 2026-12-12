// main.tsx: the app's entry. Reporting is switched on first, in development only.
import './devtools.ts';
import { createRoot } from 'react-dom/client';
import { catalog$ } from './catalog/state.ts';
import { Shop } from './screens/Shop.tsx';

void catalog$.fetch();
createRoot(document.getElementById('root') as HTMLElement).render(<Shop />);
