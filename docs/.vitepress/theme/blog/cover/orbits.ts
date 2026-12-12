import { ORANGE_LIGHT, WHITE } from './world.ts';
import type { World } from './world.ts';
import { short } from './random.ts';

/**
 * The orbits round a cover's world, in the dotted line of the home page's last section, and the
 * satellites on them. Each orbit is drawn in two halves: the far half before the world, so the
 * world hides it where they cross, and the near half after, so it passes in front.
 */
export interface Orbit {
  /** Its long radius, in the picture's units. */
  radiusX: number;
  radiusY: number;
  /** How far it is turned on the picture, in degrees. */
  tilt: number;
  /** A ring of the world's own (a band of light, not a dotted path), which carries no satellite. */
  isRing?: boolean;
}

export interface Satellite {
  orbit: number;
  /** Where it is on its orbit, in radians: from 0 to π it is on the near half. */
  angle: number;
  /** The one that is lit: orange, with a glow. */
  isLit: boolean;
  /** Drawn as a small tile, a store of the libraries' picker, rather than a dot. */
  isTile?: boolean;
}

/** A point of an orbit, on the picture. */
export function pointOnOrbit(world: World, orbit: Orbit, angle: number): { x: number; y: number } {
  const localX = orbit.radiusX * Math.cos(angle);
  const localY = orbit.radiusY * Math.sin(angle);
  const tilt = (orbit.tilt * Math.PI) / 180;
  return {
    x: world.x + localX * Math.cos(tilt) - localY * Math.sin(tilt),
    y: world.y + localX * Math.sin(tilt) + localY * Math.cos(tilt),
  };
}

function isNear(satellite: Satellite): boolean {
  return Math.sin(satellite.angle) > 0;
}

function drawHalf(world: World, orbit: Orbit, half: 'far' | 'near', className = 'rs-cover-orbit'): string {
  const { radiusX, radiusY } = orbit;
  // The far half runs over the top of the ellipse, the near half along its bottom: as the
  // page's styles move the dashes along each path, the orbit seems to turn one way
  const path =
    half === 'far'
      ? `M${short(-radiusX)} 0A${short(radiusX)} ${short(radiusY)} 0 0 1 ${short(radiusX)} 0`
      : `M${short(radiusX)} 0A${short(radiusX)} ${short(radiusY)} 0 0 1 ${short(-radiusX)} 0`;
  const transform = `translate(${short(world.x)} ${short(world.y)}) rotate(${short(orbit.tilt)})`;
  return `<path class="${className}" d="${path}" transform="${transform}"/>`;
}

function drawSatellite(world: World, orbits: Orbit[], satellite: Satellite, glowId: string): string {
  const point = pointOnOrbit(world, orbits[satellite.orbit], satellite.angle);
  const x = short(point.x);
  const y = short(point.y);
  if (satellite.isTile === true) {
    const size = satellite.isLit ? 24 : 18;
    const tile = `<rect x="${short(point.x - size / 2)}" y="${short(point.y - size / 2)}" width="${size}" height="${size}" rx="5" fill="${satellite.isLit ? ORANGE_LIGHT : '#262a31'}" stroke="${satellite.isLit ? ORANGE_LIGHT : WHITE}" stroke-opacity="${satellite.isLit ? 1 : 0.7}" stroke-width="1.6"/>`;
    const glow = satellite.isLit ? `<circle class="rs-cover-pulse" cx="${x}" cy="${y}" r="30" fill="url(#${glowId})"/>` : ''
    return `${glow}${tile}`;
  }
  if (!satellite.isLit) {
    return `<circle cx="${x}" cy="${y}" r="2.6" fill="${WHITE}" fill-opacity="0.8"/>`;
  }
  return (
    `<circle class="rs-cover-pulse" cx="${x}" cy="${y}" r="16" fill="url(#${glowId})"/>` +
    `<circle cx="${x}" cy="${y}" r="4" fill="${ORANGE_LIGHT}"/>`
  );
}

const ORBIT_STYLE =
  'fill="none" stroke="#ffffff" stroke-opacity="0.3" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="1.5 7"';
const RING_STYLE = `fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="0.16" stroke-width="10"`;
const RING_EDGE_STYLE = `fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="0.5" stroke-width="1"`;

/** The rings of a world, half of them: a wide faint band and its bright inner edge. */
function drawRings(world: World, orbits: Orbit[], half: 'far' | 'near'): string {
  const rings = orbits.filter((orbit) => orbit.isRing === true);
  if (rings.length === 0) return '';
  const band = rings.map((ring) => drawHalf(world, ring, half, 'rs-cover-ring')).join('');
  const edge = rings
    .map((ring) => drawHalf(world, { ...ring, radiusX: ring.radiusX * 0.94, radiusY: ring.radiusY * 0.94 }, half, 'rs-cover-ring'))
    .join('');
  return `<g ${RING_STYLE}>${band}</g><g ${RING_EDGE_STYLE}>${edge}</g>`;
}

/** What goes behind the world, and what goes in front of it. */
export function drawOrbits(
  world: World,
  orbits: Orbit[],
  satellites: Satellite[],
  glowId: string,
): { behind: string; inFront: string } {
  const paths = orbits.filter((orbit) => orbit.isRing !== true);
  const behind = [
    drawRings(world, orbits, 'far'),
    `<g ${ORBIT_STYLE}>${paths.map((orbit) => drawHalf(world, orbit, 'far')).join('')}</g>`,
    ...satellites
      .filter((satellite) => !isNear(satellite))
      .map((satellite) => drawSatellite(world, orbits, satellite, glowId)),
  ];
  const inFront = [
    drawRings(world, orbits, 'near'),
    `<g ${ORBIT_STYLE}>${paths.map((orbit) => drawHalf(world, orbit, 'near')).join('')}</g>`,
    ...satellites
      .filter(isNear)
      .map((satellite) => drawSatellite(world, orbits, satellite, glowId)),
  ];
  return { behind: behind.join(''), inFront: inFront.join('') };
}
