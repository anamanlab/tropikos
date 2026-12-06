// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Workers static site URL. Replace with the studio domain when it is connected.
const SITE_URL = 'https://tropikos.com.br';

export default defineConfig({
  site: SITE_URL,

  integrations: [sitemap()],

  prefetch: true,

  vite: {
    plugins: [tailwindcss()],
  },

  // Self-hosted at build time via Astro Fonts API:
  // Instrument Serif for architectural editorial display,
  // Geist (400/500) for calm body & UI clarity,
  // Geist Mono for coordinates, specs, and live studio telemetry.
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Instrument Serif',
      cssVariable: '--ff-serif',
      weights: ['400'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
    },
    {
      provider: fontProviders.google(),
      name: 'Geist',
      cssVariable: '--ff-body',
      weights: ['400', '500'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
    },
    {
      provider: fontProviders.google(),
      name: 'Geist Mono',
      cssVariable: '--ff-mono',
      weights: ['400'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
    },
  ],
});
