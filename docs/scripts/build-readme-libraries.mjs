// Draws the README's row of libraries as the home page draws it, as the tiles of its picker
// (`landing/stores/LibraryPicker.vue`): every library the MCP server reads, each with its own
// logo and its name, then "Any other store".
//
//   node docs/scripts/build-readme-libraries.mjs -> docs/public/readme/libraries-{light,dark}.svg
//                                                    and libraries-narrow-{light,dark}.svg
//
// The narrow one is for a phone, where the wide one would be scaled to a third of its size: the
// README picks it with a `<source media="(max-width: ...)">`.
// Nothing is written here by hand that the site already says: the libraries, their order and
// their names are `LIBRARIES` (`theme/libraries/libraries.ts`), which logo file is whose is
// `benchTables.ts` and `components/LibraryLogo.vue`, the colours are the site's tokens, and
// Rocket State's mark is drawn from the numbers its component uses (`logo.mjs`).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { drawLogo, LOGO_WIDTH_TO_HEIGHT } from './logo.mjs';
import { fitLogo, readColors, readLogo } from './race-look.mjs';
import { escapeXml, SANS, svgDocument } from './svg.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const themeDir = join(repoRoot, 'docs/.vitepress/theme');
const outDir = join(repoRoot, 'docs/public/readme');
const NAME = 'libraries';

/** The two widths drawn: the README's column, and a phone's. */
const LAYOUTS = [
  { suffix: '', width: 880 },
  { suffix: '-narrow', width: 440 },
];
/** The picker's tile, in `LibraryPicker.vue`: its height, padding, radius, gap and logo box. */
const TILE_HEIGHT = 44;
const TILE_PADDING = 13;
const TILE_RADIUS = 12;
const TILE_GAP = 8;
const ROW_GAP = 10;
const LOGO_BOX = 22;
const MARK_WIDTH = 24;
const NAME_GAP = 9;
const NAME_SIZE = 14.5;
const OTHER_SIZE = 13.5;
const OTHER_PADDING = 14;
/** Room around the tiles for the ring and the shadow. */
const MARGIN = 6;
const OTHER_LABEL = 'Any other store';

/** The logos the site draws with a light edge, and the one it draws inverted, on a dark page. */
const LOGOS_WITH_AN_EDGE = new Set(['zustand', 'valtio']);
const LOGOS_INVERTED = new Set(['xstate']);
/** React's atom, as `LibraryLogo.vue` draws it, in the blues `styles/docs.css` gives it. */
const REACT_BLUE = { light: '#087ea4', dark: '#58c4dc' };

