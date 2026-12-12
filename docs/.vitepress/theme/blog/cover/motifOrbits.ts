import type { Composition, MotifContext } from './composition.ts';
import { lightFor, pick, spreadSatellites } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between } from './random.ts';

/**
 * State libraries: one world and a crowd of satellites, the stores of many libraries reporting to
 * one session, one of them lit: the one an agent is reading. The slug chooses how near the world
 * is and where, how many orbits it has and which way they lean, how crowded they are, and whether
 * the world wears a ring of its own.
 */
const STAGES = [
  // Middle distance, right of centre
  { x: [770, 850], y: [310, 370], radius: [118, 140], orbits: [2, 3] },
  // Near: a large world low at the right, its orbits running off the picture
  { x: [940, 1040], y: [450, 540], radius: [190, 240], orbits: [1, 2] },
  // Far: a small world with many orbits around it
  { x: [800, 900], y: [290, 340], radius: [70, 92], orbits: [3, 4] },
  // High at the right, its orbits sweeping down across the sky
  { x: [960, 1060], y: [150, 210], radius: [105, 130], orbits: [2, 3] },
];

export function composeOrbits({ random }: MotifContext): Composition {
  const stage = pick(random, STAGES);
  const world = {
    x: between(random, stage.x[0], stage.x[1]),
    y: between(random, stage.y[0], stage.y[1]),
    radius: between(random, stage.radius[0], stage.radius[1]),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.15, 0.5),
  };
  const direction = random() < 0.5 ? -1 : 1;
  const baseTilt = direction * between(random, 0, 14);
  const orbitCount = stage.orbits[0] + Math.floor(random() * (stage.orbits[1] - stage.orbits[0] + 1));
  const orbits: Orbit[] = Array.from({ length: orbitCount }, (_unused, index) => {
    const reach = 1.55 + index * between(random, 0.5, 0.7);
    return {
      radiusX: world.radius * reach,
      radiusY: world.radius * reach * between(random, 0.27, 0.36),
      tilt: baseTilt + (index - 1) * between(random, 1, 6) * direction,
    };
  });
  const satelliteCount = orbitCount * 2 + 2 + Math.floor(random() * 4);
  // The satellites are tiles, as the libraries' picker draws each store: the topic's own mark
  const satellites = spreadSatellites(random, satelliteCount, orbitCount, Math.floor(random() * satelliteCount)).map(
    (satellite) => ({ ...satellite, isTile: true }),
  );
  // Half the worlds wear a ring, drawn after the orbits so no satellite rides it
  if (random() < 0.5) {
    orbits.push({
      radiusX: world.radius * between(random, 1.28, 1.42),
      radiusY: world.radius * between(random, 0.22, 0.3),
      tilt: baseTilt,
      isRing: true,
    });
  }
  return {
    world,
    landSpacing: world.radius < 95 ? 6 : 4.5,
    orbits,
    satellites,
    glow: lightFor(random, { x: world.x + world.radius * 0.2, y: world.y + world.radius * 0.8 }, world.radius * 1.4),
    busy: [],
    defs: '',
    sky: '',
    overlay: '',
  };
}
