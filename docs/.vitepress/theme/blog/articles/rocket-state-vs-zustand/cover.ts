import { offsetTo, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { changeLine, COMPONENTS, countOf, POD_EVENTS, STORE_EVENTS, type ComponentName } from './story.ts';

/**
 * The cover of "Rocket State vs. Zustand": one cart, two routes, the same screen, and one line to
 * an agent that does not need you to move. At the left the Zustand store with a line to each of
 * five components; at the right the cart as pods, each component wired to the pod it reads; the
 * agent's console above both. In about six seconds: the coupon write reaches the store and every
 * line flashes pale (each selector checks); it reaches the coupon pod and only its readers' lines
 * light; in both panels the same two components light orange; then each route's event rises to
 * the console. At rest: two lit components in each panel, both events in the console, and the
 * words "Same render. Different work."
 */
const PREFIX = 'zustand';
const palette = NIGHT_PALETTE;
const WRITE = 'apply coupon ORBIT10';

interface Panel {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
}

function panelMarkup(panel: Panel): string {
  return [
    `<rect x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" rx="16" fill="${palette.panel}" fill-opacity="0.78" stroke="${palette.panelBorder}"/>`,
    `<text x="${panel.x + 24}" y="${panel.y + 34}" font-family="${MONO}" font-size="14" letter-spacing="1.6" fill="${palette.textFaint}">${escapeXml(panel.title.toUpperCase())}</text>`,
  ].join('');
}

function node(at: Point, width: number, label: string, small: string): string {
  return [
    `<rect x="${at.x}" y="${at.y - 26}" width="${width}" height="52" rx="12" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<text x="${at.x + 16}" y="${at.y - 6}" font-family="${MONO}" font-size="11" letter-spacing="1.2" fill="${palette.textFaint}">${escapeXml(small.toUpperCase())}</text>`,
    `<text x="${at.x + 16}" y="${at.y + 15}" font-family="${MONO}" font-size="16" fill="${palette.text}">${escapeXml(label)}</text>`,
  ].join('');
}

const line = (from: Point, to: Point, colour: string, opacity: number, width = 1.6) =>
  `<path d="M${from.x} ${from.y}C${(from.x + to.x) / 2} ${from.y} ${(from.x + to.x) / 2} ${to.y} ${to.x} ${to.y}" fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-width="${width}"/>`;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const shown = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // Which components the coupon rendered: the same in both routes, from the capture
  const rendered = countOf('A', WRITE).ran;
  const isRendered = (name: ComponentName) => rendered.includes(name);

  const left: Panel = { x: 64, y: 236, width: 516, height: 330, title: 'Zustand' };
  const right: Panel = { x: 620, y: 236, width: 516, height: 330, title: 'Pods' };
  const dotY = (index: number) => left.y + 86 + index * 52;

  // Zustand: the store, a line to every component
  const store: Point = { x: left.x + 32, y: left.y + 190 };
  const leftDots = COMPONENTS.map((name, index) => ({ name, at: { x: left.x + 330, y: dotY(index) } }));
  const leftLines = leftDots.map(({ at }) => line({ x: store.x + 150, y: store.y }, at, palette.textFaint, 0.5));
  const checked = move('checked', [[1.3, 'opacity:0'], [1.45, 'opacity:0.9'], [2.2, 'opacity:0']]);
  const leftChecks = leftDots.map(({ at }) => line({ x: store.x + 150, y: store.y }, at, palette.text, 0.85, 2.4)).join('');

  // Pods: each component wired to the pod it reads
  const pods = ['items', 'coupon', 'user.name', 'theme'].map((name, index) => ({
    name,
    at: { x: right.x + 32, y: right.y + 104 + index * 66 },
  }));
  const rightDots = COMPONENTS.map((name, index) => ({ name, at: { x: right.x + 330, y: dotY(index) } }));
  const READS: Record<ComponentName, string[]> = {
    CartBadge: ['items'],
    Total: ['items', 'coupon'],
    CouponField: ['coupon'],
    UserName: ['user.name'],
    ThemeLabel: ['theme'],
  };
  const podOut = (name: string): Point => {
    const pod = pods.find((candidate) => candidate.name === name);
    return { x: (pod?.at.x ?? 0) + 150, y: pod?.at.y ?? 0 };
  };
  const rightLines = rightDots.flatMap(({ name, at }) => READS[name].map((read) => line(podOut(read), at, palette.textFaint, 0.5)));
  const couponLit = move('coupon-lines', [[1.9, 'opacity:0'], [2.2, 'opacity:1']]);
  const couponLines = rightDots
    .filter(({ name }) => READS[name].includes('coupon'))
    .map(({ at }) => line(podOut('coupon'), at, palette.orange, 0.9, 2.4))
    .join('');
  const couponPod = move('coupon-pod', [[1.8, 'opacity:0'], [2.0, 'opacity:1']]);

  // The write arrives at both, from the bottom
  const writeFrom: Point = { x: 600, y: 604 };
  const pulse = (name: string, to: Point, at: number) => {
    const motion = move(name, [
      [at, `${offsetTo(writeFrom, writeFrom)};opacity:0`],
      [at + 0.1, `${offsetTo(writeFrom, writeFrom)};opacity:1`],
      [at + 0.8, `${offsetTo(writeFrom, to)};opacity:1`],
      [at + 1.0, `${offsetTo(writeFrom, to)};opacity:0`],
    ]);
    return shown(motion, `<circle cx="${writeFrom.x}" cy="${writeFrom.y}" r="16" fill="${palette.orange}" fill-opacity="0.2"/><circle cx="${writeFrom.x}" cy="${writeFrom.y}" r="6.5" fill="${palette.orange}"/>`);
  };
  const writeWord = move('write-word', [[0.2, 'opacity:0'], [0.5, 'opacity:1'], [2.4, 'opacity:1'], [2.8, 'opacity:0']]);

  // The components: a dot and a name, lit orange when the coupon rendered them
  const lit = move('rendered', [[2.6, 'opacity:0'], [2.9, 'opacity:1']]);
  const dotMarkup = (at: Point, name: ComponentName) =>
    `<circle cx="${at.x}" cy="${at.y}" r="10" fill="${palette.panelBar}" stroke="${palette.textFaint}" stroke-width="2"/><text x="${at.x + 22}" y="${at.y + 5}" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${escapeXml(name)}</text>`;
  const litMarkup = (at: Point) =>
    `<circle cx="${at.x}" cy="${at.y}" r="22" fill="${palette.orange}" fill-opacity="0.18"/><circle cx="${at.x}" cy="${at.y}" r="10" fill="${palette.orange}"/>`;
  const allDots = [...leftDots, ...rightDots];

  // The console, and each route's event rising into it
  const consoleBox = { x: 222, y: 40, width: 756, height: 158 };
  const consoleFrame = terminalWindow(palette, consoleBox, 'wait_for_event', []);
  const [storeEvent] = STORE_EVENTS;
  const [podEvent] = POD_EVENTS;
  const rows = [
    { from: { x: left.x + 120, y: left.y }, head: storeEvent?.type ?? '', detail: changeLine(storeEvent?.changes?.[0] ?? { path: '' }), at: 3.4 },
    { from: { x: right.x + 120, y: right.y }, head: podEvent?.type ?? '', detail: `origin ${podEvent?.origin ?? ''}`, at: 3.9 },
  ];
  const eventRows = rows.map((row, index) => {
    const y = consoleBox.y + 78 + index * 44;
    const card = move(`card-${index}`, [
      [row.at, `${offsetTo({ x: 0, y }, { x: 0, y: row.from.y })};opacity:0`],
      [row.at + 0.15, `${offsetTo({ x: 0, y }, { x: 0, y: row.from.y })};opacity:1`],
      [row.at + 0.9, `${offsetTo({ x: 0, y }, { x: 0, y })};opacity:1`],
    ]);
    return shown(
      card,
      `<text x="${consoleBox.x + 30}" y="${y}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(row.head)}</text><text x="${consoleBox.x + 330}" y="${y}" font-family="${MONO}" font-size="16" fill="${index === 1 ? palette.orangeLight : palette.textMuted}">${escapeXml(row.detail)}</text>`,
    );
  });
  const caption = move('caption', [[5.0, 'opacity:0'], [5.6, 'opacity:1']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 420, radius: 620, strength: 0.26 },
    motions,
    layers: [
      panelMarkup(left),
      panelMarkup(right),
      ...leftLines,
      shown(checked, leftChecks),
      ...rightLines,
      shown(couponLit, couponLines),
      node(store, 150, 'useCart', 'store'),
      ...pods.map((pod) => node(pod.at, 150, pod.name, 'pod')),
      shown(couponPod, `<rect x="${pods[1].at.x}" y="${pods[1].at.y - 26}" width="150" height="52" rx="12" fill="none" stroke="${palette.orange}" stroke-width="2"/>`),
      ...allDots.map(({ at, name }) => dotMarkup(at, name)),
      shown(lit, allDots.filter(({ name }) => isRendered(name)).map(({ at }) => litMarkup(at)).join('')),
      consoleFrame,
      ...eventRows,
      pulse('pulse-left', { x: store.x + 75, y: store.y + 26 }, 0.4),
      pulse('pulse-right', { x: pods[1].at.x + 75, y: pods[1].at.y + 26 }, 0.9),
      shown(writeWord, `<text x="${writeFrom.x}" y="${writeFrom.y + 4}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.orangeLight}" dx="0" dy="-22">${escapeXml(WRITE)}</text>`),
      shown(caption, `<text x="600" y="606" text-anchor="middle" font-family="${SANS}" font-size="22" font-weight="600" fill="${palette.text}">Same render. Different work.</text>`),
    ],
  });
}
