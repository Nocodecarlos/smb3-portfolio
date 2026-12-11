// node render.mjs <slug> <light|dark> [stills s1 s2 ...]   ->  out/<slug>-<theme>.mp4 (1920x1080, 30 fps, with the voice and music)
import puppeteer from 'puppeteer-core';
import { spawn } from 'child_process';
import fs from 'fs';
const [slug, theme, ...rest] = process.argv.slice(2);
const FPS = 30;
const data = JSON.parse(fs.readFileSync(`build/${slug}-data.js`, 'utf8').replace(/^window\.REEL=/, '').replace(/;$/, ''));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.goto(`file://${process.cwd()}/${slug}.html?theme=${theme}`);
await page.waitForFunction('window.READY===true', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 800));
if (rest[0] === 'stills') {
  for (const s of rest.slice(1)) { await page.evaluate((t) => renderAt(t), +s); await page.screenshot({ path: `build/${slug}-${theme}-${s}.png` }); console.log('still', s); }
  await browser.close(); process.exit(0);
}
const out = `out/${slug}-${theme}.mp4`;
const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', `build/${slug}-voice.wav`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const n = Math.ceil(data.total * FPS); const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate((t) => renderAt(t), i / FPS);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  if (i % 150 === 0) console.log(`frame ${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close(); console.log('done', out);
