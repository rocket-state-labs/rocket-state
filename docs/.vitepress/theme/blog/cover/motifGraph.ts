import type { Composition, MotifContext } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import type { Random } from './random.ts';
import { NIGHT, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Inside the engine: a constellation that is the reactive graph. A write at its source runs along
 * the lit path, through a diamond whose two sides meet at one node, which runs once: the picture
 * of the engine's glitch-free update. A world rises at the corner, under it.
 */
interface GraphNode {
  x: number;
  y: number;
  isLit: boolean;
}

/** The graph's shape: a source, a diamond, and the leaves after it; the lit path is a change. */
const EDGES: Array<[from: number, to: number, isLit: boolean]> = [
  [0, 1, true],
  [0, 2, false],
  [1, 3, true],
  [2, 3, false],
  [3, 4, true],
  [1, 5, false],
  [3, 6, false],
];

function placeNodes(random: Random): GraphNode[] {
  const left = between(random, 470, 540);
  const middle = between(random, 170, 215);
  const spread = between(random, 52, 70);
  const jitter = () => between(random, -14, 14);
  const lit = new Set([0, 1, 3, 4]);
  const places: Array<[number, number]> = [
    [left, middle + jitter()],
    [left + 150 + jitter(), middle - spread],
    [left + 150 + jitter(), middle + spread],
    [left + 300 + jitter(), middle + jitter()],
    [left + 450 + jitter(), middle - spread * 0.6 + jitter()],
    [left + 280 + jitter(), middle - spread * 2.1],
    [left + 430 + jitter(), middle + spread * 1.2 + jitter()],
  ];
  return places.map(([x, y], index) => ({ x, y, isLit: lit.has(index) }));
}

export function composeGraph({ random, glowId }: MotifContext): Composition {
  const world = {
    x: between(random, 960, 1070),
    y: between(random, 600, 660),
    radius: between(random, 230, 270),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.3, 0.55),
  };
  const orbits: Orbit[] = [
    {
      radiusX: world.radius * between(random, 1.38, 1.5),
      radiusY: world.radius * between(random, 0.42, 0.5),
      tilt: between(random, -14, -6),
    },
  ];
  const nodes = placeNodes(random);
  const edges = EDGES.map(([from, to, isLit]) => {
    const start = nodes[from];
    const end = nodes[to];
    const line = `x1="${short(start.x)}" y1="${short(start.y)}" x2="${short(end.x)}" y2="${short(end.y)}"`;
    return isLit
      ? `<line class="rs-cover-flow" pathLength="100" ${line} stroke="${ORANGE_LIGHT}" stroke-opacity="0.9" stroke-width="1.8" stroke-linecap="round"/>`
      : `<line ${line} stroke="${WHITE}" stroke-opacity="0.26" stroke-width="1.2" stroke-linecap="round"/>`;
  }).join('');
  const drawnNodes = nodes
    .map((node, index) => {
      const x = short(node.x);
      const y = short(node.y);
      // The diamond's meeting point is the node the picture is about: it runs once
      const halo =
        index === 3
          ? `<circle class="rs-cover-pulse" cx="${x}" cy="${y}" r="24" fill="url(#${glowId})"/><circle cx="${x}" cy="${y}" r="13" fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="0.5" stroke-width="1.2"/>`
          : '';
      const fill = node.isLit ? ORANGE_LIGHT : NIGHT;
      const stroke = node.isLit ? ORANGE_LIGHT : WHITE;
      return `${halo}<circle cx="${x}" cy="${y}" r="5.5" fill="${fill}" stroke="${stroke}" stroke-opacity="${node.isLit ? 1 : 0.7}" stroke-width="1.5"/>`;
    })
    .join('');
  return {
    world,
    landSpacing: 3,
    orbits,
    satellites: [{ orbit: 0, angle: between(random, 2.4, 2.9), isLit: false }],
    glow: { x: world.x - world.radius * 0.2, y: world.y - world.radius * 0.1, radius: world.radius * 2, strength: 0.36 },
    defs: '',
    sky: `${edges}${drawnNodes}`,
    overlay: '',
  };
}
