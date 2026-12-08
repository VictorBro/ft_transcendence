import type { MetadataRoute } from 'next';

import en from '@/messages/en.json';

/**
 * The web app manifest, served at /manifest.webmanifest as
 * application/manifest+json: what an installed ft_transcendence is called,
 * where it opens and its icons (public/icons, from `pnpm icons` in e2e/).
 * Standalone, so it opens without the browser's bars. One manifest for every
 * locale: /learn sends the learner to their own.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: en.Layout.productName,
    short_name: en.Layout.productName,
    description: en.Layout.description,
    lang: 'en',
    id: '/',
    start_url: '/learn',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    // The light palette's page (--bg): the splash screen and the bars around the app.
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
