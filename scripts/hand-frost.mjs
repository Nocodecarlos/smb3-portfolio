// The frosted glass of the cards on /work: each card's picture, blurred until only its colors are left, and those a little
// stronger. Made here and not with a CSS filter, so nothing has to blur while thirteen cards move. Writes content/hand-frost.json.
// Run it again when a picture in "handFaces" (content/work-index.json) changes: node scripts/hand-frost.mjs  (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const { handFaces } = JSON.parse(readFileSync('content/work-index.json', 'utf8'));
const out = {};
for (const [key, src] of Object.entries(handFaces)) {
  const jpg = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `public/${src}`, '-frames:v', '1', '-vf', "crop='min(iw,ih*5/7)':'min(ih,iw*7/5)',scale=60:84:flags=area,gblur=sigma=9:steps=3,eq=saturation=1.7", '-q:v', '2', '-pix_fmt', 'yuvj444p', '-f', 'mjpeg', '-']);
  out[key] = `data:image/jpeg;base64,${jpg.toString('base64')}`;
}
writeFileSync('content/hand-frost.json', `${JSON.stringify(out, null, 2)}\n`);
