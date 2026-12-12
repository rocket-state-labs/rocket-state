import type { Composition, MotifContext } from './composition.ts';
import { lightFor, pick } from './composition.ts';
import type { Orbit } from './orbits.ts';
import { between, short } from './random.ts';
import type { Random } from './random.ts';
import { NIGHT, ORANGE_LIGHT, WHITE } from './world.ts';

/**
 * Inside the engine: a constellation that is the reactive graph. A write at its source runs along
 * the lit path, through a diamond whose two sides meet at one node, which runs once: the picture
 * of the engine's glitch-free update. The slug chooses the graph's shape (a diamond, a diamond and
 * a fan, two diamonds in a row), which way it flows, where it and the world stand, and how large.
 */
type Shape = { nodes: Array<[number, number]>; edges: Array<[number, number]>; lit: number[]; meet: number };

/** Graphs in a unit box, flowing left to right; `lit` is the path a write takes. */
const SHAPES: Shape[] = [
  {
    nodes: [[0, 0.5], [0.33, 0.1], [0.33, 0.9], [0.66, 0.5], [1, 0.3], [0.6, -0.25], [0.95, 0.85]],
    edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [1, 5], [3, 6]],
    lit: [0, 1, 3, 4],
    meet: 3,
  },
  {
    nodes: [[0, 0.5], [0.3, 0.15], [0.3, 0.85], [0.58, 0.5], [0.85, 0.05], [0.9, 0.5], [0.85, 0.95]],
    edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [3, 6]],
    lit: [0, 2, 3, 5],
    meet: 3,
  },
  {
    nodes: [[0, 0.5], [0.22, 0.15], [0.22, 0.85], [0.45, 0.5], [0.68, 0.15], [0.68, 0.85], [0.9, 0.5], [1.05, 0.1]],
    edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [6, 7]],
    lit: [0, 1, 3, 5, 6, 7],
    meet: 6,
  },
];

const STAGES = [
  // The graph high in the sky, a large world rising at the lower right
  { box: { x: [470, 560], y: [110, 160], width: [420, 520], height: [130, 170] }, world: { x: [960, 1070], y: [600, 660], radius: [230, 280] } },
  // The graph across the middle, a small world high at the right
  { box: { x: [380, 460], y: [260, 330], width: [460, 560], height: [150, 200] }, world: { x: [1040, 1110], y: [90, 150], radius: [110, 140] } },
  // The graph low, a world at the top right corner, half out of the picture
  { box: { x: [430, 520], y: [360, 420], width: [440, 520], height: [120, 160] }, world: { x: [1060, 1160], y: [40, 110], radius: [170, 220] } },
];

function placeNodes(random: Random, shape: Shape, box: { x: number; y: number; width: number; height: number }, isMirrored: boolean) {
  const jitter = () => between(random, -10, 10);
  return shape.nodes.map(([u, v]) => ({
    x: box.x + (isMirrored ? 1 - u : u) * box.width + jitter(),
    y: box.y + v * box.height + jitter(),
  }));
}

export function composeGraph({ random, glowId }: MotifContext): Composition {
  const stage = pick(random, STAGES);
  const shape = pick(random, SHAPES);
  const box = {
    x: between(random, stage.box.x[0], stage.box.x[1]),
    y: between(random, stage.box.y[0], stage.box.y[1]),
    width: between(random, stage.box.width[0], stage.box.width[1]),
    height: between(random, stage.box.height[0], stage.box.height[1]),
  };
  const nodes = placeNodes(random, shape, box, random() < 0.4);
  const world = {
    x: between(random, stage.world.x[0], stage.world.x[1]),
    y: between(random, stage.world.y[0], stage.world.y[1]),
    radius: between(random, stage.world.radius[0], stage.world.radius[1]),
    turn: random() * Math.PI * 2,
    lean: between(random, 0.25, 0.6),
  };
  const orbits: Orbit[] = [
    {
      radiusX: world.radius * between(random, 1.3, 1.55),
      radiusY: world.radius * between(random, 0.38, 0.52),
      tilt: (random() < 0.5 ? -1 : 1) * between(random, 4, 14),
    },
  ];
  const lit = new Set(shape.lit);
  const edges = shape.edges
    .map(([from, to]) => {
      const start = nodes[from];
      const end = nodes[to];
      const line = `x1="${short(start.x)}" y1="${short(start.y)}" x2="${short(end.x)}" y2="${short(end.y)}"`;
      return lit.has(from) && lit.has(to)
        ? `<line class="rs-cover-flow" pathLength="100" ${line} stroke="${ORANGE_LIGHT}" stroke-opacity="0.9" stroke-width="1.8" stroke-linecap="round"/>`
        : `<line ${line} stroke="${WHITE}" stroke-opacity="0.26" stroke-width="1.2" stroke-linecap="round"/>`;
    })
    .join('');
  const drawnNodes = nodes
    .map((node, index) => {
      const x = short(node.x);
      const y = short(node.y);
      // The diamond's meeting point is the node the picture is about: it runs once
      const halo =
        index === shape.meet
          ? `<circle class="rs-cover-pulse" cx="${x}" cy="${y}" r="24" fill="url(#${glowId})"/><circle cx="${x}" cy="${y}" r="13" fill="none" stroke="${ORANGE_LIGHT}" stroke-opacity="0.5" stroke-width="1.2"/>`
          : '';
      const isLit = lit.has(index);
      return `${halo}<circle cx="${x}" cy="${y}" r="5.5" fill="${isLit ? ORANGE_LIGHT : NIGHT}" stroke="${isLit ? ORANGE_LIGHT : WHITE}" stroke-opacity="${isLit ? 1 : 0.7}" stroke-width="1.5"/>`;
    })
    .join('');
  return {
    world,
    landSpacing: 3,
    orbits,
    satellites: [{ orbit: 0, angle: between(random, 0.3, 2.8), isLit: false }],
    glow: lightFor(random, { x: world.x - world.radius * 0.2, y: world.y - world.radius * 0.1 }, world.radius),
    busy: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, radius: Math.max(box.width, box.height) / 2 + 40 }],
    defs: '',
    sky: `${edges}${drawnNodes}`,
    overlay: '',
  };
}
