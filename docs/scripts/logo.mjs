// The logo as a still picture, for the places that cannot run the site's component: the
// README, the image a shared link shows. It is drawn from the same numbers the component
// uses (docs/.vitepress/theme/landing/markGeometry.ts), in the same construction as the
// component's template at rest (RocketMark.vue), so the two cannot drift apart.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const GEOMETRY_FILE = resolve(repoRoot, 'docs/.vitepress/theme/landing/markGeometry.ts');

/** The picture's box: the same as the component's `viewBox`. */
export const LOGO_VIEW_BOX = '0 1.5 52.5 32.5';
export const LOGO_WIDTH_TO_HEIGHT = 52.5 / 32.5;

const ORANGE = '#f6821f';
const ORANGE_LIGHT = '#fbad41';

/**
 * The geometry module itself. It is TypeScript with nothing in it but types to take away,
 * which Node does by itself when it imports the file (Node 22.18 or later).
 */
function loadGeometry() {
  return import(pathToFileURL(GEOMETRY_FILE).href);
}

/**
 * The logo as SVG markup. `rocketColor` is the colour of the rocket (ink on a light
 * ground, white on a dark one); `idPrefix` keeps the masks of two logos in one document apart.
 */
export async function drawLogo({ rocketColor, idPrefix = 'rocket-mark', attributes = '' }) {
  const geometry = await loadGeometry();
  const { CLOUD_AT_REST, GAP, LOBE_PATH, ROCKET_BODY, ROCKET_FINS, ROCKET_WINDOW, WAKE_PATH } =
    geometry;
  const rocket = geometry.placeRocket(geometry.ROCKET_REST);
  const rocketAtRest = `translate(${rocket.x} ${rocket.y}) rotate(45) scale(${geometry.ROCKET_SCALE})`;
  const wakeAtRest = `translate(${geometry.TALL_DOME[0]} ${geometry.TALL_DOME[1]}) rotate(-45) translate(${geometry.WAKE_TIP} 0)`;
  const maskBox = 'maskUnits="userSpaceOnUse" x="-20" y="-20" width="100" height="80"';
  const everything = '<rect x="-20" y="-20" width="100" height="80" fill="#fff"/>';
  const cloudAndGap = `<path d="${CLOUD_AT_REST}" fill="#000" stroke="#000" stroke-width="${GAP * 2}" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEW_BOX}" ${attributes}>
  <mask id="${idPrefix}-cloud-cut" ${maskBox}>${everything}<path d="${WAKE_PATH}" transform="${wakeAtRest}" fill="#000"/></mask>
  <mask id="${idPrefix}-lobe-cut" ${maskBox}>${everything}${cloudAndGap}</mask>
  <mask id="${idPrefix}-rocket-cut" ${maskBox}>${everything}${cloudAndGap}</mask>
  <g mask="url(#${idPrefix}-lobe-cut)"><path d="${LOBE_PATH}" fill="${ORANGE_LIGHT}"/></g>
  <g mask="url(#${idPrefix}-cloud-cut)"><path d="${CLOUD_AT_REST}" fill="${ORANGE}"/></g>
  <g mask="url(#${idPrefix}-rocket-cut)" fill="${rocketColor}">
    <g transform="${rocketAtRest}">
      <path fill-rule="evenodd" d="${ROCKET_BODY}${ROCKET_WINDOW}"/>
      <path d="${ROCKET_FINS}"/>
    </g>
  </g>
</svg>
`;
}
