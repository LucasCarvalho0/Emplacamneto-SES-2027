import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { PwaRegistration } from '@/components/pwa-registration';

export const metadata: Metadata = {
  title: 'Emplacamento Sesé',
  applicationName: 'Emplacamento Sesé',
  description: 'Gestão de operações de emplacamento',
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/icons/sese-plate-192.png', sizes: '192x192', type: 'image/png' }, { url: '/icons/sese-plate-512.png', sizes: '512x512', type: 'image/png' }], apple: '/icons/sese-plate-192.png' },
  appleWebApp: { capable: true, title: 'Emplacamento Sesé', statusBarStyle: 'default' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b3d91' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><Providers><PwaRegistration />{children}</Providers></body>
    </html>
  );
}
