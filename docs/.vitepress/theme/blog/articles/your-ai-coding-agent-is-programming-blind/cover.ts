import { cart, fuelCell } from '../../covers/glyphs.ts';
import { beam, offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, editorWindow, escapeXml } from '../../covers/windows.ts';
import { ADD, CAPTURE, LOADED, REPLACE, STOCK, writesOf } from './story.ts';

/**
 * The cover of "Your AI Coding Agent Is Programming Blind": the code says one thing, the app did
 * another, and one event shows which. The cart's three writers in an editor at the left, the shop
 * at the right, and the three events on an orbit over the world. In about six seconds: the fuel
 * cell drops into the cart and the first event lights; the stock check flashes and changes
 * nothing; the server's answer arrives, the third event lights orange and the item is pulled out;
 * a beam lights `loadSavedCart` in the editor. At rest: `Cart (0)`, the third event lit, the
 * writer that removed the item lit.
 */
const PREFIX = 'blind';
const palette = NIGHT_PALETTE;

/** The editor's lines: the three writers, their arguments cut where the window ends. */
const EDITOR_LINES = [
  'add: (item) =>',
  `  set(…, false, '${ADD.action}'),`,
  'checkStock: (inStock) =>',
  `  set(…, false, '${STOCK.action}'),`,
  'loadSavedCart: async () => {',
  '  const saved = await fetchSavedCart();',
  `  set({ items: saved, … }, false, '${LOADED.action}'),`,
  '},',
];
const LOAD_BLOCK = { first: 4, last: 7 };

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  const editor = editorWindow(palette, { x: 48, y: 72, width: 520, height: 262 }, 'cart.js', EDITOR_LINES);
  const firstRow = editor.rowOf(LOAD_BLOCK.first);
  const lastRow = editor.rowOf(LOAD_BLOCK.last);
  const blockLit = move('block', [[4.7, 'opacity:0'], [5.3, 'opacity:1']]);
  const block = `<g class="${blockLit.className}" style="${blockLit.rest}"><rect x="${firstRow.x}" y="${firstRow.y}" width="${firstRow.width}" height="${lastRow.y + lastRow.height - firstRow.y}" fill="${palette.orange}" fill-opacity="0.13"/><rect x="${firstRow.x}" y="${firstRow.y}" width="3" height="${lastRow.y + lastRow.height - firstRow.y}" fill="${palette.orange}"/></g>`;

  const app = (CAPTURE.runs.replace.calls[0]?.result as { app?: string } | undefined)?.app ?? '';
  const shop = browserWindow(palette, { x: 748, y: 82, width: 400, height: 250 }, 'localhost/shop', app);
  const { page } = shop;
  const tile = { x: page.x, y: page.y + 40 };
  const cartAt = { x: page.x + 212, y: page.y + 92 };
  const tileMarkup = `<rect x="${tile.x}" y="${tile.y}" width="150" height="104" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${tile.x + 75}" y="${tile.y + 90}" text-anchor="middle" font-family="${SANS}" font-size="13" fill="${palette.textMuted}">fuel cell</text>`;
  const itemHome = { x: tile.x + 75, y: tile.y + 42 };
  const intoCart = offsetTo(itemHome, { x: cartAt.x - 4, y: cartAt.y - 26 });
  const pulledOut = offsetTo(itemHome, { x: cartAt.x - 4, y: cartAt.y - 92 });
  const item = move('item', [
    [0.4, 'transform:translate(0px,0px);opacity:1'],
    [1.0, `${intoCart};opacity:1`],
    [4.0, `${intoCart};opacity:1`],
    [4.6, `${pulledOut};opacity:0`],
  ]);
  const badges = writesOf(REPLACE);
  const opening = REPLACE.screen[0].replace(/^screen: /, '');
  const badgeX = cartAt.x + 50;
  const badgeAdded = move('badge-added', [[0.95, 'opacity:0'], [1.05, 'opacity:1'], [4.05, 'opacity:1'], [4.15, 'opacity:0']]);
  const badgeEmpty = move('badge-empty', [[0.95, 'opacity:1'], [1.05, 'opacity:0'], [4.05, 'opacity:0'], [4.15, 'opacity:1']]);
  const badgeText = (text: string, motion: Motion) =>
    `<text class="${motion.className}" style="${motion.rest}" x="${badgeX}" y="${cartAt.y + 8}" font-family="${SANS}" font-size="26" font-weight="700" fill="${palette.text}">${escapeXml(text)}</text>`;

  // The orbit over the world, and the three events on it, left to right in the order they ran
  const orbit = { cx: 600, cy: 520, rx: 540, ry: 64 };
  const places: Point[] = [0.8, 0.5, 0.2].map((turn) => pointOn(orbit, Math.PI * turn));
  const events = [ADD, STOCK, LOADED].map((write, index) => satellite(palette, places[index], write.action, { glowId: index === 2 ? glowId : '' }));
  const litFirst = move('sat-add', [[0.95, 'opacity:0'], [1.15, 'opacity:1'], [3.0, 'opacity:1'], [3.6, 'opacity:0']]);
  const flashSecond = move('sat-stock', [[1.9, 'opacity:0'], [2.1, 'opacity:0.9'], [2.6, 'opacity:0']]);
  const litThird = move('sat-loaded', [[3.95, 'opacity:0'], [4.15, 'opacity:1']]);
  const removedNote = move('removed', [[4.2, 'opacity:0'], [4.6, 'opacity:1']]);
  const overlay = (at: Point, colour: string, motion: Motion) =>
    `<g class="${motion.className}" style="${motion.rest}"><circle cx="${at.x}" cy="${at.y}" r="11" fill="${colour}"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.sky}"/></g>`;
  const removedPath = LOADED.event.changes?.find((change) => !('after' in change))?.path ?? '';

  // The server's answer comes in from the right edge, late
  const answerFrom = { x: 1214, y: 430 };
  const answer = move('answer', [
    [2.8, 'transform:translate(0px,0px);opacity:0'],
    [3.0, 'transform:translate(0px,0px);opacity:1'],
    [3.95, `${offsetTo(answerFrom, places[2])};opacity:1`],
    [4.15, `${offsetTo(answerFrom, places[2])};opacity:0`],
  ]);
  const answerLabel = move('answer-label', [[2.8, 'opacity:0'], [3.1, 'opacity:0.85'], [4.0, 'opacity:0.85'], [4.4, 'opacity:0']]);

  // Then a beam from the third event to the writer that ran it
  const blockMiddle = { x: firstRow.x + firstRow.width, y: (firstRow.y + lastRow.y + lastRow.height) / 2 };
  const ray = beam(palette, places[2], blockMiddle);
  const drawn = move('beam', [[4.4, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [5.2, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 760, y: 600, radius: 560, strength: 0.34 },
    horizon: { x: 600, y: 1190, radius: 700, turn: 2.2 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      editor.markup,
      block,
      shop.markup,
      tileMarkup,
      // Where the item was: a faint outline, so the shop's tile is not empty once it is taken
      `<g opacity="0.22">${fuelCell(palette, { x: itemHome.x, y: itemHome.y, size: 1.5 })}</g>`,
      // The glyph places itself with its own transform: the motion moves a group around it
      `<g class="${item.className}" style="${item.rest}">${fuelCell(palette, { x: itemHome.x, y: itemHome.y, size: 1.5 })}</g>`,
      cart(palette, { x: cartAt.x, y: cartAt.y, size: 1.5 }),
      badgeText(badges[0].badge, badgeAdded),
      badgeText(opening, badgeEmpty),
      lit(ray.soft, drawn),
      lit(ray.bright, drawn),
      ...events.map((event) => event.dot + event.label),
      overlay(places[0], palette.orange, litFirst),
      overlay(places[1], palette.text, flashSecond),
      `<g class="${litThird.className}" style="${litThird.rest}"><circle cx="${places[2].x}" cy="${places[2].y}" r="34" fill="url(#${glowId})"/><circle cx="${places[2].x}" cy="${places[2].y}" r="12" fill="${palette.orange}"/><circle cx="${places[2].x}" cy="${places[2].y}" r="4.5" fill="${palette.sky}"/></g>`,
      `<text class="${removedNote.className}" style="${removedNote.rest}" x="${places[2].x}" y="${places[2].y + 40}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.orangeLight}">removed ${escapeXml(removedPath)}</text>`,
      `<line class="${answerLabel.className}" style="${answerLabel.rest}" x1="${answerFrom.x}" y1="${answerFrom.y}" x2="${places[2].x}" y2="${places[2].y}" stroke="${palette.text}" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="4 6"/>`,
      `<g class="${answer.className}" style="${answer.rest}"><circle cx="${answerFrom.x}" cy="${answerFrom.y}" r="16" fill="${palette.text}" fill-opacity="0.12"/><circle cx="${answerFrom.x}" cy="${answerFrom.y}" r="6.5" fill="${palette.text}"/></g>`,
      `<text class="${answerLabel.className}" style="${answerLabel.rest}" x="1150" y="408" text-anchor="end" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">server answers</text>`,
    ],
  });
}
