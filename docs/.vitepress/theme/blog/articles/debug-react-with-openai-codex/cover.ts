import { offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Frame, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CATEGORY_EVENT, FILTERS_BEFORE, INVESTIGATION, LISTED, resultsOf, TICK_EVENT } from './story.ts';

const [STATUS] = resultsOf<{ app: string }>(INVESTIGATION, 'status');

/**
 * The cover of "How to Debug React Applications With OpenAI Codex": a click leaves a trail in the
 * state that can be read, and the trail shows the one value that vanished. The product list at
 * the left, Codex's terminal at the right, the server on an orbit between. In about six seconds:
 * Fuel is chosen and the list shortens, its event reaches the terminal; "In stock only" is ticked
 * and the list fills with other categories, its event arrives with the category's `before` and no
 * `after`, which lights orange, and the filters' state is shown without it. At rest: the mixed list,
 * the orange line, the state.
 */
const PREFIX = 'codex';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Frame[]): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const moving = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The list: a category menu, the checkbox, and the products it shows
  const shop = browserWindow(palette, { x: 48, y: 70, width: 480, height: 352 }, 'localhost:5173', STATUS.app);
  const { page } = shop;
  const menu = { x: page.x, y: page.y + 36, width: 170, height: 40 };
  const box = { x: page.x + 196, y: page.y + 47, size: 20 };
  const menuAll = move('menu-all', [[0.5, 'opacity:1'], [0.6, 'opacity:0']]);
  const menuFuel = move('menu-fuel', [[0.5, 'opacity:0'], [0.6, 'opacity:1']]);
  const menuText = (text: string, motion: Motion) =>
    moving(motion, `<text x="${menu.x + 16}" y="${menu.y + 26}" font-family="${SANS}" font-size="17" fill="${palette.text}">${escapeXml(text)}</text>`);
  const ticked = move('ticked', [[2.45, 'opacity:0'], [2.55, 'opacity:1']]);
  const controls = [
    `<rect x="${menu.x}" y="${menu.y}" width="${menu.width}" height="${menu.height}" rx="8" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    menuText('Category: All ▾', menuAll),
    menuText('Category: Fuel ▾', menuFuel),
    `<rect x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" rx="4" fill="${palette.panelBar}" stroke="${palette.textMuted}" stroke-width="1.5"/>`,
    moving(ticked, `<rect x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" rx="4" fill="${palette.orange}"/><path d="M${box.x + 5} ${box.y + 10.5}l3.5 3.5 6.5-7.5" fill="none" stroke="${palette.sky}" stroke-width="2.4" stroke-linecap="round"/>`),
    `<text x="${box.x + 32}" y="${box.y + 16}" font-family="${SANS}" font-size="17" fill="${palette.text}">In stock only</text>`,
  ].join('');
  const rowsOf = (names: string[], isOther: (name: string) => boolean) =>
    names
      .map((name, index) => {
        const y = page.y + 108 + index * 46;
        const colour = isOther(name) ? palette.orangeLight : palette.text;
        return `<rect x="${page.x}" y="${y}" width="${page.width}" height="38" rx="8" fill="${palette.panelBar}"${isOther(name) ? ` stroke="${palette.orange}" stroke-opacity="0.7"` : ''}/><text x="${page.x + 16}" y="${y + 25}" font-family="${SANS}" font-size="17" fill="${colour}">${escapeXml(name)}</text>`;
      })
      .join('');
  const fuelRows = move('rows-fuel', [[0.55, 'opacity:0'], [0.75, 'opacity:1'], [2.5, 'opacity:1'], [2.6, 'opacity:0']]);
  const tickedRows = move('rows-ticked', [[2.55, 'opacity:0'], [2.8, 'opacity:1']]);

  // The server on its orbit, and the two reports travelling to the terminal
  const orbit = { cx: 600, cy: 440, rx: 470, ry: 96 };
  const serverAt = pointOn(orbit, Math.PI * 0.5);
  const server = satellite(palette, serverAt, 'rocket-state mcp');
  const fromList: Point = { x: page.x + page.width - 40, y: shop.page.y + shop.page.height + 30 };
  const toTerminal: Point = { x: 760, y: 392 };
  const report = (name: string, startAt: number) => {
    const motion = move(name, [
      [startAt, `${offsetTo(fromList, fromList)};opacity:0`],
      [startAt + 0.1, `${offsetTo(fromList, fromList)};opacity:1`],
      [startAt + 0.5, `${offsetTo(fromList, serverAt)};opacity:1`],
      [startAt + 0.9, `${offsetTo(fromList, toTerminal)};opacity:1`],
      [startAt + 1.0, `${offsetTo(fromList, toTerminal)};opacity:0`],
    ]);
    return moving(motion, `<circle cx="${fromList.x}" cy="${fromList.y}" r="15" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${fromList.x}" cy="${fromList.y}" r="6.5" fill="${palette.orangeLight}"/>`);
  };

  // Codex's terminal: what each event changed, the vanished category lit
  const terminalBox = { x: 690, y: 70, width: 462, height: 300 };
  const terminal = terminalWindow(palette, terminalBox, 'codex', ['$ wait_for_event { detail: "changes" }']);
  const chosen = CATEGORY_EVENT.changes?.[0];
  const flipped = TICK_EVENT.changes?.find((change) => 'after' in change && 'before' in change);
  const removed = TICK_EVENT.changes?.find((change) => !('after' in change));
  const lineAt = (index: number) => ({ x: terminalBox.x + 22, y: terminalBox.y + 108 + index * 58 });
  const terminalLine = (index: number, path: string, value: string, colour: string, motion: Motion) => {
    const at = lineAt(index);
    return moving(
      motion,
      `<text x="${at.x}" y="${at.y}" font-family="${MONO}" font-size="15" fill="${colour}" xml:space="preserve">${escapeXml(path)}</text><text x="${at.x + 18}" y="${at.y + 20}" font-family="${MONO}" font-size="15" fill="${colour}">${escapeXml(value)}</text>`,
    );
  };
  const first = move('line-1', [[1.55, 'opacity:0'], [1.75, 'opacity:1']]);
  const second = move('line-2', [[3.45, 'opacity:0'], [3.65, 'opacity:1']]);
  const third = move('line-3', [[3.6, 'opacity:0'], [3.8, 'opacity:1']]);
  const thirdLit = move('line-3-lit', [[4.1, 'opacity:0'], [4.4, 'opacity:1']]);
  const litBar = moving(
    thirdLit,
    `<rect x="${terminalBox.x + 1}" y="${lineAt(2).y - 22}" width="${terminalBox.width - 2}" height="54" fill="${palette.orange}" fill-opacity="0.13"/><rect x="${terminalBox.x + 1}" y="${lineAt(2).y - 22}" width="3" height="54" fill="${palette.orange}"/>`,
  );
  const lines = [
    terminalLine(0, chosen?.path ?? '', `after: ${JSON.stringify(chosen?.after)}`, palette.textMuted, first),
    terminalLine(1, flipped?.path ?? '', `${JSON.stringify(flipped?.before)} → ${JSON.stringify(flipped?.after)}`, palette.textMuted, second),
    terminalLine(2, removed?.path ?? '', `before: ${JSON.stringify(removed?.before)}  (no after)`, palette.orangeLight, third),
  ];

  // The filters' state, without the category
  const pill = { x: 600, y: 590 };
  const state = move('state', [[4.5, 'opacity:0'], [5.0, 'opacity:1']]);
  const stateText = `Catalog.filters  ${JSON.stringify(FILTERS_BEFORE.state).replace(/":/g, '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`;
  const pillWidth = stateText.length * 10.2 + 40;
  const pillMarkup = moving(
    state,
    `<rect x="${pill.x - pillWidth / 2}" y="${pill.y - 22}" width="${pillWidth}" height="40" rx="20" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="1.6"/><text x="${pill.x}" y="${pill.y + 4}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(stateText)}</text>`,
  );

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 620, radius: 520, strength: 0.3 },
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      shop.markup,
      controls,
      moving(fuelRows, rowsOf(LISTED.fuel, () => false)),
      moving(tickedRows, rowsOf(LISTED.ticked, (name) => !LISTED.fuel.includes(name))),
      terminal,
      litBar,
      ...lines,
      server.dot,
      server.label,
      report('report-1', 0.7),
      report('report-2', 2.6),
      pillMarkup,
    ],
  });
}
