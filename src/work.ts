import { initAnalytics, setContext } from './analytics';

// The plain /work pages (written at build time by scripts/agent-pages.ts) load
// only this: the same PostHog setup as the game, tagged so the two can be told apart.
// Its click listener already reports the resume download, email, LinkedIn and outbound links.
setContext({ surface: 'work_page' });
void initAnalytics();
