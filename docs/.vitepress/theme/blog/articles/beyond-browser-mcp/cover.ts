import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { BEFORE_PAGE, BUG_STATE, SAVED_PAGE, STATUS, pageLine, textOf } from './story.ts';

/**
 * The cover of "Beyond Browser MCP": the page says saved, the state holds nothing. The shop in a
 * browser at the left, with its gift note and its "Save gift note" button, and the store `Cart` in
 * a panel at the right, joined by one line. In about six seconds: a pointer clicks the button; the
 * page shows "Gift note saved" in green; an orange pulse leaves the button for the store, thins and
 * fades halfway; the store's empty gift note is ringed. At rest: the green message lit at the
 * left, `giftNote: ""` ringed at the right. Every value is the recorded session's.
 */
const PREFIX = 'browser';
const palette = NIGHT_PALETTE;
const GREEN = '#4cc283';
const BAR = 34;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };

  // The shop, as the browser tool read it
  const shop = browserWindow(palette, { x: 56, y: 110, width: 520, height: 400 }, 'localhost/gift-shop', STATUS.app);
  const { page } = shop;
  const note = textOf(pageLine(BEFORE_PAGE, 'textbox'));
  const saved = textOf(pageLine(SAVED_PAGE, 'status'));
  const field = { x: page.x, y: page.y + 70, width: 360, height: 48 };
  const button = { x: page.x, y: page.y + 146, width: 230, height: 52 };
  const pageMarkup = [
    `<text x="${field.x}" y="${field.y - 12}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">Gift note</text>`,
    `<rect x="${field.x}" y="${field.y}" width="${field.width}" height="${field.height}" rx="9" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<text x="${field.x + 16}" y="${field.y + 31}" font-family="${SANS}" font-size="19" fill="${palette.text}">${escapeXml(note)}</text>`,
  ].join('');
  const flash = move('flash', [[1.0, 'opacity:0'], [1.1, 'opacity:1'], [1.7, 'opacity:0']]);
  const buttonMarkup = [
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="11" fill="${palette.orange}"/>`,
    `<rect class="${flash.className}" style="${flash.rest}" x="${button.x - 6}" y="${button.y - 6}" width="${button.width + 12}" height="${button.height + 12}" rx="15" fill="none" stroke="${palette.orangeLight}" stroke-width="3"/>`,
    `<text x="${button.x + button.width / 2}" y="${button.y + 33}" text-anchor="middle" font-family="${SANS}" font-size="19" font-weight="700" fill="${palette.sky}">Save gift note</text>`,
  ].join('');
  const message = move('message', [[1.3, 'opacity:0'], [1.7, 'opacity:1']]);
  const messageAt = { x: page.x, y: button.y + button.height + 56 };
  const messageMarkup = `<g class="${message.className}" style="${message.rest}"><circle cx="${messageAt.x + 12}" cy="${messageAt.y - 7}" r="12" fill="${GREEN}"/><path d="M${messageAt.x + 6} ${messageAt.y - 6.5}l4.2 4.2 7.6-8.4" fill="none" stroke="${palette.sky}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><text x="${messageAt.x + 34}" y="${messageAt.y}" font-family="${SANS}" font-size="24" font-weight="700" fill="${GREEN}">${escapeXml(saved)}</text></g>`;

  // The pointer that clicks
  const pointerHome = { x: page.x + 420, y: page.y + 330 };
  const onButton = { x: button.x + button.width - 40, y: button.y + 34 };
  const pointer = move('pointer', [
    [0.2, 'transform:translate(0px,0px);opacity:0'],
    [0.35, 'transform:translate(0px,0px);opacity:1'],
    [0.95, `transform:translate(${onButton.x - pointerHome.x}px,${onButton.y - pointerHome.y}px);opacity:1`],
    [1.6, `transform:translate(${onButton.x - pointerHome.x}px,${onButton.y - pointerHome.y}px);opacity:1`],
    [2.0, `transform:translate(${onButton.x - pointerHome.x}px,${onButton.y - pointerHome.y}px);opacity:0`],
  ]);
  const pointerMarkup = `<g class="${pointer.className}" style="${pointer.rest}"><path d="M${pointerHome.x} ${pointerHome.y}l0 28l8 -7l6 13l6 -3l-6 -12l11 0z" fill="${palette.text}" stroke="${palette.sky}" stroke-width="1.5" stroke-linejoin="round"/></g>`;

  // The store, as the state tool read it
  const panel = { x: 712, y: 196, width: 432, height: 236 };
  const items = JSON.stringify(BUG_STATE.items);
  const emptyNote = JSON.stringify(BUG_STATE.giftNote);
  const lineY = (index: number) => panel.y + BAR + 46 + index * 40;
  const ring = move('ring', [[3.6, 'opacity:0'], [4.1, 'opacity:1']]);
  const panelMarkup = [
    `<rect x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<path d="M${panel.x + 12} ${panel.y}h${panel.width - 24}a12 12 0 0 1 12 12v${BAR - 12}h-${panel.width}v-${BAR - 12}a12 12 0 0 1 12-12z" fill="${palette.panelBar}"/>`,
    ...[0, 1, 2].map((index) => `<circle cx="${panel.x + 18 + index * 14}" cy="${panel.y + BAR / 2}" r="4.2" fill="${palette.panelBorder}"/>`),
    `<text x="${panel.x + 66}" y="${panel.y + BAR / 2 + 5}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">CART · STATE TOOL</text>`,
    `<text x="${panel.x + 24}" y="${lineY(0)}" font-family="${MONO}" font-size="20" fill="${palette.textMuted}">items: ${escapeXml(items)}</text>`,
    `<text x="${panel.x + 24}" y="${lineY(1)}" font-family="${MONO}" font-size="20" fill="${palette.text}">giftNote: <tspan fill="${palette.orangeLight}">${escapeXml(emptyNote)}</tspan></text>`,
    `<rect class="${ring.className}" style="${ring.rest}" x="${panel.x + 139}" y="${lineY(1) - 27}" width="36" height="38" rx="8" fill="none" stroke="${palette.orangeLight}" stroke-width="2.2" stroke-dasharray="5 4"/>`,
    `<text class="${ring.className}" style="${ring.rest}" x="${panel.x + 24}" y="${lineY(3) - 10}" font-family="${MONO}" font-size="16" fill="${palette.textFaint}">no event after the click</text>`,
  ].join('');

  // The line between them, and the pulse that does not arrive
  const from = { x: button.x + button.width + 8, y: button.y + button.height / 2 };
  const to = { x: panel.x - 8, y: lineY(1) - 8 };
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const link = `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.5" stroke-dasharray="1.5 7" stroke-linecap="round"/>`;
  const travel = move('travel', [
    [2.0, 'transform:translate(0px,0px);opacity:0'],
    [2.1, 'transform:translate(0px,0px);opacity:1'],
    [3.0, `transform:translate(${middle.x - from.x}px,${middle.y - from.y}px);opacity:0.8`],
    [3.5, `transform:translate(${middle.x - from.x + 30}px,${middle.y - from.y + 4}px);opacity:0`],
  ]);
  const pulse = `<g class="${travel.className}" style="${travel.rest}"><circle cx="${from.x}" cy="${from.y}" r="18" fill="${palette.orange}" fill-opacity="0.22"/><circle cx="${from.x}" cy="${from.y}" r="7" fill="${palette.orange}"/></g>`;
  const halfLit = move('half', [[2.0, 'stroke-dashoffset:100'], [3.0, 'stroke-dashoffset:50'], [3.6, 'stroke-dashoffset:50']]);
  const fade = move('half-fade', [[3.0, 'opacity:1'], [3.8, 'opacity:0.35']]);
  const halfLine = `<g class="${fade.className}" style="${fade.rest}"><line class="${halfLit.className}" style="${halfLit.rest}" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${palette.orange}" stroke-width="2.4" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100"/></g>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 420, y: 520, radius: 560, strength: 0.3 },
    motions,
    layers: [shop.markup, pageMarkup, buttonMarkup, messageMarkup, link, halfLine, pulse, panelMarkup, pointerMarkup],
  });
}
