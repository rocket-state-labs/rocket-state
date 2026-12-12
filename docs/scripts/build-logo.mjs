// Writes the logo as two still pictures, for a light ground and for a dark one:
// docs/public/logo-light.svg and docs/public/logo-dark.svg. The README shows them. And the icons
// a browser, a crawler or a phone asks for by name, as favicon.svg draws the site's icon (the
// mark, its rocket white, on the night tile): docs/public/favicon.ico (48 px, the tile rounded)
// and docs/public/apple-touch-icon.png (180 px, the tile square, as iOS rounds it itself and
// wants no transparency), drawn in the Chrome the benchmarks use.
//
//   node docs/scripts/build-logo.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectChromePath, launchChrome } from '../../benchmarks/krausest/lib/chrome.mjs';
import { drawLogo } from './logo.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const INK = '#16181c';
const WHITE = '#ffffff';

const pictures = [
  { file: 'docs/public/logo-light.svg', rocketColor: INK },
  { file: 'docs/public/logo-dark.svg', rocketColor: WHITE },
];

for (const picture of pictures) {
  const svg = await drawLogo({
    rocketColor: picture.rocketColor,
    attributes: 'role="img" aria-label="Rocket State"',
  });
  writeFileSync(join(repoRoot, picture.file), svg);
  console.log(`Wrote ${picture.file}`);
}

/** A PNG in an ICO file: a header, one entry of the directory, then the PNG as it is. */
function icoOf(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0);
  entry.writeUInt8(size, 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(header.length + entry.length, 12);
  return Buffer.concat([header, entry, png]);
}

async function drawIcon(page, { size, radius, padding }) {
  const logo = await drawLogo({ rocketColor: WHITE, idPrefix: `icon-${size}` });
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${INK};border-radius:${radius}px">${logo.replace('<svg ', `<svg style="width:${size - padding * 2}px" `)}</div></body>`,
  );
  return page.screenshot({ type: 'png', omitBackground: true });
}

const browser = await launchChrome({ chromePath: detectChromePath(), headless: true });
try {
  const page = await browser.newPage();
  const favicon = await drawIcon(page, { size: 48, radius: 10, padding: 5 });
  writeFileSync(join(repoRoot, 'docs/public/favicon.ico'), icoOf(favicon, 48));
  console.log('Wrote docs/public/favicon.ico');
  const touch = await drawIcon(page, { size: 180, radius: 0, padding: 28 });
  writeFileSync(join(repoRoot, 'docs/public/apple-touch-icon.png'), touch);
  console.log('Wrote docs/public/apple-touch-icon.png');
} finally {
  await browser.close();
}
