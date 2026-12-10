import './devtools';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Board } from './Board';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Board />
  </StrictMode>,
);
