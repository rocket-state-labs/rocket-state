import { libraryTile, offsetTo, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CAPTURE, MOVE_TO_CART, sourceOf } from './story.ts';

/**
 * The cover of "Keep Your State Library. Give Your AI Superpowers.": one app keeps its libraries,
 * and one client still reads all of them in one place. The shop at the left with its "Move to
 * cart" button, its three stores in the middle (the Redux store and the Zustand store it already
 * had, and the new pod), and the server's terminal at the right. In about five seconds: the click,
 * a pulse to each store in the order the code ran them, each store sends its event on, and the
 * events land as rows of one list. At rest: the three stores, the four rows lit, the lines that
 * joined them steady.
 */
const PREFIX = 'keep';
const palette = NIGHT_PALETTE;

interface Station {
  source: string;
  label: string;
  detail: string;
  initials: string;
  isNew: boolean;
}

/** The stores, in the order the click wrote to them: the source and label of each event's type. */
const STATIONS: Station[] = MOVE_TO_CART.filter((event) => sourceOf(event) !== 'satellite').map((event) => {
  const source = sourceOf(event);
  const label = event.type.slice(source.length + 1);
  if (source === 'pod') return { source, label, detail: 'a pod, new', initials: 'RS', isNew: true };
  if (source === 'redux') return { source, label, detail: 'Redux Toolkit', initials: 'RTK', isNew: false };
  return { source, label, detail: 'Zustand', initials: 'Z', isNew: false };
});

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const styled = (motion: Motion) => `class="${motion.className}" style="${motion.rest}"`;

  // The shop, and its button
  const app = String((CAPTURE.runs.pod.calls[0]?.result as { app?: string } | undefined)?.app ?? '');
  const shop = browserWindow(palette, { x: 36, y: 150, width: 320, height: 290 }, 'localhost/shop', app);
  const { page } = shop;
  const button = { x: page.x, y: page.y + 150, width: page.width, height: 46 };
  const clickAt: Point = { x: button.x + button.width - 52, y: button.y + button.height / 2 };
  // Where the click leaves the page for each store
  const leaves: Point = { x: shop.page.x + shop.page.width + 20, y: button.y + button.height / 2 };
  const pressed = move('pressed', [[0.25, 'opacity:0'], [0.45, 'opacity:1'], [1.4, 'opacity:1'], [2.0, 'opacity:0.35']]);
  const ring = move('ring', [[0.2, 'opacity:0'], [0.4, 'opacity:1'], [1.6, 'opacity:0.55']]);
  const savedRow = move('saved-row', [[0.9, 'opacity:1'], [1.3, 'opacity:0.25']]);
  const shopMarkup = [
    shop.markup,
    `<text x="${page.x}" y="${page.y + 58}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">SAVED FOR LATER</text>`,
    `<g ${styled(savedRow)}><rect x="${page.x}" y="${page.y + 74}" width="${page.width}" height="52" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${page.x + 18}" y="${page.y + 106}" font-family="${MONO}" font-size="16" fill="${palette.text}">fuel-cell</text></g>`,
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="23" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<rect ${styled(pressed)} x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="23" fill="${palette.orange}" fill-opacity="0.16" stroke="${palette.orange}" stroke-width="1.6"/>`,
    `<text x="${button.x + button.width / 2}" y="${button.y + 29}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${palette.text}">Move to cart</text>`,
    `<circle ${styled(ring)} cx="${clickAt.x}" cy="${clickAt.y}" r="24" fill="none" stroke="${palette.orangeLight}" stroke-width="2.4"/>`,
  ].join('');

  // The three stores, top to bottom in the order the click wrote to them
  const card = { x: 444, width: 268, height: 82 };
  const cardYs = [124, 254, 384];
  const stationMarkup: string[] = [];
  const intoStore: Point[] = [];
  const outOfStore: Point[] = [];
  STATIONS.forEach((station, index) => {
    const y = cardYs[index];
    const stroke = station.isNew ? `stroke="${palette.orange}" stroke-opacity="0.7" stroke-dasharray="6 5"` : `stroke="${palette.panelBorder}"`;
    intoStore.push({ x: card.x, y: y + card.height / 2 });
    outOfStore.push({ x: card.x + card.width, y: y + card.height / 2 });
    const flash = move(`flash-${index}`, [
      [1.25 + index * 0.6, 'opacity:0'],
      [1.4 + index * 0.6, 'opacity:1'],
      [2.3 + index * 0.6, 'opacity:0'],
    ]);
    stationMarkup.push(
      `<rect x="${card.x}" y="${y}" width="${card.width}" height="${card.height}" rx="14" fill="${palette.panel}" ${stroke}/>`,
      `<rect ${styled(flash)} x="${card.x}" y="${y}" width="${card.width}" height="${card.height}" rx="14" fill="${palette.orange}" fill-opacity="0.12" stroke="${palette.orange}" stroke-width="2"/>`,
      libraryTile(palette, { x: card.x + 42, y: y + card.height / 2 }, station.initials, 44),
      `<text x="${card.x + 80}" y="${y + 37}" font-family="${SANS}" font-size="21" font-weight="700" fill="${palette.text}">${escapeXml(station.label)}</text>`,
      `<text x="${card.x + 80}" y="${y + 60}" font-family="${MONO}" font-size="14" fill="${station.isNew ? palette.orangeLight : palette.textMuted}">${escapeXml(station.detail)}</text>`,
    );
  });

  // The server's terminal, and the rows its one answer holds
  const terminal = { x: 800, y: 96, width: 364, height: 410 };
  const terminalMarkup = terminalWindow(palette, terminal, 'npx rocket-state mcp', ['> wait_for_event']);
  const rowTop = terminal.y + 92;
  const rowStep = 70;
  const rowMarkup: string[] = [];
  const rowPoints: Point[] = [];
  MOVE_TO_CART.forEach((event, index) => {
    const y = rowTop + index * rowStep;
    rowPoints.push({ x: terminal.x + 24, y: y + 14 });
    const lands = (() => {
      const station = STATIONS.findIndex((candidate) => event.type === `${candidate.source}/${candidate.label}`);
      // A reaction lands right after the write that woke it
      const after = station === -1 ? 0.3 : 0;
      const from = station === -1 ? 0 : station;
      return 2.2 + from * 0.6 + after;
    })();
    const row = move(`row-${index}`, [[lands, 'opacity:0'], [lands + 0.25, 'opacity:1']]);
    const cause = (event as { origin?: string }).origin ?? event.action?.type ?? `woken by ${((event as { triggeredBy?: string[] }).triggeredBy ?? []).join(', ')}`;
    rowMarkup.push(
      `<g ${styled(row)}>`,
      `<circle cx="${terminal.x + 30}" cy="${y + 14}" r="6" fill="${palette.orange}"/>`,
      `<text x="${terminal.x + 50}" y="${y + 20}" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(event.type)}</text>`,
      `<text x="${terminal.x + 50}" y="${y + 44}" font-family="${MONO}" font-size="14" fill="${palette.codeAccent}">${escapeXml(cause)}</text>`,
      `<text x="${terminal.x + terminal.width - 20}" y="${y + 20}" text-anchor="end" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${event.msSinceSessionStart} ms</text>`,
      '</g>',
    );
  });
  const spine = `<line x1="${terminal.x + 30}" x2="${terminal.x + 30}" y1="${rowTop + 14}" y2="${rowTop + 14 + rowStep * (MOVE_TO_CART.length - 1)}" stroke="${palette.panelBorder}" stroke-width="2"/>`;

  // The lines: from the click to each store, and from each store to the list
  const lineMarkup: string[] = [];
  const pulseMarkup: string[] = [];
  STATIONS.forEach((station, index) => {
    const start = 0.55 + index * 0.6;
    const toStore = move(`to-store-${index}`, [
      [start, 'transform:translate(0px,0px);opacity:0'],
      [start + 0.05, 'transform:translate(0px,0px);opacity:1'],
      [start + 0.7, `${offsetTo(leaves, intoStore[index])};opacity:1`],
      [start + 0.8, `${offsetTo(leaves, intoStore[index])};opacity:0`],
    ]);
    const rowIndex = MOVE_TO_CART.findIndex((event) => event.type === `${station.source}/${station.label}`);
    const target = rowPoints[rowIndex];
    const toList = move(`to-list-${index}`, [
      [start + 0.85, 'transform:translate(0px,0px);opacity:0'],
      [start + 0.9, 'transform:translate(0px,0px);opacity:1'],
      [start + 1.6, `${offsetTo(outOfStore[index], target)};opacity:1`],
      [start + 1.7, `${offsetTo(outOfStore[index], target)};opacity:0`],
    ]);
    const steady = move(`steady-${index}`, [[start + 1.6, 'opacity:0.12'], [start + 2.1, 'opacity:0.6']]);
    lineMarkup.push(
      `<path d="M${leaves.x} ${leaves.y}L${intoStore[index].x} ${intoStore[index].y}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round"/>`,
      `<path ${styled(steady)} d="M${outOfStore[index].x} ${outOfStore[index].y}L${target.x - 8} ${target.y}" fill="none" stroke="${palette.orange}" stroke-width="1.8"/>`,
    );
    pulseMarkup.push(
      `<g ${styled(toStore)}><circle cx="${leaves.x}" cy="${leaves.y}" r="14" fill="${palette.orange}" fill-opacity="0.22"/><circle cx="${leaves.x}" cy="${leaves.y}" r="6" fill="${palette.orangeLight}"/></g>`,
      `<g ${styled(toList)}><circle cx="${outOfStore[index].x}" cy="${outOfStore[index].y}" r="12" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${outOfStore[index].x}" cy="${outOfStore[index].y}" r="5.5" fill="${palette.orange}"/></g>`,
    );
  });

  const summary = move('summary', [[3.9, 'opacity:0'], [4.5, 'opacity:1']]);
  const summaryMarkup = `<text ${styled(summary)} x="${terminal.x + 24}" y="${terminal.y + terminal.height - 24}" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">one click · ${MOVE_TO_CART.length} events · one list</text>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 330, radius: 520, strength: 0.26 },
    horizon: { x: 420, y: 1210, radius: 680, turn: 0.9 },
    motions,
    layers: [...lineMarkup, shopMarkup, ...stationMarkup, terminalMarkup, spine, ...rowMarkup, summaryMarkup, ...pulseMarkup],
  });
}
