import { short } from '../../cover/random.ts';
import { beam, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { callOf } from '../capture.ts';
import { BUGS, ROUNDS, firstEvent } from './story.ts';

/**
 * The cover of "Why Your AI Coding Agent Keeps Failing to Fix the Same Bug": one symptom, five
 * roads to it, one road lit by evidence. A shop whose badge reads 0, five orbits from the badge
 * to the five places a bug can sit. In about six seconds: the agent flies out along three of them
 * in turn and comes back each time to the same 0; then the evidence (the event the server
 * returned) sends an orange pulse down all five, and only the reducer answers, with
 * `changedInPlace`; the agent flies there and the badge reads 1. At rest: the badge at 1, the
 * reducer's orbit lit, the other four dimmed, the agent at the reducer.
 */
const PREFIX = 'samebug';
const palette = NIGHT_PALETTE;

interface Road {
  name: string;
  body: Point;
  control: Point;
}

const HUB: Point = { x: 446, y: 248 };
const BODIES: Array<{ name: string; at: Point }> = [
  { name: 'handler', at: { x: 890, y: 108 } },
  { name: 'action type', at: { x: 960, y: 212 } },
  { name: 'reducer', at: { x: 988, y: 322 } },
  { name: 'state shape', at: { x: 956, y: 432 } },
  { name: 'badge', at: { x: 884, y: 534 } },
];
const ROADS: Road[] = BODIES.map(({ name, at }) => ({
  name,
  body: at,
  control: { x: HUB.x + (at.x - HUB.x) * 0.5, y: (HUB.y + at.y) / 2 - 78 },
}));
const REDUCER = 2;
/** The roads the agent tries before there is evidence, and when: out, a 0, and back. */
const TRIES = [
  { road: 0, out: 0.3 },
  { road: 1, out: 1.45 },
  { road: 4, out: 2.6 },
];

function curveOf(road: Road): string {
  return `M${HUB.x} ${HUB.y}Q${short(road.control.x)} ${short(road.control.y)} ${road.body.x} ${road.body.y}`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-body-glow`;

  // The shop: its name as the server's status gave it, a button, and the badge
  const app = (callOf(BUGS.inPlace.run, 'status').result as { app?: string }).app ?? '';
  const shop = browserWindow(palette, { x: 56, y: 92, width: 440, height: 236 }, 'localhost/shop', app);
  const { page } = shop;
  const button = `<rect x="${page.x}" y="${page.y + 46}" width="150" height="40" rx="9" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${page.x + 75}" y="${page.y + 71}" text-anchor="middle" font-family="${SANS}" font-size="15" fill="${palette.textMuted}">Add to cart</text>`;
  const cartWord = `<text x="${HUB.x - 30}" y="${HUB.y + 8}" text-anchor="end" font-family="${SANS}" font-size="24" font-weight="700" fill="${palette.text}">Cart</text>`;

  // The badge: the bug's 0, then the fix's 1
  const before = BUGS.inPlace.badge;
  const after = ROUNDS[2].badge;
  const badgeLit = move('badge-lit', [[5.45, 'opacity:0'], [5.75, 'opacity:1']]);
  const badgeBefore = move('badge-before', [[5.45, 'opacity:1'], [5.75, 'opacity:0']]);
  const badge = [
    `<circle cx="${HUB.x}" cy="${HUB.y}" r="20" fill="${palette.text}"/>`,
    `<text class="${badgeBefore.className}" style="${badgeBefore.rest}" x="${HUB.x}" y="${HUB.y + 7}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="800" fill="${palette.sky}">${escapeXml(before)}</text>`,
    `<g class="${badgeLit.className}" style="${badgeLit.rest}"><circle cx="${HUB.x}" cy="${HUB.y}" r="20" fill="${palette.orange}"/><text x="${HUB.x}" y="${HUB.y + 7}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="800" fill="${palette.sky}">${escapeXml(after)}</text></g>`,
  ].join('');

  // The five roads, faint, dimmer once the evidence has named one
  const roadsDim = move('roads-dim', [[4.5, 'opacity:1'], [5.0, 'opacity:0.45']]);
  const roads = `<g class="${roadsDim.className}" style="${roadsDim.rest}">${ROADS.map(
    (road) =>
      `<path d="${curveOf(road)}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.7" stroke-width="1.5" stroke-dasharray="1.5 7" stroke-linecap="round"/>`,
  ).join('')}</g>`;
  const bodies = ROADS.map((road, index) => {
    const isReducer = index === REDUCER;
    const ring = `<circle cx="${road.body.x}" cy="${road.body.y}" r="15" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${road.body.x}" cy="${road.body.y}" r="5" fill="${palette.textMuted}"/>`;
    const label = `<text x="${road.body.x + 28}" y="${road.body.y + 6}" font-family="${MONO}" font-size="18" fill="${isReducer ? palette.text : palette.textMuted}">${escapeXml(road.name)}</text>`;
    return ring + label;
  }).join('');

  // The agent's tries: out along a road, a grey 0 at its end, and back to the same 0
  const tries = TRIES.map(({ road, out }, index) => {
    const there = out + 0.55;
    const back = there + 0.5;
    const flight = move(`try-${index}`, [
      [out, 'offset-distance:0%;opacity:0'],
      [out + 0.05, 'offset-distance:0%;opacity:1'],
      [there, 'offset-distance:100%;opacity:1'],
      [there + 0.15, 'offset-distance:100%;opacity:1'],
      [back, 'offset-distance:0%;opacity:1'],
      [back + 0.05, 'offset-distance:0%;opacity:0'],
    ]);
    const zero = move(`zero-${index}`, [[there - 0.05, 'opacity:0'], [there + 0.1, 'opacity:0.9'], [back + 0.2, 'opacity:0']]);
    const at = ROADS[road].body;
    return [
      `<g class="${flight.className}" style="${flight.rest};offset-path:path('${curveOf(ROADS[road])}');offset-rotate:0deg"><circle r="10" fill="${palette.text}" fill-opacity="0.16"/><circle r="5.5" fill="${palette.text}"/></g>`,
      `<text class="${zero.className}" style="${zero.rest}" x="${at.x}" y="${at.y - 26}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="800" fill="${palette.textFaint}">${escapeXml(before)}</text>`,
    ].join('');
  }).join('');

  // The evidence: the event the server returned for the reducer that changed the list in place
  const event = firstEvent(BUGS.inPlace);
  const terminalBox = { x: 56, y: 384, width: 440, height: 170 };
  const terminal = terminalWindow(palette, terminalBox, 'agent', [
    '> wait_for_event',
    `  "action": { "type": "${event?.action?.type ?? ''}" },`,
    `  "changedInPlace": ${String((event as { changedInPlace?: boolean } | undefined)?.changedInPlace)},`,
    `  "changes": [ … ]`,
  ]);
  const evidenceLine = move('evidence-line', [[3.55, 'opacity:0'], [3.8, 'opacity:1']]);
  const lineTop = terminalBox.y + 34 + 30 + 2 * 24 - 17;
  const litLine = `<g class="${evidenceLine.className}" style="${evidenceLine.rest}"><rect x="${terminalBox.x + 1}" y="${lineTop}" width="${terminalBox.width - 2}" height="24" fill="${palette.orange}" fill-opacity="0.14"/><rect x="${terminalBox.x + 1}" y="${lineTop}" width="3" height="24" fill="${palette.orange}"/></g>`;

  // The pulse: up from the evidence to the badge, then down all five roads at once
  const up = beam(palette, { x: HUB.x, y: terminalBox.y }, { x: HUB.x, y: HUB.y + 24 });
  const upDrawn = move('up', [[3.75, 'stroke-dasharray:100 100;stroke-dashoffset:100;opacity:1'], [4.0, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:1'], [4.6, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:0.6']]);
  const lit = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);
  const pulses = ROADS.map((road, index) => {
    const isReducer = index === REDUCER;
    const frames: Array<[number, string]> = isReducer
      ? [[3.95, 'stroke-dashoffset:100;opacity:1'], [4.5, 'stroke-dashoffset:0;opacity:1']]
      : [[3.95, 'stroke-dashoffset:100;opacity:1'], [4.5, 'stroke-dashoffset:0;opacity:1'], [4.65, 'stroke-dashoffset:0;opacity:1'], [5.0, 'stroke-dashoffset:0;opacity:0']];
    const motion = move(`pulse-${index}`, frames);
    const width = isReducer ? 3 : 2;
    return `<path class="${motion.className}" style="${motion.rest}" d="${curveOf(road)}" pathLength="100" stroke-dasharray="100 100" fill="none" stroke="${palette.orangeLight}" stroke-width="${width}" stroke-linecap="round"/>`;
  }).join('');
  const reducerSoft = move('reducer-soft', [[4.4, 'opacity:0'], [4.8, 'opacity:1']]);
  const reducerRoad = `<path class="${reducerSoft.className}" style="${reducerSoft.rest}" d="${curveOf(ROADS[REDUCER])}" fill="none" stroke="${palette.orange}" stroke-opacity="0.2" stroke-width="10" stroke-linecap="round"/>`;

  // The reducer answers: it glows, and says what the event said
  const reducer = ROADS[REDUCER].body;
  const answer = move('answer', [[4.45, 'opacity:0'], [4.75, 'opacity:1']]);
  const named = move('named', [[4.6, 'opacity:0'], [5.0, 'opacity:1']]);
  const answered = [
    `<g class="${answer.className}" style="${answer.rest}"><circle cx="${reducer.x}" cy="${reducer.y}" r="40" fill="url(#${glowId})"/><circle cx="${reducer.x}" cy="${reducer.y}" r="15" fill="${palette.orange}"/><circle cx="${reducer.x}" cy="${reducer.y}" r="5.5" fill="${palette.sky}"/></g>`,
    `<text class="${named.className}" style="${named.rest}" x="${reducer.x + 28}" y="${reducer.y + 32}" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">changedInPlace</text>`,
  ].join('');

  // And the agent goes there, once
  const toReducer = move('to-reducer', [
    [4.85, 'offset-distance:0%;opacity:0'],
    [4.9, 'offset-distance:0%;opacity:1'],
    [5.5, 'offset-distance:100%;opacity:1'],
  ]);
  const agent = `<g class="${toReducer.className}" style="${toReducer.rest};offset-path:path('${curveOf(ROADS[REDUCER])}');offset-rotate:0deg"><circle r="10" fill="${palette.text}" fill-opacity="0.2"/><circle r="5.5" fill="${palette.text}"/></g>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 330, radius: 520, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      shop.markup,
      button,
      terminal,
      litLine,
      roads,
      reducerRoad,
      pulses,
      lit(up.soft, upDrawn),
      lit(up.bright, upDrawn),
      tries,
      agent,
      cartWord,
      badge,
      bodies,
      answered,
    ],
  });
}
