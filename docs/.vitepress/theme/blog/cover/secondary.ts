import type { Composition } from './composition.ts';
import { between, short } from './random.ts';
import type { Random } from './random.ts';
import { DEEP_NIGHT, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * What else is in a cover's sky, by chance: a moon, a comet. They are what makes two covers of one
 * topic plainly two pictures at a card's size. Each keeps off the world and off the motif's own
 * shapes (`busy`), and off the left of the picture where a share image's title stands.
 */
interface Spot {
  x: number;
  y: number;
}

function isFree(composition: Composition, spot: Spot, size: number): boolean {
  const { world } = composition;
  if (Math.hypot(spot.x - world.x, spot.y - world.y) < world.radius + size + 60) return false;
  return composition.busy.every((area) => Math.hypot(spot.x - area.x, spot.y - area.y) > area.radius + size);
}

/** A free spot of the sky's right two thirds, or none after a few tries. */
function freeSpot(random: Random, composition: Composition, size: number): Spot | undefined {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const spot = { x: between(random, 520, 1140), y: between(random, 50, 580) };
    if (isFree(composition, spot, size)) return spot;
  }
  return undefined;
}

/** A small moon: a dark disc lit at one edge, with a few craters. */
function drawMoon(random: Random, spot: Spot, idPrefix: string): { defs: string; body: string } {
  const radius = between(random, 14, 34);
  const id = `${idPrefix}-moon`;
  const craters = Array.from({ length: 3 }, () => {
    const angle = random() * Math.PI * 2;
    const distance = random() * radius * 0.55;
    return `<circle cx="${short(spot.x + Math.cos(angle) * distance)}" cy="${short(spot.y + Math.sin(angle) * distance)}" r="${short(radius * between(random, 0.1, 0.2))}" fill="${WHITE}" fill-opacity="0.06"/>`;
  }).join('');
  return {
    defs: `<radialGradient id="${id}" cx="0.3" cy="0.3" r="0.8"><stop offset="0" stop-color="#3a3d44"/><stop offset="1" stop-color="${DEEP_NIGHT}"/></radialGradient>`,
    body:
      `<circle cx="${short(spot.x)}" cy="${short(spot.y)}" r="${short(radius)}" fill="url(#${id})" stroke="${ORANGE_LIGHT}" stroke-opacity="0.35" stroke-width="1"/>` +
      craters,
  };
}

/** A comet: a short tail of light falling across the sky. */
function drawComet(random: Random, spot: Spot, idPrefix: string): { defs: string; body: string } {
  const length = between(random, 70, 150);
  const angle = between(random, 0.25, 0.6) * (random() < 0.5 ? 1 : -1) + Math.PI * (random() < 0.5 ? 0 : 1);
  const tailX = spot.x - Math.cos(angle) * length;
  const tailY = spot.y - Math.sin(angle) * length;
  const id = `${idPrefix}-comet`;
  return {
    defs: `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${short(tailX)}" y1="${short(tailY)}" x2="${short(spot.x)}" y2="${short(spot.y)}"><stop offset="0" stop-color="${WHITE}" stop-opacity="0"/><stop offset="1" stop-color="${WHITE}" stop-opacity="0.7"/></linearGradient>`,
    body:
      `<line x1="${short(tailX)}" y1="${short(tailY)}" x2="${short(spot.x)}" y2="${short(spot.y)}" stroke="url(#${id})" stroke-width="1.6" stroke-linecap="round"/>` +
      `<circle cx="${short(spot.x)}" cy="${short(spot.y)}" r="2.2" fill="${WHITE}"/>`,
  };
}

/** The secondary shapes of a cover: their gradients, and the markup drawn in the sky. */
export function drawSecondary(random: Random, composition: Composition, idPrefix: string): { defs: string; sky: string } {
  const parts: Array<{ defs: string; body: string }> = [];
  if (random() < 0.45) {
    const spot = freeSpot(random, composition, 40);
    if (spot !== undefined) parts.push(drawMoon(random, spot, idPrefix));
  }
  if (random() < 0.4) {
    const spot = freeSpot(random, composition, 30);
    if (spot !== undefined) parts.push(drawComet(random, spot, idPrefix));
  }
  return { defs: parts.map((part) => part.defs).join(''), sky: parts.map((part) => part.body).join('') };
}
