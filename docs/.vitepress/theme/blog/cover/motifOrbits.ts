import type { Composition, MotifContext } from './composition.ts';
import { spreadSatellites } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between } from './random.ts';

/**
 * State libraries: one world, three orbits and a crowd of satellites, the stores of many
 * libraries reporting to one session. One of them is lit: the one an agent is reading.
 */
export function composeOrbits({ random }: MotifContext): Composition {
  const world = {
    x: between(random, 770, 850),
    y: between(random, 320, 370),
    radius: between(random, 118, 140),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.2, 0.45),
  };
  const baseTilt = between(random, -12, 4);
  const orbits: Orbit[] = [1.55, 2.15, 2.85].map((reach, index) => ({
    radiusX: world.radius * (reach + between(random, -0.05, 0.05)),
    radiusY: world.radius * reach * between(random, 0.29, 0.35),
    tilt: baseTilt + (index - 1) * between(random, 2, 6),
  }));
  const satelliteCount = 7 + Math.floor(random() * 3);
  return {
    world,
    landSpacing: 4.5,
    orbits,
    satellites: spreadSatellites(random, satelliteCount, orbits.length, Math.floor(random() * 3)),
    glow: { x: world.x + world.radius * 0.2, y: world.y + world.radius * 0.8, radius: world.radius * 3.2, strength: 0.32 },
    defs: '',
    sky: '',
    overlay: '',
  };
}
