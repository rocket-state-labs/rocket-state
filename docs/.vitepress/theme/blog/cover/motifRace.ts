import type { Composition, MotifContext } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import { ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Performance: the lanes of a race across the night, each a light with a tail, the home page's
 * benchmark races drawn as streaks. The orange one is out in front.
 */
const LANE_COUNT = 5;

export function composeRace({ random, idPrefix, glowId }: MotifContext): Composition {
  const world = {
    x: between(random, 1060, 1120),
    y: between(random, 70, 120),
    radius: between(random, 140, 165),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.15, 0.4),
  };
  const orbits: Orbit[] = [
    {
      radiusX: world.radius * between(random, 1.55, 1.75),
      radiusY: world.radius * between(random, 0.44, 0.52),
      tilt: between(random, 8, 18),
    },
  ];
  const leader = Math.floor(random() * LANE_COUNT);
  const top = between(random, 300, 330);
  const gap = between(random, 52, 60);
  const defs: string[] = [];
  const lanes: string[] = [];
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    const y = top + lane * gap;
    const isLeader = lane === leader;
    const head = isLeader ? between(random, 1040, 1080) : between(random, 700, 980);
    const tail = head - between(random, 340, 520);
    const gradientId = `${idPrefix}-lane-${lane}`;
    const color = isLeader ? ORANGE_LIGHT : WHITE;
    defs.push(
      `<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${short(tail)}" y1="0" x2="${short(head)}" y2="0"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="${isLeader ? 0.95 : 0.5}"/></linearGradient>`,
    );
    // The track first: a faint dotted line the whole width, as a lane of the race tables
    lanes.push(
      `<path d="M300 ${short(y)}H1180" stroke="${WHITE}" stroke-opacity="0.07" stroke-dasharray="1 9" stroke-linecap="round"/>`,
      `<path class="rs-cover-streak" style="--rs-cover-lane:${lane}" d="M${short(tail)} ${short(y)}H${short(head)}" stroke="url(#${gradientId})" stroke-width="${isLeader ? 3 : 2}" stroke-linecap="round"/>`,
      isLeader
        ? `<circle class="rs-cover-pulse" cx="${short(head)}" cy="${short(y)}" r="18" fill="url(#${glowId})"/><circle cx="${short(head)}" cy="${short(y)}" r="4.5" fill="${ORANGE_LIGHT}"/>`
        : `<circle cx="${short(head)}" cy="${short(y)}" r="3" fill="${WHITE}" fill-opacity="0.85"/>`,
    );
  }
  return {
    world,
    landSpacing: 4.5,
    orbits,
    satellites: [{ orbit: 0, angle: between(random, 0.6, 1.2), isLit: false }],
    glow: { x: world.x - world.radius * 0.3, y: world.y + world.radius * 0.4, radius: world.radius * 2.6, strength: 0.3 },
    defs: defs.join(''),
    sky: lanes.join(''),
    overlay: '',
  };
}
