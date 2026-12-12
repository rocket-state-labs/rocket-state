import { beam, offsetTo, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { badgeOf, laneOf, RUNS, TYPO } from './story.ts';

/**
 * The cover of "AI-Powered Debugging for TanStack Query": the screen says 12, the server said yes,
 * and an invalidation reached for a key nothing has. The shop's badge and button at the left, the
 * query cache at the right (the `["stock"]` query, and an empty slot where `["stocks"]` would
 * be), and on an orbit the click's three steps: the mutation, the invalidation, the stock fetch.
 * In about five seconds: the click, the mutation lights with what the server answered, the
 * invalidation's beam reaches for `["stocks"]` and finds nothing, `matched: 0`; the stock fetch
 * never lights and the badge stays at 12. At rest: that, as a still.
 */
const PREFIX = 'tsq';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const styled = (motion: Motion) => `class="${motion.className}" style="${motion.rest}"`;
  const glowId = `${PREFIX}-sat-glow`;

  const success = TYPO.find((event) => laneOf(event) === 'mutations' && event.action?.type === 'success');
  const answer = (success?.changes ?? []).find((change) => change.path.endsWith('.data'))?.after as { left?: number } | undefined;
  const call = TYPO.find((event) => laneOf(event) === 'calls');
  const asked = ((call?.changes ?? [])[0]?.after as { filters?: { queryKey?: string[] } } | undefined)?.filters?.queryKey ?? [];
  const askedKey = JSON.stringify(asked);
  const matched = String(call?.action?.matched ?? '');
  const badge = badgeOf(RUNS.typo);

  // The shop
  const shop = browserWindow(palette, { x: 40, y: 56, width: 420, height: 262 }, 'localhost/shop', 'Orbit Supply');
  const { page } = shop;
  const button = { x: page.x, y: page.y + 102, width: 200, height: 46 };
  const ring = move('ring', [[0.3, 'opacity:0'], [0.5, 'opacity:1'], [1.4, 'opacity:0.45']]);
  const shopMarkup = [
    shop.markup,
    `<text x="${page.x}" y="${page.y + 68}" font-family="${SANS}" font-size="24" font-weight="700" fill="${palette.text}">Fuel cells in stock: ${escapeXml(badge)}</text>`,
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="23" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<text x="${button.x + button.width / 2}" y="${button.y + 29}" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="600" fill="${palette.text}">Reserve one</text>`,
    `<circle ${styled(ring)} cx="${button.x + button.width - 26}" cy="${button.y + button.height / 2}" r="18" fill="none" stroke="${palette.orangeLight}" stroke-width="2.4"/>`,
  ].join('');

  // The cache: the stock query, and an empty slot where the asked key would be
  const rack = { x: 770, y: 56, width: 390, height: 262 };
  const card = { x: rack.x + 24, y: rack.y + 64, width: rack.width - 48, height: 70 };
  const slot = { x: rack.x + 24, y: rack.y + 156, width: rack.width - 48, height: 70 };
  const slotLit = move('slot', [[2.9, 'opacity:0'], [3.3, 'opacity:1']]);
  const rackMarkup = [
    `<rect x="${rack.x}" y="${rack.y}" width="${rack.width}" height="${rack.height}" rx="14" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<text x="${rack.x + 24}" y="${rack.y + 38}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">QUERY CACHE</text>`,
    `<rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="10" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<text x="${card.x + 18}" y="${card.y + 30}" font-family="${MONO}" font-size="18" fill="${palette.text}">["stock"]</text>`,
    `<text x="${card.x + 18}" y="${card.y + 54}" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">fuelCells: ${escapeXml(badge)} · fresh</text>`,
    `<rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" rx="10" fill="none" stroke="${palette.textFaint}" stroke-dasharray="6 6"/>`,
    `<text x="${slot.x + 18}" y="${slot.y + 30}" font-family="${MONO}" font-size="18" fill="${palette.textFaint}">${escapeXml(askedKey)}</text>`,
    `<text x="${slot.x + 18}" y="${slot.y + 54}" font-family="${MONO}" font-size="14" fill="${palette.textFaint}">no such query</text>`,
    `<rect ${styled(slotLit)} x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" rx="10" fill="${palette.orange}" fill-opacity="0.08" stroke="${palette.orange}" stroke-width="1.6" stroke-dasharray="6 6"/>`,
  ].join('');

  // The orbit, and the click's three steps on it
  const orbit = { cx: 600, cy: 470, rx: 500, ry: 74 };
  const places: Point[] = [0.86, 0.5, 0.14].map((turn) => pointOn(orbit, Math.PI * turn));
  const names = ['mutation', 'invalidateQueries', 'stock fetch'];
  const satellites = names.map((name, index) => satellite(palette, places[index], name, { glowId: index === 1 ? glowId : '' }));
  const mutationLit = move('mutation', [[1.1, 'opacity:0'], [1.4, 'opacity:1']]);
  const mutationNote = move('mutation-note', [[1.3, 'opacity:0'], [1.7, 'opacity:1']]);
  const callLit = move('call', [[1.9, 'opacity:0'], [2.2, 'opacity:1']]);
  const matchedNote = move('matched', [[3.1, 'opacity:0'], [3.5, 'opacity:1']]);
  const fetchNote = move('fetch-note', [[3.8, 'opacity:0'], [4.3, 'opacity:1']]);
  const clickAt: Point = { x: button.x + button.width - 26, y: button.y + button.height + 4 };
  const toMutation = move('to-mutation', [
    [0.55, 'transform:translate(0px,0px);opacity:0'],
    [0.6, 'transform:translate(0px,0px);opacity:1'],
    [1.15, `${offsetTo(clickAt, places[0])};opacity:1`],
    [1.25, `${offsetTo(clickAt, places[0])};opacity:0`],
  ]);
  const toCall = move('to-call', [
    [1.5, 'transform:translate(0px,0px);opacity:0'],
    [1.55, 'transform:translate(0px,0px);opacity:1'],
    [2.0, `${offsetTo(places[0], places[1])};opacity:1`],
    [2.1, `${offsetTo(places[0], places[1])};opacity:0`],
  ]);
  const reach: Point = { x: slot.x + slot.width / 2 - 40, y: slot.y + slot.height };
  const ray = beam(palette, places[1], reach);
  const drawn = move('beam', [[2.2, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [3.0, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
  const lit = (markup: string, motion: Motion) => markup.replace('<line ', `<line class="${motion.className}" style="${motion.rest}" `);
  const overlay = (at: Point, motion: Motion, fill: string) =>
    `<g ${styled(motion)}><circle cx="${at.x}" cy="${at.y}" r="11" fill="${fill}"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.sky}"/></g>`;
  const pulse = (at: Point, motion: Motion) =>
    `<g ${styled(motion)}><circle cx="${at.x}" cy="${at.y}" r="12" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${at.x}" cy="${at.y}" r="5.5" fill="${palette.orangeLight}"/></g>`;

  const orbitMarkup = [
    orbitPath(palette, orbit, { nearHalfOnly: true }),
    lit(ray.soft, drawn),
    lit(ray.bright, drawn),
    ...satellites.map((parts, index) => parts.dot + (index === 2 ? `<g opacity="0.5">${parts.label}</g>` : parts.label)),
    overlay(places[0], mutationLit, palette.text),
    `<g ${styled(callLit)}><circle cx="${places[1].x}" cy="${places[1].y}" r="34" fill="url(#${glowId})"/><circle cx="${places[1].x}" cy="${places[1].y}" r="12" fill="${palette.orange}"/><circle cx="${places[1].x}" cy="${places[1].y}" r="4.5" fill="${palette.sky}"/></g>`,
    `<text ${styled(mutationNote)} x="${places[0].x}" y="${places[0].y + 38}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">success · left: ${escapeXml(String(answer?.left ?? ''))}</text>`,
    `<text ${styled(matchedNote)} x="${places[1].x}" y="${places[1].y + 40}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.orangeLight}">${escapeXml(askedKey)} · matched: ${escapeXml(matched)}</text>`,
    `<text ${styled(fetchNote)} x="${places[2].x}" y="${places[2].y + 38}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textFaint}">no event</text>`,
    pulse(clickAt, toMutation),
    pulse(places[0], toCall),
  ].join('');

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 620, y: 560, radius: 520, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [shopMarkup, rackMarkup, orbitMarkup],
  });
}
