import { fuelCell } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { POD, REDUX, waitedEvents, type WaitedEvent } from './story.ts';

/**
 * The cover of "Rocket State vs. Redux Toolkit": two engines in one sky, one session read by an
 * agent. At the left a station, Redux Toolkit, its slice, store and selector modules on one truss;
 * at the right an orbit of three satellites, the pod cart, its count and its badge; at the bottom
 * the session's terminal. In about six seconds: a fuel cell drops into the station's store, which
 * lights and sends its event to the terminal; a fuel cell drops into the orbit, and the three
 * satellites light one after another, each naming what woke it; their events join the first in
 * the one terminal. At rest: the station lit, the chain lit, four lines in the terminal. Nothing is
 * labelled "versus": the two sit side by side.
 */
const PREFIX = 'rtk';
const palette = NIGHT_PALETTE;

/** An event as one terminal line: its type, then its action, origin or trigger. */
function terminalLine(event: WaitedEvent): [string, string] {
  if (event.origin !== undefined) return [event.type, `origin ${event.origin}`];
  if (event.triggeredBy !== undefined) return [event.type, `triggeredBy ${event.triggeredBy.join(', ')}`];
  return [event.type, `action ${event.action?.type ?? ''}`];
}

function module(at: Point, width: number, height: number, small: string, name: string): string {
  return [
    `<rect x="${at.x}" y="${at.y}" width="${width}" height="${height}" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.4"/>`,
    `<text x="${at.x + 14}" y="${at.y + 22}" font-family="${MONO}" font-size="11" letter-spacing="1.2" fill="${palette.textFaint}">${escapeXml(small.toUpperCase())}</text>`,
    `<text x="${at.x + 14}" y="${at.y + 44}" font-family="${MONO}" font-size="15" fill="${palette.text}">${escapeXml(name)}</text>`,
  ].join('');
}

