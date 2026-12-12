import { beam, offsetTo, orbitPath, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { ADDED, BUG, statusesOf, screensOf } from './story.ts';

/**
 * The cover of "What Happens When Your AI Coding Agent Can Actually See Your Application State?":
 * the screen says 0, the state says 1, and one event shows which is right. The shop at the left,
 * the agent's console at the right, and the cart's store on an orbit between them. In about six
 * seconds: a click on "Add to cart", the total turns and the badge does not; the store flashes
 * and its report travels to the console, where the event unfolds; a beam runs from the event to
 * the badge, which is ringed. At rest: the event lit, the total moved, the badge still at 0.
 */
const PREFIX = 'see';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const moving = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  const status = statusesOf(BUG)[0];
  const label = status.labels[0];
  const { before, after } = screensOf(BUG);
  const change = ADDED.changes?.[0];
  const item = (change?.after ?? {}) as { id?: string };

  // The shop: its badge, its button and its total
  const shop = browserWindow(palette, { x: 56, y: 92, width: 500, height: 316 }, 'localhost:5173', status.app);
  const { page } = shop;
  const badgeAt: Point = { x: page.x + page.width - 26, y: page.y + 12 };
  const button = { x: page.x, y: page.y + 62, width: 196, height: 46 };
  const buttonMiddle: Point = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  const pressed = move('press', [[0.95, 'opacity:0'], [1.05, 'opacity:0.55'], [1.5, 'opacity:0']]);
  const shopInside = [
    `<text x="${badgeAt.x - 34}" y="${badgeAt.y + 6}" text-anchor="end" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">CART</text>`,
    `<circle cx="${badgeAt.x}" cy="${badgeAt.y}" r="20" fill="${palette.panelBar}" stroke="${palette.panelBorder}" stroke-width="1.5"/>`,
    `<text x="${badgeAt.x}" y="${badgeAt.y + 8}" text-anchor="middle" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">${escapeXml(after.badge)}</text>`,
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    moving(pressed, `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.orange}"/>`),
    `<text x="${buttonMiddle.x}" y="${buttonMiddle.y + 6}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${palette.text}">Add to cart</text>`,
    `<text x="${page.x + 236}" y="${button.y + 29}" font-family="${SANS}" font-size="15" fill="${palette.textMuted}">Fuel cell</text>`,
    `<text x="${page.x}" y="${page.y + 170}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">TOTAL</text>`,
  ].join('');
  const totalBefore = move('total-before', [[1.05, 'opacity:1'], [1.15, 'opacity:0']]);
  const totalAfter = move('total-after', [[1.05, 'opacity:0'], [1.15, 'opacity:1']]);
  const totalText = (text: string) =>
    `<text x="${page.x + 70}" y="${page.y + 176}" font-family="${SANS}" font-size="34" font-weight="700" fill="${palette.text}">${escapeXml(text)}</text>`;

  // The pointer that clicks, then leaves the picture at rest
  const pointerFrom: Point = { x: page.x + 330, y: page.y + 196 };
  const pointer = move('pointer', [
    [0.2, `${offsetTo(pointerFrom, pointerFrom)};opacity:0`],
    [0.4, `${offsetTo(pointerFrom, pointerFrom)};opacity:1`],
    [0.95, `${offsetTo(pointerFrom, { x: buttonMiddle.x + 40, y: buttonMiddle.y + 8 })};opacity:1`],
    [1.6, `${offsetTo(pointerFrom, { x: buttonMiddle.x + 40, y: buttonMiddle.y + 8 })};opacity:0`],
  ]);
  const pointerShape = `<path d="M${pointerFrom.x} ${pointerFrom.y}l0 24l6.5-6l4.5 10l4-2l-4.5-9.5l9-0.5z" fill="${palette.text}" stroke="${palette.sky}" stroke-width="1.5" stroke-linejoin="round"/>`;

  // The agent's console, and the event that unfolds in it
  const consoleBox = { x: 676, y: 92, width: 468, height: 316 };
  const consoleLines = [
    '$ status',
    `  connected: ${status.connected} · ${label.label} (${label.source})`,
    '$ wait_for_event { since, detail: "changes" }',
  ];
  const card = { x: 696, y: 228, width: 428, height: 160 };
  const cardOpen = move('card', [[2.2, 'opacity:0'], [2.7, 'opacity:1']]);
  const cardLines = [
    `<text x="${card.x + 22}" y="${card.y + 34}" font-family="${MONO}" font-size="14" fill="${palette.textFaint}">${escapeXml(ADDED.type)}</text>`,
    `<text x="${card.x + 22}" y="${card.y + 72}" font-family="${SANS}" font-size="26" font-weight="700" fill="${palette.text}">${escapeXml(ADDED.action?.type ?? '')}</text>`,
    `<text x="${card.x + 22}" y="${card.y + 112}" font-family="${MONO}" font-size="19" fill="${palette.orangeLight}">+ ${escapeXml(change?.path ?? '')}  ${escapeXml(item.id ?? '')}</text>`,
    `<text x="${card.x + 22}" y="${card.y + 140}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">no before: it did not exist</text>`,
  ].join('');
  const cardMarkup = [
    `<rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="12" fill="${palette.orange}" fill-opacity="0.1" stroke="${palette.orange}" stroke-width="1.6"/>`,
    `<rect x="${card.x}" y="${card.y + 14}" width="3" height="${card.height - 28}" fill="${palette.orange}"/>`,
    cardLines,
  ].join('');

  // The cart's store on an orbit under the two windows, and the path of its report
  const orbit = { cx: 600, cy: 420, rx: 430, ry: 118 };
  const storeAt: Point = { x: 600, y: orbit.cy + orbit.ry };
  const storeFlash = move('store-flash', [[1.15, 'opacity:0'], [1.3, 'opacity:1'], [2.2, 'opacity:0.35']]);
  const storeNode = [
    `<rect x="${storeAt.x - 92}" y="${storeAt.y - 23}" width="184" height="46" rx="23" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="1.6"/>`,
    moving(storeFlash, `<rect x="${storeAt.x - 92}" y="${storeAt.y - 23}" width="184" height="46" rx="23" fill="${palette.orange}" fill-opacity="0.22" stroke="${palette.orange}" stroke-width="2"/>`),
    `<text x="${storeAt.x}" y="${storeAt.y + 6}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(label.label)} (${escapeXml(label.source)})</text>`,
  ].join('');
  const toStore: Point = { x: storeAt.x - 92, y: storeAt.y };
  const toConsole: Point = { x: card.x + 120, y: card.y + card.height };
  const reportFrom: Point = { x: storeAt.x + 92, y: storeAt.y };
  const clickPulse = move('click-pulse', [
    [0.95, `${offsetTo(buttonMiddle, buttonMiddle)};opacity:0`],
    [1.0, `${offsetTo(buttonMiddle, buttonMiddle)};opacity:1`],
    [1.25, `${offsetTo(buttonMiddle, toStore)};opacity:1`],
    [1.35, `${offsetTo(buttonMiddle, toStore)};opacity:0`],
  ]);
  const reportPulse = move('report-pulse', [
    [1.4, `${offsetTo(reportFrom, reportFrom)};opacity:0`],
    [1.5, `${offsetTo(reportFrom, reportFrom)};opacity:1`],
    [2.2, `${offsetTo(reportFrom, toConsole)};opacity:1`],
    [2.35, `${offsetTo(reportFrom, toConsole)};opacity:0`],
  ]);
  const pulse = (at: Point, motion: Motion) =>
    moving(motion, `<circle cx="${at.x}" cy="${at.y}" r="14" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${at.x}" cy="${at.y}" r="6" fill="${palette.orangeLight}"/>`);
  const routes = [
    `<path d="M${buttonMiddle.x} ${button.y + button.height} C${buttonMiddle.x} ${storeAt.y - 40} ${toStore.x - 80} ${storeAt.y} ${toStore.x} ${toStore.y}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.45" stroke-width="1.3" stroke-dasharray="3 6"/>`,
    `<path d="M${reportFrom.x} ${reportFrom.y} C${reportFrom.x + 80} ${reportFrom.y} ${toConsole.x} ${toConsole.y + 70} ${toConsole.x} ${toConsole.y}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.45" stroke-width="1.3" stroke-dasharray="3 6"/>`,
  ];

  // The beam from the event to the badge, and the ring that marks the badge
  const ray = beam(palette, { x: card.x, y: card.y + 106 }, { x: badgeAt.x + 22, y: badgeAt.y + 6 });
  const drawn = move('beam', [[3.3, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [4.2, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string) => markup.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `);
  const ring = move('ring', [[4.1, 'opacity:0'], [4.6, 'opacity:1']]);
  const verdict = move('verdict', [[4.4, 'opacity:0'], [5.0, 'opacity:1']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 600, radius: 520, strength: 0.32 },
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      ...routes,
      shop.markup,
      shopInside,
      moving(totalBefore, totalText(before.total)),
      moving(totalAfter, totalText(after.total)),
      terminalWindow(palette, consoleBox, 'agent', consoleLines),
      moving(cardOpen, cardMarkup),
      storeNode,
      pulse(buttonMiddle, clickPulse),
      pulse(reportFrom, reportPulse),
      lit(ray.soft),
      lit(ray.bright),
      moving(ring, `<circle cx="${badgeAt.x}" cy="${badgeAt.y}" r="30" fill="none" stroke="${palette.orangeLight}" stroke-opacity="0.7" stroke-width="2"/>`),
      moving(
        verdict,
        `<text x="${page.x + page.width}" y="${page.y + 174}" text-anchor="end" font-family="${MONO}" font-size="15" fill="${palette.orangeLight}">the badge did not follow</text>`,
      ),
      moving(pointer, pointerShape),
    ],
  });
}