/** The body of `const <name>... = { ... };` in a site file, as `[key, value]` pairs. */
function readObjectEntries(relativePath, name) {
  const source = readFileSync(join(themeDir, relativePath), 'utf8');
  const found = source.match(new RegExp(`${name}\\b[^=]*=\\s*\\{([^}]*)\\}`));
  if (found === null) {
    throw new Error(`${relativePath} no longer has ${name}: change ${NAME} with it`);
  }
  return [...found[1].matchAll(/['"]?([\w-]+)['"]?\s*:\s*['"]([^'"]+)['"]/g)].map((entry) => [
    entry[1],
    entry[2],
  ]);
}

/** Logo id -> file under docs/public, as `<LibraryLogo>` finds it. */
const LOGO_FILES = Object.fromEntries([
  ...readObjectEntries('landing/bench/benchTables.ts', 'LOGOS'),
  ...readObjectEntries('components/LibraryLogo.vue', 'ADAPTER_LOGOS'),
]);

/**
 * How wide a name is set, from the widths of Helvetica Bold (per 1,000 of the font's size): the
 * picture uses the system's sans serif, whose semibold is close to it. It sizes a tile, and the
 * name is centred in what is left of it, so a font a little narrower only leaves more air.
 */
const BOLD_WIDTHS = {
  ' ': 278, '-': 333, a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278,
  j: 278, k: 556, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333,
  u: 611, v: 556, w: 778, x: 556, y: 556, z: 500, A: 722, B: 722, C: 722, D: 722, E: 667,
  F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833, N: 722, O: 778, P: 667,
  Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
};

function measureName(text, fontSize) {
  const units = [...text].reduce((sum, character) => sum + (BOLD_WIDTHS[character] ?? 600), 0);
  return (units / 1000) * fontSize;
}

async function readLibraries() {
  const { LIBRARIES } = await import(pathToFileURL(join(themeDir, 'libraries/libraries.ts')).href);
  return LIBRARIES;
}

/** Every tile, with its width: the libraries, then the one in words. */
function measureTiles(libraries) {
  const tiles = libraries.map((library) => ({
    library,
    width: TILE_PADDING * 2 + LOGO_BOX + NAME_GAP + measureName(library.name, NAME_SIZE),
  }));
  tiles.push({ isOther: true, width: OTHER_PADDING * 2 + measureName(OTHER_LABEL, OTHER_SIZE) * 0.92 });
  return tiles;
}

function widthOfRow(row) {
  return row.reduce((sum, tile) => sum + tile.width, 0) + TILE_GAP * Math.max(0, row.length - 1);
}

/**
 * The tiles in rows, in their order: as few rows as the width allows, and of those splits the
 * one whose widest row is narrowest, so the picture is a block and not full rows and a stub.
 */
function placeInRows(tiles, width) {
  const usable = width - MARGIN * 2;
  // The splits of tiles[from..] into `count` rows that fit, by the width of their widest row
  const best = new Map();
  function split(from, count) {
    const key = `${from}/${count}`;
    if (best.has(key)) {
      return best.get(key);
    }
    let found;
    if (count === 1) {
      const row = tiles.slice(from);
      found = widthOfRow(row) <= usable ? { rows: [row], widest: widthOfRow(row) } : undefined;
    } else {
      for (let end = from + 1; end < tiles.length; end += 1) {
        const row = tiles.slice(from, end);
        if (widthOfRow(row) > usable) {
          break;
        }
        const rest = split(end, count - 1);
        const widest = rest === undefined ? Infinity : Math.max(widthOfRow(row), rest.widest);
        if (rest !== undefined && (found === undefined || widest < found.widest)) {
          found = { rows: [row, ...rest.rows], widest };
        }
      }
    }
    best.set(key, found);
    return found;
  }
  for (let count = 1; count <= tiles.length; count += 1) {
    const found = split(0, count);
    if (found !== undefined) {
      return found.rows;
    }
  }
  throw new Error(`A tile is wider than ${usable} px: the picture cannot hold it`);
}

async function drawTileLogo(library, left, middle, theme, logosUsed) {
  if (library.logo === 'rocket') {
    const height = MARK_WIDTH / LOGO_WIDTH_TO_HEIGHT;
    return drawLogo({
      rocketColor: theme.colors.text,
      idPrefix: `mark-${theme.name}`,
      attributes: `x="${(left - (MARK_WIDTH - LOGO_BOX) / 2).toFixed(2)}" y="${(middle - height / 2).toFixed(2)}" width="${MARK_WIDTH}" height="${height.toFixed(2)}"`,
    });
  }
  if (library.logo === 'react') {
    const scale = LOGO_BOX / 23;
    const color = REACT_BLUE[theme.name];
    return (
      `<g transform="translate(${(left + LOGO_BOX / 2).toFixed(2)} ${middle.toFixed(2)}) scale(${scale.toFixed(4)})">` +
      `<circle r="2.05" fill="${color}"/><g fill="none" stroke="${color}" stroke-width="1.15">` +
      `<ellipse rx="11" ry="4.2"/><ellipse rx="11" ry="4.2" transform="rotate(60)"/>` +
      `<ellipse rx="11" ry="4.2" transform="rotate(120)"/></g></g>`
    );
  }
  const file = LOGO_FILES[library.logo];
  if (file === undefined) {
    throw new Error(`No logo file is known for "${library.logo}": see LibraryLogo.vue`);
  }
  const logo = readLogo(file);
  const { width, height } = fitLogo(logo.ratio, LOGO_BOX);
  logosUsed.set(logo.id, { ...logo, width, height });
  let filter = '';
  if (theme.isDark && LOGOS_WITH_AN_EDGE.has(library.logo)) {
    filter = ' filter="url(#logo-edge)"';
  }
  if (theme.isDark && LOGOS_INVERTED.has(library.logo)) {
    filter = ' filter="url(#logo-invert)"';
  }
  const x = left + (LOGO_BOX - width) / 2;
  return `<use href="#${logo.id}" x="${x.toFixed(2)}" y="${(middle - height / 2).toFixed(2)}"${filter}/>`;
}

async function drawTile(tile, left, top, theme, logosUsed) {
  const { colors } = theme;
  const middle = top + TILE_HEIGHT / 2;
  if (tile.isOther) {
    return (
      `<rect x="${left.toFixed(2)}" y="${top}" width="${tile.width.toFixed(2)}" height="${TILE_HEIGHT}" rx="${TILE_RADIUS}" ` +
      `fill="none" stroke="${colors['border-strong']}" stroke-dasharray="4 3"/>` +
      `<text class="other" x="${(left + tile.width / 2).toFixed(2)}" y="${middle}">${escapeXml(OTHER_LABEL)}</text>`
    );
  }
  const logoLeft = left + TILE_PADDING;
  const nameLeft = logoLeft + LOGO_BOX + NAME_GAP;
  const nameRoom = left + tile.width - TILE_PADDING - nameLeft;
  return (
    `<rect class="tile" x="${(left + 0.5).toFixed(2)}" y="${top + 0.5}" width="${(tile.width - 1).toFixed(2)}" height="${TILE_HEIGHT - 1}" rx="${TILE_RADIUS}"/>` +
    (await drawTileLogo(tile.library, logoLeft, middle, theme, logosUsed)) +
    `<text class="name" x="${(nameLeft + nameRoom / 2).toFixed(2)}" y="${middle}">${escapeXml(tile.library.name)}</text>`
  );
}

function drawDefinitions(theme, logosUsed) {
  const shadow = theme.isDark
    ? '<feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#000" flood-opacity="0.35"/>'
    : '<feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#16181c" flood-opacity="0.05"/>' +
      '<feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#16181c" flood-opacity="0.07"/>';
  const images = [...logosUsed.values()].map(
    ({ id, href, width, height }) =>
      `<image id="${id}" href="${href}" width="${width.toFixed(2)}" height="${height.toFixed(2)}"/>`,
  );
  return (
    '<defs>' +
    `<filter id="tile-shadow" x="-10%" y="-30%" width="120%" height="180%">${shadow}</filter>` +
    '<filter id="logo-edge" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="0" stdDeviation="0.5" flood-color="#fff" flood-opacity="0.7"/></filter>' +
    // CSS's `invert(1)`, as `LibraryLogo.vue` draws XState's black mark on a dark page
    '<filter id="logo-invert"><feColorMatrix type="matrix" values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0"/></filter>' +
    images.join('') +
    '</defs>'
  );
}

function drawStyle(colors) {
  return (
    `text{dominant-baseline:central;text-anchor:middle;font-family:${SANS}}` +
    `.tile{fill:${colors.paper};stroke:${colors.border};filter:url(#tile-shadow)}` +
    `.name{font-size:${NAME_SIZE}px;font-weight:600;letter-spacing:-0.2px;fill:${colors.text}}` +
    `.other{font-size:${OTHER_SIZE}px;fill:${colors['text-faint']}}`
  );
}

async function drawPicture(rows, width, themeName, title) {
  const colors = readColors(themeName);
  const theme = { name: themeName, isDark: themeName === 'dark', colors };
  const logosUsed = new Map();
  let markup = '';
  for (const [rowIndex, row] of rows.entries()) {
    const rowWidth = widthOfRow(row);
    let left = (width - rowWidth) / 2;
    const top = MARGIN + rowIndex * (TILE_HEIGHT + ROW_GAP);
    for (const tile of row) {
      markup += await drawTile(tile, left, top, theme, logosUsed);
      left += tile.width + TILE_GAP;
    }
  }
  const height = MARGIN * 2 + rows.length * TILE_HEIGHT + (rows.length - 1) * ROW_GAP;
  return svgDocument({
    width,
    height,
    title,
    style: drawStyle(colors),
    body: drawDefinitions(theme, logosUsed) + markup,
  });
}

const libraries = await readLibraries();
const tiles = measureTiles(libraries);
const title = `The libraries the Rocket State MCP server reads: ${libraries.map((library) => library.name).join(', ')}, and any other store.`;
mkdirSync(outDir, { recursive: true });
for (const { suffix, width } of LAYOUTS) {
  const rows = placeInRows(tiles, width);
  for (const themeName of ['light', 'dark']) {
    const svg = await drawPicture(rows, width, themeName, title);
    const fileName = `${NAME}${suffix}-${themeName}.svg`;
    writeFileSync(join(outDir, fileName), svg);
    const size = (Buffer.byteLength(svg) / 1024).toFixed(1);
    console.log(`${fileName}: ${rows.map((row) => row.length).join(' + ')} tiles; ${size} KB`);
  }
}
