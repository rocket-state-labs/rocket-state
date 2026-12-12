import type { Composition, CoverMotif, MotifContext } from './composition.ts';
import { drawDots } from './dots.ts';
import type { Dot } from './dots.ts';
import { composeGraph } from './motifGraph.ts';
import { composeLaunch } from './motifLaunch.ts';
import { composeOrbits } from './motifOrbits.ts';
import { composeRace } from './motifRace.ts';
import { composeSignal } from './motifSignal.ts';
import { drawOrbits } from './orbits.ts';
import { drawSecondary } from './secondary.ts';
import { between, createRandom, hashText, short } from './random.ts';
import type { Random } from './random.ts';
import { drawWorld, NIGHT, ORANGE, WHITE } from './world.ts';

/**
 * An article's cover, drawn by the site from its slug and its topic: the same picture in the
 * card, in the article's header and in the image a shared link shows, because all three are this
 * one function's markup. `variant` draws the same topic's picture from another throw of the dice,
 * for an article whose first throw does not suit it.
 */
export interface CoverInput {
  slug: string;
  motif: CoverMotif;
  variant?: number;
}

/** The picture's box: the share image's, so the three are one picture. */
export const COVER_WIDTH = 1200;
export const COVER_HEIGHT = 630;

const MOTIFS: Record<CoverMotif, (context: MotifContext) => Composition> = {
  signal: composeSignal,
  orbits: composeOrbits,
  graph: composeGraph,
  race: composeRace,
  launch: composeLaunch,
};

/** The text a cover is seeded from: the slug, and the variant when one is chosen. */
export function coverSeed({ slug, variant }: CoverInput): string {
  return variant === undefined || variant === 1 ? slug : `${slug}#${variant}`;
}

/** An id prefix made of the slug, so the inline picture and its file are the same markup. */
function idPrefixOf(input: CoverInput): string {
  return `rc-${coverSeed(input).replace(/[^a-z0-9-]/gi, '-')}`;
}

/** A sky of stars, none of them on the world. Bright ones twinkle in three groups. */
function drawStars(random: Random, composition: Composition): string {
  const { world } = composition;
  const faint: Dot[] = [];
  const large: Dot[] = [];
  const bright: Dot[][] = [[], [], []];
  for (let index = 0; index < 90; index += 1) {
    const star = { x: between(random, 6, 1194), y: between(random, 6, 624) };
    const kind = random();
    if (Math.hypot(star.x - world.x, star.y - world.y) < world.radius + 10) {
      continue;
    }
    if (kind > 0.74) {
      bright[index % 3].push(star);
    } else if (kind > 0.55) {
      large.push(star);
    } else {
      faint.push(star);
    }
  }
  return [
    drawDots(faint, { diameter: 1.5, color: WHITE, opacity: 0.3 }),
    drawDots(large, { diameter: 2.3, color: WHITE, opacity: 0.22 }),
    ...bright.map((stars, group) =>
      drawDots(stars, {
        diameter: 2.5,
        color: WHITE,
        opacity: 0.78,
        className: `rs-cover-twinkle rs-cover-twinkle-${group + 1}`,
      }),
    ),
  ].join('');
}

function drawDefs(composition: Composition, ids: Record<'grid' | 'gridFade' | 'glow' | 'sky', string>): string {
  const { world } = composition;
  return [
    // The dot grid of the home page's hero, fading out away from the world
    `<pattern id="${ids.grid}" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1" fill="${WHITE}" fill-opacity="0.1"/></pattern>`,
    `<radialGradient id="${ids.gridFade}" gradientUnits="userSpaceOnUse" cx="${short(Math.min(world.x, 1000))}" cy="${short(Math.min(world.y, 520))}" r="620"><stop offset="0" stop-color="${WHITE}"/><stop offset="1" stop-color="${WHITE}" stop-opacity="0"/></radialGradient>`,
    `<mask id="${ids.gridFade}-mask"><rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#${ids.gridFade})"/></mask>`,
    // The glow of a lit satellite or node
    `<radialGradient id="${ids.glow}"><stop offset="0" stop-color="${ORANGE}" stop-opacity="0.7"/><stop offset="0.45" stop-color="${ORANGE}" stop-opacity="0.22"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></radialGradient>`,
    // The light behind the world, of the warmth this cover was given
    `<radialGradient id="${ids.sky}"><stop offset="0" stop-color="${composition.glow.color}" stop-opacity="${Math.round(composition.glow.strength * 100) / 100}"/><stop offset="0.55" stop-color="${composition.glow.color}" stop-opacity="${Math.round(composition.glow.strength * 30) / 100}"/><stop offset="1" stop-color="${composition.glow.color}" stop-opacity="0"/></radialGradient>`,
    composition.defs,
  ].join('');
}

/** The cover as SVG markup: a whole `<svg>` element, the same text wherever it is drawn. */
export function drawCover(input: CoverInput): string {
  const idPrefix = idPrefixOf(input);
  const random = createRandom(hashText(`${input.motif}:${coverSeed(input)}`));
  const ids = {
    grid: `${idPrefix}-grid`,
    gridFade: `${idPrefix}-grid-fade`,
    glow: `${idPrefix}-glow`,
    sky: `${idPrefix}-sky`,
  };
  const composition = MOTIFS[input.motif]({ random, idPrefix, glowId: ids.glow });
  const secondary = drawSecondary(random, composition, idPrefix);
  const world = drawWorld(composition.world, composition.landSpacing, idPrefix);
  const orbits = drawOrbits(composition.world, composition.orbits, composition.satellites, ids.glow);
  const { glow } = composition;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COVER_WIDTH} ${COVER_HEIGHT}" preserveAspectRatio="xMidYMid slice" class="rs-cover-art" data-motif="${input.motif}" aria-hidden="true">`,
    `<defs>${drawDefs(composition, ids)}${world.defs}${secondary.defs}</defs>`,
    `<rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="${NIGHT}"/>`,
    `<circle cx="${short(glow.x)}" cy="${short(glow.y)}" r="${short(glow.radius)}" fill="url(#${ids.sky})"/>`,
    `<rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#${ids.grid})" mask="url(#${ids.gridFade}-mask)"/>`,
    `<g class="rs-cover-stars">${drawStars(random, composition)}</g>`,
    secondary.sky,
    composition.sky,
    orbits.behind,
    world.body,
    orbits.inFront,
    composition.overlay,
    '</svg>',
  ].join('');
}

