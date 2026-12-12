import type { Composition, MotifContext } from './composition.ts';
import { spreadSatellites } from './composition.ts';
import { pointOnOrbit } from './orbits.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import { ORANGE, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Coding agents: the picture of the home page's "Launch from any orbit". A satellite holds a link
 * to the reader's machine, a terminal in the sky, and a report travels along it. The page's
 * styles move the report; a still picture shows it halfway.
 */
export function composeSignal({ random, idPrefix }: MotifContext): Composition {
  const world = {
    x: between(random, 820, 900),
    y: between(random, 300, 370),
    radius: between(random, 150, 182),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.22, 0.42),
  };
  const orbits: Orbit[] = [1.5, 2.05].map((reach) => ({
    radiusX: world.radius * (reach + between(random, -0.06, 0.06)),
    radiusY: world.radius * reach * between(random, 0.3, 0.36),
    tilt: between(random, -13, 3),
  }));
  const satellites = spreadSatellites(random, 4, orbits.length, -1);
  // The linked satellite is on the outer orbit, on the near side, toward the terminal
  const linkAngle = between(random, 2.25, 2.75);
  satellites.push({ orbit: 1, angle: linkAngle, isLit: true });
  const from = pointOnOrbit(world, orbits[1], linkAngle);
  const terminal = { x: between(random, 300, 420), y: between(random, 90, 150) };
  const beamId = `${idPrefix}-beam`;

  // The link lands on the terminal's lower right corner
  const landX = terminal.x + TERMINAL_WIDTH;
  const landY = terminal.y + TERMINAL_HEIGHT;
  const line = `x1="${short(from.x)}" y1="${short(from.y)}" x2="${short(landX)}" y2="${short(landY)}"`;
  const beam =
    `<line ${line} stroke="${ORANGE}" stroke-opacity="0.16" stroke-width="7" stroke-linecap="round"/>` +
    `<line ${line} stroke="url(#${beamId})" stroke-width="1.5"/>` +
    // The report: one short dash on a line a hundred long, so the page can move it end to end
    `<line class="rs-cover-report" pathLength="100" stroke-dasharray="5 100" stroke-dashoffset="-48" ${line} stroke="${WHITE}" stroke-width="3" stroke-linecap="round"/>`;
  const waves = [22, 38, 54]
    .map(
      (radius, index) =>
        `<path class="rs-cover-wave" style="--rs-cover-wave:${index}" d="M${short(landX + radius * 0.94)} ${short(landY - radius * 0.34)}A${radius} ${radius} 0 0 1 ${short(landX + radius * 0.34)} ${short(landY + radius * 0.94)}" fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="${short(0.6 - index * 0.17)}" stroke-width="1.5" stroke-linecap="round"/>`,
    )
    .join('');
  return {
    world,
    landSpacing: 4.5,
    orbits,
    satellites,
    glow: { x: world.x + world.radius * 0.3, y: world.y + world.radius * 0.7, radius: world.radius * 2.5, strength: 0.34 },
    defs: `<linearGradient id="${beamId}" gradientUnits="userSpaceOnUse" x1="${short(from.x)}" y1="${short(from.y)}" x2="${short(landX)}" y2="${short(landY)}"><stop offset="0" stop-color="${ORANGE_LIGHT}" stop-opacity="0.9"/><stop offset="1" stop-color="${ORANGE_LIGHT}" stop-opacity="0.35"/></linearGradient>`,
    sky: '',
    overlay: `${beam}${waves}${drawTerminal(terminal, random)}`,
  };
}

const TERMINAL_WIDTH = 132;
const TERMINAL_HEIGHT = 86;

/**
 * The reader's machine: a terminal where the server runs, its last lines the events it read,
 * the newest in orange, and the prompt's cursor.
 */
function drawTerminal({ x, y }: { x: number; y: number }, random: () => number): string {
  const lines = [0, 1, 2].map((row) => {
    const width = short(between(random, 46, 92));
    const isNewest = row === 2;
    return `<rect x="14" y="${30 + row * 13}" width="${width}" height="4" rx="2" fill="${isNewest ? ORANGE_LIGHT : WHITE}" fill-opacity="${isNewest ? 0.9 : 0.28}"/>`;
  });
  return (
    `<g transform="translate(${short(x)} ${short(y)})">` +
    `<rect width="${TERMINAL_WIDTH}" height="${TERMINAL_HEIGHT}" rx="11" fill="#1f2227" stroke="${WHITE}" stroke-opacity="0.3"/>` +
    `<path d="M0 19h${TERMINAL_WIDTH}" stroke="${WHITE}" stroke-opacity="0.14"/>` +
    [11, 21, 31].map((offset) => `<circle cx="${offset}" cy="9.5" r="2.6" fill="${WHITE}" fill-opacity="0.28"/>`).join('') +
    lines.join('') +
    `<path d="M14 70l5 4-5 4" fill="none" stroke="${WHITE}" stroke-opacity="0.7" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<rect class="rs-cover-cursor" x="25" y="76" width="10" height="2.6" rx="1" fill="${ORANGE_LIGHT}"/>` +
    '</g>'
  );
}
