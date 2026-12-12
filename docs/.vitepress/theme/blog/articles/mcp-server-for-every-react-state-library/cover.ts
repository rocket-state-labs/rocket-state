import { fuelCell } from '../../covers/glyphs.ts';
import { orbitPath, pointOn, satellite, type Ellipse } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { MATCHES, ROWS, storeOf } from './story.ts';

/**
 * The cover of "We Built an MCP Server for Almost Every Major React State Library": eleven
 * stores, one write, one event shape. A ring of eleven satellites over the world, one per store
 * of the capture, and the console of our script at the right. In about six seconds: a fuel cell
 * rises from the world; the satellites light one after another in the order their events
 * arrived, and the console prints each event's type; then `find_in_state "fuel-cell"` is typed
 * and the matches are counted. At rest: the whole ring lit, the column of event types, and the
 * count of matches in orange.
 */
const PREFIX = 'elevenstores';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const lightAt = (index: number) => 1.0 + index * 0.32;

  // The ring: one satellite per store, in the order the events arrived, round from the left
  const ring: Ellipse = { cx: 420, cy: 300, rx: 360, ry: 150 };
  const places = ROWS.map((_, index) => pointOn(ring, Math.PI - (index / ROWS.length) * Math.PI * 2 + 0.2));
  const satellites = ROWS.map((row, index) => satellite(palette, places[index], storeOf(row.type), { below: places[index].y > ring.cy }));
  const lit = ROWS.map((_, index) => {
    const motion = move(`lit-${index}`, [[lightAt(index), 'opacity:0'], [lightAt(index) + 0.2, 'opacity:1']]);
    const at = places[index];
    return `<g class="${motion.className}" style="${motion.rest}"><circle cx="${at.x}" cy="${at.y}" r="26" fill="url(#${glowId})"/><circle cx="${at.x}" cy="${at.y}" r="9.5" fill="${palette.orange}"/><circle cx="${at.x}" cy="${at.y}" r="3.8" fill="${palette.sky}"/></g>`;
  });

  // The fuel cell rises from the world into the middle of the ring, and stays there
  const cell = move('cell', [[0.2, 'transform:translate(0px,140px);opacity:0'], [0.5, 'transform:translate(0px,140px);opacity:1'], [0.95, 'transform:translate(0px,0px);opacity:1']]);
  const label = move('cell-label', [[0.7, 'opacity:0'], [1.0, 'opacity:1']]);

  // The console of our script: each event's type as it arrives, then the search and its count
  const box = { x: 846, y: 58, width: 326, height: 494 };
  const typeLines = ROWS.map((row, index) => {
    const motion = move(`line-${index}`, [[lightAt(index) + 0.05, 'opacity:0'], [lightAt(index) + 0.2, 'opacity:1']]);
    return `<text class="${motion.className}" style="${motion.rest}" x="${box.x + 22}" y="${box.y + 100 + index * 27}" font-family="${MONO}" font-size="14.5" fill="${palette.textMuted}">${escapeXml(row.type)}</text>`;
  });
  const searchY = box.y + 100 + ROWS.length * 27 + 22;
  const search = move('search', [[lightAt(ROWS.length) + 0.1, 'clip-path:inset(0 100% 0 0)'], [lightAt(ROWS.length) + 0.7, 'clip-path:inset(0 0% 0 0)']]);
  const count = move('count', [[lightAt(ROWS.length) + 0.8, 'opacity:0'], [lightAt(ROWS.length) + 1.1, 'opacity:1']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 420, y: 600, radius: 560, strength: 0.36 },
    horizon: { x: 420, y: 1060, radius: 640, turn: 0.6 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, ring),
      ...satellites.map((parts) => parts.dot + parts.label),
      ...lit,
      `<g class="${cell.className}" style="${cell.rest}">${fuelCell(palette, { x: ring.cx, y: ring.cy - 6, size: 1.7 })}</g>`,
      `<text class="${label.className}" style="${label.rest}" x="${ring.cx}" y="${ring.cy + 44}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">"fuel-cell"</text>`,
      terminalWindow(palette, box, 'console of our script', ['$ list_events']),
      ...typeLines,
      `<text class="${search.className}" style="${search.rest}" x="${box.x + 20}" y="${searchY}" font-family="${MONO}" font-size="15" fill="${palette.text}">$ find_in_state "fuel-cell"</text>`,
      `<text class="${count.className}" style="${count.rest}" x="${box.x + 22}" y="${searchY + 30}" font-family="${MONO}" font-size="17" font-weight="700" fill="${palette.orangeLight}">${MATCHES.length} matches</text>`,
    ],
  });
}
