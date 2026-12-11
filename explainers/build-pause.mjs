// Writes pause.html: the Pause explainer's scenes, drawn on a grid. node build-pause.mjs
// ?theme=light draws on Pause's grid paper, ?theme=dark on a blueprint, both in the website's colors.
import fs from 'fs';
const { scenes: S, words } = JSON.parse(fs.readFileSync('audio/pause/words.json'));
const { label } = JSON.parse(fs.readFileSync('scripts-pause.json'));

// "w12": the word in a scene that starts with this text, as the cue the engine understands
const sceneWords = S.map((s) => s.split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z0-9']/g, '')));
// the hook is scene 0; the scenes written before it keep their own numbers (W(0..7)) and sit one place after it
const W = (i, kw) => WH(i + 1, kw);
const WH = (i, kw) => {
  const k = sceneWords[i].findIndex((w) => w.startsWith(kw));
  if (k < 0) throw new Error(`scene ${i + 1} has no word "${kw}"`);
  return 'w' + k;
};
const pop = (at, extra = '') => `data-fx="pop" data-at="${at}" ${extra}`;

const scenes = [
  // 0 — the hook: a question
  `<div class="scene" id="s0">
 <h1 ${pop(WH(0, 'ever'))}>Ever lose a<br><span class="hl"><span class="hlbg" data-fx="swipe" data-at="${WH(0, 'whole')}" data-dur=".35"></span>whole day</span><br>to your phone?</h1>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g ${pop(WH(0, 'phone'), 'data-origin="1500px 440px"')}>
   <rect class="ink fc" x="1340" y="150" width="330" height="640" rx="52"/>
   <path class="ink" d="M1450 190 h110" style="stroke-width:9"/>
  </g>
  <path class="ink" d="M1440 360 q0 -80 80 -80 q80 0 80 70 q0 48 -50 80 q-30 22 -30 62 v10" style="stroke:var(--coral);stroke-width:18" data-fx="draw" data-at="${WH(0, 'whole')}" data-dur=".9"/>
  <g ${pop(WH(0, 'day'), 'data-origin="1520px 590px"')}><circle class="ink fr" cx="1520" cy="596" r="14" style="stroke-width:0;fill:var(--coral)"/></g>
 </svg>
</div>`,

  // 1 — nine hours
  `<div class="scene" id="s1">
 <h1 ${pop(W(0, 'i'))}>
   <span class="cnt-wrap"><span class="cnt" id="c1" data-fx="count" data-at="${W(0, 'nine')}" data-from="0" data-to="9" data-dur="1.0">0</span></span> hours<br>a day on <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(0, 'instagram')}" data-dur=".35"></span>Instagram.</span></h1>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g ${pop(W(0, 'spending'), 'data-origin="1450px 480px"')}>
   <rect class="ink fc" x="1290" y="130" width="330" height="640" rx="52"/>
   <rect class="ink fb" x="1330" y="176" width="64" height="64" rx="18" style="stroke-width:6"/>
   <path class="ink" d="M1416 196 h140 M1416 222 h90" style="stroke-width:8"/>
   <rect class="ink fa" x="1330" y="272" width="250" height="180" rx="22" style="stroke-width:6"/>
   <path class="ink" d="M1336 494 h238 M1336 530 h180 M1336 566 h226 M1336 602 h120" style="stroke-width:8"/>
  </g>
  <path class="ink" d="M1700 250 q60 140 0 280 m-24 -34 l24 34 l34 -22" style="stroke:var(--coral);stroke-width:10" data-fx="draw" data-at="${W(0, 'hours')}" data-dur=".7"/>
 </svg>
 <div class="abs sticker mono" style="left:116px;top:640px;transform:rotate(-2deg)" ${pop(W(0, 'hours'), 'data-rot="-2"')}>every. single. day.</div>
</div>`,

  // 2 — one tap
  `<div class="scene" id="s2">
 <h1 ${pop(W(1, 'screen'))}>One tap.<br>Right back <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(1, 'right')}" data-dur=".35"></span>in the feed.</span></h1>
 <div class="abs card" style="left:1010px;top:140px;width:700px;height:470px;padding:36px 44px" ${pop(W(1, 'screen'), 'data-origin="1360px 380px"')}>
   <div class="mono" style="font-size:24px;color:var(--blue)">screen time</div>
   <div style="font-family:var(--serif);font-weight:600;font-size:54px;line-height:1.1;margin-top:14px">Time limit reached</div>
   <div class="abs btn" style="left:44px;top:240px;width:612px;height:78px" ${pop(W(1, 'limit'))}>Remind me in 15 minutes</div>
   <div class="abs btn amber" style="left:44px;top:344px;width:612px;height:78px" ${pop(W(1, 'ignore'))}>Ignore Limit</div>
 </div>
 <svg class="abs d" style="left:0;top:0;pointer-events:none" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g data-fx="ripple" data-at="${W(1, 'one')}" data-cx="1560" data-cy="530"><circle class="ink" r="30" style="stroke:var(--coral);stroke-width:8"/></g>
  <g ${pop(W(1, 'one'), 'data-origin="1580px 570px"')}>
   <path class="ink fc" d="M1540 520 v-70 a20 20 0 0 1 40 0 v52 l60 14 q26 8 22 40 l-12 72 h-118 l-52 -92 a20 20 0 0 1 34 -20 l26 34z" style="stroke-width:7"/>
  </g>
 </svg>
 <div class="abs sticker c mono" style="left:1240px;top:740px;transform:rotate(3deg)" ${pop(W(1, 'one'), 'data-rot="3"')}>1 tap</div>
 <div class="abs sticker w mono" style="left:116px;top:660px;transform:rotate(-2deg);font-size:34px" ${pop(W(1, 'feed'), 'data-rot="-2"')}>low friction. easy to bypass.</div>
</div>`,

  // 3 — punishment, then Pause
  `<div class="scene" id="s3">
 <h1 ${pop(W(2, 'blocking'))}>Blocking feels<br>like <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(2, 'punishment')}" data-dur=".35"></span>punishment.</span></h1>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g ${pop(W(2, 'punishment'), 'data-origin="1180px 400px"')}>
   <path class="ink" d="M1100 360 v-70 a80 80 0 0 1 160 0 v70" style="stroke-width:14"/>
   <rect class="ink fc" x="1050" y="350" width="260" height="210" rx="34"/>
   <circle class="ink fi" cx="1180" cy="430" r="16" style="stroke-width:0"/>
   <path class="ink" d="M1180 440 v60" style="stroke-width:16"/>
   <path class="ink" d="M1130 540 q50 -34 100 0" style="stroke:var(--coral);stroke-width:9"/>
  </g>
  <g data-fx="pop" data-at="${W(2, 'delete')}" data-origin="1180px 690px">
   <path class="ink" d="M1080 640 l200 100 M1280 640 l-200 100" style="stroke:var(--coral);stroke-width:14"/>
  </g>
  <g ${pop(W(2, 'built'), 'data-origin="1600px 470px"')}>
   <rect class="ink fb" x="1450" y="320" width="300" height="300" rx="70" style="stroke-width:9"/>
   <rect class="ink fc" x="1530" y="400" width="40" height="140" rx="12" style="stroke-width:7"/>
   <rect class="ink fc" x="1630" y="400" width="40" height="140" rx="12" style="stroke-width:7"/>
  </g>
 </svg>
 <div class="abs sticker mono" style="left:960px;top:760px;transform:rotate(-3deg)" ${pop(W(2, 'delete'), 'data-rot="-3"')}>people delete those</div>
 <div class="abs marker" style="left:1470px;top:650px;font-size:96px;color:var(--blue);transform:rotate(-3deg)" ${pop(W(2, 'pause'), 'data-rot="-3"')}>Pause</div>
</div>`,

  // 4 — the puzzle
  `<div class="scene" id="s4">
 <h1 ${pop(W(3, 'short'))}>Solve a puzzle.<br>Then <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(3, 'solve')}" data-dur=".35"></span>you're in.</span></h1>
 <div class="abs card" style="left:1000px;top:130px;width:760px;height:520px;padding:34px 44px" ${pop(W(3, 'short'), 'data-origin="1380px 390px"')}>
   <div class="mono" style="font-size:24px;color:var(--blue)">spell the word</div>
   ${['P', 'A', 'U', 'S', 'E'].map((l, i) => `<div class="abs tile" style="left:${44 + i * 134}px;top:150px" ${pop(W(3, 'puzzle'), `data-delay="${(i * 0.18).toFixed(2)}" data-dur=".25"`)}>${l}</div>`).join('\n   ')}
   <div class="abs mono" style="left:44px;top:340px;font-size:26px;opacity:.75" ${pop(W(3, 'autopilot'))}>before instagram opens</div>
 </div>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g ${pop(W(3, 'solve'), 'data-origin="1700px 640px"')}>
   <circle class="ink fb" cx="1700" cy="640" r="74" style="stroke-width:9"/>
   <path class="ink" d="M1664 640 l28 30 l50 -62" style="stroke:#fff;stroke-width:16"/>
  </g>
 </svg>
 <div class="abs sticker mono" style="left:1020px;top:760px;transform:rotate(2deg)" ${pop(W(3, 'in'), 'data-rot="2"')}>you're in</div>
 <div class="abs sticker w mono" style="left:116px;top:660px;transform:rotate(-2deg);font-size:36px" ${pop(W(3, 'decide'), 'data-rot="-2"')}>you still scroll. you choose.</div>
</div>`,

  // 5 — built it
  `<div class="scene" id="s5">
 <h1 style="font-size:92px" ${pop(W(4, 'designed'))}>Designed in Figma.<br>Built with <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(4, 'claude')}" data-dur=".35"></span>Claude Code.</span></h1>
 <div class="abs card" style="left:1010px;top:130px;width:330px;height:420px" ${pop(W(4, 'figma'), 'data-origin="1175px 340px"')}>
   <div class="mono" style="font-size:20px;padding:18px 24px;color:var(--blue)">figma</div>
   <div class="abs fr1" style="left:30px;top:70px;width:270px;height:60px"></div>
   <div class="abs fr1" style="left:30px;top:150px;width:122px;height:150px"></div>
   <div class="abs fr1 amberbg" style="left:178px;top:150px;width:122px;height:150px"></div>
   <div class="abs fr1" style="left:30px;top:320px;width:270px;height:60px"></div>
 </div>
 <div class="abs card term" style="left:1425px;top:230px;width:420px;height:320px" ${pop(W(4, 'claude'), 'data-origin="1600px 390px"')}>
   <div class="mono" style="font-size:20px;color:var(--blue);margin-bottom:12px">claude code</div>
   <div>&gt; build this frame</div><div style="opacity:.6">  reading the style guide...</div><div style="opacity:.6">  running the build...</div><div style="color:var(--blue)">  passed.</div>
 </div>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <path class="ink" d="M1354 380 h44 m-16 -18 l18 18 l-18 18" style="stroke-width:9" data-fx="draw" data-at="${W(4, 'built')}" data-dur=".4"/>
  ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<g ${pop(W(4, 'seven'), `data-delay="${(i * 0.12).toFixed(2)}" data-dur=".22" data-origin="${1050 + i * 100}px 700px"`)}><circle class="ink ${i % 2 ? 'fa' : 'fb'}" cx="${1050 + i * 100}" cy="700" r="36" style="stroke-width:7"/></g>`).join('\n  ')}
 </svg>
 <div class="abs sticker w mono" style="left:1010px;top:770px;transform:rotate(-1deg);font-size:34px" ${pop(W(4, 'prepaid'), 'data-rot="-1"')}>7 early users prepaid</div>
