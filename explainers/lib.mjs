// Shared by every explainer: the page (fonts, grid paper, captions), the cue helpers and a few drawn visuals.
// A video's builder (build-<slug>.mjs) says what each scene shows; this turns it into <slug>.html (render.mjs draws it).
import fs from 'fs';

export const css = `
:root{--serif:'Source Serif 4',Georgia,serif;--mono:'DM Mono',monospace;--amber:#FBBC48}
body.light{--paper:#f7f4ee;--ink:#2f2723;--card:#fffdfa;--blue:#2a66d9;--coral:#e0533a;--line:rgba(42,102,217,.16);--line2:rgba(42,102,217,.16);--glow:none;--hlink:#2f2723;--cap:#fffdfa}
body.dark{--paper:#0b1330;--ink:#f0ece4;--card:#172038;--blue:#82a8f6;--coral:#ff7a5c;--line:rgba(130,168,246,.17);--line2:rgba(130,168,246,.33);--cap:#172038}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:var(--paper)}
body{color:var(--ink);position:relative;font-family:var(--mono)}
#bg{position:absolute;inset:0;background-color:var(--paper);background-image:
 linear-gradient(var(--line) 2px,transparent 2px),linear-gradient(90deg,var(--line) 2px,transparent 2px),
 linear-gradient(var(--line2) 3px,transparent 3px),linear-gradient(90deg,var(--line2) 3px,transparent 3px);
 background-size:60px 60px,60px 60px,300px 300px,300px 300px;background-position:-12px -20px}
body.dark #bg::after{content:"";position:absolute;inset:0;background:radial-gradient(900px 560px at 0 0,rgba(196,70,255,.2),transparent 70%),radial-gradient(900px 560px at 100% 0,rgba(47,110,232,.38),transparent 70%)}
body.light #bg::after{content:"";position:absolute;inset:0;background:radial-gradient(900px 560px at 0 0,rgba(255,205,120,.35),transparent 70%),radial-gradient(900px 560px at 100% 0,rgba(102,153,255,.3),transparent 70%)}
.scene{position:absolute;inset:0;display:none}
.abs{position:absolute}
.mono{font-family:var(--mono);font-weight:500;letter-spacing:2px;text-transform:uppercase}
.marker{font-family:'Permanent Marker',cursive;color:var(--ink)}
h1{font-family:var(--serif);font-weight:600;font-size:112px;line-height:1.06;letter-spacing:-2.5px;position:absolute;left:116px;width:860px;top:150px;color:var(--ink)}
.hl{position:relative;display:inline-block;z-index:0;white-space:nowrap}
.hlbg{position:absolute;left:-14px;right:-14px;top:24%;bottom:-2%;background:var(--amber);z-index:-1;border-radius:6px 24px 8px 20px;transform:rotate(-1.6deg)}
body.dark .hl{color:var(--ink)}
.cnt{display:inline-block}.cnt-wrap{display:inline-block;min-width:.62em;text-align:left}
.card{background:var(--card);border:7px solid var(--ink);border-radius:26px;box-shadow:16px 16px 0 var(--ink)}
.sticker{background:var(--amber);color:#2f2723;border:6px solid var(--ink);border-radius:14px;box-shadow:9px 9px 0 var(--ink);padding:14px 26px;font-size:40px;white-space:nowrap}
.sticker.w{background:var(--card);color:var(--ink)}
.sticker.c{background:var(--coral);color:#fff}
.btn{border:6px solid var(--ink);border-radius:18px;background:var(--card);display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:600;font-size:34px}
.btn.amber{background:var(--amber);color:#2f2723}
.tile{width:112px;height:140px;border:7px solid var(--ink);border-radius:20px;background:var(--amber);color:#2f2723;font-family:var(--serif);font-weight:600;font-size:84px;display:flex;align-items:center;justify-content:center;box-shadow:7px 7px 0 var(--ink)}
.fr1{border:5px solid var(--ink);border-radius:12px;background:transparent}
.fr1.amberbg{background:var(--amber)}
.term{font-family:var(--mono);font-size:25px;line-height:1.7;padding:22px 30px;text-transform:none;letter-spacing:0}
svg.d{overflow:visible;filter:url(#wobble)}
.ink{stroke:var(--ink);stroke-width:7;stroke-linecap:round;stroke-linejoin:round;fill:none}
.ink.fc{fill:var(--card)}.ink.fb{fill:var(--blue)}.ink.fa{fill:var(--amber)}.ink.fr{fill:var(--coral)}.ink.fi{fill:var(--ink)}
#cap{position:absolute;left:260px;right:260px;top:890px;height:130px;display:none;align-items:center;justify-content:center;text-align:center;padding:8px 30px;background:var(--cap);border:7px solid var(--ink);border-radius:26px;box-shadow:12px 12px 0 var(--ink)}
#cap .tx{font-family:'Permanent Marker',cursive;font-size:54px;color:var(--ink);white-space:nowrap}
#cap .cw{padding:0 .13em;border-radius:10px}
#cap .cw.on{background:var(--amber);color:#2f2723}
#top{position:absolute;left:116px;right:116px;top:52px;font-size:22px;opacity:.7;display:flex;justify-content:space-between;color:var(--ink)}
`;

