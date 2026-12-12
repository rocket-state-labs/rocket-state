import { offsetTo, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Frame, type Motion } from '../../covers/timing.ts';
import { browserWindow, editorWindow, escapeXml } from '../../covers/windows.ts';
import { ADDED, BEFORE, BEFORE_STATUS, OPENED, pageOf } from './story.ts';

/**
 * The cover of "How to Give Cursor Real-Time Visibility Into Your Application State": the state
 * says open and the screen says shut. The shop at the left, its drawer's slot a dashed outline;
 * an editor at the right (no product's logo) with the drawer's code and the agent's panel. In about
 * six seconds: the badge ticks to 1; the click's two events leave the app on the orbit, one after
 * the other, and land in the panel; the second unfolds as the change of `Ui.drawerOpen`, lit. At
 * rest: the change glowing in the panel, the drawer's slot still empty, and the two words of it.
 */
const PREFIX = 'cursor';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Frame[]): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const moving = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The shop: the button, the badge that ticks, and the drawer's slot, shut
  const shop = browserWindow(palette, { x: 48, y: 78, width: 540, height: 336 }, 'localhost:5173', BEFORE_STATUS.app ?? '');
  const { page } = shop;
  const after = pageOf(BEFORE, 'after the click');
  const before = pageOf(BEFORE, 'before the click');
  const button = { x: page.x, y: page.y + 52, width: 220, height: 48 };
  const pressed = move('press', [[0.55, 'opacity:0'], [0.65, 'opacity:0.6'], [1.0, 'opacity:0']]);
  const badgeAt: Point = { x: page.x + 268, y: button.y + button.height / 2 };
  const badgeOld = move('badge-old', [[0.7, 'opacity:1'], [0.8, 'opacity:0']]);
  const badgeNew = move('badge-new', [[0.7, 'opacity:0'], [0.8, 'opacity:1']]);
  const badgePulse = move('badge-pulse', [[0.75, 'opacity:0'], [0.85, 'opacity:0.8'], [1.6, 'opacity:0']]);
  const badgeText = (text: string, motion: Motion) =>
    moving(motion, `<text x="${badgeAt.x}" y="${badgeAt.y + 8}" text-anchor="middle" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">${escapeXml(text)}</text>`);
  const slot = { x: page.x + page.width - 150, y: page.y + 20, width: 150, height: page.height - 30 };
  const shopInside = [
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    moving(pressed, `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.orange}"/>`),
    `<text x="${button.x + button.width / 2}" y="${button.y + 30}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${palette.text}">Add a fuel cell</text>`,
    moving(badgePulse, `<circle cx="${badgeAt.x}" cy="${badgeAt.y}" r="32" fill="${palette.orange}" fill-opacity="0.3"/>`),
    `<circle cx="${badgeAt.x}" cy="${badgeAt.y}" r="21" fill="${palette.panelBar}" stroke="${palette.orange}" stroke-width="1.6"/>`,
    badgeText(before.badge, badgeOld),
    badgeText(after.badge, badgeNew),
    `<rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" rx="10" fill="none" stroke="${palette.textFaint}" stroke-width="1.6" stroke-dasharray="6 7"/>`,
    `<text x="${slot.x + slot.width / 2}" y="${slot.y + slot.height / 2 + 6}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textFaint}">drawer</text>`,
  ].join('');

  // The editor: the drawer's code at the left, the agent's panel at the right
  const editorBox = { x: 650, y: 78, width: 502, height: 336 };
  const editor = editorWindow(palette, editorBox, 'drawer.tsx', ['function Drawer() {', '  const drawerOpen =', '    useUi.getState()', '      .drawerOpen;', '  return (', '    <aside hidden=', '      {!drawerOpen}>', '  );', '}'], 30);
  const panel = { x: editorBox.x + 286, y: editorBox.y + 34, width: editorBox.width - 286, height: editorBox.height - 34 };
  const panelMarkup = [
    `<rect x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" fill="${palette.panelBar}"/>`,
    `<line x1="${panel.x}" x2="${panel.x}" y1="${panel.y}" y2="${panel.y + panel.height}" stroke="${palette.panelBorder}"/>`,
    `<text x="${panel.x + 18}" y="${panel.y + 30}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">AGENT</text>`,
  ].join('');
  const rows = [ADDED, OPENED].map((event, index) => ({ event, at: { x: panel.x + 18, y: panel.y + 66 + index * 34 } }));

  // The orbit under the two windows, and the two events travelling it into the panel
  const orbit = { cx: 600, cy: 420, rx: 470, ry: 108 };
  const start = pointOn(orbit, Math.PI * 0.86);
  const middle = pointOn(orbit, Math.PI * 0.5);
  const end = pointOn(orbit, Math.PI * 0.14);
  const travellers = rows.map(({ event, at }, index) => {
    const delay = index * 0.55;
    const landing: Point = { x: at.x + 6, y: at.y - 5 };
    const dot = move(`event-${index}`, [
      [1.0 + delay, `${offsetTo(start, start)};opacity:0`],
      [1.1 + delay, `${offsetTo(start, start)};opacity:1`],
      [1.7 + delay, `${offsetTo(start, middle)};opacity:1`],
      [2.3 + delay, `${offsetTo(start, end)};opacity:1`],
      [2.7 + delay, `${offsetTo(start, landing)};opacity:1`],
      [2.8 + delay, `${offsetTo(start, landing)};opacity:0`],
    ]);
    const row = move(`row-${index}`, [[2.7 + delay, 'opacity:0'], [2.9 + delay, 'opacity:1']]);
    const name = event.action?.type ?? event.type;
    return [
      // The dot carries its action's name as it travels
      moving(
        dot,
        `<circle cx="${start.x}" cy="${start.y}" r="15" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${start.x}" cy="${start.y}" r="6.5" fill="${palette.orangeLight}"/><text x="${start.x}" y="${start.y + 34}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">${escapeXml(name)}</text>`,
      ),
      moving(row, `<circle cx="${at.x + 6}" cy="${at.y - 5}" r="4.5" fill="${index === 1 ? palette.orange : palette.textMuted}"/><text x="${at.x + 20}" y="${at.y}" font-family="${MONO}" font-size="16" fill="${index === 1 ? palette.text : palette.textMuted}">${escapeXml(name)}</text>`),
    ].join('');
  });

  // The change the second event carried, unfolded in the panel and lit
  const change = OPENED.changes?.[0];
  const chip = { x: panel.x + 14, y: panel.y + 150, width: panel.width - 28, height: 96 };
  const chipShown = move('chip', [[3.5, 'opacity:0'], [3.9, 'opacity:1']]);
  const chipMarkup = [
    `<rect x="${chip.x - 8}" y="${chip.y - 8}" width="${chip.width + 16}" height="${chip.height + 16}" rx="16" fill="${palette.orange}" fill-opacity="0.12"/>`,
    `<rect x="${chip.x}" y="${chip.y}" width="${chip.width}" height="${chip.height}" rx="12" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="1.8"/>`,
    `<text x="${chip.x + 16}" y="${chip.y + 36}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(change?.path ?? '')}</text>`,
    `<text x="${chip.x + 16}" y="${chip.y + 70}" font-family="${MONO}" font-size="20" font-weight="700" fill="${palette.orangeLight}">${escapeXml(`${JSON.stringify(change?.before)} → ${JSON.stringify(change?.after)}`)}</text>`,
  ].join('');

  // The two words of the picture
  const words = move('words', [[4.4, 'opacity:0'], [5.0, 'opacity:1']]);
  const wordsMarkup = `<text x="600" y="584" text-anchor="middle" font-family="${MONO}" font-size="24" fill="${palette.text}"><tspan fill="${palette.orangeLight}">State: open.</tspan>  <tspan fill="${palette.textMuted}">Screen: shut.</tspan></text>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 880, y: 560, radius: 520, strength: 0.3 },
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      shop.markup,
      shopInside,
      editor.markup,
      panelMarkup,
      ...travellers,
      moving(chipShown, chipMarkup),
      moving(words, wordsMarkup),
    ],
  });
}
