import type { ReactNode } from 'react';
import { DevTools } from './components/DevTools';

export const metadata = { title: 'Missions: a Rocket State recipe for Next.js' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DevTools />
        {children}
      </body>
    </html>
  );
}
