import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    short_name: 'Keyflow',
    description:
      'Play and visualize any MIDI file with cinematic elemental FX, Web MIDI support, Grand Staff sync, Wait Mode, and interactive music theory tools.',
    start_url: '/',
    display: 'standalone',
    background_color: '#040406',
    theme_color: '#040406',
    orientation: 'landscape',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
