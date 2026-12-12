import { offsetTo, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { callOf } from '../capture.ts';
import { BUGGY, changeLine, halvesOf, screenOf, stateAfter, waitedEvents, type WaitedEvent } from './story.ts';

/**
 * The cover of "Why We Built Rocket State": the screen looks fine, the events say which rule
 * decided. The cart's page at the left, the agent's terminal at the right, an orbit under both.
 * In about six seconds: the page shows the first total; the second button is pressed; the total
 * becomes $50 and the fee does not move; a satellite carries the click along the orbit to the
 * terminal, where the three events the server returned appear one by one; then an empty dashed
 * slot lights where a write of the fee should have been, the satellite's event is marked, and
 * what `get_state` read is written under it. At rest: `Total $50, shipping $5.00`, three events,
 * the empty slot lit, and the click's satellite resting on the orbit.
 */
const PREFIX = 'why';
const palette = NIGHT_PALETTE;

/** An event as two lines of the terminal: its type, then who made it or what woke it, and what it changed. */
function eventRows(event: WaitedEvent): [string, string] {
  const details: string[] = [];
  if (event.origin !== undefined) details.push(`origin ${event.origin}`);
  if (event.triggeredBy !== undefined) details.push(`triggeredBy ${event.triggeredBy.join(', ')}`);
  for (const change of event.changes ?? []) details.push(changeLine(change));
  return [event.type, details.join('   ')];
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const shown = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The page: its name, the line with the total and the fee, and the two buttons
  const app = (callOf(BUGGY, 'status').result as { app?: string }).app ?? '';
  const shop = browserWindow(palette, { x: 56, y: 150, width: 480, height: 300 }, 'localhost/shop', app);
  const { page } = shop;
  const before = halvesOf(screenOf(BUGGY, 1));
  const after = halvesOf(screenOf(BUGGY, 2));
  const lineY = page.y + 84;
  const totalText = (text: string) =>
    `<text x="${page.x}" y="${lineY}" font-family="${SANS}" font-size="34" font-weight="700" fill="${palette.text}">${escapeXml(text)},</text>`;
  const totalBefore = move('total-before', [[1.3, 'opacity:1'], [1.5, 'opacity:0']]);
  const totalAfter = move('total-after', [[1.3, 'opacity:0'], [1.5, 'opacity:1']]);
  const totalLit = move('total-lit', [[1.4, 'opacity:0'], [1.6, 'opacity:1'], [2.6, 'opacity:1'], [3.2, 'opacity:0']]);
  const fee = `<text x="${page.x}" y="${lineY + 44}" font-family="${SANS}" font-size="34" font-weight="700" fill="${palette.text}">${escapeXml(after.shipping)}</text>`;
  const button = (x: number, label: string) =>
    `<rect x="${x}" y="${page.y + 150}" width="200" height="44" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${x + 100}" y="${page.y + 178}" text-anchor="middle" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">${escapeXml(label)}</text>`;
  const pressedAt = { x: page.x + 330, y: page.y + 172 };
  const pressed = move('pressed', [[0.7, 'opacity:0'], [0.9, 'opacity:1'], [1.4, 'opacity:0']]);
  const ripple = move('ripple', [[0.8, 'opacity:0'], [0.95, 'opacity:0.8'], [1.6, 'opacity:0']]);

  // The orbit under both windows, and the click travelling along it to the terminal
  const orbit = { cx: 600, cy: 470, rx: 470, ry: 92 };
  const stops: Point[] = [0.93, 0.72, 0.5, 0.32, 0.18].map((turn) => pointOn(orbit, Math.PI * turn));
  const start = stops[0];
  const travel = move('travel', [
    [1.6, `${offsetTo(start, start)};opacity:0`],
    [1.8, `${offsetTo(start, start)};opacity:1`],
    ...stops.slice(1).map((stop, index): [number, string] => [2.0 + index * 0.25, `${offsetTo(start, stop)};opacity:1`]),
  ]);
  const satellite = `<circle cx="${start.x}" cy="${start.y}" r="22" fill="${palette.orange}" fill-opacity="0.18"/><circle cx="${start.x}" cy="${start.y}" r="8" fill="${palette.orange}"/><circle cx="${start.x}" cy="${start.y}" r="3.2" fill="${palette.sky}"/>`;

  // The terminal and the three events, one by one
  const box = { x: 646, y: 104, width: 500, height: 368 };
  const terminal = terminalWindow(palette, box, 'wait_for_event', []);
  const events = waitedEvents(BUGGY);
  const rowTop = box.y + 78;
  const rowGap = 70;
  const eventMarkup = events.map((event, index) => {
    const [head, detail] = eventRows(event);
    const y = rowTop + index * rowGap;
    const motion = move(`event-${index}`, [[2.7 + index * 0.45, 'opacity:0'], [3.0 + index * 0.45, 'opacity:1']]);
    return shown(
      motion,
      `<text x="${box.x + 28}" y="${y}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(head)}</text><text x="${box.x + 28}" y="${y + 25}" font-family="${MONO}" font-size="14" fill="${palette.textMuted}" xml:space="preserve">${escapeXml(detail)}</text>`,
    );
  });
  const ruleRow = rowTop + (events.length - 1) * rowGap;
  const ruleLit = move('rule-lit', [[5.0, 'opacity:0'], [5.5, 'opacity:1']]);
  const ruleBar = `<rect x="${box.x + 1}" y="${ruleRow - 26}" width="${box.width - 2}" height="62" fill="${palette.orange}" fill-opacity="0.12"/><rect x="${box.x + 1}" y="${ruleRow - 26}" width="3" height="62" fill="${palette.orange}"/>`;
  const slotY = rowTop + events.length * rowGap - 30;
  const slot = move('slot', [[4.1, 'opacity:0'], [4.4, 'opacity:1'], [4.7, 'opacity:0.55'], [5.0, 'opacity:1']]);
  const slotMarkup = `<rect x="${box.x + 22}" y="${slotY}" width="${box.width - 44}" height="54" rx="10" fill="${palette.orange}" fill-opacity="0.06" stroke="${palette.orange}" stroke-width="1.6" stroke-dasharray="7 6"/><text x="${box.x + box.width / 2}" y="${slotY + 33}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">no pod/Shipping event</text>`;

  // What get_state read after the click: the total and the fee the rule kept
  const values = stateAfter(BUGGY);
  const stateRead = move('state', [[5.3, 'opacity:0'], [5.7, 'opacity:1']]);
  const stateMarkup = `<text x="${box.x + 28}" y="${slotY + 86}" font-family="${MONO}" font-size="14" fill="${palette.textFaint}" xml:space="preserve">get_state   Total ${values.Total}   Shipping.fee ${values.Shipping.fee}</text>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 640, radius: 600, strength: 0.32 },
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      shop.markup,
      shown(totalBefore, totalText(before.total)),
      shown(totalAfter, totalText(after.total)),
      shown(totalLit, `<rect x="${page.x - 8}" y="${lineY - 34}" width="190" height="44" rx="8" fill="${palette.orange}" fill-opacity="0.16"/>`),
      fee,
      button(page.x, 'Add fuel cell'),
      button(page.x + 230, 'Add antenna'),
      shown(pressed, `<rect x="${page.x + 230}" y="${page.y + 150}" width="200" height="44" rx="10" fill="none" stroke="${palette.orange}" stroke-width="2"/>`),
      shown(ripple, `<circle cx="${pressedAt.x}" cy="${pressedAt.y}" r="34" fill="none" stroke="${palette.orange}" stroke-width="3" stroke-opacity="0.6"/>`),
      terminal,
      shown(ruleLit, ruleBar),
      ...eventMarkup,
      shown(slot, slotMarkup),
      shown(stateRead, stateMarkup),
      shown(travel, satellite),
    ],
  });
}
