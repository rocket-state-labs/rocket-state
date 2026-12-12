import { beam, offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { ANTENNA, BUG, BUG_STEPS, firstStatusOf, TYPED } from './story.ts';

/**
 * The cover of "How to Debug React useState and useReducer With MCP": a form's state was thrown
 * away, and the one event that says so is lit. The checkout at the left, its four labelled hooks
 * as satellites on an orbit at the right. In about six seconds: ORBIT10 is typed and the coupon
 * draft's satellite flashes with the change; "Add antenna" is pressed, the cart and the total
 * flash and the total moves on; the coupon box empties in a puff and a fresh one stands in its
 * place, while the draft's satellite turns orange and says `ended`; Apply is pressed and nothing
 * answers. At rest: an empty box, the new total, the draft's satellite orange and ended, a beam
 * from it to the box, and a faint "no event" by Apply.
 */
const PREFIX = 'usestate';
const palette = NIGHT_PALETTE;

const LABELS = firstStatusOf(BUG).labels.map((label) => label.label);
const TOTAL_BEFORE = BUG_STEPS[1].lines[1];
const TOTAL_AFTER = ANTENNA.lines[1];
const APP = (BUG.calls[0]?.result as { app?: string } | undefined)?.app ?? '';

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const fixed = 'transform-box:fill-box;transform-origin:center;';

  // The checkout, in a browser window
  const shop = browserWindow(palette, { x: 64, y: 110, width: 500, height: 336 }, 'localhost/checkout', APP);
  const { page } = shop;
  const button = (x: number, y: number, width: number, text: string, extra = '') =>
    `<g${extra}><rect x="${x}" y="${y}" width="${width}" height="38" rx="9" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${x + width / 2}" y="${y + 25}" text-anchor="middle" font-family="${SANS}" font-size="15" fill="${palette.textMuted}">${escapeXml(text)}</text></g>`;
  const rowY = page.y + 44;
  const boxY = rowY + 60;
  const box = { x: page.x, y: boxY, width: 280, height: 44 };

  const antennaPress = move('antenna-press', [[2.3, 'opacity:0'], [2.45, 'opacity:1'], [2.9, 'opacity:0']]);
  const applyPress = move('apply-press', [[4.3, 'opacity:0'], [4.45, 'opacity:1'], [4.9, 'opacity:0']]);
  const pressed = (x: number, y: number, width: number, motion: Motion) =>
    `<rect class="${motion.className}" style="${motion.rest}" x="${x}" y="${y}" width="${width}" height="38" rx="9" fill="${palette.orange}" fill-opacity="0.28" stroke="${palette.orange}"/>`;

  // The draft: typed in, then gone in a puff; the fresh box fades in empty
  const typed = move('typed', [[0.3, 'clip-path:inset(0 100% 0 0);opacity:1'], [1.1, 'clip-path:inset(0 0% 0 0);opacity:1'], [3.0, 'clip-path:inset(0 0% 0 0);opacity:1'], [3.35, 'clip-path:inset(0 0% 0 0);opacity:0']]);
  const puff = move('puff', [[3.0, 'transform:scale(0.6);opacity:0'], [3.15, 'transform:scale(0.9);opacity:0.75'], [3.8, 'transform:scale(1.6);opacity:0']]);
  const fresh = move('fresh', [[3.35, 'opacity:0'], [3.8, 'opacity:1']]);
  const freshBox = move('fresh-box', [[3.35, 'stroke-opacity:0'], [3.8, 'stroke-opacity:1']]);
  const boxMarkup = [
    `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="9" fill="${palette.sky}" stroke="${palette.panelBorder}"/>`,
    `<rect class="${freshBox.className}" style="${freshBox.rest}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="9" fill="none" stroke="${palette.orange}" stroke-width="1.6"/>`,
    `<text class="${typed.className}" style="${typed.rest}" x="${box.x + 16}" y="${box.y + 29}" font-family="${MONO}" font-size="19" font-weight="600" fill="${palette.text}">${escapeXml(TYPED)}</text>`,
    `<g class="${fresh.className}" style="${fresh.rest}"><line x1="${box.x + 16}" x2="${box.x + 16}" y1="${box.y + 12}" y2="${box.y + 32}" stroke="${palette.textMuted}" stroke-width="2"/><text x="${box.x + 26}" y="${box.y + 28}" font-family="${SANS}" font-size="15" fill="${palette.textFaint}">coupon code</text></g>`,
    `<g class="${puff.className}" style="${fixed}${puff.rest}"><circle cx="${box.x + 60}" cy="${box.y + 22}" r="34" fill="${palette.orangeLight}" fill-opacity="0.35"/><circle cx="${box.x + 60}" cy="${box.y + 22}" r="18" fill="${palette.text}" fill-opacity="0.35"/></g>`,
  ].join('');

  const totalOld = move('total-old', [[2.8, 'opacity:1'], [3.0, 'opacity:0']]);
  const totalNew = move('total-new', [[2.8, 'opacity:0'], [3.0, 'opacity:1']]);
  const totalY = boxY + 108;
  const totalText = (text: string, motion: Motion) =>
    `<text class="${motion.className}" style="${motion.rest}" x="${page.x}" y="${totalY}" font-family="${SANS}" font-size="26" font-weight="700" fill="${palette.text}">${escapeXml(text)}</text>`;

  const applyX = box.x + box.width + 14;
  const noEvent = move('no-event', [[4.7, 'opacity:0'], [5.2, 'opacity:0.7']]);

  // The orbit and the four labelled hooks on it, the draft's at the front
  const orbit = { cx: 900, cy: 300, rx: 250, ry: 92 };
  const places: Point[] = [0.72, 0.22, 1.18, 1.68].map((turn) => pointOn(orbit, Math.PI * turn));
  const draftIndex = LABELS.indexOf('Coupon draft');
  const order = [draftIndex, ...LABELS.map((_, index) => index).filter((index) => index !== draftIndex)];
  const placeOf = (label: string) => places[order.indexOf(LABELS.indexOf(label))];
  const draftAt = placeOf('Coupon draft');
  const satellites = LABELS.map((label) => satellite(palette, placeOf(label), label, { below: placeOf(label).y > orbit.cy }));
  const flash = (label: string, name: string, from: number) => {
    const motion = move(name, [[from, 'opacity:0'], [from + 0.15, 'opacity:0.95'], [from + 0.8, 'opacity:0']]);
    const at = placeOf(label);
    return `<g class="${motion.className}" style="${motion.rest}"><circle cx="${at.x}" cy="${at.y}" r="18" fill="${palette.text}" fill-opacity="0.18"/><circle cx="${at.x}" cy="${at.y}" r="9" fill="${palette.text}"/></g>`;
  };

  // A keystroke travels from the box to the draft's satellite, which shows the change
  const keyFrom = { x: box.x + box.width, y: box.y + 22 };
  const keystroke = move('keystroke', [
    [1.0, 'transform:translate(0px,0px);opacity:0'],
    [1.1, 'transform:translate(0px,0px);opacity:1'],
    [1.6, `${offsetTo(keyFrom, draftAt)};opacity:1`],
    [1.7, `${offsetTo(keyFrom, draftAt)};opacity:0`],
  ]);
  const changeNote = move('change-note', [[1.65, 'opacity:0'], [1.9, 'opacity:1'], [2.6, 'opacity:1'], [2.9, 'opacity:0']]);
  const ended = move('ended', [[3.3, 'opacity:0'], [3.6, 'opacity:1']]);
  const endedNote = move('ended-note', [[3.5, 'opacity:0'], [3.9, 'opacity:1']]);
  const ray = beam(palette, draftAt, { x: box.x + box.width - 22, y: box.y + box.height });
  const drawn = move('beam', [[5.0, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [5.7, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);
  const noteY = draftAt.y + 62;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 820, y: 560, radius: 560, strength: 0.32 },
    horizon: { x: 960, y: 1210, radius: 720, turn: 1.4 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit),
      shop.markup,
      button(page.x, rowY, 150, 'Add fuel-cell'),
      button(page.x + 164, rowY, 140, 'Add antenna'),
      pressed(page.x + 164, rowY, 140, antennaPress),
      boxMarkup,
      button(applyX, boxY + 3, 96, 'Apply'),
      pressed(applyX, boxY + 3, 96, applyPress),
      `<text class="${noEvent.className}" style="${noEvent.rest}" x="${applyX + 108}" y="${boxY + 27}" font-family="${MONO}" font-size="14" fill="${palette.textFaint}">no event</text>`,
      totalText(TOTAL_BEFORE, totalOld),
      totalText(TOTAL_AFTER, totalNew),
      lit(ray.soft, drawn),
      lit(ray.bright, drawn),
      ...satellites.map((parts) => parts.dot + parts.label),
      flash('Cart', 'flash-cart', 2.45),
      flash('Total', 'flash-total', 2.6),
      flash('Coupon draft', 'flash-draft', 1.6),
      `<g class="${keystroke.className}" style="${keystroke.rest}"><circle cx="${keyFrom.x}" cy="${keyFrom.y}" r="14" fill="${palette.text}" fill-opacity="0.14"/><circle cx="${keyFrom.x}" cy="${keyFrom.y}" r="5.5" fill="${palette.text}"/></g>`,
      `<text class="${changeNote.className}" style="${changeNote.rest}" x="${draftAt.x}" y="${noteY}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">"" → ${escapeXml(JSON.stringify(TYPED))}</text>`,
      `<g class="${ended.className}" style="${ended.rest}"><circle cx="${draftAt.x}" cy="${draftAt.y}" r="34" fill="url(#${glowId})"/><circle cx="${draftAt.x}" cy="${draftAt.y}" r="12" fill="${palette.orange}"/><circle cx="${draftAt.x}" cy="${draftAt.y}" r="4.5" fill="${palette.sky}"/></g>`,
      `<text class="${endedNote.className}" style="${endedNote.rest}" x="${draftAt.x}" y="${noteY}" text-anchor="middle" font-family="${MONO}" font-size="17" font-weight="600" fill="${palette.orangeLight}">ended</text>`,
    ],
  });
}
