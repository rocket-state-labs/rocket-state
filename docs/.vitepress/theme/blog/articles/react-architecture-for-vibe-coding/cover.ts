import { fuelCell } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, satellite, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { SCREEN_AFTER, SCREEN_AFTER_FIRST, SECOND_ADD } from './story.ts';

/**
 * The cover of "The Best React Architecture for Vibe Coding": a new app is a few modules in orbit,
 * each with one owner, and a click travels through them in a known order. The catalog, the cart and
 * the checkout on three orbits around a small world, the server's station at the lower left wired
 * to the catalog alone, and the shop at the right. In about six seconds: the server answers the
 * catalog; a click on Add carries a fuel cell to the cart, which lights with the name of its
 * action; the cart and the catalog both feed the checkout; the shop's total and badge change. At
 * rest: the three lit, the cart brightest, the new total and badge, no link between catalog and cart.
 */
const PREFIX = 'arch';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  // The world and the three modules' orbits around it
  const world = { x: 380, y: 330, radius: 96 };
  const orbitOf = (rx: number, ry: number): Ellipse => ({ cx: world.x, cy: world.y, rx, ry });
  const orbits = { catalog: orbitOf(168, 56), cart: orbitOf(248, 86), checkout: orbitOf(318, 120) };
  const places: Record<'catalog' | 'cart' | 'checkout', Point> = {
    catalog: pointOn(orbits.catalog, Math.PI * 1.16),
    cart: pointOn(orbits.cart, Math.PI * 1.9),
    checkout: pointOn(orbits.checkout, Math.PI * 0.5),
  };
  const writeAction = SECOND_ADD[0]?.origin ?? '';

  // The server's station, wired to the catalog alone
  const station: Point = { x: 96, y: 540 };
  const answer = move('answer', [
    [0.3, 'transform:translate(0px,0px);opacity:0'],
    [0.4, 'transform:translate(0px,0px);opacity:1'],
    [1.0, `${offsetTo(station, places.catalog)};opacity:1`],
    [1.15, `${offsetTo(station, places.catalog)};opacity:0`],
  ]);

  // The shop: a product with its Add button, the badge and the total
  const shop = browserWindow(palette, { x: 790, y: 112, width: 360, height: 318 }, 'localhost/shop', 'Orbit Supply');
  const { page } = shop;
  const button = { x: page.x + page.width - 84, y: page.y + 56, width: 84, height: 36 };
  const press = move('press', [[1.35, 'opacity:0'], [1.45, 'opacity:1'], [1.8, 'opacity:0']]);
  const flip = (name: string, at: number, before: string, after: string, place: Point, size: number) => {
    const out = move(`${name}-before`, [[at, 'opacity:1'], [at + 0.15, 'opacity:0']]);
    const into = move(`${name}-after`, [[at, 'opacity:0'], [at + 0.2, 'opacity:1']]);
    const text = (value: string, motion: Motion, colour: string) =>
      `<text class="${motion.className}" style="${motion.rest}" x="${place.x}" y="${place.y}" text-anchor="end" font-family="${SANS}" font-size="${size}" font-weight="700" fill="${colour}">${escapeXml(value)}</text>`;
    return text(before, out, palette.textMuted) + text(after, into, palette.text);
  };

  // The fuel cell the click carries to the cart
  const from: Point = { x: button.x + 20, y: button.y + 18 };
  const carried = move('carried', [
    [1.45, 'transform:translate(0px,0px);opacity:0'],
    [1.55, 'transform:translate(0px,0px);opacity:1'],
    [2.35, `${offsetTo(from, places.cart)};opacity:1`],
    [2.5, `${offsetTo(from, places.cart)};opacity:0`],
  ]);

  const lit = (name: string, at: number, place: Point, colour: string, glow: boolean) => {
    const motion = move(name, [[at, 'opacity:0'], [at + 0.25, 'opacity:1']]);
    const halo = glow ? `<circle cx="${place.x}" cy="${place.y}" r="34" fill="url(#${glowId})"/>` : '';
    return `<g class="${motion.className}" style="${motion.rest}">${halo}<circle cx="${place.x}" cy="${place.y}" r="12" fill="${colour}"/><circle cx="${place.x}" cy="${place.y}" r="4.5" fill="${palette.sky}"/></g>`;
  };

  // The two feeds into the checkout, each a pulse that runs once
  const feed = (name: string, start: Point) => {
    const motion = move(name, [
      [2.6, 'transform:translate(0px,0px);opacity:0'],
      [2.7, 'transform:translate(0px,0px);opacity:1'],
      [3.3, `${offsetTo(start, places.checkout)};opacity:1`],
      [3.45, `${offsetTo(start, places.checkout)};opacity:0`],
    ]);
    return `<g class="${motion.className}" style="${motion.rest}"><circle cx="${start.x}" cy="${start.y}" r="6" fill="${palette.orangeLight}"/></g>`;
  };
  const wire = (a: Point, b: Point) =>
    `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${palette.textMuted}" stroke-opacity="0.5" stroke-width="1.4"/>`;
  const actionLabel = move('action', [[2.45, 'opacity:0'], [2.8, 'opacity:1']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 420, y: 360, radius: 460, strength: 0.26 },
    horizon: { x: world.x, y: world.y, radius: world.radius, turn: 0.8 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbits.catalog),
      orbitPath(palette, orbits.cart),
      orbitPath(palette, orbits.checkout),
      wire(places.cart, places.checkout),
      wire(places.catalog, places.checkout),
      `<line x1="${station.x}" y1="${station.y}" x2="${places.catalog.x}" y2="${places.catalog.y}" stroke="${palette.textMuted}" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="4 6"/>`,
      `<g><path d="M${station.x - 22} ${station.y + 18}h44l-8-12h-28z" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><path d="M${station.x - 16} ${station.y - 4}a16 16 0 0 0 32 0z" fill="none" stroke="${palette.textMuted}" stroke-width="2.4"/><line x1="${station.x}" y1="${station.y - 4}" x2="${station.x}" y2="${station.y + 6}" stroke="${palette.textMuted}" stroke-width="2.4"/></g>`,
      `<text x="${station.x}" y="${station.y + 44}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">server</text>`,
      ...(['catalog', 'cart', 'checkout'] as const).map((name) => {
        const parts = satellite(palette, places[name], name, { below: name === 'checkout' });
        return parts.dot + parts.label;
      }),
      lit('catalog-lit', 1.0, places.catalog, palette.text, false),
      lit('cart-lit', 2.35, places.cart, palette.orange, true),
      lit('checkout-lit', 3.35, places.checkout, palette.orangeLight, false),
      `<text class="${actionLabel.className}" style="${actionLabel.rest}" x="${places.cart.x}" y="${places.cart.y + 44}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">${escapeXml(writeAction)}</text>`,
      feed('feed-cart', places.cart),
      feed('feed-catalog', places.catalog),
      `<g class="${answer.className}" style="${answer.rest}"><circle cx="${station.x}" cy="${station.y}" r="6" fill="${palette.text}"/></g>`,
      shop.markup,
      `<text x="${page.x}" y="${page.y + 80}" font-family="${SANS}" font-size="18" fill="${palette.text}">Fuel cell</text>`,
      `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="9" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
      `<rect class="${press.className}" style="${press.rest}" x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="9" fill="${palette.orange}" fill-opacity="0.3" stroke="${palette.orange}"/>`,
      `<text x="${button.x + button.width / 2}" y="${button.y + 24}" text-anchor="middle" font-family="${SANS}" font-size="15" fill="${palette.text}">Add</text>`,
      `<line x1="${page.x}" x2="${page.x + page.width}" y1="${page.y + 118}" y2="${page.y + 118}" stroke="${palette.panelBorder}"/>`,
      `<text x="${page.x}" y="${page.y + 160}" font-family="${SANS}" font-size="17" fill="${palette.textMuted}">Total</text>`,
      flip('total', 3.5, SCREEN_AFTER_FIRST.total, SCREEN_AFTER.total, { x: page.x + page.width, y: page.y + 162 }, 26),
      flip('badge', 3.9, SCREEN_AFTER_FIRST.badge, SCREEN_AFTER.badge, { x: page.x + page.width, y: page.y + 18 }, 18),
      `<g class="${carried.className}" style="${carried.rest}">${fuelCell(palette, { x: from.x, y: from.y, size: 0.9 })}</g>`,
    ],
  });
}
