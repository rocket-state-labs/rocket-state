// What the README's race tables look like: the site's colours (read from its tokens), the
// logos inside the file, the gradients, glows and shadows, the text styles, and the race.
// Every size and colour that is not a token is the one `landing/bench/BenchRace.vue` uses.
import { readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngSize, shrinkPng } from './png.mjs';
import { MONO, SANS } from './svg.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TOKENS_FILE = join(repoRoot, 'docs/.vitepress/theme/styles/tokens.css');

/** The tokens of tokens.css these pictures use, without their `--rs-`. */
const USED_TOKENS = [
  'paper',
  'paper-tint',
  'text',
  'text-muted',
  'text-faint',
  'text-ghost',
  'border',
  'orange',
  'orange-light',
  'orange-soft',
  'green',
  'green-light',
  'green-deep',
  'green-soft',
  'green-faint',
];

/** The colours BenchRace.vue writes out instead of naming a token. */
export const RACE_COLORS = {
  orangeRing: 'rgba(246, 130, 31, 0.42)',
  orangeTrack: 'rgba(246, 130, 31, 0.16)',
  orangeGlow: 'rgba(246, 130, 31, 0.55)',
  orangeFlareRing: 'rgba(246, 130, 31, 0.95)',
  greenRing: 'rgba(47, 158, 98, 0.45)',
  greenTrack: 'rgba(47, 158, 98, 0.16)',
  greenGlow: 'rgba(47, 158, 98, 0.45)',
  greenFlareRing: 'rgba(47, 158, 98, 0.95)',
  pillText: '#16181c',
};

/** The custom properties of the first `<selector> {` block of the site's tokens. */
function readTokenBlock(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`tokens.css has no "${selector}" block`);
  }
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--rs-([\w-]+):\s*([^;]+);/g)].map((entry) => [entry[1], entry[2].trim()]),
  );
}

/** The site's colours for one theme: the light ones, with the dark page's laid over them. */
export function readColors(themeName) {
  const css = readFileSync(TOKENS_FILE, 'utf8');
  const light = readTokenBlock(css, ':root');
  const colors = themeName === 'dark' ? { ...light, ...readTokenBlock(css, '.dark') } : light;
  const missing = USED_TOKENS.filter((name) => colors[name] === undefined);
  if (missing.length > 0) {
    throw new Error(`tokens.css has no --rs-${missing.join(', --rs-')}`);
  }
  return { ...colors, isDark: themeName === 'dark' };
}

/** The longest PNG side kept: a 16 px logo, drawn 1.15 times larger, on a screen of three pixels to one. */
const LOGO_PIXELS = 56;

const logoCache = new Map();

/** A logo file of docs/public, with an id for the picture and its own width to height. */
export function readLogo(publicPath) {
  if (logoCache.has(publicPath)) {
    return logoCache.get(publicPath);
  }
  const bytes = readFileSync(join(repoRoot, 'docs/public', publicPath));
  const id = `logo-${basename(publicPath, extname(publicPath))}`;
  let logo;
  if (extname(publicPath) === '.png') {
    // A 128 px picture shown 16 px wide would be most of the file
    const small = shrinkPng(bytes, LOGO_PIXELS);
    const { width, height } = pngSize(small);
    logo = { id, href: `data:image/png;base64,${small.toString('base64')}`, ratio: width / height };
  } else {
    const viewBox = bytes.toString('utf8').match(/viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/);
    const ratio = viewBox === null ? 1 : Number(viewBox[1]) / Number(viewBox[2]);
    logo = { id, href: `data:image/svg+xml;base64,${bytes.toString('base64')}`, ratio };
  }
  logoCache.set(publicPath, logo);
  return logo;
}

/** A logo's size in a box: its longer side fills it. */
export function fitLogo(ratio, box) {
  if (ratio >= 1) {
    return { width: box, height: box / ratio };
  }
  return { width: box * ratio, height: box };
}

function stripe(id, color) {
  return (
    `<linearGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`
  );
}

/** CSS's `box-shadow: 0 0 10px <color>` for a bar, which is short and thin: a wide filter region. */
function glow(id, color) {
  return (
    `<filter id="${id}" x="-1" y="-3" width="3" height="7"><feFlood flood-color="${color}"/>` +
    `<feComposite in2="SourceAlpha" operator="in"/><feGaussianBlur stdDeviation="5"/></filter>`
  );
}

