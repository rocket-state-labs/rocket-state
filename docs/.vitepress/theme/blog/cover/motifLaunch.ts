import {
  CLOUD_AT_REST,
  LOBE_PATH,
  ROCKET_BODY,
  ROCKET_FINS,
  ROCKET_WINDOW,
} from '../../landing/markGeometry.ts';
import type { Composition, MotifContext } from './composition.ts';
import { LIGHT_COLORS, pick } from './composition.ts';
import { between, short } from './random.ts';
import { ORANGE, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Vibe coding: a launch, the welcoming one: building something and sending it up. The world is a horizon at the foot of the picture, the logo's cloud stands
 * on it where the rocket left, and the rocket, the logo's own, climbs away along a dotted arc.
 */
const CLOUD_SCALE = 1.5;

/**
 * The horizon's surface: dotted lines that follow its edge, the way the home page draws an
 * orbit, closer together toward the edge. The globe's land, seen this near and this low, would
 * only be stripes.
 */
function drawContours(world: { x: number; y: number; radius: number }): string {
  const depths = [18, 44, 80, 128];
  const rings = depths.map(
    (depth, index) =>
      `<circle cx="${short(world.x)}" cy="${short(world.y)}" r="${short(world.radius - depth)}" stroke-opacity="${short(0.5 - index * 0.1)}"/>`,
  );
  return `<g fill="none" stroke="${ORANGE_LIGHT}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 9">${rings.join('')}</g>`;
}

/** Where the rocket has climbed to, as the slug chooses: far right, high middle, or low right. */
const TARGETS = [
  { x: [900, 1040], y: [100, 170] },
  { x: [640, 780], y: [70, 130] },
  { x: [1000, 1090], y: [240, 320] },
];

export function composeLaunch({ random, idPrefix, glowId }: MotifContext): Composition {
  // How near the horizon is: a tighter curve and more of the world for a near one
  const radius = between(random, 900, 1700);
  const shown = between(random, 90, 230);
  const world = {
    x: between(random, 450, 900),
    y: 630 + radius - shown,
    radius,
    turn: random() * Math.PI * 2,
    lean: between(random, 0.85, 1.1),
  };
  // Where the rocket left: a point of the horizon, near the world's top, on either side
  const padX = world.x + (random() < 0.7 ? -1 : 1) * between(random, 30, 170);
  const padY = world.y - Math.sqrt(radius ** 2 - (padX - world.x) ** 2);
  const target = pick(random, TARGETS);
  const rocketX = between(random, target.x[0], target.x[1]);
  const rocketY = between(random, target.y[0], target.y[1]);
  const bendX = padX + between(random, 10, 60);
  const bendY = padY - between(random, 140, 230);
  const pullX = rocketX - between(random, 120, 230);
  const pullY = rocketY + between(random, 60, 130);
  const arc = `M${short(padX)} ${short(padY - 18)}C${short(bendX)} ${short(bendY)} ${short(pullX)} ${short(pullY)} ${short(rocketX)} ${short(rocketY)}`;
  // The rocket points along the arc's last stretch (its drawing points up)
  const heading = (Math.atan2(rocketX - pullX, pullY - rocketY) * 180) / Math.PI;
  const rocketScale = between(random, 2.1, 3.2);
  const trailId = `${idPrefix}-trail`;

  const cloud =
    `<g transform="translate(${short(padX - 26 * CLOUD_SCALE)} ${short(padY - 34 * CLOUD_SCALE + 3)}) scale(${CLOUD_SCALE})">` +
    `<path d="${LOBE_PATH}" fill="${ORANGE_LIGHT}"/><path d="${CLOUD_AT_REST}" fill="${ORANGE}"/></g>`;
  const rocket =
    `<g transform="translate(${short(rocketX)} ${short(rocketY)}) rotate(${short(heading)}) scale(${short(rocketScale)})">` +
    `<circle class="rs-cover-pulse" cx="0" cy="12" r="9" fill="url(#${glowId})"/>` +
    `<path fill="${WHITE}" fill-rule="evenodd" d="${ROCKET_BODY}${ROCKET_WINDOW}"/><path fill="${WHITE}" d="${ROCKET_FINS}"/></g>`;
  // Some launches have company: a satellite already up, on a dotted orbit high over the horizon
  const company =
    random() < 0.5
      ? drawEarlierLaunch(between(random, 260, 520), between(random, 60, 150), between(random, 90, 160))
      : '';

  return {
    world,
    landSpacing: 0,
    orbits: [],
    satellites: [],
    glow: { x: world.x, y: world.y - radius, radius: between(random, 480, 760), strength: between(random, 0.32, 0.5), color: pick(random, LIGHT_COLORS) },
    busy: [
      { x: rocketX, y: rocketY, radius: 90 },
      { x: (padX + rocketX) / 2, y: (padY + rocketY) / 2, radius: 120 },
    ],
    defs: `<linearGradient id="${trailId}" gradientUnits="userSpaceOnUse" x1="${short(pullX)}" y1="${short(pullY)}" x2="${short(rocketX)}" y2="${short(rocketY)}"><stop offset="0" stop-color="${ORANGE_LIGHT}" stop-opacity="0"/><stop offset="1" stop-color="${ORANGE_LIGHT}" stop-opacity="0.9"/></linearGradient>`,
    sky:
      company +
      `<path class="rs-cover-arc" d="${arc}" fill="none" stroke="${WHITE}" stroke-opacity="0.42" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1.5 8"/>` +
      `<path d="M${short(pullX)} ${short(pullY)}Q${short((pullX + rocketX) / 2 + 10)} ${short((pullY + rocketY) / 2 + 12)} ${short(rocketX)} ${short(rocketY)}" fill="none" stroke="url(#${trailId})" stroke-width="2.6" stroke-linecap="round"/>`,
    overlay: `${drawContours(world)}${cloud}${rocket}`,
  };
}

/** An earlier launch, already in orbit: a dotted ellipse and its satellite. */
function drawEarlierLaunch(x: number, y: number, size: number): string {
  return (
    `<ellipse class="rs-cover-orbit" cx="${short(x)}" cy="${short(y)}" rx="${short(size)}" ry="${short(size * 0.3)}" transform="rotate(-8 ${short(x)} ${short(y)})" fill="none" stroke="${WHITE}" stroke-opacity="0.22" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="1.5 7"/>` +
    `<circle cx="${short(x + size * 0.7)}" cy="${short(y + size * 0.16)}" r="3" fill="${ORANGE_LIGHT}"/>`
  );
}
