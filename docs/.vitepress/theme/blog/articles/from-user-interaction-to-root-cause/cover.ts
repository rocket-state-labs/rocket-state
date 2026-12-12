import { short } from '../../cover/random.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { BAD_WRITE, OLD_ANSWER, SCREEN, STEPS, type Step } from './story.ts';

/**
 * The cover of "From User Interaction to Root Cause": three stores change in order, and one change
 * makes them disagree. Three orbits, `Cart`, `Queries` and `Ui`, with the run's events on them at
 * their real times; a cursor sweeps the clock and each event lights as it passes; the page's total
 * follows. At the last `Ui` event the cursor stops, the event turns orange and the total drops;
 * a dotted line joins it to the cache's answer it copied. At rest: every event lit, the last one
 * orange with what it changed, the page showing the wrong total.
 */
const PREFIX = 'root';
const palette = NIGHT_PALETTE;

/** The clock of the story: the run's milliseconds, played between these seconds. */
const SWEEP_START = 0.5;
const SWEEP_END = 4.4;
const LAST_MS = STEPS[STEPS.length - 1].offset;
const secondsAt = (ms: number) => SWEEP_START + (ms / LAST_MS) * (SWEEP_END - SWEEP_START);

const LEFT = 200;
const RIGHT = 990;
const xAt = (ms: number) => LEFT + (ms / LAST_MS) * (RIGHT - LEFT);

/** The three orbits: gentle arcs over the world, each a quadratic curve sagging in its middle. */
const ORBITS = [
  { store: 'Cart', y: 300 },
  { store: 'Queries', y: 392 },
  { store: 'Ui', y: 484 },
] as const;
const SAG = 30;
const ORBIT_FROM = 80;
const ORBIT_TO = 1120;

function orbitY(orbitIndex: number, x: number): number {
  const t = (x - ORBIT_FROM) / (ORBIT_TO - ORBIT_FROM);
  return ORBITS[orbitIndex].y + 4 * SAG * t * (1 - t);
}

