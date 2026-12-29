import type { ReactNode } from 'react';

export const metadata = {
  title: 'StreamSphere',
  description: 'Video Content, Playback Entitlements & Subscription Platform',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