export function video(slug, make) {
  const { scenes: S } = JSON.parse(fs.readFileSync(`audio/${slug}/words.json`));
  const { label } = JSON.parse(fs.readFileSync(`scripts-${slug}.json`));
  const sceneWords = S.map((s) => s.split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z0-9']/g, '')));
  // "w12": the word in a scene that starts with this text, as the cue the engine understands
  const W = (i, kw) => {
    const k = sceneWords[i].findIndex((w) => w.startsWith(kw));
    if (k < 0) throw new Error(`${slug}: scene ${i + 1} has no word "${kw}": ${S[i]}`);
    return 'w' + k;
  };
  const pop = (at, extra = '') => `data-fx="pop" data-at="${at}" ${extra}`;
  const hl = (text, at) => `<span class="hl"><span class="hlbg" data-fx="swipe" data-at="${at}" data-dur=".35"></span>${text}</span>`;
  const sticker = (text, x, y, rot, at, cls = '', size = 40) => `<div class="abs sticker ${cls} mono" style="left:${x}px;top:${y}px;transform:rotate(${rot}deg);font-size:${size}px" ${pop(at, `data-rot="${rot}"`)}>${text}</div>`;
  const svg = (inner) => `<svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">${inner}</svg>`;
  const scene = (inner) => `<div class="scene">${inner}</div>`;
  const heading = (html, at, size = 112) => `<h1 style="font-size:${size}px" ${pop(at)}>${html}</h1>`;
  const check = (x, y, r, at) => `<g ${pop(at, `data-origin="${x}px ${y}px"`)}><circle class="ink fb" cx="${x}" cy="${y}" r="${r}" style="stroke-width:9"/><path class="ink" d="M${x - r * 0.48} ${y} l${r * 0.38} ${r * 0.4} l${r * 0.68} ${-r * 0.82}" style="stroke:#fff;stroke-width:${Math.round(r / 4.6)}"/></g>`;

  // ---- drawn visuals, placed on the right half
  const v = {
    /** a card with a big hand-drawn question mark */
    question: (at) => svg(`<g ${pop(at, 'data-origin="1500px 440px"')}><rect class="ink fc" x="1250" y="150" width="500" height="640" rx="46"/></g>
  <path class="ink" d="M1420 360 q0 -90 80 -90 q80 0 80 76 q0 54 -54 88 q-30 22 -30 64 v12" style="stroke:var(--coral);stroke-width:20" data-fx="draw" data-at="${at}" data-delay=".15" data-dur=".9"/>
  <g ${pop(at, 'data-delay="1.0" data-origin="1500px 640px"')}><circle cx="1500" cy="640" r="16" style="fill:var(--coral)"/></g>`),
    /** a card with a title and rows that pop in, one per cue: [{text, at}] */
    card: (title, rows, { x = 1000, y = 140, w = 780, at } = {}) => {
      const h = 110 + rows.length * 112;
      return `<div class="abs card" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" ${pop(at ?? rows[0].at, `data-origin="${x + w / 2}px ${y + h / 2}px"`)}>
   <div class="mono" style="font-size:24px;padding:26px 36px 0;color:var(--blue)">${title}</div>
   ${rows.map((r, i) => `<div class="abs btn${r.amber ? ' amber' : ''}" style="left:36px;top:${86 + i * 112}px;width:${w - 72}px;height:84px;justify-content:flex-start;padding-left:30px;font-size:36px" ${pop(r.at)}>${r.text}</div>`).join('\n   ')}
 </div>`;
    },
    /** a big number counting from `from` to `to`, in a card with a label */
    count: ({ from = 0, to, suffix = '', label, at, x = 1020, y = 170, w = 760, h = 440, color = 'var(--blue)', dur = 1.0 }) => `<div class="abs card" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" ${pop(at, `data-origin="${x + w / 2}px ${y + h / 2}px"`)}>
   <div class="mono" style="font-size:24px;padding:28px 40px 0;color:var(--blue)">${label}</div>
   <div class="abs marker" style="left:40px;top:120px;font-size:230px;line-height:1;color:${color}"><span class="cnt-wrap"><span class="cnt" data-fx="count" data-at="${at}" data-from="${from}" data-to="${to}" data-dur="${dur}" data-suffix="${suffix}">${from}</span></span></div>
 </div>`,
    /** horizontal bars: [{label, value, color, at}], scaled to `max` */
    bars: (items, { max, x = 1000, y = 170, w = 760, title } = {}) => {
      const rowH = 150;
      const h = 100 + items.length * rowH;
      return `<div class="abs card" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" ${pop(items[0].at, `data-origin="${x + w / 2}px ${y + h / 2}px"`)}>
   ${title ? `<div class="mono" style="font-size:22px;padding:24px 36px 0;color:var(--blue)">${title}</div>` : ''}</div>
 ${svg(items.map((it, i) => `<g><text x="${x + 40}" y="${y + 120 + i * rowH}" style="font:500 26px var(--mono);fill:var(--ink);opacity:.8;text-transform:uppercase;letter-spacing:2px" data-fx="fade" data-at="${it.at}">${it.label}</text>
    <rect class="ink" x="${x + 40}" y="${y + 138 + i * rowH}" width="${Math.round(((w - 200) * it.value) / max)}" height="64" rx="14" style="fill:${it.color || 'var(--blue)'}" data-fx="grow2" data-at="${it.at}" data-dur=".6"/>
    <text x="${x + 60 + Math.round(((w - 200) * it.value) / max)}" y="${y + 186 + i * rowH}" style="font:500 40px var(--mono);fill:var(--ink)" data-fx="fade" data-at="${it.at}" data-delay=".5">${it.text}</text></g>`).join('\n   '))}`;
    },
    /** `total` dots; all but `kept` fade out at the cue, one after another */
    dots: (total, kept, at, { x = 1030, y = 220 } = {}) => {
      const cols = 8;
      const out = [];
      for (let i = 0; i < total; i++) {
        const cx = x + (i % cols) * 100 + 50, cy = y + Math.floor(i / cols) * 120 + 60;
        const go = i >= kept;
        out.push(`<g ${pop(at.first, `data-delay="${(i * 0.035).toFixed(2)}" data-dur=".2" data-origin="${cx}px ${cy}px"`)}><g ${go ? `data-fx="out" data-at="${at.cut}" data-delay="${((i - kept) * 0.06).toFixed(2)}" data-dur=".3"` : ''}><circle class="ink ${go ? 'fa' : 'fb'}" cx="${cx}" cy="${cy}" r="34" style="stroke-width:7"/></g></g>`);
      }
      return svg(out.join('\n  '));
    },
    /** a document: lines, a button; for "read the case study" */
    doc: (at) => svg(`<g ${pop(at, 'data-origin="1400px 450px"')}>
   <rect class="ink fc" x="1230" y="170" width="420" height="540" rx="26"/>
   <path class="ink" d="M1290 270 h300 M1290 340 h300 M1290 410 h240 M1290 500 h300 M1290 570 h200" style="stroke-width:9"/>
   <rect class="ink fa" x="1290" y="610" width="140" height="48" rx="12" style="stroke-width:6"/></g>`),
    /** a phone with a screen title and a button */
    phone: (screen, at, { x = 1300, y = 130, accent = 'fb' } = {}) => `${svg(`<g ${pop(at, `data-origin="${x + 165}px ${y + 320}px"`)}>
   <rect class="ink fc" x="${x}" y="${y}" width="330" height="640" rx="52"/>
   <path class="ink" d="M${x + 110} ${y + 36} h110" style="stroke-width:9"/>
   <rect class="ink ${accent}" x="${x + 40}" y="${y + 440}" width="250" height="84" rx="22" style="stroke-width:6"/>
  </g>`)}<div class="abs marker" style="left:${x + 30}px;top:${y + 150}px;width:270px;text-align:center;font-size:44px;line-height:1.15" ${pop(at, 'data-delay=".2"')}>${screen}</div>`,
    /** a padlock, for the one that's behind a password */
    lock: (at, { x = 1500, y = 440 } = {}) => svg(`<g ${pop(at, `data-origin="${x}px ${y}px"`)}>
   <path class="ink" d="M${x - 90} ${y - 70} v-70 a90 90 0 0 1 180 0 v70" style="stroke-width:16"/>
   <rect class="ink fb" x="${x - 150}" y="${y - 80}" width="300" height="250" rx="44"/>
   <circle class="ink fc" cx="${x}" cy="${y + 20}" r="56" style="stroke-width:8"/>
   <path class="ink" d="M${x} ${y + 20} v-34" style="stroke:var(--coral);stroke-width:10"/></g>`),
    /** steps joined by arrows: [{text, at}] */
    steps: (items, { x = 960, y = 330, w = 250, gap = 60, h = 190, font = 38 } = {}) => {
      return items.map((it, i) => `<div class="abs card" style="left:${x + i * (w + gap)}px;top:${y}px;width:${w}px;height:${h}px;padding:22px 24px;font-family:var(--serif);font-weight:600;font-size:${font}px;line-height:1.12" ${pop(it.at, `data-origin="${x + i * (w + gap) + w / 2}px ${y + h / 2}px"`)}>${it.text}</div>`).join('\n ') +
        svg(items.slice(1).map((it, i) => `<path class="ink" d="M${x + (i + 1) * (w + gap) - gap + 8} ${y + h / 2} h${gap - 20} m-16 -16 l16 16 l-16 16" style="stroke-width:9" data-fx="draw" data-at="${it.at}" data-dur=".3"/>`).join(''));
    },
  };

  const out = make({ W, pop, hl, sticker, svg, scene, heading, check, v, S });
  const scenes = out.map((h, i) => h.replace(/id="s\d+"/, '').replace('<div class="scene"', `<div class="scene" id="s${i + 1}"`));
  if (scenes.length !== S.length) throw new Error(`${slug}: ${S.length} sentences but ${scenes.length} scenes`);
  const engine = fs.readFileSync('engine.js', 'utf8');
  const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=Permanent+Marker&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body class="light"><svg width="0" height="0" style="position:absolute"><defs>
<filter id="wobble" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9"/></filter>
</defs></svg>
<div id="bg"></div>
<div id="top" class="mono"><span>// ${label}</span><span id="sc">1/${S.length}</span></div>
${scenes.join('\n')}
<div id="cap"><div class="tx" id="captx"></div></div>
<script src="build/${slug}-data.js"></script>
<script>${engine}</script></body></html>`;
  fs.writeFileSync(`${slug}.html`, html);
  console.log(`${slug}.html`, (html.length / 1024).toFixed(0) + ' KB', S.length + ' scenes');
}
