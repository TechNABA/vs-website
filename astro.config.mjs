import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

// https://astro.build/config
export default defineConfig({
  // The site is served from the custom domain virtualstudio.naba.it, so `base` must stay
  // disabled (assets are served from the root). Only if the site ever falls back to the
  // GitHub Pages project URL (https://technaba.github.io/vs-website/) does it
  // need `base: '/vs-website'` again -- without it the page loads with no CSS.
  site: 'https://virtualstudio.naba.it',
  //base: '/vs-website',
  integrations: [tailwind()],
  // `astro dev` must not serve the stage map plaintext (tools/stage-map/src, out). Setting `deny`
  // replaces Vite's default list, so the first three are its defaults; Vite matches against absolute paths.
  vite: {
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/tools/stage-map/**'] },
    },
  },
});
