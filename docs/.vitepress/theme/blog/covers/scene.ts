import { COVER_HEIGHT, COVER_WIDTH } from '../cover/drawCover.ts';
import { drawDots, type Dot } from '../cover/dots.ts';
import { between, createRandom, hashText, short } from '../cover/random.ts';
import { drawWorld } from '../cover/world.ts';
import type { Palette } from './palette.ts';
import { quietLoop, REDUCED_MOTION_RULE, type Motion } from './timing.ts';

/**
 * The stage every article's cover is drawn on: the sky of the home page's hero (its dot grid, its
 * stars, the warm light low in it), the world's horizon if the cover has one, and the `<svg>`
 * around it all with the cover's own `<style>`. A cover adds its story's layers on top.
 */
export interface SceneInput {
  /** The prefix of every id and class in the picture: two covers on one page never share one. */
  prefix: string;
  palette: Palette;
  /** Where the warm light is, and how strong (0 to 1). */
  glow: { x: number; y: number; radius: number; strength: number };
  /** A world's horizon at the bottom, as the home page's globe seen from near. */
  horizon?: { x: number; y: number; radius: number; turn: number };
  layers: string[];
  motions: Motion[];
  defs?: string;
}

/** The sky's stars, seeded by the prefix: the same cover draws the same sky every time. */
function drawStars(prefix: string, palette: Palette, avoid: (dot: Dot) => boolean): { markup: string; motion: Motion } {
  const random = createRandom(hashText(`stars:${prefix}`));
  const faint: Dot[] = [];
  const bright: Dot[] = [];
  for (let index = 0; index < 70; index += 1) {
    const star = { x: between(random, 8, COVER_WIDTH - 8), y: between(random, 8, COVER_HEIGHT - 8) };
    if (avoid(star)) continue;
    if (random() > 0.78) bright.push(star);
    else faint.push(star);
  }
  const motion = quietLoop(prefix, 'twinkle', 'opacity:1', [[2.2, 'opacity:0.35']], 4.4);
  const markup = [
    drawDots(faint, { diameter: 1.6, color: palette.star, opacity: 0.3 }),
    `<g class="${motion.className}" style="${motion.rest}">${drawDots(bright, { diameter: 2.6, color: palette.star, opacity: 0.75 })}</g>`,
  ].join('');
  return { markup, motion };
}

export function drawScene(input: SceneInput): string {
  const { prefix, palette, glow, horizon } = input;
  const gridId = `${prefix}-grid`;
  const glowId = `${prefix}-glow`;
  const world =
    horizon === undefined
      ? undefined
      : drawWorld({ x: horizon.x, y: horizon.y, radius: horizon.radius, turn: horizon.turn, lean: 0.35 }, 4, prefix);
  const isOnWorld = (dot: Dot) =>
    horizon !== undefined && Math.hypot(dot.x - horizon.x, dot.y - horizon.y) < horizon.radius + 12;
  const stars = drawStars(prefix, palette, isOnWorld);
  const css = [...input.motions, stars.motion].map((motion) => motion.css).join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COVER_WIDTH} ${COVER_HEIGHT}" width="${COVER_WIDTH}" height="${COVER_HEIGHT}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`,
    `<style>${css}${REDUCED_MOTION_RULE}</style>`,
    '<defs>',
    `<pattern id="${gridId}" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1" fill="${palette.grid}" fill-opacity="0.08"/></pattern>`,
    `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="${glow.strength}"/><stop offset="0.55" stop-color="${palette.orange}" stop-opacity="${short(glow.strength * 0.3)}"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    world?.defs ?? '',
    input.defs ?? '',
    '</defs>',
    `<rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="${palette.sky}"/>`,
    `<circle cx="${glow.x}" cy="${glow.y}" r="${glow.radius}" fill="url(#${glowId})"/>`,
    `<rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#${gridId})"/>`,
    stars.markup,
    world?.body ?? '',
    ...input.layers,
    '</svg>',
  ].join('');
}