</div>`,

  // 6 — nine hours became one
  `<div class="scene" id="s6">
 <h1 ${pop(W(5, 'nine'))}>9 hours<br>became <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(5, 'one')}" data-dur=".3"></span>1.</span></h1>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <path class="ink" d="M1010 770 h770" style="stroke-width:8"/>
  <rect class="ink fb" x="1090" y="190" width="190" height="580" rx="20" data-fx="grow" data-at="${W(5, 'nine')}" data-dur=".5"/>
  <rect class="ink fa" x="1470" y="680" width="190" height="90" rx="20" data-fx="grow" data-at="${W(5, 'one')}" data-dur=".35"/>
 </svg>
 <div class="abs marker" style="left:1090px;top:100px;font-size:84px" ${pop(W(5, 'nine'))}>9 h</div>
 <div class="abs marker" style="left:1470px;top:590px;font-size:84px;color:var(--blue)" ${pop(W(5, 'one'))}>1 h</div>
 <div class="abs mono" style="left:1090px;top:800px;font-size:26px;opacity:.75" ${pop(W(5, 'nine'))}>before</div>
 <div class="abs mono" style="left:1470px;top:800px;font-size:26px;opacity:.75" ${pop(W(5, 'one'))}>with pause</div>
</div>`,

  // 7 — the leak
  `<div class="scene" id="s7">
 <h1 ${pop(W(6, 'then'))}>Then the<br><span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(6, 'real')}" data-dur=".35"></span>real leak.</span></h1>
 <div class="abs card" style="left:1000px;top:130px;width:780px;height:520px" ${pop(W(6, 'ads'), 'data-origin="1390px 390px"')}>
   <div class="mono" style="font-size:22px;padding:22px 30px;color:var(--blue)">people still using pause</div>
 </div>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <path class="ink" d="M1060 590 h660 M1060 590 v-400" style="stroke-width:6;opacity:.5"/>
  <path class="ink" d="M1070 250 L1180 540 Q1220 580 1720 560" style="stroke:var(--blue);stroke-width:12" data-fx="draw" data-at="${W(6, 'drop')}" data-dur="1.1"/>
  <g ${pop(W(6, 'week'), 'data-origin="1180px 480px"')}><circle class="ink" cx="1180" cy="480" r="70" style="stroke:var(--coral);stroke-width:10"/></g>
 </svg>
 <div class="abs mono" style="left:1050px;top:610px;font-size:24px;opacity:.75" ${pop(W(6, 'drop'))}>week 1</div>
 <div class="abs mono" style="left:1590px;top:610px;font-size:24px;opacity:.75" ${pop(W(6, 'drop'))}>week 4</div>
 <div class="abs sticker mono" style="left:1050px;top:740px;transform:rotate(-2deg)" ${pop(W(6, 'version'), 'data-rot="-2"')}>v2 goes after it</div>
