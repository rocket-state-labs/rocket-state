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
}

export interface Satellite {
  orbit: number;
  /** Where it is on its orbit, in radians: from 0 to π it is on the near half. */
  angle: number;
  /** The one that is lit: orange, with a glow. */
  isLit: boolean;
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

function drawHalf(world: World, orbit: Orbit, half: 'far' | 'near'): string {
  const { radiusX, radiusY } = orbit;
  // The far half runs over the top of the ellipse, the near half along its bottom: as the
  // page's styles move the dashes along each path, the orbit seems to turn one way
  const path =
    half === 'far'
      ? `M${short(-radiusX)} 0A${short(radiusX)} ${short(radiusY)} 0 0 1 ${short(radiusX)} 0`
      : `M${short(radiusX)} 0A${short(radiusX)} ${short(radiusY)} 0 0 1 ${short(-radiusX)} 0`;
  const transform = `translate(${short(world.x)} ${short(world.y)}) rotate(${short(orbit.tilt)})`;
  return `<path class="rs-cover-orbit" d="${path}" transform="${transform}"/>`;
}

function drawSatellite(world: World, orbits: Orbit[], satellite: Satellite, glowId: string): string {
  const point = pointOnOrbit(world, orbits[satellite.orbit], satellite.angle);
  const x = short(point.x);
  const y = short(point.y);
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

/** What goes behind the world, and what goes in front of it. */
export function drawOrbits(
  world: World,
  orbits: Orbit[],
  satellites: Satellite[],
  glowId: string,
): { behind: string; inFront: string } {
  const behind = [
    `<g ${ORBIT_STYLE}>${orbits.map((orbit) => drawHalf(world, orbit, 'far')).join('')}</g>`,
    ...satellites
      .filter((satellite) => !isNear(satellite))
      .map((satellite) => drawSatellite(world, orbits, satellite, glowId)),
  ];
  const inFront = [
    `<g ${ORBIT_STYLE}>${orbits.map((orbit) => drawHalf(world, orbit, 'near')).join('')}</g>`,
    ...satellites
      .filter(isNear)
      .map((satellite) => drawSatellite(world, orbits, satellite, glowId)),
  ];
  return { behind: behind.join(''), inFront: inFront.join('') };
}
