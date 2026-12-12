import { short } from '../../cover/random.ts';
import { beam, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS, type Palette } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, editorWindow, escapeXml } from '../../covers/windows.ts';
import { EMPTY_EVENT, RENAMED_EVENT, screenOf, RENAMED } from './story.ts';

/**
 * The cover of "The Problem With AI Coding Isn't Just Intelligence. It's Visibility.": one
 * symptom, two possible causes, and one payload that chooses. A page that says "No products
 * found" between two servers, one that had nothing and one that had products; both pulse, as if
 * both were plausible. Then the `fulfilled` event lights on its orbit, its payload opens under
 * the page (products, each with `in_stock`), the empty server goes dark, and a line runs to the
 * reducer's `inStock`. At rest: the right server lit, the left dark, the payload open and the
 * field the reducer misspells lit.
 */
const PREFIX = 'vis';
const palette = NIGHT_PALETTE;

/** A server: three stacked units with their lights, about `at`. */
function server(colours: Palette, at: Point): string {
  return [0, 1, 2]
    .map((unit) => {
      const y = at.y - 50 + unit * 34;
      return [
        `<rect x="${at.x - 52}" y="${y}" width="104" height="28" rx="6" fill="${colours.panel}" stroke="${colours.panelBorder}" stroke-width="1.5"/>`,
        `<circle cx="${at.x - 36}" cy="${y + 14}" r="3.5" fill="${colours.textMuted}"/>`,
        `<rect x="${at.x - 22}" y="${y + 12}" width="58" height="4" rx="2" fill="${colours.panelBorder}"/>`,
      ].join('');
    })
    .join('');
}

