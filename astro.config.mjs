import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import cloudflare from "@astrojs/cloudflare";

const SITE_URL = process.env.SITE_URL || 'https://bench.world360hub.com';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'never',

  integrations: [
    sitemap({
      filter: (page) => !page.includes('/404'),
      changefreq: 'weekly',
      priority: 0.75,
      lastmod: new Date(),
    }),
  ],

  build: {
    format: 'file',
    inlineStylesheets: 'auto',
  },

  adapter: cloudflare()
});
