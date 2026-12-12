import { beam, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CART, changeLine, labelOf, SAVED, SAVED_BADGE, SAVED_TOTAL, STATUS, type ReportedEvent } from './story.ts';

/**
 * The cover of "We Didn't Need Another State Management Library": one click lands in two homes,
 * and one list shows both, with different detail. The shop at the left, its "Save for later"
 * button; under it two orbits, the Valtio store on the upper one and the three pods on the lower;
 * at the right the agent's list. In about six seconds: the button is pressed, the pods light left
 * to right and their events are written, each with its origin or its trigger; a beat later the
 * Valtio store flashes pale and its event is written with the paths alone. At rest: the four
 * events, the pods' in orange and the store's in white.
 */
const PREFIX = 'understand';
const palette = NIGHT_PALETTE;

/** An event as the list writes it: its type, then what it says beyond the paths. */
function detailOf(event: ReportedEvent): string {
  if (event.origin !== undefined) return `origin ${event.origin}`;
  const changes = (event.changes ?? []).map((change) => changeLine(change, labelOf(event))).join('  ');
  if (event.triggeredBy !== undefined) return `triggeredBy ${event.triggeredBy.join(', ')}${changes === '' ? '' : `  ${changes}`}`;
  return changes;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const layers: string[] = [];

  // The shop and its button
  const app = (STATUS.result as { app?: string }).app ?? '';
  const shop = browserWindow(palette, { x: 48, y: 56, width: 420, height: 196 }, 'localhost/cart', app);
  layers.push(shop.markup);
  const button = { x: shop.page.x, y: shop.page.y + 44, width: 196, height: 46 };
  const pressed = move('press', [[0.35, 'opacity:0'], [0.5, 'opacity:1'], [0.8, 'opacity:0']]);
  layers.push(`<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="23" fill="${palette.panelBar}" stroke="${palette.orange}" stroke-width="1.6"/>`);
  layers.push(`<rect class="${pressed.className}" style="${pressed.rest}" x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="23" fill="${palette.orange}" fill-opacity="0.35"/>`);
  layers.push(`<text x="${button.x + button.width / 2}" y="${button.y + 29}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${palette.text}">Save for later</text>`);
  layers.push(`<text x="${button.x + button.width + 24}" y="${button.y + 29}" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">fuel-cell</text>`);

  // Two orbits: the Valtio store above, the pods below
  const upper = { cx: 330, cy: 310, rx: 270, ry: 40 };
  const lower = { cx: 330, cy: 430, rx: 270, ry: 74 };
  layers.push(orbitPath(palette, upper, { nearHalfOnly: true }), orbitPath(palette, lower, { nearHalfOnly: true }));
  const cartAt = pointOn(upper, Math.PI * 0.5);
  const podsAt: Point[] = [0.82, 0.5, 0.18].map((turn) => pointOn(lower, Math.PI * turn));
  const pods = [SAVED, SAVED_TOTAL, SAVED_BADGE];

  // The pods' trigger chain: a beam from each to the next
  podsAt.slice(1).forEach((to, index) => {
    const ray = beam(palette, podsAt[index], to);
    const drawn = move(`chain-${index}`, [[1.1 + index * 0.4, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [1.4 + index * 0.4, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
    layers.push(ray.soft.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `));
    layers.push(ray.bright.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `));
  });
  pods.forEach((event, index) => {
    const at = podsAt[index];
    const parts = satellite(palette, at, labelOf(event), { below: true });
    layers.push(parts.dot, parts.label);
    const lit = move(`pod-${index}`, [[0.8 + index * 0.4, 'opacity:0'], [1.0 + index * 0.4, 'opacity:1']]);
    layers.push(`<g class="${lit.className}" style="${lit.rest}"><circle cx="${at.x}" cy="${at.y}" r="30" fill="url(#${glowId})"/><circle cx="${at.x}" cy="${at.y}" r="11" fill="${palette.orange}"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.sky}"/></g>`);
  });
  const cartParts = satellite(palette, cartAt, `${labelOf(CART)} (Valtio)`);
  layers.push(cartParts.dot, cartParts.label);
  const flashed = move('cart', [[2.5, 'opacity:0'], [2.7, 'opacity:1']]);
  layers.push(`<g class="${flashed.className}" style="${flashed.rest}"><circle cx="${cartAt.x}" cy="${cartAt.y}" r="11" fill="${palette.text}"/><circle cx="${cartAt.x}" cy="${cartAt.y}" r="4.5" fill="${palette.sky}"/></g>`);

  // The agent's list: one event after another, two lines each
  const box = { x: 700, y: 96, width: 456, height: 380 };
  layers.push(terminalWindow(palette, box, 'agent', []));
  const written: Array<{ event: ReportedEvent; at: number; isPod: boolean }> = [
    ...pods.map((event, index) => ({ event, at: 1.0 + index * 0.4, isPod: true })),
    { event: CART, at: 2.8, isPod: false },
  ];
  written.forEach(({ event, at, isPod }, index) => {
    const top = box.y + 74 + index * 70;
    const shown = move(`line-${index}`, [[at, 'opacity:0'], [at + 0.25, 'opacity:1']]);
    const typeColour = isPod ? palette.orangeLight : palette.text;
    const detailColour = isPod ? palette.orange : palette.textMuted;
    layers.push(
      `<g class="${shown.className}" style="${shown.rest}"><circle cx="${box.x + 26}" cy="${top - 5}" r="4" fill="${typeColour}"/><text x="${box.x + 40}" y="${top}" font-family="${MONO}" font-size="16" font-weight="600" fill="${typeColour}">${escapeXml(event.type)}</text><text x="${box.x + 40}" y="${top + 25}" font-family="${MONO}" font-size="14.5" fill="${detailColour}" xml:space="preserve">${escapeXml(detailOf(event))}</text></g>`,
    );
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 300, y: 600, radius: 520, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers,
  });
}