/** A solar wing: a frame of thin cells, as the station's panels. */
function wing(x: number, y: number): string {
  const cells = [0, 1, 2, 3].map((index) => `<line x1="${x + 6 + index * 12}" y1="${y + 4}" x2="${x + 6 + index * 12}" y2="${y + 76}" stroke="${palette.panelBorder}" stroke-width="1"/>`);
  return `<rect x="${x}" y="${y}" width="52" height="80" rx="4" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>${cells.join('')}`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const shown = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The station: a truss, two wings, and the slice, store and selector modules
  const truss = { y: 236, from: 84, to: 506 };
  const store: Point = { x: 212, y: 204 };
  const station = [
    `<line x1="${truss.from}" y1="${truss.y}" x2="${truss.to}" y2="${truss.y}" stroke="${palette.textFaint}" stroke-width="3" stroke-opacity="0.6"/>`,
    wing(truss.from - 52, truss.y - 40),
    wing(truss.to, truss.y - 40),
    module({ x: 100, y: 120 }, 140, 60, 'slice', 'cartSlice'),
    module({ x: 330, y: 120 }, 172, 60, 'selector', 'selectItemCount'),
    `<line x1="170" y1="180" x2="170" y2="${truss.y}" stroke="${palette.textFaint}" stroke-width="2" stroke-opacity="0.6"/><line x1="416" y1="180" x2="416" y2="${truss.y}" stroke="${palette.textFaint}" stroke-width="2" stroke-opacity="0.6"/>`,
    module(store, 160, 64, 'store', 'configureStore'),
    `<text x="300" y="98" text-anchor="middle" font-family="${MONO}" font-size="15" letter-spacing="2" fill="${palette.textMuted}">REDUX TOOLKIT</text>`,
  ].join('');
  const storeLit = move('store-lit', [[1.0, 'opacity:0'], [1.25, 'opacity:1']]);
  const storeGlow = `<rect x="${store.x - 4}" y="${store.y - 4}" width="168" height="72" rx="15" fill="${palette.orange}" fill-opacity="0.14" stroke="${palette.orange}" stroke-width="2"/>`;
  const pill = move('pill', [[1.1, 'opacity:0'], [1.4, 'opacity:1']]);
  const pillMarkup = `<rect x="${store.x + 8}" y="${store.y + 78}" width="144" height="28" rx="14" fill="${palette.orange}" fill-opacity="0.2" stroke="${palette.orange}"/><text x="${store.x + 80}" y="${store.y + 97}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.orangeLight}">cart/added</text>`;

  // The orbit, and the pod cart's three satellites on it
  const orbit = { cx: 872, cy: 222, rx: 232, ry: 92 };
  const places: Point[] = [0.95, 0.5, 0.05].map((turn) => pointOn(orbit, Math.PI * turn));
  const podEvents = waitedEvents(POD);
  const names = podEvents.map((event) => event.type.split('/')[1] ?? event.type);
  const satellites = places.map((at, index) => {
    const lit = move(`sat-${index}`, [[2.7 + index * 0.4, 'opacity:0'], [2.9 + index * 0.4, 'opacity:1']]);
    const [, detail] = terminalLine(podEvents[index]);
    const isBelow = index === 1;
    const labelY = isBelow ? at.y + 38 : at.y - 26;
    const detailY = isBelow ? at.y + 60 : at.y + 36;
    // The two at the ends of the orbit set their detail inward, clear of the station and the edge
    const detailAnchor = ['start', 'middle', 'end'][index] ?? 'middle';
    const detailX = at.x + [-14, 0, 14][index];
    return [
      `<circle cx="${at.x}" cy="${at.y}" r="11" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.textMuted}"/>`,
      `<text x="${at.x}" y="${labelY}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(names[index] ?? '')}</text>`,
      shown(lit, `<circle cx="${at.x}" cy="${at.y}" r="30" fill="${palette.orange}" fill-opacity="0.18"/><circle cx="${at.x}" cy="${at.y}" r="11" fill="${palette.orange}"/><circle cx="${at.x}" cy="${at.y}" r="4.5" fill="${palette.sky}"/><text x="${detailX}" y="${detailY}" text-anchor="${detailAnchor}" font-family="${MONO}" font-size="13" fill="${palette.orangeLight}">${escapeXml(detail)}</text>`),
    ].join('');
  });
  const chain = places.slice(1).map((at, index) => {
    const from = places[index];
    const lit = move(`chain-${index}`, [[2.9 + index * 0.4, 'opacity:0'], [3.1 + index * 0.4, 'opacity:1']]);
    return shown(lit, `<line x1="${from.x}" y1="${from.y}" x2="${at.x}" y2="${at.y}" stroke="${palette.orange}" stroke-width="2" stroke-opacity="0.8" stroke-dasharray="2 6" stroke-linecap="round"/>`);
  });

  // Two fuel cells drop: into the store, then into the first satellite
  const drop = (name: string, from: Point, to: Point, at: number) => {
    const motion = move(name, [
      [at, `${offsetTo(from, from)};opacity:0`],
      [at + 0.1, `${offsetTo(from, from)};opacity:1`],
      [at + 0.65, `${offsetTo(from, to)};opacity:1`],
      [at + 0.8, `${offsetTo(from, to)};opacity:0`],
    ]);
    return shown(motion, fuelCell(palette, { x: from.x, y: from.y, size: 1.2 }));
  };

  // The session's terminal: the station's event, then the satellites'
  const box = { x: 236, y: 404, width: 728, height: 196 };
  const terminal = terminalWindow(palette, box, 'session', []);
  const lines = [waitedEvents(REDUX)[0], ...podEvents].map((event, index) => {
    const [head, detail] = terminalLine(event);
    const y = box.y + 70 + index * 32;
    const lit = move(`line-${index}`, [[index === 0 ? 1.6 : 3.0 + (index - 1) * 0.4, 'opacity:0'], [index === 0 ? 1.85 : 3.25 + (index - 1) * 0.4, 'opacity:1']]);
    return shown(
      lit,
      `<text x="${box.x + 30}" y="${y}" font-family="${MONO}" font-size="17" fill="${palette.text}">${escapeXml(head)}</text><text x="${box.x + 340}" y="${y}" font-family="${MONO}" font-size="16" fill="${index === 0 ? palette.textMuted : palette.orangeLight}">${escapeXml(detail)}</text>`,
    );
  });
  const pulse = (name: string, from: Point, at: number) => {
    const to: Point = { x: from.x, y: box.y + 10 };
    const motion = move(name, [
      [at, `${offsetTo(from, from)};opacity:0`],
      [at + 0.1, `${offsetTo(from, from)};opacity:1`],
      [at + 0.5, `${offsetTo(from, to)};opacity:1`],
      [at + 0.6, `${offsetTo(from, to)};opacity:0`],
    ]);
    return shown(motion, `<circle cx="${from.x}" cy="${from.y}" r="6" fill="${palette.orange}"/>`);
  };

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 330, radius: 620, strength: 0.24 },
    motions,
    layers: [
      orbitPath(palette, orbit),
      station,
      shown(storeLit, storeGlow),
      shown(pill, pillMarkup),
      ...chain,
      ...satellites,
      terminal,
      ...lines,
      drop('drop-store', { x: 292, y: 24 }, { x: 292, y: 210 }, 0.3),
      drop('drop-orbit', { x: places[0].x, y: 24 }, places[0], 2.0),
      pulse('pulse-store', { x: 292, y: 312 }, 1.25),
      pulse('pulse-orbit', { x: places[1].x, y: places[1].y + 14 }, 3.8),
    ],
  });
}
