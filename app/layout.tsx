import type { Metadata } from 'next';
import { Mukta_Vaani } from 'next/font/google';
import type { ReactNode } from 'react';
import { COPY } from '@/lib/copy';
import '@/app/globals.css';

const muktaVaani = Mukta_Vaani({
  subsets: ['latin', 'gujarati'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mukta-vaani',
  display: 'swap',
});

export const metadata: Metadata = {
  title: `${COPY.brand.name} — ${COPY.home.hero.heading}`,
  description: COPY.home.hero.subheading,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={muktaVaani.variable}>
      <body className="bg-page text-foreground min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
