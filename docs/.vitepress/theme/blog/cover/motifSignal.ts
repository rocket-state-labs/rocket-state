import type { Composition, MotifContext } from './composition.ts';
import { lightFor, pick, spreadSatellites } from './composition.ts';
import { pointOnOrbit } from './orbits.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import type { Random } from './random.ts';
import { ORANGE, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Coding agents: the picture of the home page's "Launch from any orbit". A satellite holds a link
 * to the reader's machine, a terminal in the sky, and a report travels along it. The page's
 * styles move the report; a still picture shows it halfway. The slug chooses where the world and
 * the terminal stand, how near the camera is, and how many orbits there are.
 */
interface Stage {
  world: { x: [number, number]; y: [number, number]; radius: [number, number] };
  terminal: { x: [number, number]; y: [number, number] };
}

const STAGES: Stage[] = [
  // The world at the right, the terminal high on the left
  { world: { x: [820, 900], y: [300, 370], radius: [150, 185] }, terminal: { x: [300, 420], y: [90, 150] } },
  // Near: a large world low at the right, the terminal above its shoulder
  { world: { x: [930, 1040], y: [470, 560], radius: [220, 270] }, terminal: { x: [520, 640], y: [70, 120] } },
  // A small world high at the right, the terminal low in the middle
  { world: { x: [960, 1060], y: [150, 220], radius: [100, 130] }, terminal: { x: [430, 560], y: [390, 450] } },
  // Far: a small world in the middle, the terminal far to its left
  { world: { x: [760, 860], y: [330, 390], radius: [85, 110] }, terminal: { x: [300, 400], y: [140, 200] } },
];

const TERMINAL_WIDTH = 132;
const TERMINAL_HEIGHT = 86;

/** The point of the outer orbit's near half nearest the terminal: where the link is held. */
function linkAngle(world: Composition['world'], orbit: Orbit, target: { x: number; y: number }): number {
  let best = Math.PI / 2;
  let bestDistance = Infinity;
  for (let step = 1; step < 30; step += 1) {
    const angle = (step / 30) * Math.PI;
    const point = pointOnOrbit(world, orbit, angle);
    const distance = Math.hypot(point.x - target.x, point.y - target.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = angle;
    }
  }
  return best;
}

export function composeSignal({ random, idPrefix }: MotifContext): Composition {
  const stage = pick(random, STAGES);
  const world = {
    x: between(random, ...stage.world.x),
    y: between(random, ...stage.world.y),
    radius: between(random, ...stage.world.radius),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.15, 0.5),
  };
  const direction = random() < 0.5 ? -1 : 1;
  const orbitCount = 1 + Math.floor(random() * 3);
  const orbits: Orbit[] = Array.from({ length: orbitCount }, (_unused, index) => ({
    radiusX: world.radius * (1.45 + index * 0.5 + between(random, -0.06, 0.06)),
    radiusY: world.radius * (1.45 + index * 0.5) * between(random, 0.28, 0.38),
    tilt: direction * between(random, 2, 14),
  }));
  const terminal = { x: between(random, ...stage.terminal.x), y: between(random, ...stage.terminal.y) };
  const landX = terminal.x + TERMINAL_WIDTH;
  const landY = terminal.y + TERMINAL_HEIGHT / 2;
  const outer = orbits.length - 1;
  const angle = linkAngle(world, orbits[outer], { x: landX, y: landY });
  const satellites = spreadSatellites(random, 2 + Math.floor(random() * 4), orbits.length, -1);
  satellites.push({ orbit: outer, angle, isLit: true });
  const from = pointOnOrbit(world, orbits[outer], angle);
  const beamId = `${idPrefix}-beam`;
  const line = `x1="${short(from.x)}" y1="${short(from.y)}" x2="${short(landX)}" y2="${short(landY)}"`;
  const beam =
    `<line ${line} stroke="${ORANGE}" stroke-opacity="0.16" stroke-width="7" stroke-linecap="round"/>` +
    `<line ${line} stroke="url(#${beamId})" stroke-width="1.5"/>` +
    // The report: one short dash on a line a hundred long, so the page can move it end to end
    `<line class="rs-cover-report" pathLength="100" stroke-dasharray="5 100" stroke-dashoffset="-48" ${line} stroke="${WHITE}" stroke-width="3" stroke-linecap="round"/>`;
  return {
    world,
    landSpacing: 4.5,
    orbits,
    satellites,
    glow: lightFor(random, { x: world.x + world.radius * 0.3, y: world.y + world.radius * 0.6 }, world.radius),
    busy: [{ x: terminal.x + TERMINAL_WIDTH / 2, y: terminal.y + TERMINAL_HEIGHT / 2, radius: 110 }],
    defs: `<linearGradient id="${beamId}" gradientUnits="userSpaceOnUse" x1="${short(from.x)}" y1="${short(from.y)}" x2="${short(landX)}" y2="${short(landY)}"><stop offset="0" stop-color="${ORANGE_LIGHT}" stop-opacity="0.9"/><stop offset="1" stop-color="${ORANGE_LIGHT}" stop-opacity="0.35"/></linearGradient>`,
    sky: '',
    overlay: `${beam}${drawWaves(landX, landY)}${drawTerminal(terminal, random)}`,
  };
}

/** The signal arriving: arcs opening at the terminal's right edge. */
function drawWaves(x: number, y: number): string {
  return [22, 38, 54]
    .map(
      (radius, index) =>
        `<path class="rs-cover-wave" style="--rs-cover-wave:${index}" d="M${short(x + radius * 0.7)} ${short(y - radius * 0.7)}A${radius} ${radius} 0 0 1 ${short(x + radius * 0.7)} ${short(y + radius * 0.7)}" fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="${short(0.6 - index * 0.17)}" stroke-width="1.5" stroke-linecap="round"/>`,
    )
    .join('');
}

/**
 * The reader's machine: a terminal where the server runs, its last lines the events it read,
 * the newest in orange, and the prompt's cursor.
 */
function drawTerminal({ x, y }: { x: number; y: number }, random: Random): string {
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
