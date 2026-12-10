/**
 * The geometry of the logo: where its circles are, and how a cloud's outline is
 * drawn from them. `RocketMark.vue` draws the logo at rest from these numbers and
 * moves it by changing them, so the still picture and every frame of the motion
 * are the same construction.
 *
 * One unit is one unit of the 52.5 x 32.5 picture. Its base is at y = 34.
 */

/** A circle the cloud is built from: centre x, centre y, radius. */
export type Dome = [x: number, y: number, radius: number];

export const BASE = 34;

/** A shoulder, the tall dome, a shoulder. The shoulders have their centre on the base. */
export const DOMES: Dome[] = [
  [18.5, BASE, 8.2],
  [30, 24, 12],
  [42.5, BASE, 7.5],
];

export const TALL_DOME = DOMES[1];

/** The radius of the arc that rounds the valley between two domes. */
export const FILLET = 1.8;

/** The lighter lobe behind the left shoulder: a half disc on the base. */
export const LOBE: Dome = [8.5, BASE, 8.5];

/** The width of the one gap that parts rocket, cloud and lobe. */
export const GAP = 1.7;

/** The rocket is drawn upright around (0, 0), with its tail at y = 8, at this share of its size. */
export const ROCKET_SCALE = 0.72;
export const ROCKET_TAIL = 8;

/** At rest the rocket's tail is this far from the centre of the tall dome, on a radius at 45 degrees. */
export const ROCKET_REST = 14.5;

/** The cut behind the rocket ends in a point this far from the centre of the tall dome. */
export const WAKE_TIP = 0.82;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Where the small arc that rounds the valley between two domes touches each of them. */
function findValleyTouches(first: Dome, second: Dome, fillet: number): [number[], number[]] {
  const [firstX, firstY, firstRadius] = first;
  const [secondX, secondY, secondRadius] = second;
  // The arc's centre is `fillet` outside both domes: one of the two points at those distances
  const firstReach = firstRadius + fillet;
  const secondReach = secondRadius + fillet;
  const offsetX = secondX - firstX;
  const offsetY = secondY - firstY;
  const distance = Math.hypot(offsetX, offsetY);
  const along = (firstReach ** 2 - secondReach ** 2 + distance ** 2) / (2 * distance);
  const across = Math.sqrt(Math.max(firstReach ** 2 - along ** 2, 0));
  const footX = firstX + (along * offsetX) / distance;
  const footY = firstY + (along * offsetY) / distance;
  const candidateA = [footX + (across * offsetY) / distance, footY - (across * offsetX) / distance];
  const candidateB = [footX - (across * offsetY) / distance, footY + (across * offsetX) / distance];
  // The upper of the two (the smaller y) is the one in the valley
  const [centreX, centreY] = candidateA[1] < candidateB[1] ? candidateA : candidateB;
  return [
    [
      firstX + (firstRadius * (centreX - firstX)) / firstReach,
      firstY + (firstRadius * (centreY - firstY)) / firstReach,
    ],
    [
      secondX + (secondRadius * (centreX - secondX)) / secondReach,
      secondY + (secondRadius * (centreY - secondY)) / secondReach,
    ],
  ];
}

/** How far round a dome, clockwise on screen, one point of it is from another. In radians. */
function measureSweep(dome: Dome, from: number[], to: number[]): number {
  const start = Math.atan2(from[1] - dome[1], from[0] - dome[0]);
  const end = Math.atan2(to[1] - dome[1], to[0] - dome[0]);
  const fullTurn = 2 * Math.PI;
  return (((end - start) % fullTurn) + fullTurn) % fullTurn;
}

/**
 * The outline of a cloud, as an SVG path: domes standing on a flat base, left to
 * right, each valley between two of them rounded by an arc that touches both.
 * The first and the last dome must have their centre on the base. Every piece is
 * a true circular arc.
 */
export function cloudOutline(domes: Dome[], base: number, fillet: number): string {
  let position = [domes[0][0] - domes[0][2], base];
  let path = `M${round(position[0])} ${round(position[1])}`;
  for (let index = 0; index < domes.length; index += 1) {
    const dome = domes[index];
    const radius = round(dome[2]);
    if (index === domes.length - 1) {
      path += `A${radius} ${radius} 0 0 1 ${round(dome[0] + dome[2])} ${round(base)}`;
      break;
    }
    const [touchHere, touchNext] = findValleyTouches(dome, domes[index + 1], fillet);
    const isMoreThanHalfTurn = measureSweep(dome, position, touchHere) > Math.PI;
    path += `A${radius} ${radius} 0 ${isMoreThanHalfTurn ? 1 : 0} 1 ${round(touchHere[0])} ${round(touchHere[1])}`;
    path += `A${fillet} ${fillet} 0 0 0 ${round(touchNext[0])} ${round(touchNext[1])}`;
    position = touchNext;
  }
  return `${path}Z`;
}

/** The cloud at rest. */
export const CLOUD_AT_REST = cloudOutline(DOMES, BASE, FILLET);

/** The lobe: a half disc. */
export const LOBE_PATH = `M${LOBE[0] - LOBE[2]} ${BASE}A${LOBE[2]} ${LOBE[2]} 0 0 1 ${LOBE[0] + LOBE[2]} ${BASE}Z`;

// The rocket, pointing up around (0, 0)
export const ROCKET_BODY =
  'M0 -14C3.8 -10.5 5 -6 5 -1.5V6Q5 8 3 8H-3Q-5 8 -5 6V-1.5C-5 -6 -3.8 -10.5 0 -14Z';
export const ROCKET_WINDOW = 'M0 -5.9a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0 -4.8Z';
export const ROCKET_FINS =
  'M-5 0.4L-9.6 5.6Q-10.8 9 -7.6 8.3L-5 7.3ZM5 0.4L9.6 5.6Q10.8 9 7.6 8.3L5 7.3Z';

/**
 * The cut the rocket leaves in the cloud: a needle with its point at (0, 0), lying
 * along +x. It is put with its point near the centre of the tall dome and turned to
 * the rocket's line of flight; scaling it from its point makes it grow outward.
 */
export const WAKE_PATH = 'M14.4 -1.51C10.08 -1.15 5.04 -0.36 0 0C5.04 0.36 10.08 1.15 14.4 1.51Z';

/** Where the rocket's own (0, 0) is when its tail is `tailDistance` from the centre of the tall dome. */
export function placeRocket(tailDistance: number): { x: number; y: number } {
  const alongFlight = (tailDistance + ROCKET_TAIL * ROCKET_SCALE) * Math.SQRT1_2;
  return { x: TALL_DOME[0] + alongFlight, y: TALL_DOME[1] - alongFlight };
}
