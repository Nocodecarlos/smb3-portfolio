import { defineConfig } from 'vite';
import { agentPages } from './scripts/agent-pages';

export default defineConfig({
  // Set by the Pages workflow: "/smb3-portfolio/" on github.io, "/" on a custom domain.
  base: process.env.BASE_PATH || '/',
  // Versions public asset URLs (src/assets.ts): the commit on CI, the start time locally.
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? Date.now().toString(36)).slice(0, 8)) },
  // The text-first /work pages, resume.md and llms.txt, written from /content (scripts/agent-pages.ts).
  plugins: [agentPages()],
  build: {
    // Phaser alone is ~1.4 MB minified; that's expected for a game.
    chunkSizeWarningLimit: 1800,
    // src/work.ts is the /work pages' only script (analytics)
    rollupOptions: { input: { main: 'index.html', work: 'src/work.ts' } },
  },
});
