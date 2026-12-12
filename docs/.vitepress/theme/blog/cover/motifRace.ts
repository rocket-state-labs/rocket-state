import type { Composition, MotifContext } from './composition.ts';
import { lightFor, pick } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import { ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * State management: the lanes of a race across the night, each a light with a tail, the home page's
 * benchmark races drawn as streaks. The orange one is out in front. The slug chooses how many
 * lanes there are, whether they climb, where they run, and where the world watches from.
 */
const STAGES = [
  // The world at the top right corner, the lanes below it
  { world: { x: [1060, 1120], y: [70, 120], radius: [140, 165] }, lanes: { top: [290, 330], bottom: [520, 560] } },
  // The world low at the right, the lanes high
  { world: { x: [1030, 1110], y: [520, 580], radius: [150, 190] }, lanes: { top: [90, 130], bottom: [330, 380] } },
  // A far, small world high in the middle, the lanes across the lower half
  { world: { x: [820, 920], y: [110, 160], radius: [60, 80] }, lanes: { top: [280, 320], bottom: [500, 560] } },
];

export function composeRace({ random, idPrefix, glowId }: MotifContext): Composition {
  const stage = pick(random, STAGES);
  const world = {
    x: between(random, stage.world.x[0], stage.world.x[1]),
    y: between(random, stage.world.y[0], stage.world.y[1]),
    radius: between(random, stage.world.radius[0], stage.world.radius[1]),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.15, 0.45),
  };
  const orbits: Orbit[] = [
    {
      radiusX: world.radius * between(random, 1.5, 1.8),
      radiusY: world.radius * between(random, 0.4, 0.52),
      tilt: (random() < 0.5 ? -1 : 1) * between(random, 6, 18),
    },
  ];
  const laneCount = 3 + Math.floor(random() * 5);
  const leader = Math.floor(random() * laneCount);
  const top = between(random, stage.lanes.top[0], stage.lanes.top[1]);
  const bottom = between(random, stage.lanes.bottom[0], stage.lanes.bottom[1]);
  const gap = (bottom - top) / Math.max(1, laneCount - 1);
  // Some races climb: the lanes rise toward the finish
  const climb = random() < 0.4 ? between(random, -9, -3) : 0;
  const defs: string[] = [];
  const lanes: string[] = [];
  for (let lane = 0; lane < laneCount; lane += 1) {
    const y = top + lane * gap;
    const isLeader = lane === leader;
    const head = isLeader ? between(random, 1020, 1080) : between(random, 640, 980);
    const tail = head - between(random, 300, 540);
    const gradientId = `${idPrefix}-lane-${lane}`;
    const color = isLeader ? ORANGE_LIGHT : WHITE;
    defs.push(
      `<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${short(tail)}" y1="0" x2="${short(head)}" y2="0"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="${isLeader ? 0.95 : 0.5}"/></linearGradient>`,
    );
    // The track first: a faint dotted line the whole width, as a lane of the race tables
    lanes.push(
      `<path d="M260 ${short(y)}H1180" stroke="${WHITE}" stroke-opacity="0.07" stroke-dasharray="1 9" stroke-linecap="round"/>`,
      `<path class="rs-cover-streak" style="--rs-cover-lane:${lane}" d="M${short(tail)} ${short(y)}H${short(head)}" stroke="url(#${gradientId})" stroke-width="${isLeader ? 3 : 2}" stroke-linecap="round"/>`,
      isLeader
        ? `<circle class="rs-cover-pulse" cx="${short(head)}" cy="${short(y)}" r="18" fill="url(#${glowId})"/><circle cx="${short(head)}" cy="${short(y)}" r="4.5" fill="${ORANGE_LIGHT}"/>`
        : `<circle cx="${short(head)}" cy="${short(y)}" r="3" fill="${WHITE}" fill-opacity="0.85"/>`,
    );
  }
  const middle = (top + bottom) / 2;
  return {
    world,
    landSpacing: world.radius < 95 ? 6 : 4.5,
    orbits,
    satellites: [{ orbit: 0, angle: between(random, 0.4, 2.7), isLit: false }],
    glow: lightFor(random, { x: world.x - world.radius * 0.3, y: world.y + world.radius * 0.4 }, Math.max(world.radius, 120)),
    busy: [{ x: 760, y: middle, radius: (bottom - top) / 2 + 60 }],
    defs: defs.join(''),
    sky: `<g transform="rotate(${short(climb)} 720 ${short(middle)})">${lanes.join('')}</g>`,
    overlay: '',
  };
}
