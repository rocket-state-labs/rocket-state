import { sampleLandDots } from '../../landing/orbit/globeLand.ts';
import type { LandDot } from '../../landing/orbit/globeLand.ts';
import { drawDots } from './dots.ts';
import type { Dot } from './dots.ts';
import { short } from './random.ts';

/**
 * The world at the heart of a cover: the home page's globe ("Launch from any orbit"), its land a
 * scatter of orange dots on a dark ball, turned to a side of its own for every article. Its land
 * is the globe's own (`landing/orbit/globeLand.ts`), drawn the same way: a dot near the edge is
 * seen slantwise, so it is smaller and fainter, and a dot on the far side is not drawn.
 */
export interface World {
  x: number;
  y: number;
  radius: number;
  /** How far the world is turned about its axis, in radians: which land faces the reader. */
  turn: number;
  /** How far its axis leans back, in radians. */
  lean: number;
}

/** The colours of the site's night: the panel, and the orange of the logo's cloud. */
export const NIGHT = '#16181c';
export const DEEP_NIGHT = '#0d0f12';
export const ORANGE = '#f6821f';
export const ORANGE_LIGHT = '#fbad41';
export const WHITE = '#ffffff';

/** The land, sampled once for each spacing: every cover turns the same dots. */
const landBySpacing = new Map<number, LandDot[]>();

function readLand(spacing: number): LandDot[] {
  let land = landBySpacing.get(spacing);
  if (land === undefined) {
    land = sampleLandDots(spacing);
    landBySpacing.set(spacing, land);
  }
  return land;
}

/** Depth bands: a dot is drawn at the size and strength of the band its depth falls in. */
const DEPTH_BANDS = [0.2, 0.45, 0.7, 1];

interface PlacedDot extends Dot {
  band: number;
  isLight: boolean;
}

function placeLand(world: World, spacing: number): PlacedDot[] {
  const cosTurn = Math.cos(world.turn);
  const sinTurn = Math.sin(world.turn);
  const cosLean = Math.cos(world.lean);
  const sinLean = Math.sin(world.lean);
  const placed: PlacedDot[] = [];
  for (const dot of readLand(spacing)) {
    // Turn the world about its axis, then lean the axis back (as OrbitScene does)
    const turnedX = dot.x * cosTurn + dot.z * sinTurn;
    const turnedZ = dot.z * cosTurn - dot.x * sinTurn;
    const height = dot.y * cosLean - turnedZ * sinLean;
    const depth = dot.y * sinLean + turnedZ * cosLean;
    if (depth <= 0.03) {
      continue;
    }
    const x = world.x + world.radius * 0.985 * turnedX;
    const y = world.y - world.radius * 0.985 * height;
    // Off the picture: nothing to draw
    if (x < -10 || x > 1210 || y < -10 || y > 640) {
      continue;
    }
    const band = DEPTH_BANDS.findIndex((limit) => depth <= limit);
    placed.push({ x, y, band, isLight: dot.isLight });
  }
  return placed;
}

/** The ball and its land: the gradients it needs, and the markup that draws it. */
export function drawWorld(
  world: World,
  spacing: number,
  idPrefix: string,
): { defs: string; body: string } {
  const bodyId = `${idPrefix}-world-body`;
  const rimId = `${idPrefix}-world-rim`;
  const hazeId = `${idPrefix}-world-haze`;
  const { x, y, radius } = world;
  const defs = [
    // Lit from the upper left, where the sky is open; the far side falls into the night
    `<radialGradient id="${bodyId}" cx="0.34" cy="0.3" r="0.82"><stop offset="0" stop-color="#262a31"/><stop offset="0.62" stop-color="#16191d"/><stop offset="1" stop-color="${DEEP_NIGHT}"/></radialGradient>`,
    `<linearGradient id="${rimId}" x1="0.1" y1="0.05" x2="0.75" y2="0.95"><stop offset="0" stop-color="${ORANGE_LIGHT}" stop-opacity="0.95"/><stop offset="0.45" stop-color="${ORANGE}" stop-opacity="0.25"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></linearGradient>`,
    `<radialGradient id="${hazeId}"><stop offset="0.84" stop-color="${ORANGE}" stop-opacity="0"/><stop offset="0.92" stop-color="${ORANGE}" stop-opacity="0.16"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></radialGradient>`,
  ].join('');

  // A spacing of 0 draws the ball with no land (a horizon too near for the globe's dots)
  const land = spacing === 0 ? [] : placeLand(world, spacing);
  // A dot is as wide as a share of the space between dots, as on the home page's globe
  const dotScale = Math.min(radius * 0.006 * spacing, 6);
  const layers: string[] = [];
  DEPTH_BANDS.forEach((limit, band) => {
    const depth = limit - 0.12;
    const inBand = land.filter((dot) => dot.band === band);
    const style = { diameter: 2 * dotScale * (0.5 + 0.5 * depth), opacity: 0.28 + 0.72 * depth };
    layers.push(drawDots(inBand.filter((dot) => !dot.isLight), { ...style, color: ORANGE }));
    layers.push(drawDots(inBand.filter((dot) => dot.isLight), { ...style, color: ORANGE_LIGHT }));
  });

  const body = [
    `<circle cx="${short(x)}" cy="${short(y)}" r="${short(radius * 1.12)}" fill="url(#${hazeId})"/>`,
    `<circle cx="${short(x)}" cy="${short(y)}" r="${short(radius)}" fill="url(#${bodyId})"/>`,
    `<g class="rs-cover-land">${layers.join('')}</g>`,
    `<circle cx="${short(x)}" cy="${short(y)}" r="${short(radius - 0.8)}" fill="none" stroke="url(#${rimId})" stroke-width="1.6"/>`,
  ].join('');
  return { defs, body };
}
