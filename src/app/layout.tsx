import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { DesktopUpdater } from '@/components/desktop-updater';
import { PwaRegistrar } from '@/components/pwa-registrar';
import { I18nProvider } from '@/i18n/provider';
import { ThemeProvider } from '@/themes/provider';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://keyflow.vercel.app';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#040406',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    template: '%s · Keyflow',
  },
  description:
    'Free web-based MIDI piano visualizer and interactive music learning studio. Play any .mid file with elemental Fire & Electric FX, Web MIDI + QWERTY input, Grand Staff sheet music sync, Wait Mode, and chord detection.',
  keywords: [
    'MIDI piano visualizer',
    'Synthesia alternative',
    'learn piano online',
    'Web MIDI piano',
    'falling notes piano',
    'piano sheet music sync',
    'interactive chord detector',
    'belajar piano online',
    'visualizer MIDI',
    'Keyflow',
  ],
  applicationName: 'Keyflow',
  authors: [{ name: 'Dimas Nuryadin', url: 'https://github.com/DimasNuryadin' }],
  creator: 'Dimas Nuryadin',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    siteName: 'Keyflow',
    title: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    description:
      'Play any MIDI file with cinematic elemental FX, 6 studio piano voices, Web MIDI + QWERTY input, Grand Staff notation sync, and real practice analytics.',
    url: SITE_URL,
    locale: 'id_ID',
    alternateLocale: ['en_US'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    description:
      'Play any MIDI or MusicXML file with 9 color-customizable FX (Fire, Electric, Light, Smoke, Shadow, Aurora, Sky, Frost, Clean), Laser/Neon keys, Web MIDI, and Wait Mode.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  category: 'music',
};

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Keyflow',
  applicationCategory: 'MultimediaApplication',
  operatingSystem: 'Web Browser',
  url: SITE_URL,
  description:
    'Interactive MIDI piano visualizer and music learning studio featuring elemental FX themes, Web MIDI and QWERTY support, Grand Staff sheet music sync, Wait Mode, and per-measure error heatmaps.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  featureList: [
    'Drag-and-drop MIDI (.mid/.midi) file playback',
    '9 customizable FX themes (Fire, Electric, Light, Smoke, Shadow, Aurora, Sky, Frost, Clean) with independent color & Laser/Neon key styles',
    '6 synthesized studio piano voices',
    'Web MIDI API & QWERTY keyboard input',
    'Wait Mode, A-B Smart Loop, Auto-Tempo Ramp, and Metronome',
    'Live Chord Detector, Circle of Fifths, and Error Heatmap',
    'Synchronized Grand Staff sheet music with fingering editor',
    'Native 60 FPS WebM video export',
  ],
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-canvas text-[#e8e4dc] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        <I18nProvider>
          <ThemeProvider>
            {children}
            <PwaRegistrar />
            <DesktopUpdater />
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
