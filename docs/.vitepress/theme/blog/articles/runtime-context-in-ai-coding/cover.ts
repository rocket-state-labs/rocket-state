import { short } from '../../cover/random.ts';
import { fuelCell } from '../../covers/glyphs.ts';
import { beam, offsetTo, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, editorWindow, escapeXml } from '../../covers/windows.ts';
import { INFERRED_TOTAL, STATIC_INITIAL, WITH_COUPON, shown } from './story.ts';

/**
 * The cover of "What Is Runtime Context in AI Coding, and Why Does It Matter?": the code predicts
 * one number, the running app holds another, and the difference is data nobody wrote in the
 * file. The `added` reducer in an editor with what it works out (40), the shop in a browser, and
 * the store `Shop` on an orbit between them. In about six seconds: the code's 40 reaches toward
 * the page and stops short; a fuel cell goes in and the page reads 36; the store lights, a beam
 * runs back to the editor and the 40 is struck through for 36; the saved coupon rises out of the
 * store to sit beside the total. At rest: 40 struck, 36, the store lit with `percentOff: 10`.
 */
const PREFIX = 'runtime';
const palette = NIGHT_PALETTE;

const EDITOR_LINES = [
  `initialState: { …, percentOff: ${shown(STATIC_INITIAL.percentOff)}, total: ${shown(STATIC_INITIAL.total)} },`,
  'reducers: {',
  '  added(state, action) {',
  '    state.items.push({ id, price });',
  '    state.total = totalOf(state.items,',
  '      state.percentOff);',
  '  },',
];

