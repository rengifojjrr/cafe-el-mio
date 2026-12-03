import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import '../globals.css';
import { Providers } from '@/components/providers';
import { isLang } from '@/lib/i18n';
import { readCart } from '@/server/cart';
import { currentCartId } from '@/server/http';

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export const metadata: Metadata = {
  title: 'Tobacco National Company',
  icons: { icon: '/img/brand/sello.webp' },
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
