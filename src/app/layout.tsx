import './globals.css';
import Script from 'next/script';
import { Funnel_Display, Funnel_Sans } from 'next/font/google';
import { SpeedInsights } from '@vercel/speed-insights/next';
import WebChat from '@/components/WebChat';

const display = Funnel_Display({ subsets: ['latin'], variable: '--font-display' });
const sans = Funnel_Sans({ subsets: ['latin'], variable: '--font-sans' });

export const metadata = {
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt" data-theme="light" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}" }} />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-W94MNVZW4B"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-W94MNVZW4B');
          `}
        </Script>
        <meta name="facebook-domain-verification" content="h1zg28p5tr050xxpepso1aa964nsww" />
        <meta name="google-site-verification" content="Zryea_OBU9ZWlviBTX5b95BgpeVfxTg1byM2fJhhPoA" />
      </head>
      <body>
        {children}
        <WebChat />
        <SpeedInsights />
      </body>
    </html>
  );
}
