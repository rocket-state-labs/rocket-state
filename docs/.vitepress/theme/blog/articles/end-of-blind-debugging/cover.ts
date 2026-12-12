import { short } from '../../cover/random.ts';
import { offsetTo, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { SCREEN, WRITES } from './story.ts';

/**
 * The cover of "The End of Blind Debugging": the screen says all is well, the state says two
 * writes for one click. A checkout page at the left, the `Orders` store at the right, the
 * `order/placed` event on an orbit between them. A cursor presses "Place order" once; a ring
 * leaves the button and reaches the orbit, where the event lights and a second, identical one
 * splits from it; two rows write into the store; the page shows one calm confirmation. At rest:
 * one confirmation, two orange events, two orders, a bracket that says `one click`.
 */
const PREFIX = 'eob';
const palette = NIGHT_PALETTE;
const CLICK = 1.0;
const ARRIVE = 2.3;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  // The page: the button, and the line under it that only ever says one thing at a time
  const shop = browserWindow(palette, { x: 52, y: 120, width: 400, height: 290 }, 'localhost/checkout', 'Checkout');
  const { page } = shop;
  const button = { x: page.x, y: page.y + 48, width: 190, height: 50 };
  const pressed = move('pressed', [[CLICK - 0.1, 'opacity:0'], [CLICK, 'opacity:1'], [CLICK + 0.25, 'opacity:0']]);
  const buttonMarkup = [
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.text}"/>`,
    `<rect class="${pressed.className}" style="${pressed.rest}" x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="10" fill="${palette.orange}"/>`,
    `<text x="${button.x + button.width / 2}" y="${button.y + 32}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="700" fill="${palette.sky}">Place order</text>`,
  ].join('');
  const before = move('screen-before', [[CLICK + 0.1, 'opacity:1'], [CLICK + 0.3, 'opacity:0']]);
  const after = move('screen-after', [[CLICK + 0.1, 'opacity:0'], [CLICK + 0.3, 'opacity:1']]);
  const screenY = page.y + 150;
  const screens = [
    `<text class="${before.className}" style="${before.rest}" x="${page.x}" y="${screenY}" font-family="${SANS}" font-size="20" fill="${palette.textMuted}">${escapeXml(SCREEN[0])}</text>`,
    `<text class="${after.className}" style="${after.rest}" x="${page.x}" y="${screenY}" font-family="${SANS}" font-size="20" fill="${palette.text}">${escapeXml(SCREEN[1])}</text>`,
  ];

  // The cursor that presses once
  const pointer = { x: button.x + button.width - 30, y: button.y + 34 };
  const cursorMove = move('cursor', [
    [0, 'transform:translate(80px,90px);opacity:0'],
    [0.3, 'transform:translate(80px,90px);opacity:1'],
    [CLICK - 0.1, 'transform:translate(0px,0px);opacity:1'],
    [CLICK + 1.2, 'transform:translate(0px,0px);opacity:1'],
    [CLICK + 1.6, 'transform:translate(0px,0px);opacity:0'],
  ]);
  const cursor = `<g class="${cursorMove.className}" style="${cursorMove.rest}"><path d="M${pointer.x} ${pointer.y}l0 26l7 -6l5 11l5 -2l-5 -11l9 0z" fill="${palette.text}" stroke="${palette.sky}" stroke-width="1.5" stroke-linejoin="round"/></g>`;

  // The orbit, and the event on it: one, then two, at the same place on the clock
  const orbit = { cx: 600, cy: 420, rx: 470, ry: 70 };
  const first: Point = pointOn(orbit, Math.PI * 0.5);
  const second: Point = { x: first.x + 64, y: first.y - 6 };
  const ringStart = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  const ring = move('ring', [
    [CLICK, `transform:translate(0px,0px) scale(0.6);opacity:0`],
    [CLICK + 0.1, `transform:translate(0px,0px) scale(0.6);opacity:0.8`],
    [ARRIVE, `${offsetTo(ringStart, first)} scale(1);opacity:0.8`],
    [ARRIVE + 0.2, `${offsetTo(ringStart, first)} scale(1.6);opacity:0`],
  ]);
  const ringMarkup = `<g class="${ring.className}" style="${ring.rest};transform-origin:${ringStart.x}px ${ringStart.y}px"><circle cx="${ringStart.x}" cy="${ringStart.y}" r="22" fill="none" stroke="${palette.text}" stroke-width="2"/></g>`;
  const firstLit = move('first', [[ARRIVE - 0.05, 'opacity:0'], [ARRIVE + 0.15, 'opacity:1']]);
  const split = move('split', [
    [ARRIVE + 0.15, `${offsetTo(second, first)};opacity:0`],
    [ARRIVE + 0.25, `${offsetTo(second, first)};opacity:1`],
    [ARRIVE + 0.8, 'transform:translate(0px,0px);opacity:1'],
  ]);
  const lit = (at: Point) =>
    `<circle cx="${short(at.x)}" cy="${short(at.y)}" r="34" fill="url(#${glowId})"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="12" fill="${palette.orange}"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="4.5" fill="${palette.sky}"/>`;
  const action = WRITES[0].action?.type ?? '';
  const events = [
    `<circle cx="${short(first.x)}" cy="${short(first.y)}" r="9" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/>`,
    `<g class="${firstLit.className}" style="${firstLit.rest}">${lit(first)}</g>`,
    `<g class="${split.className}" style="${split.rest}">${lit(second)}</g>`,
    `<text x="${short(first.x + 32)}" y="${short(first.y + 44)}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.textMuted}">${escapeXml(action)}</text>`,
  ];

  // The store, where two orders write in
  const store = { x: 760, y: 120, width: 390, height: 240 };
  const storeMarkup = terminalWindow(palette, store, 'Orders', []);
  const rows = WRITES.map((write, index) => {
    const change = write.changes?.[0];
    const order = change?.after as { total?: number } | undefined;
    const y = store.y + 84 + index * 52;
    const writes = move(`row-${index}`, [[ARRIVE + 0.5 + index * 0.4, 'opacity:0'], [ARRIVE + 0.8 + index * 0.4, 'opacity:1']]);
    return `<g class="${writes.className}" style="${writes.rest}"><rect x="${store.x + 20}" y="${y - 26}" width="${store.width - 80}" height="40" rx="8" fill="${palette.orange}" fill-opacity="0.12" stroke="${palette.orange}" stroke-opacity="0.6"/><text x="${store.x + 36}" y="${y}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml((change?.path ?? '').replace(/^Orders\./, ''))}</text><text x="${store.x + store.width - 76}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="18" fill="${palette.orangeLight}">total ${order?.total}</text></g>`;
  });
  const bracketX = store.x + store.width - 44;
  const bracketTop = store.y + 58;
  const bracketBottom = store.y + 84 + (WRITES.length - 1) * 52 + 14;
  const bracket = move('bracket', [[ARRIVE + 1.6, 'opacity:0'], [ARRIVE + 2.1, 'opacity:1']]);
  const bracketMarkup = `<g class="${bracket.className}" style="${bracket.rest}"><path d="M${bracketX} ${bracketTop}h10v${bracketBottom - bracketTop}h-10" fill="none" stroke="${palette.orangeLight}" stroke-width="2"/><text x="${bracketX - 140}" y="${bracketBottom + 44}" font-family="${MONO}" font-size="18" fill="${palette.orangeLight}">one click</text></g>`;

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 640, y: 560, radius: 520, strength: 0.3 },
    horizon: { x: 600, y: 1360, radius: 740, turn: 4.2 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit, { nearHalfOnly: true }),
      shop.markup,
      buttonMarkup,
      ...screens,
      storeMarkup,
      ...rows,
      bracketMarkup,
      ringMarkup,
      ...events,
      cursor,
    ],
  });
}