function orbitOf(step: Step): number {
  return ORBITS.findIndex((orbit) => orbit.store === step.store);
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  // The orbits, dotted as the home page's, and each store's name at its left end
  const orbits = ORBITS.map((orbit, index) => {
    const middle = (ORBIT_FROM + ORBIT_TO) / 2;
    const path = `M${ORBIT_FROM} ${orbit.y} Q${middle} ${orbit.y + 2 * SAG} ${ORBIT_TO} ${orbit.y}`;
    return [
      `<path d="${path}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.5" stroke-dasharray="1.5 7" stroke-linecap="round"/>`,
      `<text x="${ORBIT_FROM + 2}" y="${orbitY(index, ORBIT_FROM) - 16}" font-family="${MONO}" font-size="18" fill="${palette.textMuted}">${orbit.store}</text>`,
    ].join('');
  });

  // Each event on its orbit, at its real time; two that share a millisecond sit side by side
  const placed = new Map<number, { x: number; y: number }>();
  const lastX = new Map<number, number>();
  for (const step of STEPS) {
    const orbit = orbitOf(step);
    const previous = lastX.get(orbit);
    const x = previous === undefined ? xAt(step.offset) : Math.max(xAt(step.offset), previous + 24);
    lastX.set(orbit, x);
    placed.set(step.number, { x, y: orbitY(orbit, x) });
  }
  const at = (step: Step) => placed.get(step.number) ?? { x: 0, y: 0 };

  const satellites = STEPS.map((step) => {
    const { x, y } = at(step);
    const lights = move(`event-${step.number}`, [
      [secondsAt(step.offset) - 0.05, 'opacity:0'],
      [secondsAt(step.offset) + 0.15, 'opacity:1'],
    ]);
    return [
      `<circle cx="${short(x)}" cy="${short(y)}" r="9" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="2"/>`,
      `<g class="${lights.className}" style="${lights.rest}"><circle cx="${short(x)}" cy="${short(y)}" r="9" fill="${palette.panel}" stroke="${palette.text}" stroke-width="2"/><circle cx="${short(x)}" cy="${short(y)}" r="4.5" fill="${palette.text}"/></g>`,
    ].join('');
  });

  // The cursor: the clock of the run, swept from the first click to the bad write
  const cursorTop = 250;
  const cursorBottom = 560;
  const sweep = move('cursor', [
    [SWEEP_START, `transform:translateX(0px);opacity:1`],
    [SWEEP_END, `transform:translateX(${short(at(BAD_WRITE).x - xAt(0))}px);opacity:1`],
    // Once the dotted line to the answer is drawn, the cursor gives way to it
    [SWEEP_END + 1.1, `transform:translateX(${short(at(BAD_WRITE).x - xAt(0))}px);opacity:1`],
    [SWEEP_END + 1.5, `transform:translateX(${short(at(BAD_WRITE).x - xAt(0))}px);opacity:0`],
  ]);
  const cursorColour = move('cursor-orange', [[SWEEP_END - 0.05, 'opacity:0'], [SWEEP_END + 0.2, 'opacity:1']]);
  const cursor = `<g class="${sweep.className}" style="${sweep.rest}"><line x1="${xAt(0)}" x2="${xAt(0)}" y1="${cursorTop}" y2="${cursorBottom}" stroke="${palette.text}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="3 5"/><line class="${cursorColour.className}" style="${cursorColour.rest}" x1="${xAt(0)}" x2="${xAt(0)}" y1="${cursorTop}" y2="${cursorBottom}" stroke="${palette.orange}" stroke-width="2" stroke-dasharray="3 5"/></g>`;

  // The bad write: orange, a pulse, and what it changed
  const bad = at(BAD_WRITE);
  const badLit = move('bad', [[SWEEP_END - 0.05, 'opacity:0'], [SWEEP_END + 0.15, 'opacity:1']]);
  const pulse = move('pulse', [
    [SWEEP_END, `transform:scale(0.4);opacity:0`],
    [SWEEP_END + 0.1, `transform:scale(0.4);opacity:0.9`],
    [SWEEP_END + 0.9, `transform:scale(2.6);opacity:0`],
  ]);
  const change = (BAD_WRITE.event.changes ?? []).find((candidate) => candidate.path === 'Ui.shipping.count');
  const badLabel = move('bad-label', [[SWEEP_END + 0.3, 'opacity:0'], [SWEEP_END + 0.8, 'opacity:1']]);
  const badMarkup = [
    `<g class="${pulse.className}" style="${pulse.rest};transform-origin:${short(bad.x)}px ${short(bad.y)}px"><circle cx="${short(bad.x)}" cy="${short(bad.y)}" r="14" fill="none" stroke="${palette.orange}" stroke-width="2"/></g>`,
    `<g class="${badLit.className}" style="${badLit.rest}"><circle cx="${short(bad.x)}" cy="${short(bad.y)}" r="40" fill="url(#${glowId})"/><circle cx="${short(bad.x)}" cy="${short(bad.y)}" r="12" fill="${palette.orange}"/><circle cx="${short(bad.x)}" cy="${short(bad.y)}" r="4.5" fill="${palette.sky}"/></g>`,
    `<text class="${badLabel.className}" style="${badLabel.rest}" x="${short(bad.x + 18)}" y="${short(bad.y + 44)}" text-anchor="end" font-family="${MONO}" font-size="19" fill="${palette.orangeLight}">${escapeXml(`${BAD_WRITE.action}: count ${String(change?.before)} → ${String(change?.after)}`)}</text>`,
  ].join('');

  // The answer it copied: the cache's late success for one item, joined to it by a dotted line
  const source = at(OLD_ANSWER);
  const sameValue = move('same-value', [[SWEEP_END + 0.7, 'opacity:0'], [SWEEP_END + 1.3, 'opacity:1']]);
  const sameValueMarkup = `<g class="${sameValue.className}" style="${sameValue.rest}"><line x1="${short(source.x)}" y1="${short(source.y)}" x2="${short(bad.x)}" y2="${short(bad.y)}" stroke="${palette.orangeLight}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/><circle cx="${short(source.x)}" cy="${short(source.y)}" r="12" fill="none" stroke="${palette.orangeLight}" stroke-width="2"/><text x="${short(source.x + 24)}" y="${short((source.y + bad.y) / 2 + 6)}" font-family="${MONO}" font-size="17" fill="${palette.orangeLight}">same value</text></g>`;

  // The page: its total, as the screen printed it after each change
  const shop = browserWindow(palette, { x: 790, y: 44, width: 370, height: 178 }, 'localhost/checkout', 'Checkout');
  const totals = SCREEN.filter((line, index) => index === 0 || line.total !== SCREEN[index - 1].total);
  const totalTexts = totals.map((line, index) => {
    const startsAt = secondsAt(line.ms);
    const next = totals[index + 1];
    const isLast = next === undefined;
    const frames: Array<[number, string]> =
      index === 0 ? [[0, 'opacity:1']] : [[startsAt - 0.05, 'opacity:0'], [startsAt + 0.1, 'opacity:1']];
    if (!isLast) frames.push([secondsAt(next.ms) - 0.05, 'opacity:1'], [secondsAt(next.ms) + 0.1, 'opacity:0']);
    const motion = move(`total-${index}`, frames);
    const colour = isLast ? palette.orangeLight : palette.text;
    return `<text class="${motion.className}" style="${motion.rest}" x="${shop.page.x}" y="${shop.page.y + 78}" font-family="${SANS}" font-size="40" font-weight="700" fill="${colour}">total ${escapeXml(line.total)}</text>`;
  });
  const items = `<text x="${shop.page.x}" y="${shop.page.y + 38}" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${escapeXml(`${SCREEN[SCREEN.length - 1].items} items in the cart`)}</text>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 520, radius: 520, strength: 0.3 },
    horizon: { x: 600, y: 1330, radius: 760, turn: 1.4 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [...orbits, cursor, sameValueMarkup, ...satellites, badMarkup, shop.markup, items, ...totalTexts],
  });
}