</div>`,

  // 8 — read how it went
  `<div class="scene" id="s8">
 <h1 ${pop(W(7, 'read'))}>Read how it went,<br>and what I <span class="hl"><span class="hlbg" data-fx="swipe" data-at="${W(7, 'learned')}" data-dur=".35"></span>learned.</span></h1>
 <svg class="abs d" style="left:0;top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
  <g ${pop(W(7, 'read'), 'data-origin="1400px 450px"')}>
   <rect class="ink fc" x="1230" y="170" width="420" height="540" rx="26"/>
   <path class="ink" d="M1290 270 h300 M1290 340 h300 M1290 410 h240 M1290 500 h300 M1290 570 h200" style="stroke-width:9"/>
   <rect class="ink fa" x="1290" y="610" width="140" height="48" rx="12" style="stroke-width:6"/>
  </g>
 </svg>
 <div class="abs sticker mono" style="left:116px;top:640px;transform:rotate(-2deg)" ${pop(W(7, 'how'), 'data-rot="-2"')}>the case study</div>
</div>`,
];

const css = `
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

const engine = fs.readFileSync('engine.js', 'utf8');
const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=Permanent+Marker&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body class="light"><svg width="0" height="0" style="position:absolute"><defs>
<filter id="wobble" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9"/></filter>
</defs></svg>
<div id="bg"></div>
<div id="top" class="mono"><span>// ${label}</span><span id="sc">1/${S.length}</span></div>
${scenes.map((h, i) => h.replace(/id="s\d+"/, `id="s${i + 1}"`)).join('\n')}
<div id="cap"><div class="tx" id="captx"></div></div>
<script src="build/pause-data.js"></script>
<script>${engine}</script></body></html>`;
fs.writeFileSync('pause.html', html);
console.log('pause.html', (html.length / 1024).toFixed(0) + ' KB');
