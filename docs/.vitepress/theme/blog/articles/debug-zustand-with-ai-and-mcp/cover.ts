import { fuelCell } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CLICK, SCREEN_TWO } from './story.ts';

/**
 * The cover of "How to Debug Zustand State With AI and MCP": one cart that exists twice. The page
 * at the left, its header's count and its open drawer; the server's terminal at the right; and
 * between them, on one orbit, two satellites with the same name, `Cart`. In about five seconds:
 * the drawer opens, the click sends the fuel cell to one Cart, which lights and reports
 * `cart/add` to the terminal while the count turns to 1; the other Cart stays dark and the drawer
 * stays at 0; a dashed line joins the drawer to the dark one. At rest: count 1, drawer 0, the
 * `cart/add` row lit, and the two satellites of the same name, one lit and one dark.
 */
const PREFIX = 'zus';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const styled = (motion: Motion) => `class="${motion.className}" style="${motion.rest}"`;
  const glowId = `${PREFIX}-sat-glow`;

  // The page: a header with the count, the Add button, and the drawer
  const shop = browserWindow(palette, { x: 36, y: 54, width: 452, height: 330 }, 'localhost/shop', 'Orbit Supply');
  const { page } = shop;
  const countAt = { x: page.x + 220, y: page.y + 18 };
  const countBefore = move('count-0', [[1.75, 'opacity:1'], [1.9, 'opacity:0']]);
  const countAfter = move('count-1', [[1.75, 'opacity:0'], [1.95, 'opacity:1']]);
  const addButton = { x: page.x, y: page.y + 70, width: 190, height: 44 };
  const clickAt: Point = { x: addButton.x + addButton.width - 20, y: addButton.y + addButton.height / 2 };
  const ring = move('ring', [[0.9, 'opacity:0'], [1.05, 'opacity:1'], [1.8, 'opacity:0.4']]);
  const drawer = { x: page.x + 214, y: page.y + 54, width: page.width - 214, height: 170 };
  const drawerOpen = move('drawer', [[0.25, 'opacity:0'], [0.55, 'opacity:1']]);
  const drawerLit = move('drawer-lit', [[3.3, 'opacity:0'], [3.8, 'opacity:1']]);
  const pageMarkup = [
    shop.markup,
    `<text x="${countAt.x - 70}" y="${countAt.y}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">Cart</text>`,
    `<circle cx="${countAt.x}" cy="${countAt.y - 6}" r="15" fill="${palette.orange}" fill-opacity="0.2" stroke="${palette.orange}"/>`,
    `<text ${styled(countBefore)} x="${countAt.x}" y="${countAt.y}" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="700" fill="${palette.text}">0</text>`,
    `<text ${styled(countAfter)} x="${countAt.x}" y="${countAt.y}" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="700" fill="${palette.orangeLight}">${escapeXml(SCREEN_TWO.badge)}</text>`,
    `<rect x="${page.x}" y="${page.y + 128}" width="190" height="96" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    fuelCell(palette, { x: page.x + 95, y: page.y + 164, size: 1.15 }),
    `<text x="${page.x + 95}" y="${page.y + 210}" text-anchor="middle" font-family="${SANS}" font-size="13" fill="${palette.textMuted}">fuel cell</text>`,
    `<rect x="${addButton.x}" y="${addButton.y}" width="${addButton.width}" height="${addButton.height}" rx="22" fill="${palette.orange}" fill-opacity="0.12" stroke="${palette.orange}" stroke-opacity="0.7"/>`,
    `<text x="${addButton.x + addButton.width / 2}" y="${addButton.y + 28}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${palette.text}">Add a fuel cell</text>`,
    `<circle ${styled(ring)} cx="${clickAt.x}" cy="${clickAt.y}" r="17" fill="none" stroke="${palette.orangeLight}" stroke-width="2.4"/>`,
    `<g ${styled(drawerOpen)}><rect x="${drawer.x}" y="${drawer.y}" width="${drawer.width}" height="${drawer.height}" rx="10" fill="${palette.deep}" stroke="${palette.panelBorder}"/>`,
    `<text x="${drawer.x + 18}" y="${drawer.y + 36}" font-family="${SANS}" font-size="21" font-weight="700" fill="${palette.text}">${escapeXml(SCREEN_TWO.drawer)}</text>`,
    `<text x="${drawer.x + 18}" y="${drawer.y + 70}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">no items</text></g>`,
    `<rect ${styled(drawerLit)} x="${drawer.x}" y="${drawer.y}" width="${drawer.width}" height="${drawer.height}" rx="10" fill="none" stroke="${palette.textMuted}" stroke-width="1.6" stroke-dasharray="5 5"/>`,
  ].join('');

  // The terminal and the events one wait returned
  const terminal = { x: 712, y: 54, width: 452, height: 258 };
  const terminalMarkup = terminalWindow(palette, terminal, 'rocket-state mcp', ['> wait_for_event']);
  const rows = CLICK.map((event, index) => {
    const isCart = event.type === 'zustand/Cart';
    const y = terminal.y + 112 + index * 64;
    const at = isCart ? 2.55 : 0.75;
    const shown = move(`row-${index}`, [[at, 'opacity:0'], [at + 0.25, 'opacity:1']]);
    const change = (event.changes ?? [])[0];
    const changeText = change === undefined ? '' : `${'before' in change ? '' : '+ '}${change.path} ${'before' in change ? `${JSON.stringify(change.before)} → ` : ''}${JSON.stringify(change.after)}`;
    return [
      `<g ${styled(shown)}>`,
      isCart ? `<rect x="${terminal.x + 16}" y="${y - 26}" width="${terminal.width - 32}" height="58" rx="8" fill="${palette.orange}" fill-opacity="0.1" stroke="${palette.orange}" stroke-opacity="0.55"/>` : '',
      `<text x="${terminal.x + 30}" y="${y}" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(event.type)}</text>`,
      `<text x="${terminal.x + terminal.width - 30}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="15" fill="${palette.codeAccent}">${escapeXml(event.action?.type ?? '')}</text>`,
      `<text x="${terminal.x + 30}" y="${y + 22}" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">${escapeXml(changeText)}</text>`,
      '</g>',
    ].join('');
  });

  // The orbit, and the two stores of the same name on it
  const orbit = { cx: 600, cy: 500, rx: 250, ry: 58 };
  const dark: Point = pointOn(orbit, Math.PI * 0.9);
  const lit: Point = pointOn(orbit, Math.PI * 0.1);
  const darkSatellite = satellite(palette, dark, 'Cart', { below: true });
  const litSatellite = satellite(palette, lit, 'Cart', { below: true, glowId });
  const litOn = move('lit', [[1.55, 'opacity:0'], [1.75, 'opacity:1']]);
  const toLit = move('to-lit', [
    [1.05, 'transform:translate(0px,0px);opacity:0'],
    [1.1, 'transform:translate(0px,0px);opacity:1'],
    [1.6, `${offsetTo(clickAt, lit)};opacity:1`],
    [1.7, `${offsetTo(clickAt, lit)};opacity:0`],
  ]);
  const rowPoint: Point = { x: terminal.x + 24, y: terminal.y + 112 + CLICK.findIndex((event) => event.type === 'zustand/Cart') * 64 - 6 };
  const toTerminal = move('to-terminal', [
    [1.75, 'transform:translate(0px,0px);opacity:0'],
    [1.8, 'transform:translate(0px,0px);opacity:1'],
    [2.5, `${offsetTo(lit, rowPoint)};opacity:1`],
    [2.6, `${offsetTo(lit, rowPoint)};opacity:0`],
  ]);
  const steadyReport = move('report-line', [[2.5, 'opacity:0'], [2.9, 'opacity:0.75']]);
  const drawerLine = move('drawer-line', [[3.3, 'stroke-dasharray:4 6;opacity:0'], [3.9, 'stroke-dasharray:4 6;opacity:1']]);
  const darkNote = move('dark-note', [[3.6, 'opacity:0'], [4.1, 'opacity:1']]);
  const litNote = move('lit-note', [[2.6, 'opacity:0'], [3.0, 'opacity:1']]);
  const orbitMarkup = [
    orbitPath(palette, orbit),
    `<line ${styled(steadyReport)} x1="${lit.x}" y1="${lit.y}" x2="${rowPoint.x}" y2="${rowPoint.y}" stroke="${palette.orange}" stroke-width="1.8"/>`,
    `<line ${styled(drawerLine)} x1="${dark.x}" y1="${dark.y}" x2="${drawer.x + 60}" y2="${drawer.y + drawer.height}" stroke="${palette.textMuted}" stroke-width="1.6"/>`,
    darkSatellite.dot,
    `<g opacity="0.55">${darkSatellite.label}</g>`,
    litSatellite.dot,
    litSatellite.label,
    `<g ${styled(litOn)}><circle cx="${lit.x}" cy="${lit.y}" r="34" fill="url(#${glowId})"/><circle cx="${lit.x}" cy="${lit.y}" r="12" fill="${palette.orange}"/><circle cx="${lit.x}" cy="${lit.y}" r="4.5" fill="${palette.sky}"/></g>`,
    `<text ${styled(litNote)} x="${lit.x}" y="${lit.y + 58}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.orangeLight}">written: items[0]</text>`,
    `<text ${styled(darkNote)} x="${dark.x}" y="${dark.y + 58}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">read by the drawer</text>`,
    `<g ${styled(toLit)}><circle cx="${clickAt.x}" cy="${clickAt.y}" r="13" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${clickAt.x}" cy="${clickAt.y}" r="6" fill="${palette.orangeLight}"/></g>`,
    `<g ${styled(toTerminal)}><circle cx="${lit.x}" cy="${lit.y}" r="12" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${lit.x}" cy="${lit.y}" r="5.5" fill="${palette.orange}"/></g>`,
  ].join('');

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 640, y: 520, radius: 520, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [pageMarkup, terminalMarkup, ...rows, orbitMarkup],
  });
}
