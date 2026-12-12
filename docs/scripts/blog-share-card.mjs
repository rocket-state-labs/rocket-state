// The share image of an article, as HTML for Chrome to draw at 1200 x 630: the article's cover
// across the whole card, darkened on the left where the words are, the logo and the topic, the
// title in the site's display face, and the blog's address. The fonts are read from the installed
// font packages and the logo is the site's (logo.mjs), as build-og-image.mjs does for the site's.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawLogo } from './logo.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const FONTS = [
  { family: 'Space Grotesk', weight: 600, file: '@fontsource/space-grotesk/files/space-grotesk-latin-600-normal.woff2' },
  { family: 'IBM Plex Mono', weight: 500, file: '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2' },
];

const fontFaces = FONTS.map((font) => {
  const data = readFileSync(join(repoRoot, 'node_modules', font.file)).toString('base64');
  return `@font-face { font-family: '${font.family}'; font-weight: ${font.weight}; src: url(data:font/woff2;base64,${data}) format('woff2'); }`;
}).join('\n');

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** A title of 60 characters fits on three lines; a short one is set larger. */
function titleSize(title) {
  if (title.length <= 28) return 78;
  if (title.length <= 44) return 68;
  return 60;
}

export async function shareCard({ cover, title, topic }) {
  const logo = await drawLogo({ rocketColor: '#ffffff', idPrefix: 'share', attributes: 'class="logo"' });
  return `<!doctype html>
<html>
  <head>
    <style>
      ${fontFaces}
      body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; background: #16181c; color: #fff; }
      .cover, .cover svg { position: absolute; inset: 0; width: 1200px; height: 630px; display: block; }
      .scrim { position: absolute; inset: 0;
        background: linear-gradient(90deg, rgba(22,24,28,0.96) 0%, rgba(22,24,28,0.9) 38%, rgba(22,24,28,0.35) 66%, rgba(22,24,28,0) 82%); }
      .words { position: absolute; left: 76px; top: 64px; bottom: 64px; width: 660px; display: flex; flex-direction: column; }
      .brand { display: flex; align-items: center; gap: 14px; font-family: 'Space Grotesk', sans-serif; font-size: 27px;
        font-weight: 600; letter-spacing: -0.03em; }
      .logo { width: 64px; }
      .topic { margin-top: auto; font-family: 'IBM Plex Mono', monospace; font-size: 21px; font-weight: 500; letter-spacing: 0.12em;
        text-transform: uppercase; color: #fbad41; }
      h1 { margin: 18px 0 0; font-family: 'Space Grotesk', sans-serif; font-size: ${titleSize(title)}px; font-weight: 600;
        line-height: 1.04; letter-spacing: -0.045em; text-wrap: balance; }
      .site { margin-top: auto; padding-top: 28px; font-family: 'IBM Plex Mono', monospace; font-size: 22px; font-weight: 500; color: #a6abb3; }
      .site b { font-weight: 500; color: #fbad41; }
    </style>
  </head>
  <body>
    <div class="cover">${cover}</div>
    <div class="scrim"></div>
    <div class="words">
      <div class="brand">${logo}Rocket State</div>
      <div class="topic">Blog · ${escapeHtml(topic)}</div>
      <h1>${escapeHtml(title)}</h1>
      <div class="site">rocket-state.com<b>/blog</b></div>
    </div>
  </body>
</html>`;
}
