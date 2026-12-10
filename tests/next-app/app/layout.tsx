import type { ReactNode } from 'react';

// An empty icon, so the browser does not ask for a favicon the app does not have
export const metadata = { title: 'Rocket State on Next.js', icons: { icon: 'data:,' } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
