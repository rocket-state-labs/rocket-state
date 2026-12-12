import {
  CLOUD_AT_REST,
  LOBE_PATH,
  ROCKET_BODY,
  ROCKET_FINS,
  ROCKET_WINDOW,
} from '../../landing/markGeometry.ts';
import type { Composition, MotifContext } from './composition.ts';
import { between, short } from './random.ts';
import { ORANGE, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Releases: a launch. The world is a horizon at the foot of the picture, the logo's cloud stands
 * on it where the rocket left, and the rocket, the logo's own, climbs away along a dotted arc.
 */
const CLOUD_SCALE = 1.5;
const ROCKET_DRAWN_SCALE = 2.8;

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

export function composeLaunch({ random, idPrefix, glowId }: MotifContext): Composition {
  const radius = 1150;
  const world = {
    x: between(random, 600, 820),
    y: 630 + radius - between(random, 120, 165),
    radius,
    turn: random() * Math.PI * 2,
    lean: between(random, 0.85, 1.1),
  };
  // Where the rocket left: a point of the horizon, left of the world's top
  const padX = world.x - between(random, 40, 170);
  const padY = world.y - Math.sqrt(radius ** 2 - (padX - world.x) ** 2);
  const rocketX = between(random, 900, 1010);
  const rocketY = between(random, 110, 165);
  const bendX = padX + between(random, 10, 60);
  const bendY = padY - between(random, 160, 230);
  const pullX = rocketX - between(random, 150, 230);
  const pullY = rocketY + between(random, 70, 130);
  const arc = `M${short(padX)} ${short(padY - 18)}C${short(bendX)} ${short(bendY)} ${short(pullX)} ${short(pullY)} ${short(rocketX)} ${short(rocketY)}`;
  // The rocket points along the arc's last stretch (its drawing points up)
  const heading = (Math.atan2(rocketX - pullX, pullY - rocketY) * 180) / Math.PI;
  const trailId = `${idPrefix}-trail`;

  const cloud =
    `<g transform="translate(${short(padX - 26 * CLOUD_SCALE)} ${short(padY - 34 * CLOUD_SCALE + 3)}) scale(${CLOUD_SCALE})">` +
    `<path d="${LOBE_PATH}" fill="${ORANGE_LIGHT}"/><path d="${CLOUD_AT_REST}" fill="${ORANGE}"/></g>`;
  const rocket =
    `<g transform="translate(${short(rocketX)} ${short(rocketY)}) rotate(${short(heading)}) scale(${ROCKET_DRAWN_SCALE})">` +
    `<circle class="rs-cover-pulse" cx="0" cy="12" r="9" fill="url(#${glowId})"/>` +
    `<path fill="${WHITE}" fill-rule="evenodd" d="${ROCKET_BODY}${ROCKET_WINDOW}"/><path fill="${WHITE}" d="${ROCKET_FINS}"/></g>`;

  return {
    world,
    landSpacing: 0,
    orbits: [],
    satellites: [],
    glow: { x: world.x, y: world.y - radius, radius: 620, strength: 0.42 },
    defs: `<linearGradient id="${trailId}" gradientUnits="userSpaceOnUse" x1="${short(pullX)}" y1="${short(pullY)}" x2="${short(rocketX)}" y2="${short(rocketY)}"><stop offset="0" stop-color="${ORANGE_LIGHT}" stop-opacity="0"/><stop offset="1" stop-color="${ORANGE_LIGHT}" stop-opacity="0.9"/></linearGradient>`,
    sky:
      `<path class="rs-cover-arc" d="${arc}" fill="none" stroke="${WHITE}" stroke-opacity="0.42" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1.5 8"/>` +
      `<path d="M${short(pullX)} ${short(pullY)}Q${short((pullX + rocketX) / 2 + 10)} ${short((pullY + rocketY) / 2 + 12)} ${short(rocketX)} ${short(rocketY)}" fill="none" stroke="url(#${trailId})" stroke-width="2.6" stroke-linecap="round"/>`,
    overlay: `${drawContours(world)}${cloud}${rocket}`,
  };
}