/** The orbit, tilted, and a point on it turned the same way. */
const ORBIT = { cx: 640, cy: 352, rx: 520, ry: 150 };
const TILT = -9;
function onTilted(angle: number): Point {
  const flat = pointOn(ORBIT, angle);
  const radians = (TILT * Math.PI) / 180;
  const dx = flat.x - ORBIT.cx;
  const dy = flat.y - ORBIT.cy;
  return { x: ORBIT.cx + dx * Math.cos(radians) - dy * Math.sin(radians), y: ORBIT.cy + dx * Math.sin(radians) + dy * Math.cos(radians) };
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-store-glow`;

  // The code, and what it works out
  const editor = editorWindow(palette, { x: 48, y: 188, width: 520, height: 232 }, 'cart-slice.mjs', EDITOR_LINES);
  const chip = { x: 48, y: 96 };
  const predicted = { x: chip.x + 176, y: chip.y + 46 };
  const pulse = move('pulse', [[0.3, 'opacity:0.4'], [0.6, 'opacity:1'], [0.9, 'opacity:0.7'], [1.2, 'opacity:1']]);
  const struck = move('struck', [[3.5, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [3.9, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const corrected = move('corrected', [[3.8, 'opacity:0'], [4.2, 'opacity:1']]);
  const observed = shown(WITH_COUPON.totalChange.after);
  const chipMarkup = [
    `<text x="${chip.x}" y="${chip.y + 10}" font-family="${MONO}" font-size="15" letter-spacing="1.2" fill="${palette.textFaint}">FROM THE CODE</text>`,
    `<text class="${pulse.className}" style="${pulse.rest}" x="${chip.x}" y="${predicted.y}" font-family="${SANS}" font-size="44" font-weight="800" fill="${palette.text}">${escapeXml(INFERRED_TOTAL)}</text>`,
    `<line class="${struck.className}" style="${struck.rest}" x1="${chip.x - 6}" y1="${predicted.y - 15}" x2="${chip.x + 58}" y2="${predicted.y - 15}" stroke="${palette.orangeLight}" stroke-width="4" stroke-linecap="round" pathLength="100"/>`,
    `<text class="${corrected.className}" style="${corrected.rest}" x="${chip.x + 82}" y="${predicted.y}" font-family="${SANS}" font-size="44" font-weight="800" fill="${palette.orange}">${escapeXml(observed)}</text>`,
  ].join('');

  // The guess reaches toward the page and stops short
  const reachFrom = { x: chip.x + 196, y: predicted.y - 16 };
  const reachTo = { x: 700, y: predicted.y - 16 };
  const reach = move('reach', [
    [0.5, 'stroke-dashoffset:100;opacity:0'],
    [0.6, 'stroke-dashoffset:100;opacity:1'],
    [1.3, 'stroke-dashoffset:0;opacity:1'],
    [2.6, 'stroke-dashoffset:0;opacity:1'],
    [3.0, 'stroke-dashoffset:0;opacity:0.22'],
  ]);
  const inferredWord = move('inferred-word', [[1.0, 'opacity:0'], [1.3, 'opacity:1'], [2.8, 'opacity:1'], [3.2, 'opacity:0.45']]);
  const reachMarkup = [
    `<line class="${reach.className}" style="${reach.rest}" x1="${reachFrom.x}" y1="${reachFrom.y}" x2="${reachTo.x}" y2="${reachTo.y}" stroke="${palette.textMuted}" stroke-width="2" stroke-dasharray="6 7" pathLength="100"/>`,
    `<text class="${inferredWord.className}" style="${inferredWord.rest}" x="${(reachFrom.x + reachTo.x) / 2 + 30}" y="${reachFrom.y - 14}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">inferred</text>`,
  ].join('');

  // The shop, and the total it shows once a fuel cell goes in
  const shop = browserWindow(palette, { x: 744, y: 60, width: 408, height: 250 }, 'localhost/shop', 'Orbit Supply');
  const { page } = shop;
  const totalAt = { x: page.x, y: page.y + 104 };
  const cellHome = { x: page.x + 330, y: page.y + 8 };
  const cellIn = { x: page.x + 330, y: page.y + 70 };
  const drop = move('drop', [[1.4, `transform:translate(0px,0px);opacity:0`], [1.5, 'transform:translate(0px,0px);opacity:1'], [2.1, `${offsetTo(cellHome, cellIn)};opacity:1`]]);
  const shownTotal = move('total', [[2.1, 'opacity:0'], [2.4, 'opacity:1']]);
  const emptyTotal = move('total-empty', [[2.1, 'opacity:1'], [2.4, 'opacity:0']]);
  const shopMarkup = [
    shop.markup,
    `<text x="${totalAt.x}" y="${totalAt.y - 44}" font-family="${MONO}" font-size="14" letter-spacing="1.2" fill="${palette.textFaint}">TOTAL</text>`,
    `<text class="${emptyTotal.className}" style="${emptyTotal.rest}" x="${totalAt.x}" y="${totalAt.y}" font-family="${SANS}" font-size="50" font-weight="800" fill="${palette.textFaint}">${escapeXml(shown(WITH_COUPON.totalChange.before))}</text>`,
    `<text class="${shownTotal.className}" style="${shownTotal.rest}" x="${totalAt.x}" y="${totalAt.y}" font-family="${SANS}" font-size="50" font-weight="800" fill="${palette.text}">${escapeXml(observed)}</text>`,
    `<g class="${drop.className}" style="${drop.rest}">${fuelCell(palette, { x: cellHome.x, y: cellHome.y, size: 1.3 })}</g>`,
  ].join('');

  // The store on its orbit, lighting once the page has its total
  const store = onTilted(Math.PI * 0.42);
  const storeLit = move('store-lit', [[2.8, 'opacity:0'], [3.1, 'opacity:1']]);
  const storeMarkup = [
    `<circle cx="${short(store.x)}" cy="${short(store.y)}" r="13" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${short(store.x)}" cy="${short(store.y)}" r="5.5" fill="${palette.textMuted}"/>`,
    `<g class="${storeLit.className}" style="${storeLit.rest}"><circle cx="${short(store.x)}" cy="${short(store.y)}" r="44" fill="url(#${glowId})"/><circle cx="${short(store.x)}" cy="${short(store.y)}" r="14" fill="${palette.orange}"/><circle cx="${short(store.x)}" cy="${short(store.y)}" r="5" fill="${palette.sky}"/></g>`,
    `<text x="${short(store.x + 26)}" y="${short(store.y - 8)}" font-family="${MONO}" font-size="20" fill="${palette.text}">${escapeXml(WITH_COUPON.labels[0] ?? '')}</text>`,
    `<text class="${storeLit.className}" style="${storeLit.rest}" x="${short(store.x + 26)}" y="${short(store.y + 18)}" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">percentOff: ${escapeXml(shown(WITH_COUPON.cart.percentOff))}</text>`,
  ].join('');
  const toEditor = beam(palette, store, { x: 470, y: 420 });
  const beamDrawn = move('beam', [[3.1, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [3.6, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string) => markup.replace('<line ', `<line class="${beamDrawn.className}" style="${beamDrawn.rest}" `);

  // The saved coupon rises out of the store to sit beside the total
  const couponAt = { x: page.x + 120, y: totalAt.y - 34 };
  const couponFrom = { x: store.x - 50, y: store.y - 20 };
  const coupon = move('coupon', [
    [4.1, `${offsetTo(couponAt, couponFrom)};opacity:0`],
    [4.3, `${offsetTo(couponAt, couponFrom)};opacity:1`],
    [5.1, 'transform:translate(0px,0px);opacity:1'],
  ]);
  const couponMarkup = `<g class="${coupon.className}" style="${coupon.rest}"><rect x="${couponAt.x}" y="${couponAt.y}" width="128" height="40" rx="8" fill="${palette.panelBar}" stroke="${palette.orangeLight}" stroke-width="2" stroke-dasharray="5 4"/><text x="${couponAt.x + 64}" y="${couponAt.y + 26}" text-anchor="middle" font-family="${MONO}" font-size="17" font-weight="700" fill="${palette.orangeLight}">${escapeXml(String(WITH_COUPON.cart.coupon))}</text></g>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 640, y: 560, radius: 600, strength: 0.32 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      `<g transform="rotate(${TILT} ${ORBIT.cx} ${ORBIT.cy})">${orbitPath(palette, ORBIT)}</g>`,
      editor.markup,
      shopMarkup,
      reachMarkup,
      lit(toEditor.soft),
      lit(toEditor.bright),
      chipMarkup,
      storeMarkup,
      couponMarkup,
    ],
  });
}