function gradient(id, from, to) {
  return `<linearGradient id="${id}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
}

/**
 * Gradients, glows and shadows the cards share, and each logo once (a logo per row made the
 * speed picture twice as large). `logos` is what `readLogo` gave, with the size each is drawn at.
 */
export function drawDefinitions(colors, logos) {
  // The card's `box-shadow`; CSS's negative spread has no SVG form, so its offset and blur are smaller
  const shadow = colors.isDark
    ? '<feDropShadow dx="0" dy="12" stdDeviation="9" flood-color="#000" flood-opacity="0.45"/>'
    : '<feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#16181c" flood-opacity="0.05"/>' +
      '<feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#16181c" flood-opacity="0.1"/>';
  const flareOrange = colors.isDark ? 'rgba(251, 173, 65, 0.6)' : 'rgba(255, 255, 255, 0.85)';
  const flareGreen = colors.isDark ? 'rgba(111, 211, 156, 0.55)' : 'rgba(255, 255, 255, 0.85)';
  const images = logos.map(
    ({ id, href, width, height }) =>
      `<image id="${id}" href="${href}" width="${width.toFixed(2)}" height="${height.toFixed(2)}"/>`,
  );
  return (
    `<defs>` +
    `<filter id="card-shadow" x="-10%" y="-10%" width="120%" height="130%">${shadow}</filter>` +
    // Two logos are dark on a clear background: on the dark page they get an edge of light
    `<filter id="logo-edge" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="0" stdDeviation="0.5" flood-color="#fff" flood-opacity="0.7"/></filter>` +
    gradient('bar-orange', colors.orange, colors['orange-light']) +
    gradient('bar-green', colors.green, colors['green-light']) +
    glow('glow-orange', RACE_COLORS.orangeGlow) +
    glow('glow-green', RACE_COLORS.greenGlow) +
    stripe('flare-orange', flareOrange) +
    stripe('flare-green', flareGreen) +
    images.join('') +
    `</defs>`
  );
}

/** The text styles, once per file instead of on every line of text. */
function textStyles(colors) {
  const mono = `font-family:${MONO};font-variant-numeric:tabular-nums`;
  return (
    `text{dominant-baseline:central}` +
    `.title{font-family:${SANS};font-size:15.5px;font-weight:600;letter-spacing:-0.2px;fill:${colors.text}}` +
    `.unit{${mono};font-size:10.5px;fill:${colors['text-faint']}}` +
    `.name{font-family:${SANS};font-size:12.5px;fill:${colors['text-muted']}}` +
    `.value{${mono};font-size:11.5px;fill:${colors.text};text-anchor:end}` +
    `.extra{${mono};font-size:10.5px;fill:${colors['text-faint']};text-anchor:end}` +
    `.tie{font-weight:600;letter-spacing:0.21px;fill:${colors['green-deep']}}` +
    `.ours .name{font-weight:600;fill:${colors.text}}` +
    `.ours .value{font-size:12.5px;font-weight:600}` +
    `.pill text{${mono};font-size:9.5px;font-weight:600;letter-spacing:0.19px;fill:${RACE_COLORS.pillText};text-anchor:middle}`
  );
}

/**
 * The race in CSS: every bar grows at one speed and stops at its own length, then its figure
 * against Rocket State's shows, and Rocket State's row lights up once. Nothing is hidden or
 * moved outside the media query: where it does not apply, or a viewer animates nothing, the
 * picture is the finished table. `flareTravel` is how far the light crosses a row.
 */
export function drawStyle(colors, flareTravel) {
  const sweep = `from{transform:translateX(${flareTravel.from.toFixed(1)}px)}to{transform:translateX(${flareTravel.to.toFixed(1)}px)}`;
  // The site's light page lays a white light over the row; its dark page the row's own colour
  const blend = colors.isDark ? '' : '.sweep{mix-blend-mode:overlay}';
  return (
    textStyles(colors) +
    `.flare{opacity:0}${blend}` +
    `@media (prefers-reduced-motion:no-preference){` +
    `.bar{transform-box:fill-box;transform-origin:0 50%;animation:race-grow linear both}` +
    `.extra{animation:race-show .3s cubic-bezier(.2,.8,.2,1) both}` +
    `.pill{transform-box:fill-box;transform-origin:50% 50%;animation:race-pop .45s cubic-bezier(.2,.9,.3,1.5) both}` +
    `.flare{animation:race-flare .9s cubic-bezier(.3,.1,.3,1) forwards}` +
    `.sweep{animation:race-sweep .9s cubic-bezier(.3,.1,.3,1) forwards}}` +
    `@keyframes race-grow{from{transform:scaleX(0)}}` +
    `@keyframes race-show{from{opacity:0;transform:translateX(-4px)}}` +
    `@keyframes race-pop{from{opacity:0;transform:scale(.6)}}` +
    `@keyframes race-flare{from{opacity:1}to{opacity:0}}` +
    `@keyframes race-sweep{${sweep}}`
  );
}
