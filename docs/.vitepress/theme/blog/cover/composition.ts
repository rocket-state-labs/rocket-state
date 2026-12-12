import type { Orbit, Satellite } from './orbits.ts';
import type { Random } from './random.ts';
import type { World } from './world.ts';

/**
 * The drawing of a topic. Every cover has the same night: the stars, the dot grid of the home
 * page's hero, the light rising behind a world, the world and its orbits. A topic adds what makes
 * its covers known at a glance (an agent's link, the reactive graph, a race, a launch, the
 * libraries' tiles), and the
 * slug moves everything a little, so that no two articles share a cover.
 */
export type CoverMotif = 'signal' | 'orbits' | 'graph' | 'race' | 'launch';

export const COVER_MOTIFS: CoverMotif[] = ['signal', 'orbits', 'graph', 'race', 'launch'];

export interface Composition {
  world: World;
  /** How far apart the world's land dots are, in degrees: a near horizon needs them closer. */
  landSpacing: number;
  orbits: Orbit[];
  satellites: Satellite[];
  /** The light behind the world: where it is, how far it reaches, how strong and how warm. */
  glow: { x: number; y: number; radius: number; strength: number; color: string };
  /** Places the motif's own shapes take, which a secondary shape (a moon, a comet) keeps off. */
  busy: Array<{ x: number; y: number; radius: number }>;
  /** The gradients and markers the motif's own shapes use. */
  defs: string;
  /** Drawn in the sky, behind the world. */
  sky: string;
  /** Drawn over everything. */
  overlay: string;
}

/** What a motif is given: the chance of this cover, and the prefix that keeps its ids apart. */
export interface MotifContext {
  random: Random;
  idPrefix: string;
  /** The id of the glow every lit satellite and node uses. */
  glowId: string;
}

/** One of a few choices, by chance. */
export function pick<T>(random: Random, choices: T[]): T {
  return choices[Math.floor(random() * choices.length)];
}

/** The warmth of the light: the logo's orange, its lighter cloud, or the deep orange of its text. */
export const LIGHT_COLORS = ['#f6821f', '#fbad41', '#e0701a'];

/** A light behind a world, of a warmth, reach and strength the cover's chance decides. */
export function lightFor(
  random: Random,
  place: { x: number; y: number },
  size: number,
): Composition['glow'] {
  return {
    ...place,
    radius: size * (1.8 + random() * 1.6),
    strength: 0.22 + random() * 0.22,
    color: pick(random, LIGHT_COLORS),
  };
}

/** Spreads `count` satellites round their orbits, evenly with a little chance, one of them lit. */
export function spreadSatellites(
  random: Random,
  count: number,
  orbitCount: number,
  litIndex: number,
): Satellite[] {
  const start = random() * Math.PI * 2;
  return Array.from({ length: count }, (_unused, index) => ({
    orbit: index % orbitCount,
    angle: start + (index / count) * Math.PI * 2 + (random() - 0.5) * 0.5,
    isLit: index === litIndex,
  }));
}
