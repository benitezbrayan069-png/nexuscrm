import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import AppShell from '@/components/ui/AppShell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'NexusCRM – Intelligent Lead Management',
    template: '%s | NexusCRM',
  },
  description:
    'Ultra-premium AI-powered CRM system for modern sales teams. Manage leads, track pipelines, and convert more with intelligent automation.',
  keywords: ['CRM', 'lead management', 'sales pipeline', 'AI CRM', 'NexusCRM'],
  authors: [{ name: 'NexusCRM Team' }],
  creator: 'NexusCRM',
  metadataBase: new URL('http://localhost:3000'),
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    url: 'http://localhost:3000',
    title: 'NexusCRM – Intelligent Lead Management',
    description: 'Ultra-premium AI-powered CRM for modern sales teams.',
    siteName: 'NexusCRM',
  },
  robots: { index: false, follow: false },
  themeColor: '#0a0a0f',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased`}
        style={{ backgroundColor: '#0a0a0f', color: '#f1f5f9' }}
      >
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
