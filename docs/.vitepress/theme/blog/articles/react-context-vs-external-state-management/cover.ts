import { cart } from '../../covers/glyphs.ts';
import { beam, offsetTo, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { BURST_ADDITIONS, BURST_ONE_CONTEXT, BURST_PODS, CART_ONE_CONTEXT, CART_PODS, READERS, rendersOf } from './story.ts';

/**
 * The cover of "React Context vs. External State Management": one cart write, and how many
 * components light up for it. Two small component trees, a Context's at the left and a store's at
 * the right, each a provider over three readers and a footer that reads nothing. In about six
 * seconds: a pulse leaves the cart for both providers; the Context's fans out and lights all three
 * readers, the store's reaches the cart badge alone; the counters read the renders of one write,
 * then of the burst the capture made. At rest: three lit readers and the burst's count at the
 * left, one and its count at the right, both footers dim.
 */
const PREFIX = 'context';
const palette = NIGHT_PALETTE;

interface Tree {
  name: string;
  box: { x: number; y: number; width: number; height: number };
  /** Which readers render for one cart write: the capture's counts. */
  rendered: boolean[];
  oneWrite: number;
  burst: number;
  isStore: boolean;
}

const TREES: Tree[] = [
  {
    name: 'Context',
    box: { x: 64, y: 64, width: 480, height: 392 },
    rendered: CART_ONE_CONTEXT.readers.map((count) => count > 0),
    oneWrite: rendersOf(CART_ONE_CONTEXT),
    burst: rendersOf(BURST_ONE_CONTEXT),
    isStore: false,
  },
  {
    name: 'store + selector',
    box: { x: 656, y: 64, width: 480, height: 392 },
    rendered: CART_PODS.readers.map((count) => count > 0),
    oneWrite: rendersOf(CART_PODS),
    burst: rendersOf(BURST_PODS),
    isStore: true,
  },
];

const renders = (count: number) => (count === 1 ? '1 render' : `${count.toLocaleString('en-US')} renders`);

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-star-glow`;
  const cartAt: Point = { x: 600, y: 512 };
  const layers: string[] = [];

  TREES.forEach((tree, treeIndex) => {
    const { box } = tree;
    const middle = box.x + box.width / 2;
    const provider: Point = { x: middle, y: box.y + 112 };
    const readers: Point[] = [-150, 0, 150].map((dx) => ({ x: middle + dx, y: box.y + 236 }));
    const footer: Point = { x: middle + 150, y: box.y + 318 };
    const tag = `t${treeIndex}`;
    const frameColour = tree.isStore ? palette.orange : palette.panelBorder;

    layers.push(terminalWindow(palette, box, tree.name, []));
    if (tree.isStore) {
      layers.push(`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="12" fill="none" stroke="${frameColour}" stroke-opacity="0.55"/>`);
    }

    // The tree's wires: provider to each reader, and to the footer it was handed as children
    for (const point of [...readers, footer]) {
      layers.push(`<line x1="${provider.x}" y1="${provider.y}" x2="${point.x}" y2="${point.y}" stroke="${palette.textFaint}" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round"/>`);
    }
    readers.forEach((reader, index) => {
      if (!tree.rendered[index]) return;
      const ray = beam(palette, provider, reader);
      const start = tree.isStore ? 2.1 : 1.3;
      const drawn = move(`${tag}-beam-${index}`, [[start, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [start + 0.6, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
      layers.push(ray.soft.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `));
      layers.push(ray.bright.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `));
    });

    // The provider: lit when the write arrives
    const providerLit = move(`${tag}-provider`, [[0.95, 'opacity:0'], [1.15, 'opacity:1']]);
    layers.push(`<circle cx="${provider.x}" cy="${provider.y}" r="13" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/>`);
    layers.push(`<g class="${providerLit.className}" style="${providerLit.rest}"><circle cx="${provider.x}" cy="${provider.y}" r="13" fill="${palette.text}"/><circle cx="${provider.x}" cy="${provider.y}" r="5" fill="${palette.sky}"/></g>`);
    layers.push(`<text x="${provider.x}" y="${provider.y - 26}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">Provider</text>`);

    // The readers: each lights when it renders
    readers.forEach((reader, index) => {
      layers.push(`<circle cx="${reader.x}" cy="${reader.y}" r="11" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/>`);
      if (tree.rendered[index]) {
        const at = (tree.isStore ? 2.7 : 1.9) + index * 0.08;
        const lit = move(`${tag}-reader-${index}`, [[at, 'opacity:0'], [at + 0.2, 'opacity:1']]);
        layers.push(`<g class="${lit.className}" style="${lit.rest}"><circle cx="${reader.x}" cy="${reader.y}" r="34" fill="url(#${glowId})"/><circle cx="${reader.x}" cy="${reader.y}" r="12" fill="${palette.orange}"/><circle cx="${reader.x}" cy="${reader.y}" r="4.5" fill="${palette.sky}"/></g>`);
      }
      const name = (colour: string, attributes = '') =>
        `<text${attributes} x="${reader.x}" y="${reader.y + 38}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${colour}">${escapeXml(READERS[index])}</text>`;
      layers.push(name(palette.textFaint));
      if (tree.rendered[index]) {
        const at = (tree.isStore ? 2.7 : 1.9) + index * 0.08;
        const named = move(`${tag}-name-${index}`, [[at, 'opacity:0'], [at + 0.2, 'opacity:1']]);
        layers.push(name(palette.orangeLight, ` class="${named.className}" style="${named.rest}"`));
      }
    });

    // The footer: handed in as children, it never renders
    layers.push(`<g opacity="0.45"><circle cx="${footer.x}" cy="${footer.y}" r="8" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="1.6" stroke-dasharray="2 3"/><text x="${footer.x}" y="${footer.y + 30}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.textFaint}">Footer</text></g>`);

    // The count: one write, then the burst
    const countX = box.x + 32;
    const countY = box.y + 336;
    const first = move(`${tag}-count-one`, [[2.8, 'opacity:0'], [3.1, 'opacity:1'], [3.9, 'opacity:1'], [4.2, 'opacity:0']]);
    const last = move(`${tag}-count-burst`, [[4.1, 'opacity:0'], [4.5, 'opacity:1']]);
    const countColour = tree.isStore ? palette.orangeLight : palette.text;
    layers.push(`<text class="${first.className}" style="${first.rest}" x="${countX}" y="${countY}" font-family="${SANS}" font-size="34" font-weight="700" fill="${countColour}">${renders(tree.oneWrite)}</text>`);
    layers.push(`<text class="${last.className}" style="${last.rest}" x="${countX}" y="${countY}" font-family="${SANS}" font-size="34" font-weight="700" fill="${countColour}">${renders(tree.burst)}</text>`);

    // The write's pulse, from the cart up to this provider
    const pulse = move(`${tag}-pulse`, [
      [0.3, 'transform:translate(0px,0px);opacity:0'],
      [0.4, 'transform:translate(0px,0px);opacity:1'],
      [1.0, `${offsetTo(cartAt, provider)};opacity:1`],
      [1.15, `${offsetTo(cartAt, provider)};opacity:0`],
    ]);
    layers.push(`<g class="${pulse.className}" style="${pulse.rest}"><circle cx="${cartAt.x}" cy="${cartAt.y - 30}" r="16" fill="${palette.orange}" fill-opacity="0.22"/><circle cx="${cartAt.x}" cy="${cartAt.y - 30}" r="6.5" fill="${palette.orangeLight}"/></g>`);
  });

  // What the counters count: one write, then the capture's burst
  const labelOne = move('label-one', [[0.1, 'opacity:0'], [0.4, 'opacity:1'], [3.9, 'opacity:1'], [4.2, 'opacity:0']]);
  const labelBurst = move('label-burst', [[4.1, 'opacity:0'], [4.5, 'opacity:1']]);
  const label = (text: string, motion: Motion) =>
    `<text class="${motion.className}" style="${motion.rest}" x="600" y="44" text-anchor="middle" font-family="${MONO}" font-size="16" letter-spacing="1.5" fill="${palette.textMuted}">${escapeXml(text.toUpperCase())}</text>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 640, radius: 520, strength: 0.3 },
    horizon: { x: 600, y: 1240, radius: 700, turn: 1.4 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      ...layers,
      cart(palette, { x: cartAt.x, y: cartAt.y, size: 1.3 }),
      label('one cart write', labelOne),
      label(`${BURST_ADDITIONS} cart writes`, labelBurst),
    ],
  });
}
