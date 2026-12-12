import { satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml } from '../../covers/windows.ts';
import { CLICK, FACTS, ITEM_COUNT, PRICES } from './story.ts';

/**
 * The cover of "Why Vibe-Coded Apps Become Harder to Maintain as They Grow": one number, kept in two
 * places, falling out of step. The cart at the left with its two items, the checkout at the right
 * with its stored total, and over them the listener that is meant to carry the sum across. In about
 * six seconds: the helmet goes from one to two and the cart lights; the listener looks, sees the
 * same number of items, and stays where it is; the checkout keeps its old total, and the total
 * worked out by hand fades in beside it. At rest: the cart lit at two helmets, the checkout dim at
 * its old total, the right one beside it, the listener parked.
 */
const PREFIX = 'drift';
const palette = NIGHT_PALETTE;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function panel(box: Box, title: string, stroke: string): string {
  return [
    `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="16" fill="${palette.panel}" stroke="${stroke}" stroke-width="1.4"/>`,
    `<text x="${box.x + 26}" y="${box.y + 38}" font-family="${MONO}" font-size="14" letter-spacing="1.4" fill="${palette.textFaint}">${escapeXml(title)}</text>`,
  ].join('');
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };

  // The cart and its two items; the helmet's quantity goes from one to two
  const cart: Box = { x: 64, y: 150, width: 400, height: 300 };
  const cardOf = (index: number): Box => ({ x: cart.x + 24, y: cart.y + 64 + index * 104, width: cart.width - 48, height: 86 });
  const items = PRICES.map(({ name, price }) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), price }));
  const cards = items.map((item, index) => {
    const card = cardOf(index);
    return [
      `<rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="12" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
      `<text x="${card.x + 22}" y="${card.y + 38}" font-family="${SANS}" font-size="20" font-weight="700" fill="${palette.text}">${escapeXml(item.name)}</text>`,
      `<text x="${card.x + 22}" y="${card.y + 64}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">${escapeXml(item.price)}</text>`,
    ].join('');
  });
  const helmet = cardOf(0);
  const quantityAt = { x: helmet.x + helmet.width - 26, y: helmet.y + 52 };
  const oneHelmet = move('quantity-one', [[0.7, 'opacity:1'], [0.9, 'opacity:0']]);
  const twoHelmets = move('quantity-two', [[0.8, 'opacity:0'], [1.0, 'opacity:1']]);
  const quantity = (text: string, motion: Motion, colour: string) =>
    `<text class="${motion.className}" style="${motion.rest}" x="${quantityAt.x}" y="${quantityAt.y}" text-anchor="end" font-family="${MONO}" font-size="28" font-weight="700" fill="${colour}">${escapeXml(text)}</text>`;
  const helmetLit = move('helmet-lit', [[0.7, 'opacity:0'], [1.0, 'opacity:1']]);
  const cartLit = move('cart-lit', [[0.9, 'opacity:0'], [1.3, 'opacity:1']]);
  const changed = String(CLICK.action?.type ?? '');

  // The checkout, with the total it stored, and the one worked out by hand
  const checkout: Box = { x: 736, y: 150, width: 400, height: 300 };
  const byHand = move('by-hand', [[3.4, 'opacity:0'], [4.2, 'opacity:1']]);
  const stale = move('stale', [[3.4, 'opacity:1'], [4.2, 'opacity:0.62']]);

  // The listener on its orbit over both, meant to carry the sum across: it looks, and stays
  const arc = { from: { x: cart.x + cart.width - 30, y: cart.y - 4 }, to: { x: checkout.x + 30, y: checkout.y - 4 } };
  const parked: Point = { x: 600, y: 92 };
  const listener = satellite(palette, parked, 'listener');
  const looks = move('looks', [[1.6, 'opacity:0'], [1.8, 'opacity:1'], [2.8, 'opacity:1'], [3.2, 'opacity:0']]);
  const sameCount = move('same-count', [[1.9, 'opacity:0'], [2.2, 'opacity:1'], [3.0, 'opacity:1'], [3.4, 'opacity:0']]);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 300, y: 560, radius: 560, strength: 0.32 },
    horizon: { x: 600, y: 1240, radius: 690, turn: 4.6 },
    motions,
    layers: [
      `<path d="M${arc.from.x} ${arc.from.y} Q${parked.x} ${parked.y - 70} ${arc.to.x} ${arc.to.y}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`,
      panel(cart, 'CART', palette.panelBorder),
      `<rect class="${cartLit.className}" style="${cartLit.rest}" x="${cart.x}" y="${cart.y}" width="${cart.width}" height="${cart.height}" rx="16" fill="none" stroke="${palette.orange}" stroke-width="2"/>`,
      `<text class="${cartLit.className}" style="${cartLit.rest}" x="${cart.x + cart.width - 26}" y="${cart.y + 38}" text-anchor="end" font-family="${MONO}" font-size="14" fill="${palette.orangeLight}">${escapeXml(changed)}</text>`,
      ...cards,
      `<rect class="${helmetLit.className}" style="${helmetLit.rest}" x="${helmet.x}" y="${helmet.y}" width="${helmet.width}" height="${helmet.height}" rx="12" fill="${palette.orange}" fill-opacity="0.12" stroke="${palette.orange}"/>`,
      quantity('×1', oneHelmet, palette.textMuted),
      quantity('×2', twoHelmets, palette.orangeLight),
      `<text x="${cardOf(1).x + cardOf(1).width - 26}" y="${cardOf(1).y + 52}" text-anchor="end" font-family="${MONO}" font-size="28" font-weight="700" fill="${palette.textMuted}">×1</text>`,
      panel(checkout, 'CHECKOUT · STORED TOTAL', palette.panelBorder),
      `<text class="${stale.className}" style="${stale.rest}" x="${checkout.x + 26}" y="${checkout.y + 140}" font-family="${SANS}" font-size="76" font-weight="700" fill="${palette.text}">${escapeXml(FACTS.panel)}</text>`,
      `<g class="${byHand.className}" style="${byHand.rest}"><line x1="${checkout.x + 26}" x2="${checkout.x + checkout.width - 26}" y1="${checkout.y + 178}" y2="${checkout.y + 178}" stroke="${palette.orange}" stroke-opacity="0.7" stroke-width="1.4" stroke-dasharray="4 6"/><text x="${checkout.x + 26}" y="${checkout.y + 250}" font-family="${SANS}" font-size="50" font-weight="700" fill="${palette.orangeLight}" fill-opacity="0.85">${escapeXml(FACTS.byHand)}</text><text x="${checkout.x + checkout.width - 26}" y="${checkout.y + 250}" text-anchor="end" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">by hand</text></g>`,
      listener.dot + listener.label,
      `<g class="${looks.className}" style="${looks.rest}"><circle cx="${parked.x}" cy="${parked.y}" r="22" fill="none" stroke="${palette.text}" stroke-opacity="0.5" stroke-width="1.4"/></g>`,
      `<text class="${sameCount.className}" style="${sameCount.rest}" x="${parked.x}" y="${parked.y + 42}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${ITEM_COUNT} items, as before: nothing to do</text>`,
    ],
  });
}
