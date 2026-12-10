// Writes the logo as two still pictures, for a light ground and for a dark one:
// docs/public/logo-light.svg and docs/public/logo-dark.svg. The README shows them.
//
//   node docs/scripts/build-logo.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
