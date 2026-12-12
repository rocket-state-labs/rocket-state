import { rocket } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Frame, type Motion } from '../../covers/timing.ts';
import { escapeXml } from '../../covers/windows.ts';
import { FACTS } from './story.ts';

/**
 * The cover of "The Missing Feedback Loop in AI-Assisted Software Engineering": a ring of the
 * loop's eight steps, and a rocket that runs it twice. On the first lap the state-evidence step is
 * dark: the rocket crosses the gap on a dotted arc, and the test flashes red. On the second, a
 * state event (the coupon's, from the capture) enters that step, which lights orange; the rocket
 * goes on through the hypothesis and the patch, and the test lights green. At rest: every step
 * lit, state evidence orange and largest, the dotted arc faint under the ring.
 */
const PREFIX = 'loop';
const palette = NIGHT_PALETTE;
const RED = '#e5484d';
const GREEN = '#6fd39c';

const RING: Ellipse = { cx: 600, cy: 318, rx: 430, ry: 206 };
const STATIONS = ['prompt', 'code', 'run', 'interaction', 'state evidence', 'hypothesis', 'patch', 'test'];
const STATE_EVIDENCE = 4;
const TEST = 7;

/** A point on the ring, `step` stations clockwise from the top (fractions run between them). */
function ringPoint(step: number): Point {
  return pointOn(RING, -Math.PI / 2 + (step * Math.PI) / 4);
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Frame[]): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const moving = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The rocket's run, as moments on the ring: lap one skips state evidence, lap two stops there
  const home = ringPoint(0);
  // The middle of the dotted arc below: the gap the rocket crosses on lap one
  const gapMiddle: Point = { x: RING.cx, y: 0.5 * ringPoint(3).y + 0.5 * (RING.cy + RING.ry * 0.1) };
  const path: Array<[number, Point]> = [
    [0.3, ringPoint(0)],
    [0.5, ringPoint(0.5)],
    [0.7, ringPoint(1)],
    [0.88, ringPoint(1.5)],
    [1.05, ringPoint(2)],
    [1.22, ringPoint(2.5)],
    [1.4, ringPoint(3)],
    [1.65, gapMiddle],
    [1.9, ringPoint(5)],
    [2.05, ringPoint(5.5)],
    [2.2, ringPoint(6)],
    [2.35, ringPoint(6.5)],
    [2.5, ringPoint(7)],
    [2.8, ringPoint(7)],
    [2.95, ringPoint(7.5)],
    [3.1, ringPoint(8)],
    [3.22, ringPoint(8.5)],
    [3.35, ringPoint(9)],
    [3.47, ringPoint(9.5)],
    [3.6, ringPoint(10)],
    [3.72, ringPoint(10.5)],
    [3.85, ringPoint(11)],
    [4.0, ringPoint(11.5)],
    [4.15, ringPoint(12)],
    [4.6, ringPoint(12)],
    [4.75, ringPoint(12.5)],
    [4.9, ringPoint(13)],
    [5.02, ringPoint(13.5)],
    [5.15, ringPoint(14)],
    [5.3, ringPoint(14.5)],
    [5.45, ringPoint(15)],
    [5.65, ringPoint(15.5)],
    [5.85, ringPoint(16)],
  ];
  const rocketRun = move(
    'rocket',
    path.map(([seconds, point]) => [seconds, offsetTo(home, { x: point.x, y: point.y })]),
  );

  // Each step lights as the rocket first passes it; state evidence only on the second lap
  const passed = [0.3, 0.7, 1.05, 1.4, 4.15, 1.9, 2.2, 2.5];
  const stations = STATIONS.map((name, index) => {
    const at = ringPoint(index);
    const isEvidence = index === STATE_EVIDENCE;
    const lit = move(`station-${index}`, [
      [passed[index] - 0.05, 'opacity:0'],
      [passed[index] + 0.15, 'opacity:1'],
    ]);
    const outward = { x: at.x - RING.cx, y: at.y - RING.cy };
    const length = Math.hypot(outward.x, outward.y);
    const gap = isEvidence ? 58 : 34;
    const label = { x: at.x + (outward.x / length) * gap, y: at.y + (outward.y / length) * gap + 6 };
    const anchor = Math.abs(outward.x) < 40 ? 'middle' : outward.x > 0 ? 'start' : 'end';
    const dark = `<circle cx="${at.x}" cy="${at.y}" r="${isEvidence ? 15 : 10}" fill="${palette.sky}" stroke="${palette.textFaint}" stroke-width="2" stroke-dasharray="${isEvidence ? '3 4' : 'none'}"/>`;
    const glow = isEvidence ? `<circle cx="${at.x}" cy="${at.y}" r="46" fill="url(#${PREFIX}-evidence-glow)"/>` : '';
    const bright = isEvidence
      ? `${glow}<circle cx="${at.x}" cy="${at.y}" r="17" fill="${palette.orange}"/><circle cx="${at.x}" cy="${at.y}" r="6.5" fill="${palette.sky}"/>`
      : `<circle cx="${at.x}" cy="${at.y}" r="10" fill="${palette.panel}" stroke="${palette.text}" stroke-width="2.4"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.text}"/>`;
    const text = (colour: string) =>
      `<text x="${label.x}" y="${label.y}" text-anchor="${anchor}" font-family="${MONO}" font-size="${isEvidence ? 21 : 18}" font-weight="${isEvidence ? 700 : 400}" fill="${colour}">${escapeXml(name)}</text>`;
    if (!isEvidence) return dark + moving(lit, bright) + text(palette.textMuted);
    return dark + text(palette.textFaint) + moving(lit, bright + text(palette.orangeLight));
  });

  // The gap of lap one: a dotted arc under the ring, left faint at rest
  const from = ringPoint(3);
  const to = ringPoint(5);
  const gapPath = `M${from.x} ${from.y} Q${RING.cx} ${RING.cy + RING.ry * 0.1} ${to.x} ${to.y}`;
  const gapLit = move('gap', [[1.3, 'opacity:0.2'], [1.45, 'opacity:0.95'], [2.2, 'opacity:0.95'], [2.8, 'opacity:0.3']]);
  const gap = moving(
    gapLit,
    `<path d="${gapPath}" fill="none" stroke="${palette.text}" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round"/><text x="${RING.cx}" y="${gapMiddle.y + 30}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.textMuted}">unobserved</text>`,
  );

  // The test: red on the first lap, green on the second
  const test = ringPoint(TEST);
  const red = move('test-red', [[2.45, 'opacity:0'], [2.55, 'opacity:1'], [2.85, 'opacity:0']]);
  const green = move('test-green', [[5.4, 'opacity:0'], [5.6, 'opacity:1']]);
  const testMarks = [
    moving(red, `<circle cx="${test.x}" cy="${test.y}" r="18" fill="${RED}" fill-opacity="0.35"/><circle cx="${test.x}" cy="${test.y}" r="10" fill="${RED}"/>`),
    moving(
      green,
      `<circle cx="${test.x}" cy="${test.y}" r="13" fill="${GREEN}"/><path d="M${test.x - 5.5} ${test.y + 0.5}l4 4 7.5-8.5" fill="none" stroke="${palette.sky}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  ];

  // The state event of the capture, carried from the interaction into state evidence
  const interaction = ringPoint(3);
  const evidence = ringPoint(STATE_EVIDENCE);
  const chipText = FACTS.reportedChange;
  const chipWidth = chipText.length * 10.6 + 34;
  const chipAt: Point = { x: evidence.x, y: evidence.y - 64 };
  const chip = move('chip', [
    [3.8, `${offsetTo(chipAt, interaction)};opacity:0`],
    [3.9, `${offsetTo(chipAt, interaction)};opacity:1`],
    [4.2, `${offsetTo(chipAt, chipAt)};opacity:1`],
  ]);
  const chipMarkup = moving(
    chip,
    `<rect x="${chipAt.x - chipWidth / 2}" y="${chipAt.y - 19}" width="${chipWidth}" height="38" rx="19" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="1.6"/><circle cx="${chipAt.x - chipWidth / 2 + 19}" cy="${chipAt.y}" r="5" fill="${palette.orange}"/><text x="${chipAt.x + 8}" y="${chipAt.y + 6}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(chipText)}</text>`,
  );

  // The ring, drawn solid once the loop has closed
  const closed = move('closed', [[5.6, 'opacity:0'], [5.95, 'opacity:0.5']]);
  const solidRing = moving(
    closed,
    `<ellipse cx="${RING.cx}" cy="${RING.cy}" rx="${RING.rx}" ry="${RING.ry}" fill="none" stroke="${palette.orangeLight}" stroke-width="1.6"/>`,
  );

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: evidence.x, y: evidence.y + 40, radius: 470, strength: 0.36 },
    defs: `<radialGradient id="${PREFIX}-evidence-glow"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, RING),
      solidRing,
      gap,
      ...stations,
      ...testMarks,
      chipMarkup,
      moving(rocketRun, rocket(palette, { x: home.x, y: home.y - 4, size: 1.1 })),
    ],
  });
}
