// Draws the image a shared link shows (docs/public/og-image.png, 1200 x 630) by rendering a
// small HTML card in the Chrome that the benchmarks already use. The card is the home page's
// closing picture: the headline, and the logo over a night sky. It uses the site's own fonts
// (read from the installed font packages, so the image does not depend on the machine's) and
// the logo as the site draws it (docs/scripts/logo.mjs).
//
//   node docs/scripts/build-og-image.mjs
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectChromePath, launchChrome } from '../../benchmarks/krausest/lib/chrome.mjs';
import { drawLogo } from './logo.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const HEADLINE_FIRST_LINE = 'State your AI';
const HEADLINE_LAST_WORDS = ['can', 'actually see.'];
const SUBLINE = 'Reactive state for React and TypeScript.';
const SITE = 'rocket-state.com';

const FONTS = [
  { family: 'Space Grotesk', weight: 600, file: '@fontsource/space-grotesk/files/space-grotesk-latin-600-normal.woff2' },
  { family: 'IBM Plex Sans', weight: 400, file: '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2' },
  { family: 'IBM Plex Mono', weight: 500, file: '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2' },
];

const fontFaces = FONTS.map((font) => {
  const data = readFileSync(join(repoRoot, 'node_modules', font.file)).toString('base64');
  return `@font-face { font-family: '${font.family}'; font-weight: ${font.weight}; src: url(data:font/woff2;base64,${data}) format('woff2'); }`;
}).join('\n');

/** A number from 0 to 1 that depends only on its arguments: the same sky every time. */
function scatter(index, salt) {
  const wave = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
}

const stars = Array.from({ length: 90 }, (_unused, index) => {
  const size = (1.2 + scatter(index, 3) * 2).toFixed(2);
  const opacity = scatter(index, 5) > 0.72 ? 0.75 : 0.24;
  return `<i style="left:${(scatter(index, 1) * 100).toFixed(2)}%;top:${(scatter(index, 2) * 100).toFixed(2)}%;width:${size}px;height:${size}px;opacity:${opacity}"></i>`;
}).join('');

const smallLogo = await drawLogo({ rocketColor: '#ffffff', idPrefix: 'small', attributes: 'class="small-logo"' });
const largeLogo = await drawLogo({ rocketColor: '#ffffff', idPrefix: 'large', attributes: 'class="large-logo"' });

const CARD = `<!doctype html>
<html>
  <head>
    <style>
      ${fontFaces}
      body { margin: 0; width: 1200px; height: 630px; background: #16181c; color: #fff; position: relative;
        overflow: hidden; font-family: 'IBM Plex Sans', sans-serif; }
      .stars i { position: absolute; border-radius: 50%; background: #fff; }
      .glow { position: absolute; right: -150px; bottom: -520px; width: 900px; height: 900px; border-radius: 50%;
        background: radial-gradient(closest-side, rgba(246,130,31,0.46), rgba(246,130,31,0.13) 55%, transparent); }
      .orbits { position: absolute; inset: 0; }
      .orbits ellipse { fill: none; stroke: rgba(255,255,255,0.28); stroke-width: 1.6; stroke-linecap: round;
        stroke-dasharray: 2 9; }
      .large-logo { position: absolute; right: 56px; bottom: 70px; width: 425px;
        filter: drop-shadow(0 24px 36px rgba(0,0,0,0.5)); }
      .words { position: absolute; left: 80px; top: 72px; }
      .name { display: flex; align-items: center; gap: 16px; font-family: 'Space Grotesk', sans-serif;
        font-size: 30px; font-weight: 600; letter-spacing: -0.03em; }
      .small-logo { width: 74px; }
      h1 { margin: 92px 0 0; font-family: 'Space Grotesk', sans-serif; font-size: 92px; font-weight: 600;
        letter-spacing: -0.045em; line-height: 1.04; }
      h1 span { position: relative; white-space: nowrap; }
      h1 svg { position: absolute; left: -4px; right: -4px; bottom: -12px; width: calc(100% + 8px); height: 20px; }
      h1 path { fill: none; stroke: #f6821f; stroke-width: 6; stroke-linecap: round; }
      p { margin: 40px 0 0; font-size: 31px; color: #a6abb3; }
      .site { position: absolute; left: 80px; bottom: 68px; font-family: 'IBM Plex Mono', monospace;
        font-size: 25px; font-weight: 500; color: #fbad41; }
    </style>
  </head>
  <body>
    <div class="stars">${stars}</div>
    <div class="glow"></div>
    <svg class="orbits" viewBox="0 0 1200 630">
      <g transform="translate(905 700) rotate(-9)">
        <ellipse rx="380" ry="130" /><ellipse rx="540" ry="196" /><ellipse rx="720" ry="270" />
      </g>
    </svg>
    ${largeLogo}
    <div class="words">
      <div class="name">${smallLogo}Rocket State</div>
      <h1>${HEADLINE_FIRST_LINE}<br>${HEADLINE_LAST_WORDS[0]} <span>${HEADLINE_LAST_WORDS[1]}<svg viewBox="0 0 300 14" preserveAspectRatio="none"><path d="M3 9.5C52 3.5 104 3 150 6.2S250 10.8 297 4.6"/></svg></span></h1>
      <p>${SUBLINE}</p>
    </div>
    <div class="site">${SITE}</div>
  </body>
</html>`;

const browser = await launchChrome({ chromePath: detectChromePath(), headful: false });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.setContent(CARD);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(repoRoot, 'docs/public/og-image.png'), type: 'png' });
  console.log('Wrote docs/public/og-image.png');
} finally {
  await browser.close();
}
