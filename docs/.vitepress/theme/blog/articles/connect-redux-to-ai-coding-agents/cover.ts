import { cart } from '../../covers/glyphs.ts';
import { offsetTo, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CART_ADDED, changeLine } from './story.ts';

/**
 * The cover of "How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents": a click
 * turns into an event an agent can read. The store, `Shop`, is a small planet at the left; its
 * actions travel a lane of middleware gates, the last one the reporter; the server's terminal
 * is up at the right. In about five seconds: the click, the action flies through Toolkit's gates,
 * the reporter's gate lights and sends a pulse up to the terminal while the action reaches the
 * reducers; the event types into the terminal line by line and the planet's total turns. At rest:
 * the gates, the reporter's orange line and the event, all in place.
 */
const PREFIX = 'rdx';
const palette = NIGHT_PALETTE;

const LANE_Y = 430;
const PLANET: Point = { x: 160, y: LANE_Y };
const GATES = [
  { x: 372, name: 'thunk' },
  { x: 492, name: 'immutable' },
  { x: 612, name: 'serializable' },
  { x: 752, name: 'reduxReporter', isReporter: true },
];
const REDUCERS: Point = { x: 990, y: LANE_Y };

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const styled = (motion: Motion) => `class="${motion.className}" style="${motion.rest}"`;
  const label = String((CART_ADDED.type.split('/')[1] ?? ''));
  const total = (CART_ADDED.changes ?? []).find((change) => 'before' in change && 'after' in change);

  // The planet: the store, with its cart and its total
  const ring = move('click', [[0.2, 'opacity:0'], [0.4, 'opacity:1'], [0.9, 'opacity:0']]);
  const totalBefore = move('total-before', [[3.0, 'opacity:1'], [3.2, 'opacity:0']]);
  const totalAfter = move('total-after', [[3.0, 'opacity:0'], [3.3, 'opacity:1']]);
  const planet = [
    `<circle cx="${PLANET.x}" cy="${PLANET.y}" r="112" fill="${palette.orange}" fill-opacity="0.07"/>`,
    `<circle cx="${PLANET.x}" cy="${PLANET.y}" r="92" fill="${palette.deep}" stroke="${palette.orange}" stroke-opacity="0.75" stroke-width="2"/>`,
    cart(palette, { x: PLANET.x + 2, y: PLANET.y - 26, size: 1.25 }),
    `<text x="${PLANET.x}" y="${PLANET.y + 30}" text-anchor="middle" font-family="${SANS}" font-size="24" font-weight="700" fill="${palette.text}">${escapeXml(label)}</text>`,
    `<text ${styled(totalBefore)} x="${PLANET.x}" y="${PLANET.y + 56}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">total ${escapeXml(String(total?.before ?? ''))}</text>`,
    `<text ${styled(totalAfter)} x="${PLANET.x}" y="${PLANET.y + 56}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.orangeLight}">total ${escapeXml(String(total?.after ?? ''))}</text>`,
    `<g transform="translate(${PLANET.x - 46} ${PLANET.y + 120})"><rect width="92" height="34" rx="17" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="46" y="22" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${palette.text}">Add</text></g>`,
    `<circle ${styled(ring)} cx="${PLANET.x + 24}" cy="${PLANET.y + 137}" r="20" fill="none" stroke="${palette.orangeLight}" stroke-width="2.4"/>`,
  ].join('');

  // The lane, its gates, and the reducers at its end
  const lane = `<line x1="${PLANET.x + 112}" x2="${REDUCERS.x - 44}" y1="${LANE_Y}" y2="${LANE_Y}" stroke="${palette.textFaint}" stroke-opacity="0.5" stroke-width="1.4" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  const passAt = (x: number) => 0.6 + ((x - (PLANET.x + 100)) / (REDUCERS.x - 44 - (PLANET.x + 100))) * 2.4;
  const gates = GATES.map((gate, index) => {
    const at = passAt(gate.x);
    const colour = gate.isReporter ? palette.orange : palette.textMuted;
    const base = gate.isReporter
      ? `<rect x="${gate.x - 15}" y="${LANE_Y - 62}" width="30" height="124" rx="10" fill="${palette.orange}" fill-opacity="0.16" stroke="${palette.orange}" stroke-width="2"/>`
      : `<rect x="${gate.x - 13}" y="${LANE_Y - 54}" width="26" height="108" rx="9" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.6"/>`;
    const flash = move(`gate-${index}`, [
      [at - 0.1, 'opacity:0'],
      [at, 'opacity:1'],
      [at + (gate.isReporter ? 1.2 : 0.4), gate.isReporter ? 'opacity:0.55' : 'opacity:0'],
    ]);
    const glow = `<rect ${styled(flash)} x="${gate.x - 19}" y="${LANE_Y - 66}" width="38" height="132" rx="12" fill="${colour}" fill-opacity="${gate.isReporter ? 0.3 : 0.18}"/>`;
    const name = `<text x="${gate.x}" y="${LANE_Y + 90}" text-anchor="middle" font-family="${MONO}" font-size="${gate.isReporter ? 17 : 14}" fill="${gate.isReporter ? palette.orangeLight : palette.textFaint}">${escapeXml(gate.name)}</text>`;
    return glow + base + name;
  }).join('');
  const reducers = [
    `<rect x="${REDUCERS.x - 44}" y="${LANE_Y - 26}" width="132" height="52" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<text x="${REDUCERS.x + 22}" y="${LANE_Y + 6}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">reducers</text>`,
  ].join('');
  const defaultsNote = `<text x="${GATES[1].x}" y="${LANE_Y - 80}" text-anchor="middle" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">TOOLKIT'S DEFAULTS</text>`;

  // The action, flying the lane
  const start: Point = { x: PLANET.x + 100, y: LANE_Y };
  const comet = move('comet', [
    [0.5, 'transform:translate(0px,0px);opacity:0'],
    [0.6, 'transform:translate(0px,0px);opacity:1'],
    [3.0, `${offsetTo(start, { x: REDUCERS.x - 52, y: LANE_Y })};opacity:1`],
    [3.25, `${offsetTo(start, { x: REDUCERS.x - 40, y: LANE_Y })};opacity:0`],
  ]);
  const cometMarkup = `<g ${styled(comet)}><line x1="${start.x - 70}" x2="${start.x}" y1="${LANE_Y}" y2="${LANE_Y}" stroke="${palette.orangeLight}" stroke-opacity="0.45" stroke-width="5" stroke-linecap="round"/><circle cx="${start.x}" cy="${LANE_Y}" r="13" fill="${palette.orange}" fill-opacity="0.3"/><circle cx="${start.x}" cy="${LANE_Y}" r="7" fill="${palette.orangeLight}"/><text x="${start.x - 6}" y="${LANE_Y - 22}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.text}">${escapeXml(CART_ADDED.action?.type ?? '')}</text></g>`;

  // The terminal, and the reporter's line up to it
  const terminal = { x: 800, y: 46, width: 366, height: 262 };
  const terminalMarkup = terminalWindow(palette, terminal, 'rocket-state mcp', ['> wait_for_event']);
  const reporterGate = GATES[3];
  const lineFrom: Point = { x: reporterGate.x, y: LANE_Y - 66 };
  const lineTo: Point = { x: terminal.x + 40, y: terminal.y + terminal.height };
  const reporterAt = passAt(reporterGate.x);
  const steady = move('steady', [[reporterAt, 'opacity:0'], [reporterAt + 0.6, 'opacity:1']]);
  const pulse = move('pulse', [
    [reporterAt, 'transform:translate(0px,0px);opacity:0'],
    [reporterAt + 0.05, 'transform:translate(0px,0px);opacity:1'],
    [reporterAt + 0.7, `${offsetTo(lineFrom, lineTo)};opacity:1`],
    [reporterAt + 0.8, `${offsetTo(lineFrom, lineTo)};opacity:0`],
  ]);
  const reporterLine = [
    `<line x1="${lineFrom.x}" y1="${lineFrom.y}" x2="${lineTo.x}" y2="${lineTo.y}" stroke="${palette.orange}" stroke-opacity="0.18" stroke-width="2"/>`,
    `<line ${styled(steady)} x1="${lineFrom.x}" y1="${lineFrom.y}" x2="${lineTo.x}" y2="${lineTo.y}" stroke="${palette.orange}" stroke-width="2"/>`,
    `<g ${styled(pulse)}><circle cx="${lineFrom.x}" cy="${lineFrom.y}" r="12" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${lineFrom.x}" cy="${lineFrom.y}" r="5.5" fill="${palette.orange}"/></g>`,
  ].join('');

  // The event, typed in line by line once the pulse lands
  const eventLines: Array<{ text: string; colour: string; size: number }> = [
    { text: CART_ADDED.type, colour: palette.text, size: 19 },
    { text: CART_ADDED.action?.type ?? '', colour: palette.codeAccent, size: 16 },
    ...(CART_ADDED.changes ?? []).map((change) => ({ text: changeLine(change).replace(/ \{.*\}$/, ' {…}'), colour: palette.textMuted, size: 15 })),
  ];
  const landed = reporterAt + 0.75;
  const frameShown = move('card', [[landed - 0.1, 'opacity:0'], [landed + 0.15, 'opacity:1']]);
  const card = [
    `<rect ${styled(frameShown)} x="${terminal.x + 20}" y="${terminal.y + 70}" width="${terminal.width - 40}" height="${eventLines.length * 34 + 22}" rx="10" fill="${palette.orange}" fill-opacity="0.06" stroke="${palette.orange}" stroke-opacity="0.5"/>`,
    ...eventLines.map((line, index) => {
      const shown = move(`line-${index}`, [[landed + index * 0.3, 'opacity:0'], [landed + index * 0.3 + 0.2, 'opacity:1']]);
      return `<text ${styled(shown)} x="${terminal.x + 38}" y="${terminal.y + 104 + index * 34}" font-family="${MONO}" font-size="${line.size}" fill="${line.colour}">${escapeXml(line.text)}</text>`;
    }),
  ].join('');

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 620, y: 470, radius: 560, strength: 0.24 },
    motions,
    layers: [lane, defaultsNote, gates, reducers, planet, terminalMarkup, reporterLine, card, cometMarkup],
  });
}
