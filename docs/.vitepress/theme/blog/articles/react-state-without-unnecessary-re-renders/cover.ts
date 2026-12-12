import { offsetTo, orbitPath, pointOn, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml } from '../../covers/windows.ts';
import { ALL, countAt, type Setup } from './story.ts';

/**
 * The cover of "React State Management Without Unnecessary Re-Renders": one small change touches
 * the whole tree in one setup and one spot in another. Two copies of the same tree (the shell, the
 * header, the list, the badge, and twenty rows as satellites on an orbit round the list). In about
 * six seconds: a checkbox at the bottom ticks and a pulse leaves it for both trees; at the left,
 * one Context with plain rows, every node flashes and settles pale and the count rises to what
 * the capture counted; at the right, one field with one subscriber, the pulse reaches the header
 * and one row, which light orange. At rest: the pale tree with its count, the dark tree with two
 * orange nodes and its count, and "Same todo list, same click."
 */
const PREFIX = 'rerenders';
const palette = NIGHT_PALETTE;

interface Side {
  setup: Setup;
  words: string;
  centre: Point;
  isAll: boolean;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const shown = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  const sides: Side[] = [
    { setup: 'context-plain', words: 'one Context, plain rows', centre: { x: 300, y: 0 }, isAll: true },
    { setup: 'rocket-leaves', words: 'one field, one subscriber', centre: { x: 900, y: 0 }, isAll: false },
  ];
  const checkbox: Point = { x: 600, y: 548 };
  const layers: string[] = [];

  sides.forEach((side, sideIndex) => {
    const total = countAt(ALL, side.setup, 0).total;
    const x = side.centre.x;
    const app: Point = { x, y: 104 };
    const children: Point[] = [-130, 0, 130].map((dx) => ({ x: x + dx, y: 196 }));
    const orbit: Ellipse = { cx: x, cy: 320, rx: 200, ry: 58 };
    const rows: Point[] = Array.from({ length: 20 }, (_, index) => pointOn(orbit, (Math.PI * 2 * index) / 20 + Math.PI / 2));
    const node = (at: Point, label: string, radius = 24) =>
      `<circle cx="${at.x}" cy="${at.y}" r="${radius}" fill="${palette.panelBar}" stroke="${palette.textFaint}" stroke-width="2"/><text x="${at.x}" y="${at.y + 5}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.textMuted}">${escapeXml(label)}</text>`;
    const edge = (from: Point, to: Point) => `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${palette.textFaint}" stroke-opacity="0.5" stroke-width="1.6"/>`;

    layers.push(
      `<text x="${x}" y="46" text-anchor="middle" font-family="${MONO}" font-size="16" letter-spacing="1" fill="${palette.textMuted}">${escapeXml(side.words)}</text>`,
      ...children.map((child) => edge(app, child)),
      edge(children[1], { x: orbit.cx, y: orbit.cy - orbit.ry }),
      orbitPath(palette, orbit),
      node(app, 'App', 26),
      ...children.map((child, index) => node(child, ['Header', 'List', 'Badge'][index] ?? '', 30)),
      ...rows.map((row) => `<circle cx="${row.x}" cy="${row.y}" r="7" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="1.6"/>`),
    );

    // What ran: every node pale at the left; the header and row 3 orange at the right
    const ran = move(`ran-${sideIndex}`, [[1.6 + sideIndex * 0.3, 'opacity:0'], [1.9 + sideIndex * 0.3, 'opacity:1']]);
    if (side.isAll) {
      const flash = move('flash', [[1.6, 'opacity:0'], [1.75, 'opacity:0.9'], [2.6, 'opacity:0']]);
      const everything = [...children, ...rows].map((at, index) => `<circle cx="${at.x}" cy="${at.y}" r="${index < 3 ? 30 : 7}" fill="${palette.text}"/>`).join('');
      layers.push(shown(flash, everything));
      layers.push(shown(ran, [...children, ...rows].map((at, index) => `<circle cx="${at.x}" cy="${at.y}" r="${index < 3 ? 30 : 7}" fill="${palette.text}" fill-opacity="0.28" stroke="${palette.text}" stroke-opacity="0.7" stroke-width="1.6"/>`).join('')));
    } else {
      const lit = [children[0], rows[2]];
      layers.push(shown(ran, lit.map((at, index) => `<circle cx="${at.x}" cy="${at.y}" r="${index === 0 ? 40 : 18}" fill="${palette.orange}" fill-opacity="0.2"/><circle cx="${at.x}" cy="${at.y}" r="${index === 0 ? 30 : 8}" fill="${palette.orange}"/>`).join('')));
      layers.push(shown(ran, `<text x="${children[0].x}" y="${children[0].y + 5}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.sky}">Header</text>`));
    }

    // The pulse from the checkbox to the tree
    const target = side.isAll ? app : children[0];
    const pulse = move(`pulse-${sideIndex}`, [
      [0.9, `${offsetTo(checkbox, checkbox)};opacity:0`],
      [1.0, `${offsetTo(checkbox, checkbox)};opacity:1`],
      [1.6 + sideIndex * 0.3, `${offsetTo(checkbox, target)};opacity:1`],
      [1.75 + sideIndex * 0.3, `${offsetTo(checkbox, target)};opacity:0`],
    ]);
    layers.push(shown(pulse, `<circle cx="${checkbox.x}" cy="${checkbox.y}" r="7" fill="${palette.orange}"/>`));

    // The count
    const count = move(`count-${sideIndex}`, [[2.4 + sideIndex * 0.3, 'opacity:0'], [2.8 + sideIndex * 0.3, 'opacity:1']]);
    layers.push(
      shown(
        count,
        `<text x="${x}" y="452" text-anchor="middle" font-family="${SANS}" font-size="44" font-weight="700" fill="${side.isAll ? palette.text : palette.orangeLight}">${total} ran</text>`,
      ),
    );
  });

  // The checkbox the user ticks, in a small panel at the bottom
  const tick = move('tick', [[0.5, 'opacity:0'], [0.7, 'opacity:1']]);
  layers.push(
    `<rect x="${checkbox.x - 112}" y="${checkbox.y - 26}" width="224" height="52" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<rect x="${checkbox.x - 92}" y="${checkbox.y - 11}" width="22" height="22" rx="5" fill="${palette.panelBar}" stroke="${palette.textMuted}" stroke-width="1.6"/>`,
    shown(tick, `<rect x="${checkbox.x - 92}" y="${checkbox.y - 11}" width="22" height="22" rx="5" fill="${palette.orange}"/><path d="M${checkbox.x - 87} ${checkbox.y}l4 4 8-9" fill="none" stroke="${palette.sky}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
    `<text x="${checkbox.x - 58}" y="${checkbox.y + 6}" font-family="${SANS}" font-size="17" fill="${palette.text}">Todo 3</text>`,
  );
  const caption = move('caption', [[4.4, 'opacity:0'], [5.0, 'opacity:1']]);
  layers.push(shown(caption, `<text x="600" y="612" text-anchor="middle" font-family="${SANS}" font-size="18" fill="${palette.textMuted}">Same todo list, same click.</text>`));

  return drawScene({ prefix: PREFIX, palette, glow: { x: 600, y: 420, radius: 620, strength: 0.24 }, motions, layers });
}
