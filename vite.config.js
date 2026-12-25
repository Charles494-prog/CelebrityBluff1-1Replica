import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
const pages = readdirSync(root).filter((name) => name.endsWith('.html'));

const sharedStyleFirst = {
  name: 'shared-style-first',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const shared = html.match(/\s*<link rel="stylesheet"[^>]*\/assets\/game-[\w-]{8}\.css">/)?.[0];
      return shared ? html.replace(shared, '').replace(/\s*<link rel="stylesheet"/, (first) => shared + first) : html;
    },
  },
};

export default defineConfig({
  plugins: [sharedStyleFirst],
  build: { rolldownOptions: { input: Object.fromEntries(pages.map((name) => [name.slice(0, -5), resolve(root, name)])) } },
});
