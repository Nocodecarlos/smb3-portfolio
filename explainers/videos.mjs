// What each explainer shows, scene by scene: node videos.mjs <slug>  ->  <slug>.html
// Each scene lines up with one sentence of scripts-<slug>.json; the cues (W) are words in that sentence.
import { video } from './lib.mjs';
import { makeFlow, pathD, shapeAt, START_X, END } from '../src/flow.ts'; // the same lines as the thumbnail on the site

// sign-up's flow: a tangle of paths into one dot, the cut ones go, the rest smooth out
const FLOW = makeFlow(32, 13);
const lineStyle = 'stroke:var(--blue);stroke-width:1.15;fill:none';
const flowBox = (inner) => `<g transform="translate(1010 250) scale(5)">${inner}</g>`;
const endDot = (fx) => `<circle class="ink fb" cx="${END[0]}" cy="${END[1]}" r="6.6" style="stroke-width:1.1" ${fx}/>`;


const slug = process.argv[2];

const VIDEOS = {
  // ---- Sign-up: 32 paths into 13
  signup: ({ W, pop, hl, sticker, svg, scene, heading, v }) => {
    const closing = (i) => scene(`${heading(`Read how it went,<br>and what I ${hl('learned.', W(i, 'learned'))}`, W(i, 'read'))}${v.doc(W(i, 'read'))}${sticker('the case study', 116, 640, -2, W(i, 'how'))}`);
    return [
      scene(`${heading(`Ever sign up<br>for something,<br>and wonder<br>what's ${hl('next?', W(0, 'happens'))}`, W(0, 'ever'), 100)}${v.question(W(0, 'signed'))}`),
      scene(`${heading(`32 paths<br>that just<br>${hl('piled up.', W(1, 'piled'))}`, W(1, 'victory'))}${svg(flowBox(`${FLOW.map((p, i) => `<path class="ink" d="${pathD(p.a)}" style="${lineStyle}" data-fx="draw" data-at="${W(1, '32')}" data-delay="${(i * 0.035).toFixed(2)}" data-dur=".7"/>`).join('')}${FLOW.map((p, i) => `<circle class="ink fb" cx="${START_X}" cy="${p.a.y0.toFixed(2)}" r="1.2" style="stroke-width:.5" data-fx="pop" data-at="${W(1, '32')}" data-delay="${(i * 0.035).toFixed(2)}" data-dur=".2" data-origin="${START_X}px ${p.a.y0.toFixed(2)}px"/>`).join('')}${endDot(`data-fx="pop" data-at="${W(1, 'paths')}" data-dur=".3" data-origin="${END[0]}px ${END[1]}px"`)}`))}${sticker('nobody planned that', 1040, 800, -2, W(1, 'nobody'), 'w', 36)}`),
      scene(`${heading(`Change what<br>the button<br>${hl('promises.', W(2, 'knew'))}`, W(2, 'first'))}
 <div class="abs card" style="left:1000px;top:150px;width:780px;height:480px" ${pop(W(2, 'button'), 'data-origin="1390px 390px"')}>
   <div class="mono" style="font-size:24px;padding:26px 36px 0;color:var(--blue)">the main button</div>
   <div class="abs btn" style="left:44px;top:120px;width:692px;height:96px;font-size:42px" ${pop(W(2, 'started'))}>Get started</div>
   <div class="abs btn amber" style="left:44px;top:270px;width:692px;height:110px;font-size:46px" ${pop(W(2, 'free'))}>Start free trial</div>
 </div>
 ${svg(`<path class="ink" d="M1050 318 L1750 324" style="stroke:var(--coral);stroke-width:12" data-fx="draw" data-at="${W(2, 'became')}" data-dur=".35"/>`)}
 ${sticker('no more guessing', 1040, 740, -2, W(2, 'saying'), '', 38)}`),
      scene(`${heading(`One path,<br>${hl('everywhere.', W(3, 'android'))}`, W(3, 'then'))}
 ${['web', 'iOS', 'Android'].map((t, i) => `<div class="abs card" style="left:${1000 + i * 270}px;top:190px;width:240px;height:150px;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:600;font-size:46px" ${pop(W(3, t.toLowerCase()), `data-origin="${1120 + i * 270}px 265px"`)}>${t}</div>`).join('\n ')}
 ${svg(`<path class="ink" d="M1120 360 v90 h540 v-90 M1390 450 v60" style="stroke-width:9" data-fx="draw" data-at="${W(3, 'same')}" data-dur=".5"/>`)}
 <div class="abs card" style="left:1190px;top:530px;width:400px;height:130px;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:600;font-size:44px;background:var(--amber);color:#2f2723" ${pop(W(3, 'same'), 'data-origin="1390px 595px"')}>the same flow</div>`),
      scene(`${heading(`32 became<br>${hl('13.', W(4, '13'))}`, W(4, '32'))}${svg(flowBox(`<g data-fx="pop" data-at="${W(4, '32')}" data-dur=".3" data-origin="80px 32px">${FLOW.map((p) => `<path class="ink" d="${pathD(p.a)}" style="${lineStyle}${p.keep ? '' : ';stroke:var(--coral)'}" ${p.keep ? `data-fx="out" data-at="${W(4, '13')}" data-dur=".35"` : `data-fx="out" data-at="${W(4, 'became')}" data-delay="${(Math.random() * 0.6).toFixed(2)}" data-dur=".35"`}/>`).join('')}${FLOW.map((p) => `<circle class="ink fb" cx="${START_X}" cy="${p.a.y0.toFixed(2)}" r="1.2" style="stroke-width:.5" ${p.keep ? `data-fx="out" data-at="${W(4, '13')}" data-dur=".35"` : `data-fx="out" data-at="${W(4, 'became')}" data-dur=".35"`}/>`).join('')}</g>${FLOW.filter((p) => p.keep).map((p, i) => `<path class="ink" d="${pathD(shapeAt(p, 1))}" style="${lineStyle}" data-fx="draw" data-at="${W(4, '13')}" data-delay="${(i * 0.04).toFixed(2)}" data-dur=".8"/>`).join('')}${FLOW.filter((p) => p.keep).map((p, i) => `<circle class="ink fb" cx="${START_X}" cy="${shapeAt(p, 1).y0.toFixed(2)}" r="1.2" style="stroke-width:.5" data-fx="pop" data-at="${W(4, '13')}" data-delay="${(i * 0.04).toFixed(2)}" data-dur=".2" data-origin="${START_X}px ${shapeAt(p, 1).y0.toFixed(2)}px"/>`).join('')}${endDot('')}`))}${sticker('59% fewer paths', 1040, 800, -2, W(4, '13'), '', 38)}`),
      scene(`${heading(`Email to<br>payment<br>${hl('converts more.', W(5, '41'))}`, W(5, 'conversion'))}${v.bars([{ label: 'July', value: 24.6, text: '24.6%', color: 'var(--coral)', at: W(5, '246') }, { label: 'Now', value: 46, text: '41–46%', at: W(5, '41') }], { max: 50, title: 'email → payment conversion' })}`),
      scene(`${heading(`35 seconds<br>faster to<br>${hl('convert.', W(6, 'dropped'))}`, W(6, 'median'))}${v.count({ to: 35, suffix: 's', label: 'median time to convert, faster by', at: W(6, '35') })}`),
      closing(7),
    ];
  },

  // ---- Covenant Eyes: Commit and Reflect, Lessons
  covenant: ({ W, pop, hl, sticker, svg, scene, heading, v }) => {
    const closing = (i) => scene(`${heading(`Read how it went,<br>and what I ${hl('learned.', W(i, 'learned'))}`, W(i, 'read'))}${v.doc(W(i, 'read'))}${sticker('the case study', 116, 640, -2, W(i, 'how'))}`);
    const person = (x, y, at) => `<g ${pop(at, `data-origin="${x}px ${y}px"`)}><circle class="ink fc" cx="${x}" cy="${y - 70}" r="52"/><path class="ink fc" d="M${x - 110} ${y + 150} q0 -170 110 -170 q110 0 110 170z"/></g>`;
    return [
      scene(`${heading(`Not ready<br>to ask for<br>${hl('help?', W(0, 'help'))}`, W(0, 'how'))}${v.question(W(0, 'people'))}`),
      scene(`${heading(`Two people.<br>One hard<br>${hl('ask.', W(1, 'asking'))}`, W(1, 'covenant'))}
 ${svg(`${person(1230, 470, W(1, 'two'))}${person(1700, 470, W(1, 'people'))}<path class="ink" d="M1340 470 h250" style="stroke-dasharray:18 16;stroke-width:9" data-fx="draw" data-at="${W(1, 'asking')}" data-dur=".5"/>`)}
 ${sticker('hold me accountable?', 1160, 730, -2, W(1, 'accountable'), 'w', 36)}`),
      scene(`${heading(`Commit<br>and ${hl('Reflect.', W(2, 'reflect'))}`, W(2, 'started'))}${v.card('a small daily moment', [{ text: 'Commit', at: W(2, 'commit') }, { text: 'Reflect', at: W(2, 'reflect'), amber: true }], { at: W(2, 'designed') })}`),
      scene(`${heading(`+26%<br>${hl('adoption.', W(3, 'adoption'))}`, W(3, 'it'))}${v.count({ to: 26, suffix: '%', label: 'increase in adoption', at: W(3, '26'), color: 'var(--blue)' })}`),
      scene(`${heading(`A way in<br>to a big<br>${hl('library.', W(4, 'library'))}`, W(4, 'then'))}${v.card('lessons', [{ text: 'Start here', at: W(4, 'widget') }, { text: 'Next lesson', at: W(4, 'library') }, { text: 'Keep going', at: W(4, 'way'), amber: true }], { at: W(4, 'widget') })}`),
      scene(`${heading(`+32%<br>${hl('retention.', W(5, 'retention'))}`, W(5, 'it'))}${v.count({ to: 32, suffix: '%', label: 'boost in retention', at: W(5, '32') })}`),
      scene(`${heading(`I forgot<br>one thing:<br>${hl('feedback.', W(6, 'tell'))}`, W(6, 'but'))}${v.card('after launch', [{ text: 'No way to tell us', at: W(6, 'way') }], { at: W(6, 'forgot') })}${sticker('no feedback loop', 1040, 600, -2, W(6, 'thought'), 'c', 38)}`),
      closing(7),
    ];
  },

  // ---- This portfolio: a game nobody played, then a site you can read, ask and listen to
  portfolio: ({ W, pop, hl, sticker, svg, scene, heading, v }) => {
    const closing = (i) => scene(`${heading(`Read how it went,<br>and what I ${hl('learned.', W(i, 'learned'))}`, W(i, 'read'))}${v.doc(W(i, 'read'))}${sticker('the case study', 116, 640, -2, W(i, 'how'))}`);
    return [
      scene(`${heading(`A portfolio<br>that's a game.<br>${hl('Nobody played.', W(0, 'nobody'))}`, W(0, 'what'), 100)}
 ${svg(`<g ${pop(W(0, 'game'), 'data-origin="1500px 440px"')}><rect class="ink fc" x="1230" y="300" width="540" height="260" rx="120"/>
   <path class="ink" d="M1340 400 v90 M1295 445 h90" style="stroke-width:16"/>
   <circle class="ink fb" cx="1640" cy="420" r="30"/><circle class="ink fa" cx="1700" cy="480" r="30"/></g>
   <path class="ink" d="M1440 190 q0 -80 70 -80 q70 0 70 62 q0 44 -52 72 q-18 10 -18 36 v6" style="stroke:var(--coral);stroke-width:16" data-fx="draw" data-at="${W(0, 'nobody')}" data-dur=".7"/>
   <g ${pop(W(0, 'nobody'), 'data-delay=".7" data-origin="1510px 330px"')}><circle cx="1510" cy="296" r="11" style="fill:var(--coral)"/></g>`)}`),
      scene(`${heading(`A felt game,<br>built with<br>${hl('Claude Code.', W(1, 'claude'))}`, W(1, 'built'), 100)}
 ${svg(`<g ${pop(W(1, 'mario'), 'data-origin="1400px 500px"')}>
   <rect class="ink fa" x="1330" y="250" width="150" height="150" rx="22"/></g>
   <g ${pop(W(1, 'mario'), 'data-delay=".15" data-origin="1400px 500px"')}><text x="1405" y="368" text-anchor="middle" style="font:400 110px 'Permanent Marker';fill:#2f2723">?</text></g>
   ${[0, 1, 2, 3, 4].map((i) => `<g ${pop(W(1, 'felt'), `data-delay="${(i * 0.1).toFixed(2)}" data-origin="${1100 + i * 140}px 620px"`)}><rect class="ink fa" x="${1050 + i * 140}" y="560" width="130" height="110" rx="14" style="fill:var(--coral);stroke-width:7"/></g>`).join('')}`)}
 ${sticker('stitched in felt', 1100, 760, -2, W(1, 'felt'), 'w', 36)}`),
      scene(`${heading(`20 came.<br>${hl('6 cleared', W(2, '6'))}<br>a level.`, W(2, 'it'))}${v.bars([{ label: 'opened the case studies', value: 20, text: '20', at: W(2, '20') }, { label: 'cleared a level', value: 6, text: '6', color: 'var(--coral)', at: W(2, '6') }], { max: 20, title: 'visitors' })}`),
      scene(`${heading(`A plain site,<br>with an<br>${hl('Ask box.', W(3, 'ask'))}`, W(3, 'so'))}${v.card('ask me anything', [{ text: 'How would you help my team?', at: W(3, 'ask') }, { text: 'Answers from my case studies', at: W(3, 'answers'), amber: true }], { at: W(3, 'plain') })}`),
      scene(`${heading(`Three ways<br>to take it<br>${hl('in.', W(4, 'episode'))}`, W(4, 'every'))}${v.card('every case study', [{ text: 'In depth', at: W(4, 'depth') }, { text: 'Highlights', at: W(4, 'highlights') }, { text: 'An episode', at: W(4, 'episode'), amber: true }], { at: W(4, 'case') })}`),
      scene(`${heading(`12 of 13<br>new visitors<br>${hl('read.', W(5, 'read'))}`, W(5, 'since'))}${v.count({ to: 12, suffix: '/13', label: 'new visitors who read the case studies', at: W(5, '12') })}`),
      scene(`${heading(`Build what<br>you want.<br>Then ${hl('listen.', W(6, 'listen'))}`, W(6, 'build'))}${v.steps([{ text: 'Build what you want', at: W(6, 'build') }, { text: 'Listen to the data', at: W(6, 'listen') }], { x: 1010, y: 290, w: 340, gap: 90, h: 240, font: 46 })}`),
      closing(7),
    ];
  },

  // ---- Launch the Capy
  capy: ({ W, pop, hl, sticker, svg, scene, heading, v }) => {
    const closing = (i) => scene(`${heading(`Read how I built it,<br>and what I ${hl('learned.', W(i, 'learned'))}`, W(i, 'read'), 96)}${v.doc(W(i, 'read'))}${sticker('the case study', 116, 640, -2, W(i, 'built'))}`);
    const capy = (x, y, at) => `<g ${pop(at, `data-origin="${x}px ${y}px"`)}><ellipse class="ink fa" cx="${x}" cy="${y}" rx="78" ry="60"/><circle class="ink fa" cx="${x - 62}" cy="${y - 52}" r="16" style="stroke-width:6"/><circle class="ink fi" cx="${x + 38}" cy="${y - 14}" r="9" style="stroke-width:0"/><path class="ink" d="M${x + 58} ${y + 10} q10 8 20 0" style="stroke-width:6"/></g>`;
    return [
      scene(`${heading(`Could I make<br>a video game<br>and ${hl('ship it?', W(0, 'ship'))}`, W(0, 'could'), 104)}${v.question(W(0, 'video'))}`),
      scene(`${heading(`Slingshot a<br>capybara ${hl('as high', W(1, 'high'))}<br>as you can.`, W(1, 'launch'), 100)}
 ${svg(`<path class="ink" d="M1250 700 v-120 M1250 580 l-62 -88 M1250 580 l62 -88" style="stroke-width:14"/>${capy(1250, 440, W(1, 'capybara'))}
   <path class="ink" d="M1340 400 q200 -300 380 -150" style="stroke-dasharray:16 16;stroke-width:8" data-fx="draw" data-at="${W(1, 'high')}" data-dur=".8"/>
   <g ${pop(W(1, 'high'), 'data-delay=".6" data-origin="1700px 230px"')}><ellipse class="ink fc" cx="1700" cy="230" rx="90" ry="48"/><ellipse class="ink fc" cx="1640" cy="250" rx="60" ry="38"/></g>`)}`),
      scene(`${heading(`Designed,<br>drawn, and<br>${hl('built solo.', W(2, 'solo'))}`, W(2, 'designed'))}${v.card('one person', [{ text: 'Design', at: W(2, 'designed') }, { text: 'Art', at: W(2, 'drew') }, { text: 'Code, with Claude Code', at: W(2, 'built'), amber: true }], { at: W(2, 'designed') })}`),
      scene(`${heading(`7 sky zones,<br>ground to<br>${hl('the moon.', W(3, 'moon'))}`, W(3, 'seven'))}
 ${svg(`${[0, 1, 2, 3, 4, 5, 6].map((i) => `<g ${pop(W(3, 'seven'), `data-delay="${(i * 0.16).toFixed(2)}" data-dur=".22" data-origin="1500px ${690 - i * 76}px"`)}><rect class="ink ${i % 2 ? 'fa' : 'fb'}" x="1290" y="${660 - i * 76}" width="420" height="68" rx="14" style="stroke-width:6"/></g>`).join('')}
   <g ${pop(W(3, 'moon'), 'data-origin="1500px 140px"')}><circle class="ink fc" cx="1500" cy="130" r="64"/><circle class="ink" cx="1480" cy="118" r="13" style="stroke-width:5"/><circle class="ink" cx="1524" cy="150" r="9" style="stroke-width:5"/></g>`)}
 ${sticker('bounce. dodge. upgrade.', 1000, 770, -2, W(3, 'bounce'), 'w', 34)}`),
      scene(`${heading(`Ads you can<br>${hl('jump on.', W(4, 'jump'))}`, W(4, 'past'))}
 ${svg(`<g ${pop(W(4, 'billboards'), 'data-origin="1500px 480px"')}><rect class="ink fc" x="1260" y="330" width="480" height="260" rx="24"/><path class="ink" d="M1340 590 v120 M1660 590 v120" style="stroke-width:12"/></g>
   <g ${pop(W(4, 'billboards'), 'data-delay=".2" data-origin="1500px 460px"')}><text x="1500" y="490" text-anchor="middle" style="font:400 150px 'Permanent Marker';fill:var(--blue)">AD</text></g>
   ${capy(1380, 200, W(4, 'jump'))}
   <path class="ink" d="M1470 230 q50 40 40 80" style="stroke-width:8" data-fx="draw" data-at="${W(4, 'jump')}" data-delay=".3" data-dur=".4"/>`)}`),
      scene(`${heading(`Free, and<br>live on the<br>${hl('App Store.', W(5, 'app'))}`, W(5, 'free'))}${v.phone('Launch<br>the Capy', W(5, 'live'), { x: 1290, y: 130, accent: 'fa' })}${sticker('free', 1000, 740, -3, W(5, 'free'), 'c', 44)}`),
      scene(`${heading(`The hard part<br>wasn't the art.<br>It was the ${hl('loop.', W(6, 'loop'))}`, W(6, 'hard'), 100)}
 ${svg(`<path class="ink" d="M1500 250 A180 180 0 1 1 1344 340" style="stroke-width:14" data-fx="draw" data-at="${W(6, 'game')}" data-dur=".8"/>
   <path class="ink" d="M1343 392 L1344 340 L1302 366" style="stroke-width:14" data-fx="draw" data-at="${W(6, 'game')}" data-delay=".7" data-dur=".2"/>`)}
 <div class="abs marker" style="left:1390px;top:340px;width:220px;font-size:50px;text-align:center;line-height:1.15" ${pop(W(6, 'loop'))}>launch<br>bounce<br>coins</div>`),
      closing(7),
    ];
  },

  // ---- Pause: Christmas
  christmas: ({ W, pop, hl, sticker, svg, scene, heading, v }) => {
    const closing = (i) => scene(`${heading(`Read how it went,<br>and what I ${hl('learned.', W(i, 'learned'))}`, W(i, 'read'))}${v.doc(W(i, 'read'))}${sticker('the case study', 116, 640, -2, W(i, 'how'))}`);
    return [
      scene(`${heading(`Christmas<br>without<br>${hl('childish?', W(0, 'childish'))}`, W(0, 'can'))}
 ${svg(`<g ${pop(W(0, 'christmas'), 'data-origin="1380px 460px"')}><g transform="translate(-120 0)">
   <path class="ink fb" d="M1500 190 l-150 210 h300z"/><path class="ink fb" d="M1500 300 l-190 250 h380z"/><path class="ink fb" d="M1500 430 l-230 260 h460z"/>
   <rect class="ink fi" x="1470" y="700" width="60" height="60" rx="8" style="stroke-width:0"/></g></g>
   <g ${pop(W(0, 'feel'), 'data-origin="1380px 170px"')}><g transform="translate(-120 0)"><path class="ink fa" d="M1500 110 l20 40 l44 6 l-32 30 l8 44 l-40 -22 l-40 22 l8 -44 l-32 -30 l44 -6z" style="stroke-width:6"/></g></g>
   <path class="ink" d="M1650 360 q0 -90 80 -90 q80 0 80 70 q0 50 -58 82 q-22 14 -22 48 v10" style="stroke:var(--coral);stroke-width:18" data-fx="draw" data-at="${W(0, 'childish')}" data-dur=".7"/>
   <g ${pop(W(0, 'childish'), 'data-delay=".7" data-origin="1730px 600px"')}><circle cx="1730" cy="610" r="14" style="fill:var(--coral)"/></g>`)}`),
      scene(`${heading(`A moodboard.<br>A note on what<br>I ${hl("didn't want.", W(1, "didn't"))}`, W(1, 'started'), 100)}
 ${[[1000, 150], [1250, 150], [1000, 350], [1250, 350]].map(([x, y], i) => `<div class="abs card" style="left:${x}px;top:${y}px;width:230px;height:180px;background:${['var(--amber)', 'var(--card)', 'var(--card)', 'var(--blue)'][i]}" ${pop(W(1, 'moodboard'), `data-delay="${(i * 0.14).toFixed(2)}" data-origin="${x + 115}px ${y + 90}px"`)}></div>`).join('\n ')}
 ${sticker('not this', 1190, 600, 4, W(1, "didn't"), 'c', 40)}${sticker('i like the texture', 1000, 720, -3, W(1, 'note'), 'w', 32)}`),
      scene(`${heading(`Keep the clay.<br>Change the<br>${hl('mood.', W(2, 'mood'))}`, W(2, 'candy'))}${v.count({ to: 8, label: 'design rounds', at: W(2, '8'), dur: 0.8 })}`),
      scene(`${heading(`One garland,<br>day and night.<br>Ornaments to<br>${hl('tell apart.', W(3, 'tell'))}`, W(3, 'one'), 100)}
 ${svg(`<path class="ink" d="M1010 250 q160 130 320 0 t320 0 t160 40" style="stroke-width:8" data-fx="draw" data-at="${W(3, 'garland')}" data-dur=".7"/>
   ${[[1090, 'fb'], [1170, 'fa'], [1250, 'fr'], [1330, 'fc'], [1410, 'fb'], [1490, 'fa'], [1570, 'fr'], [1650, 'fc']].map(([x, c], i) => `<g ${pop(W(3, 'ornaments'), `data-delay="${(i * 0.1).toFixed(2)}" data-dur=".22" data-origin="${x}px ${i % 2 ? 360 : 330}px"`)}><circle class="ink ${c}" cx="${x}" cy="${i % 2 ? 360 : 330}" r="38" style="stroke-width:7"/></g>`).join('')}`)}
 ${sticker('lit for night', 1180, 560, -2, W(3, 'night'), '', 38)}`),
      scene(`${heading(`Rules once.<br>${hl('74 screens.', W(4, '74'))}`, W(4, 'then'))}${v.count({ to: 74, label: 'screens rebuilt from one set of rules', at: W(4, '74') })}`),
      scene(`${heading(`A new puzzle.<br>Free ${hl('Santa.', W(5, "santa's"))}`, W(5, 'new'))}
 <div class="abs card" style="left:1000px;top:130px;width:760px;height:560px" ${pop(W(5, 'puzzle'), 'data-origin="1380px 410px"')}></div>
 ${svg(`${[[1050, 190, 200, 90, 'fb'], [1050, 310, 90, 200, 'fa'], [1170, 310, 90, 200, 'fb'], [1290, 190, 90, 200, 'fa'], [1410, 190, 300, 90, 'fb'], [1410, 430, 200, 90, 'fa'], [1050, 540, 300, 90, 'fb']].map(([x, y, w, h, c], i) => `<g ${pop(W(5, 'puzzle'), `data-delay="${(i * 0.1).toFixed(2)}" data-dur=".22" data-origin="${x + w / 2}px ${y + h / 2}px"`)}><rect class="ink ${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="18" style="stroke-width:7"/></g>`).join('')}
   <g ${pop(W(5, "santa's"), 'data-origin="1510px 585px"')}><rect class="ink fr" x="1360" y="540" width="200" height="90" rx="18" style="stroke-width:8"/></g>`)}`),
      scene(`${heading(`Premium is<br>free all<br>${hl('December.', W(6, 'december'))}`, W(6, 'and'))}
 <div class="abs card" style="left:1000px;top:140px;width:780px;height:560px" ${pop(W(6, 'premium'), 'data-origin="1390px 420px"')}><div class="mono" style="font-size:24px;padding:26px 36px 0;color:var(--blue)">december</div></div>
 ${svg(`${Array.from({ length: 31 }, (_, i) => `<g ${pop(W(6, 'free'), `data-delay="${(i * 0.045).toFixed(2)}" data-dur=".2" data-origin="${1050 + (i % 7) * 98 + 45}px ${250 + Math.floor(i / 7) * 94 + 40}px"`)}><rect class="ink fa" x="${1050 + (i % 7) * 98}" y="${250 + Math.floor(i / 7) * 94}" width="82" height="76" rx="14" style="stroke-width:6"/></g>`).join('')}`)}
 ${sticker('free for everybody', 1000, 770, -2, W(6, 'premium'), '', 36)}`),
      closing(7),
    ];
  },

  // ---- The one behind a password: nothing about what's in it
  locked: ({ W, pop, hl, sticker, svg, scene, heading, v }) => [
    scene(`${heading(`Some work<br>is behind<br>a ${hl('password.', W(0, 'password'))}`, W(0, 'some'))}${v.lock(W(0, 'work'))}`),
    scene(`${heading(`Shared<br>${hl('on request.', W(1, 'request'))}`, W(1, 'shared'))}${v.lock(W(1, 'shared'))}
 ${svg(`<g ${pop(W(1, 'person'), 'data-origin="1500px 760px"')}><rect class="ink fc" x="1260" y="720" width="480" height="80" rx="20"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${1320 + i * 72}" cy="760" r="14" style="fill:var(--ink)"/>`).join('')}</g>`)}`),
    scene(`${heading(`Happy to<br>walk you<br>${hl('through it.', W(2, 'through'))}`, W(2, 'i'))}
 ${svg(`<g ${pop(W(2, 'happy'), 'data-origin="1400px 380px"')}><path class="ink fc" d="M1230 230 h440 a40 40 0 0 1 40 40 v200 a40 40 0 0 1 -40 40 h-260 l-90 80 v-80 h-90 a40 40 0 0 1 -40 -40 v-200 a40 40 0 0 1 40 -40z"/>
   ${[0, 1, 2].map((i) => `<circle cx="${1340 + i * 90}" cy="370" r="16" style="fill:var(--ink)"/>`).join('')}</g>`)}`),
    scene(`${heading(`Every decision.<br>Every tradeoff.<br>What I got ${hl('wrong.', W(3, 'wrong'))}`, W(3, 'every'), 92)}${v.card('behind the password', [{ text: 'Every decision', at: W(3, 'decision') }, { text: 'Every tradeoff', at: W(3, 'tradeoff') }, { text: 'What I got wrong', at: W(3, 'wrong'), amber: true }], { at: W(3, 'every') })}`),
    scene(`${heading(`Ask me for<br>the ${hl('password.', W(4, 'password'))}`, W(4, 'ask'))}${v.lock(W(4, 'password'), { x: 1500, y: 400 })}${sticker('just ask', 1330, 740, -3, W(4, 'me'), '', 44)}`),
  ],
};

// videos that stay off the public repo live in videos.private.mjs (gitignored), merged in here
import { existsSync } from 'fs';
if (existsSync(new URL('./videos.private.mjs', import.meta.url))) Object.assign(VIDEOS, (await import('./videos.private.mjs')).default);
if (!VIDEOS[slug]) throw new Error(`videos.mjs <${Object.keys(VIDEOS).join('|')}>`);
video(slug, VIDEOS[slug]);