/** A product as a small crate: a box and its lid; crossed out when it is out of stock. */
function crate(colours: Palette, at: Point, isCrossed: boolean): string {
  const box = [
    `<path d="M${at.x - 14} ${at.y - 6}l14 -7l14 7l-14 7z" fill="none" stroke="${colours.text}" stroke-width="2" stroke-linejoin="round"/>`,
    `<path d="M${at.x - 14} ${at.y - 6}v13l14 7l14 -7v-13M${at.x} ${at.y + 1}v13" fill="none" stroke="${colours.text}" stroke-width="2" stroke-linejoin="round"/>`,
  ].join('');
  if (!isCrossed) return box;
  return `${box}<path d="M${at.x - 17} ${at.y - 14}l34 30M${at.x + 17} ${at.y - 14}l-34 30" stroke="${colours.orange}" stroke-width="2.4" stroke-linecap="round"/>`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const products = RENAMED_EVENT.action.payload;

  // The page, between the two servers, saying what both runs said
  const page = browserWindow(palette, { x: 420, y: 52, width: 360, height: 168 }, 'localhost/products', 'Products');
  const lastLine = screenOf(RENAMED)[screenOf(RENAMED).length - 1];
  const symptom = `<text x="${page.page.x}" y="${page.page.y + 62}" font-family="${SANS}" font-size="27" font-weight="700" fill="${palette.orangeLight}">${escapeXml(lastLine)}</text>`;

  // The two servers that could have caused it, and the paths of the two guesses
  const leftServer = { x: 170, y: 160 };
  const rightServer = { x: 1030, y: 160 };
  const guess = (from: Point, to: Point) =>
    `<path d="M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${from.y - 90} ${to.x} ${to.y}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.5" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  const emptyLabel = `<text x="${leftServer.x}" y="${leftServer.y + 82}" text-anchor="middle" font-family="${MONO}" font-size="26" fill="${palette.text}">${escapeXml(JSON.stringify(EMPTY_EVENT.action.payload))}</text>`;
  const crates = products.map((product, index) => crate(palette, { x: rightServer.x - 40 + index * 40, y: rightServer.y + 74 }, !product.in_stock)).join('');
  const ring = (name: string, at: Point, frames: Array<[number, string]>) => {
    const motion = move(name, frames);
    return `<g class="${motion.className}" style="${motion.rest};transform-origin:${at.x}px ${at.y - 16}px"><circle cx="${at.x}" cy="${at.y - 16}" r="64" fill="none" stroke="${palette.text}" stroke-width="2"/></g>`;
  };
  const pulse = (start: number): Array<[number, string]> => [
    [start, 'transform:scale(0.7);opacity:0'],
    [start + 0.1, 'transform:scale(0.7);opacity:0.55'],
    [start + 0.9, 'transform:scale(1.25);opacity:0'],
  ];
  const rings = [ring('ring-left-1', leftServer, pulse(0.3)), ring('ring-right-1', rightServer, pulse(0.9)), ring('ring-left-2', leftServer, pulse(1.5)), ring('ring-right-2', rightServer, pulse(2.1))];
  // The empty server goes dark once the payload is read
  const dims = move('left-dims', [[4.2, 'opacity:0'], [4.8, 'opacity:0.72']]);
  const leftShade = `<rect class="${dims.className}" style="${dims.rest}" x="${leftServer.x - 70}" y="${leftServer.y - 64}" width="140" height="170" rx="12" fill="${palette.sky}"/>`;
  const rightLit = move('right-lit', [[4.2, 'opacity:0'], [4.8, 'opacity:1']]);
  const rightGlow = `<circle class="${rightLit.className}" style="${rightLit.rest}" cx="${rightServer.x}" cy="${rightServer.y}" r="120" fill="url(#${glowId})"/>`;

  // The event on its orbit, lit, and the beam to the payload it carries
  const orbit = { cx: 600, cy: 500, rx: 560, ry: 70 };
  const place = pointOn(orbit, Math.PI * 0.3);
  const event = satellite(palette, place, RENAMED_EVENT.action.type, { glowId });
  const eventLit = move('event', [[2.4, 'opacity:0'], [2.7, 'opacity:1']]);
  const panel = { x: 470, y: 256, width: 260, height: 118 };
  const ray = beam(palette, place, { x: panel.x + panel.width / 2, y: panel.y + panel.height });
  const rayDrawn = move('ray', [[2.6, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [3.2, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);
  const panelOpen = move('panel', [[3.1, 'opacity:0'], [3.6, 'opacity:1']]);
  const panelMarkup = [
    `<g class="${panelOpen.className}" style="${panelOpen.rest}">`,
    `<rect x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" rx="12" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="1.5"/>`,
    `<text x="${panel.x + 18}" y="${panel.y + 28}" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">payload</text>`,
    ...products.map((product, index) => {
      const at = { x: panel.x + 52 + index * 78, y: panel.y + 62 };
      return `${crate(palette, at, !product.in_stock)}<text x="${at.x}" y="${at.y + 36}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.orangeLight}">in_stock</text>`;
    }),
    '</g>',
  ].join('');

  // The reducer, and the one name it reads that the payload does not have
  const code = editorWindow(palette, { x: 36, y: 388, width: 400, height: 176 }, 'shop-app.mjs', [
    '.addCase(loadProducts.fulfilled,',
    '  (state, action) => {',
    '    state.list = action.payload',
    '      .filter((p) => p.inStock);',
  ]);
  const row = code.rowOf(3);
  const rowLit = move('row', [[4.7, 'opacity:0'], [5.2, 'opacity:1']]);
  const rowMarkup = `<g class="${rowLit.className}" style="${rowLit.rest}"><rect x="${row.x}" y="${row.y}" width="${row.width}" height="${row.height}" fill="${palette.orange}" fill-opacity="0.14"/><rect x="${row.x}" y="${row.y}" width="3" height="${row.height}" fill="${palette.orange}"/></g>`;
  const link = beam(palette, { x: panel.x, y: panel.y + 62 }, { x: row.x + row.width, y: row.y + row.height / 2 });
  const linkDrawn = move('link', [[4.6, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [5.3, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 640, y: 420, radius: 520, strength: 0.26 },
    horizon: { x: 760, y: 1260, radius: 680, turn: 3.1 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      guess({ x: page.page.x - 22, y: 120 }, { x: leftServer.x + 40, y: leftServer.y - 60 }),
      guess({ x: page.page.x + 340, y: 120 }, { x: rightServer.x - 40, y: rightServer.y - 60 }),
      rightGlow,
      server(palette, leftServer),
      server(palette, rightServer),
      emptyLabel,
      crates,
      leftShade,
      ...rings,
      page.markup,
      symptom,
      lit(ray.soft, rayDrawn),
      lit(ray.bright, rayDrawn),
      event.dot,
      event.label,
      `<g class="${eventLit.className}" style="${eventLit.rest}"><circle cx="${short(place.x)}" cy="${short(place.y)}" r="34" fill="url(#${glowId})"/><circle cx="${short(place.x)}" cy="${short(place.y)}" r="12" fill="${palette.orange}"/><circle cx="${short(place.x)}" cy="${short(place.y)}" r="4.5" fill="${palette.sky}"/></g>`,
      panelMarkup,
      code.markup,
      rowMarkup,
      lit(link.soft, linkDrawn),
      lit(link.bright, linkDrawn),
    ],
  });
}
