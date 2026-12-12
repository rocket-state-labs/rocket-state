import { beam, offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Frame, type Motion } from '../../covers/timing.ts';
import { browserWindow, editorWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { BEFORE_CALLS, BROKE, FIXED, pageLine, TOTAL_AFTER, TOTAL_BEFORE, totalChange } from './story.ts';

/**
 * The cover of "How to Debug React Applications With Claude Code and MCP": one command connects
 * the server, a click leaves an event, and the event explains the wrong number. At the left the
 * command in a terminal and the cart's `add` in an editor; at the right the cart page of the
 * recorded session; the server on an orbit below. In about six seconds: the command is typed and
 * the server lights; "Add helmet" is clicked and its event (from the recorded session) unfolds,
 * the total going from 3600 to 6500; a beam lights the line that ignored the coupon, which changes;
 * the page reloads at the right total. At rest: the event before and after, the changed line, the
 * right total.
 */
const PREFIX = 'cc';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Frame[]): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const moving = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;
  const glowId = `${PREFIX}-sat-glow`;

  // The command, typed in two strokes
  const terminalBox = { x: 40, y: 56, width: 560, height: 126 };
  const terminal = terminalWindow(palette, terminalBox, 'terminal', []);
  const commandLines = ['$ claude mcp add rocket-state \\', '    -- npx rocket-state mcp'];
  const typed = commandLines.map((line, index) => {
    const motion = move(`typed-${index}`, [[0.15 + index * 0.45, 'opacity:0'], [0.35 + index * 0.45, 'opacity:1']]);
    return moving(
      motion,
      `<text x="${terminalBox.x + 22}" y="${terminalBox.y + 72 + index * 30}" font-family="${MONO}" font-size="19" fill="${index === 0 ? palette.text : palette.textMuted}" xml:space="preserve">${escapeXml(line)}</text>`,
    );
  });

  // The cart's add, in an editor: the line that ignored the coupon, then the line that does not
  const editorBox = { x: 40, y: 212, width: 600, height: 132 };
  const editor = editorWindow(palette, editorBox, 'cartStore.ts', ['const items = [...cart.items, line];', ''], 28);
  const fixedRow = editor.rowOf(1);
  const lineAt = { x: fixedRow.x + 49, y: fixedRow.y + fixedRow.height * 0.68 };
  const oldLine = move('old-line', [[3.9, 'opacity:1'], [4.2, 'opacity:0']]);
  const newLine = move('new-line', [[4.1, 'opacity:0'], [4.4, 'opacity:1']]);
  const codeLine = (text: string, colour: string) =>
    `<text x="${lineAt.x}" y="${lineAt.y}" font-family="${MONO}" font-size="15" fill="${colour}" xml:space="preserve">${escapeXml(text)}</text>`;
  const rowLit = move('row-lit', [[3.5, 'opacity:0'], [3.8, 'opacity:1']]);
  const rowMarkup = `<rect x="${fixedRow.x}" y="${fixedRow.y}" width="${fixedRow.width}" height="${fixedRow.height}" fill="${palette.orange}" fill-opacity="0.13"/><rect x="${fixedRow.x}" y="${fixedRow.y}" width="3" height="${fixedRow.height}" fill="${palette.orange}"/>`;

  // The page of the recorded session, and the total it showed before and after the fix
  const shop = browserWindow(palette, { x: 700, y: 56, width: 460, height: 288 }, '127.0.0.1:5199', 'Orbit Supply');
  const { page } = shop;
  const buttons = ['Add fuel cell', 'Add helmet', 'Apply ORBIT10'];
  const buttonWidth = (page.width - 16) / 3;
  const helmetAt: Point = { x: page.x + buttonWidth * 1.5 + 8, y: page.y + 58 };
  const pressed = move('press', [[1.55, 'opacity:0'], [1.65, 'opacity:0.6'], [2.0, 'opacity:0']]);
  const buttonMarkup = buttons
    .map((label, index) => {
      const x = page.x + index * (buttonWidth + 8);
      const press = index === 1 ? moving(pressed, `<rect x="${x}" y="${page.y + 40}" width="${buttonWidth}" height="36" rx="8" fill="${palette.orange}"/>`) : '';
      return `<rect x="${x}" y="${page.y + 40}" width="${buttonWidth}" height="36" rx="8" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>${press}<text x="${x + buttonWidth / 2}" y="${page.y + 63}" text-anchor="middle" font-family="${SANS}" font-size="14" fill="${palette.text}">${escapeXml(label)}</text>`;
    })
    .join('');
  const items = pageLine(BEFORE_CALLS, 'Items');
  const coupon = pageLine(BEFORE_CALLS, 'ORBIT10');
  const pageText = [
    `<text x="${page.x}" y="${page.y + 112}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">${escapeXml(items)}</text>`,
    `<text x="${page.x + 120}" y="${page.y + 112}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">${escapeXml(coupon)}</text>`,
  ].join('');
  const totalOld = move('total-old', [[4.5, 'opacity:1'], [4.7, 'opacity:0']]);
  const totalNew = move('total-new', [[4.8, 'opacity:0'], [5.1, 'opacity:1']]);
  const total = (text: string, colour: string) =>
    `<text x="${page.x}" y="${page.y + 168}" font-family="${SANS}" font-size="40" font-weight="700" fill="${colour}">${escapeXml(text)}</text>`;
  const pointerFrom: Point = { x: helmetAt.x + 80, y: helmetAt.y + 120 };
  const pointer = move('pointer', [
    [0.9, `${offsetTo(pointerFrom, pointerFrom)};opacity:0`],
    [1.05, `${offsetTo(pointerFrom, pointerFrom)};opacity:1`],
    [1.55, `${offsetTo(pointerFrom, { x: helmetAt.x + 12, y: helmetAt.y + 4 })};opacity:1`],
    [2.1, `${offsetTo(pointerFrom, { x: helmetAt.x + 12, y: helmetAt.y + 4 })};opacity:0`],
  ]);
  const pointerShape = `<path d="M${pointerFrom.x} ${pointerFrom.y}l0 24l6.5-6l4.5 10l4-2l-4.5-9.5l9-0.5z" fill="${palette.text}" stroke="${palette.sky}" stroke-width="1.5" stroke-linejoin="round"/>`;

  // The server, a satellite on the orbit over the world
  const orbit = { cx: 600, cy: 520, rx: 560, ry: 70 };
  const serverAt = pointOn(orbit, Math.PI * 0.56);
  const server = satellite(palette, serverAt, 'rocket-state mcp', { below: true, glowId });
  const serverLit = move('server', [[1.05, 'opacity:0'], [1.3, 'opacity:1']]);
  const fromCommand: Point = { x: terminalBox.x + 300, y: terminalBox.y + terminalBox.height };
  const connect = beam(palette, fromCommand, serverAt);
  const connectDrawn = move('connect', [[0.7, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [1.15, 'stroke-dasharray:100 100;stroke-dashoffset:0'], [1.5, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:1'], [2.0, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:0.35']]);
  const drawnWith = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);

  // The click's report, travelling from the page to the server
  const pageFoot: Point = { x: helmetAt.x, y: page.y + page.height + 16 };
  const report = move('report', [
    [1.7, `${offsetTo(pageFoot, pageFoot)};opacity:0`],
    [1.8, `${offsetTo(pageFoot, pageFoot)};opacity:1`],
    [2.35, `${offsetTo(pageFoot, serverAt)};opacity:1`],
    [2.45, `${offsetTo(pageFoot, serverAt)};opacity:0`],
  ]);
  const pulse = `<circle cx="${pageFoot.x}" cy="${pageFoot.y}" r="14" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${pageFoot.x}" cy="${pageFoot.y}" r="6" fill="${palette.orangeLight}"/>`;

  // The event of the recorded session, before the fix and after it
  const card = { x: serverAt.x + 70, y: 396, width: 400, height: 118 };
  const [brokeFrom, brokeTo] = totalChange(BROKE);
  const [fixedFrom, fixedTo] = totalChange(FIXED);
  const cardOpen = move('card', [[2.4, 'opacity:0'], [2.8, 'opacity:1']]);
  const brokeLit = move('broke', [[2.8, 'fill-opacity:1'], [4.6, 'fill-opacity:1'], [5.0, 'fill-opacity:0.55']]);
  const fixedShown = move('fixed', [[4.9, 'opacity:0'], [5.3, 'opacity:1']]);
  const cardMarkup = [
    `<rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="12" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="1.6"/>`,
    `<text x="${card.x + 20}" y="${card.y + 32}" font-family="${SANS}" font-size="21" font-weight="700" fill="${palette.text}">${escapeXml(BROKE.action?.type ?? '')}</text>`,
    `<text x="${card.x + card.width - 20}" y="${card.y + 32}" text-anchor="end" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${escapeXml(BROKE.type)}</text>`,
    `<text class="${brokeLit.className}" style="${brokeLit.rest}" x="${card.x + 20}" y="${card.y + 68}" font-family="${MONO}" font-size="17" fill="${palette.orangeLight}" xml:space="preserve">before  totalCents ${brokeFrom} → ${brokeTo}</text>`,
    moving(fixedShown, `<text x="${card.x + 20}" y="${card.y + 98}" font-family="${MONO}" font-size="17" fill="${palette.text}" xml:space="preserve">after   totalCents ${fixedFrom} → ${fixedTo}</text>`),
  ].join('');

  // The beam from the event to the line of code that wrote it
  const toLine: Point = { x: editorBox.x + editorBox.width, y: fixedRow.y + fixedRow.height / 2 };
  const ray = beam(palette, { x: card.x, y: card.y + 62 }, toLine);
  const rayDrawn = move('ray', [[3.1, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [3.6, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: serverAt.x, y: 640, radius: 520, strength: 0.34 },
    horizon: { x: 600, y: 1230, radius: 700, turn: 3.4 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      drawnWith(connect.soft, connectDrawn),
      drawnWith(connect.bright, connectDrawn),
      terminal,
      ...typed,
      editor.markup,
      moving(rowLit, rowMarkup),
      moving(oldLine, codeLine('return { items, totalCents: sumCents(items) };', palette.textMuted)),
      moving(newLine, codeLine('return { items, totalCents: priced(items, cart.coupon) };', palette.text)),
      shop.markup,
      buttonMarkup,
      pageText,
      moving(totalOld, total(TOTAL_BEFORE, palette.text)),
      moving(totalNew, total(TOTAL_AFTER, palette.text)),
      drawnWith(ray.soft, rayDrawn),
      drawnWith(ray.bright, rayDrawn),
      server.dot,
      moving(serverLit, `<circle cx="${serverAt.x}" cy="${serverAt.y}" r="34" fill="url(#${glowId})"/><circle cx="${serverAt.x}" cy="${serverAt.y}" r="11" fill="${palette.orange}"/><circle cx="${serverAt.x}" cy="${serverAt.y}" r="4.5" fill="${palette.sky}"/>`),
      server.label,
      moving(report, pulse),
      moving(cardOpen, cardMarkup),
      moving(pointer, pointerShape),
    ],
  });
}
