import { rocket } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { editorWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { changeOf, CHECKS, eventsOfRun, FACTS, passed } from './story.ts';

/**
 * The cover of "How to Stop Your AI Coding Agent From Breaking Working Features": the app's old
 * behaviour is a ring of events that must not move, and the change slips one of them off its mark.
 * At the left the coupon change in an editor, at the right the test runner, and over the world the
 * four events of the coupon path, each with a faint mark where it is expected. In about six seconds:
 * the diff types in and a rocket carries it to the ring; three events light on their marks; the
 * fourth lights orange and drifts off its mark, its total beside the one expected; the runner ticks
 * twice and crosses the invariant. At rest: three events on their marks, one off, two ticks, a cross.
 */
const PREFIX = 'regress';
const palette = NIGHT_PALETTE;

/** The coupon change, as the editor shows it: a few of its added lines and the one it replaced. */
const DIFF_LINES = [
  '+const COUPON_PERCENT_OFF = { ORBIT10: 10 };',
  '+function totalFor(items, coupon) { … }',
  '+      coupon: null,',
  '-  total: cart.total + item.priceCents',
  '+  return { items, total: totalFor(items, …) };',
  '+applyCoupon: (code) => set(…),',
];

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };

  // The coupon change in the editor, its lines typing in one after another
  const editorBox = { x: 40, y: 60, width: 448, height: 236 };
  const editor = editorWindow(palette, editorBox, `cart.mjs   +${FACTS.insertions} −${FACTS.deletions}`, [], 24);
  const lines = DIFF_LINES.map((line, index) => {
    const shown = move(`diff-${index}`, [[0.2 + index * 0.16, 'opacity:0'], [0.35 + index * 0.16, 'opacity:1']]);
    const colour = line.startsWith('-') ? palette.textFaint : palette.text;
    const row = editor.rowOf(index);
    const mark = line.startsWith('-') ? palette.textFaint : palette.orangeLight;
    return `<g class="${shown.className}" style="${shown.rest}"><text x="${row.x + 22}" y="${row.y + 17}" font-family="${MONO}" font-size="14" fill="${mark}">${escapeXml(line[0])}</text><text x="${row.x + 40}" y="${row.y + 17}" font-family="${MONO}" font-size="14" fill="${colour}" xml:space="preserve">${escapeXml(line.slice(1))}</text></g>`;
  });

  // The test runner: the three checks of the test file, as they ended on the changed cart
  const runner = { x: 790, y: 60, width: 370, height: 220 };
  const checkRows = CHECKS.map((check, index) => {
    const ok = passed('after', check.test);
    const y = runner.y + 100 + index * 40;
    const shown = move(`check-${index}`, [[3.9 + index * 0.45, 'opacity:0'], [4.1 + index * 0.45, 'opacity:1']]);
    const mark = ok
      ? `<path d="M${runner.x + 24} ${y - 5}l5 5 9-10" fill="none" stroke="${palette.textMuted}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<path d="M${runner.x + 25} ${y - 11}l11 11m0-11l-11 11" stroke="${palette.orange}" stroke-width="2.6" stroke-linecap="round"/>`;
    return `<g class="${shown.className}" style="${shown.rest}">${mark}<text x="${runner.x + 50}" y="${y}" font-family="${SANS}" font-size="16" fill="${ok ? palette.textMuted : palette.orangeLight}">${escapeXml(check.name.replace(' test', ''))}${ok ? '' : ' fails'}</text></g>`;
  });

  // The ring: the four events of the coupon path, left to right in the order they ran
  const orbit = { cx: 600, cy: 396, rx: 500, ry: 108 };
  const events = eventsOfRun('coupon-after');
  const places: Point[] = [0.85, 0.62, 0.38, 0.15].map((turn) => pointOn(orbit, Math.PI * turn));
  const lastIndex = events.length - 1;
  const drifted: Point = { x: places[3].x + 46, y: places[3].y - 62 };
  const ghosts = places.map((place) => `<circle cx="${place.x}" cy="${place.y}" r="15" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.7" stroke-width="1.4" stroke-dasharray="3 4"/>`);
  const labels = events.map((event, index) => satellite(palette, places[index], event.action?.type ?? event.type, { below: true }).label);
  const dots = events.map((_, index) => {
    if (index === lastIndex) return '';
    const shown = move(`event-${index}`, [[2.1 + index * 0.4, 'opacity:0'], [2.3 + index * 0.4, 'opacity:1']]);
    return `<g class="${shown.className}" style="${shown.rest}"><circle cx="${places[index].x}" cy="${places[index].y}" r="9" fill="${palette.text}"/><circle cx="${places[index].x}" cy="${places[index].y}" r="4" fill="${palette.sky}"/></g>`;
  });
  const last = places[lastIndex];
  const slip = move('slip', [
    [3.3, 'transform:translate(0px,0px);opacity:0'],
    [3.45, 'transform:translate(0px,0px);opacity:1'],
    [4.3, `${offsetTo(last, drifted)};opacity:1`],
  ]);
  const removed = events[lastIndex];
  const totalChange = changeOf(removed, 'Cart.total');
  const numbers = move('numbers', [[4.2, 'opacity:0'], [4.7, 'opacity:1']]);

  // The rocket that carries the change from the editor to the ring
  const launchFrom: Point = { x: 330, y: 320 };
  const launchTo: Point = { x: 600, y: 330 };
  const flight = move('rocket', [
    [1.0, 'transform:translate(0px,0px);opacity:0'],
    [1.15, 'transform:translate(0px,0px);opacity:1'],
    [2.0, `${offsetTo(launchFrom, launchTo)};opacity:1`],
    [2.3, `${offsetTo(launchFrom, launchTo)};opacity:0`],
  ]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 560, radius: 520, strength: 0.3 },
    horizon: { x: 600, y: 1250, radius: 680, turn: 3.1 },
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      editor.markup,
      ...lines,
      terminalWindow(palette, runner, 'node --test', []),
      `<text x="${runner.x + 24}" y="${runner.y + 58}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">on the changed cart</text>`,
      ...checkRows,
      ...ghosts,
      ...labels,
      ...dots,
      `<g class="${slip.className}" style="${slip.rest}"><circle cx="${last.x}" cy="${last.y}" r="30" fill="${palette.orange}" fill-opacity="0.16"/><circle cx="${last.x}" cy="${last.y}" r="11" fill="${palette.orange}"/><circle cx="${last.x}" cy="${last.y}" r="4.5" fill="${palette.sky}"/></g>`,
      `<g class="${numbers.className}" style="${numbers.rest}"><line x1="${last.x}" y1="${last.y}" x2="${drifted.x}" y2="${drifted.y}" stroke="${palette.orange}" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="3 5"/><text x="${drifted.x}" y="${drifted.y - 30}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">total ${escapeXml(String(totalChange?.before))} → ${escapeXml(String(totalChange?.after))}</text><text x="${last.x}" y="${last.y + 58}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">expected ${escapeXml(FACTS.fixedTotal)}</text></g>`,
      `<g class="${flight.className}" style="${flight.rest}">${rocket(palette, { x: launchFrom.x, y: launchFrom.y, size: 1.1 })}</g>`,
    ],
  });
}
