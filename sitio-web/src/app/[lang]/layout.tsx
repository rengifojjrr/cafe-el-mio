import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import '../globals.css';
import { Providers } from '@/components/providers';
import { isLang } from '@/lib/i18n';
import { config } from '@/server/config';
import { readCart } from '@/server/cart';
import { currentCartId } from '@/server/http';

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export const metadata: Metadata = {
  metadataBase: new URL(config.siteUrl),
  title: 'Tobacco National Company',
  // El logo de TNC (paquete de Miguel, 14/12/2026): pestaña, pantalla de inicio del teléfono y vista previa al compartir.
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/img/brand/tnc-icono-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/img/brand/tnc-icono-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/img/brand/tnc-icono-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: { url: '/img/brand/tnc-apple-icon.png', sizes: '180x180', type: 'image/png' },
  },
  openGraph: {
    siteName: 'Tobacco National Company',
    images: [{ url: '/img/brand/tnc-compartir.jpg', width: 1200, height: 630, alt: 'Tobacco National Company' }],
  },
  // Mientras se construye, el sitio no se indexa (ALLOW_INDEXING=true al publicarlo).
  robots: process.env.ALLOW_INDEXING === 'true' ? undefined : { index: false, follow: false },
};

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const cart = await readCart(await currentCartId());
  return (
    <html lang={lang}>
      <body>
        <Providers lang={lang} initialCart={cart}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
