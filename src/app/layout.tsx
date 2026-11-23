import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import GoogleAnalytics from '@/components/ga/googleAnalytics';
import settings from '../../website/content/site-settings.json';
import heroInit from '@/generated/hero-init.json';
import scrollReset from '@/generated/scroll-reset.json';
import '../../public/clarity.css';
import '../../public/clarity-details.css';

export const metadata: Metadata = {
  metadataBase: new URL(settings.site_url),
  title: 'LUDENS : 경희대학교 게임 제작 동아리',
  description: '함께 배우고, 직접 게임을 만듭니다. 경희대학교 게임 제작 동아리 루덴스.',
  icons: {
    icon: [{ url: '/assets/ludens-controller-48.png', type: 'image/png', sizes: '48x48' }],
    apple: [{ url: '/assets/ludens-controller-180.png', sizes: '180x180' }],
  },
  openGraph: { type: 'website', locale: 'ko_KR', siteName: '루덴스' },
  twitter: { card: 'summary_large_image' },
  verification: { google: 'SUGzZJoqyO5tn6rdMJz7AG2mtrt7srdLPgPpVdlJuls' },
};

export const viewport: Viewport = { themeColor: '#111111' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html:scrollReset}} />
        <script dangerouslySetInnerHTML={{__html:heroInit}} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        {children}
        <Analytics />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
