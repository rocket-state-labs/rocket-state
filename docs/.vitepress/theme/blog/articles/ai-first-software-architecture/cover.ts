import { beam, orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { AFTER, BEFORE, CAPTURE } from './story.ts';

/**
 * The cover of "Why AI-First Software Architecture Will Look Different": one field with two
 * meanings becomes two fields with one meaning each, and the product page stays on the product.
 * Two features on an orbit, catalog and cart, write into one store's `selected`; the page reads
 * the product, then the cart's line number turns it to "not found". The store splits in two, each
 * feature tied to its own; the cart writes again, named, and the page stays on the product. At
 * rest: two small stores, the page on the product, the old title crossed out beneath it.
 */
const PREFIX = 'architecture';
const palette = NIGHT_PALETTE;

/** A store panel: its name and its fields, one to a line. */
function panel(box: { x: number; y: number; width: number }, name: string, fields: string[], attributes = ''): string {
  const height = 62 + fields.length * 30;
  const rows = fields.map((field, index) => `<text x="${box.x + 20}" y="${box.y + 74 + index * 30}" font-family="${MONO}" font-size="16" fill="${palette.textMuted}" xml:space="preserve">${escapeXml(field)}</text>`);
  return `<g${attributes}><rect x="${box.x}" y="${box.y}" width="${box.width}" height="${height}" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/><text x="${box.x + 20}" y="${box.y + 36}" font-family="${SANS}" font-size="21" font-weight="700" fill="${palette.text}">${escapeXml(name)}</text>${rows.join('')}</g>`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const motionAttributes = (motion: Motion) => ` class="${motion.className}" style="${motion.rest}"`;
  const layers: string[] = [];

  // Two features on an orbit
  const orbit = { cx: 300, cy: 70, rx: 260, ry: 70 };
  layers.push(orbitPath(palette, orbit, { nearHalfOnly: true }));
  const catalogAt: Point = pointOn(orbit, Math.PI * 0.78);
  const cartAt: Point = pointOn(orbit, Math.PI * 0.22);
  for (const [at, name] of [
    [catalogAt, 'catalog'],
    [cartAt, 'cart'],
  ] as Array<[Point, string]>) {
    const parts = satellite(palette, at, name);
    layers.push(parts.dot, parts.label);
  }

  // One shared store, then two small ones
  const shopBox = { x: 70, y: 250, width: 460 };
  const shopLeaves = move('shop', [[3.4, 'opacity:1'], [3.9, 'opacity:0']]);
  const selectedField = { x: shopBox.x + 20, y: shopBox.y + 104 };
  const [, , broken] = BEFORE.events;
  const brokenChange = broken.changes?.[0];
  layers.push(panel(shopBox, 'Shop', ['items', ''], motionAttributes(shopLeaves)));
  const fieldBefore = move('selected-id', [[1.1, 'opacity:0'], [1.3, 'opacity:1'], [2.3, 'opacity:1'], [2.45, 'opacity:0']]);
  const fieldBroken = move('selected-number', [[2.3, 'opacity:0'], [2.45, 'opacity:1'], [3.4, 'opacity:1'], [3.9, 'opacity:0']]);
  layers.push(`<text${motionAttributes(fieldBefore)} x="${selectedField.x}" y="${selectedField.y}" font-family="${MONO}" font-size="16" fill="${palette.text}">selected: ${escapeXml(JSON.stringify(brokenChange?.before))}</text>`);
  layers.push(`<text${motionAttributes(fieldBroken)} x="${selectedField.x}" y="${selectedField.y}" font-family="${MONO}" font-size="16" font-weight="700" fill="${palette.orangeLight}">selected: ${escapeXml(JSON.stringify(brokenChange?.after))}</text>`);

  const catalogBox = { x: 70, y: 250, width: 215 };
  const cartBox = { x: 315, y: 250, width: 215 };
  const splitIn = move('split', [[3.7, 'opacity:0'], [4.2, 'opacity:1']]);
  const [catalogEvent, , inspectEvent] = AFTER.events;
  const fieldOf = (event: typeof catalogEvent) => event.changes?.[0]?.path.split('.')[1] ?? '';
  layers.push(panel(catalogBox, catalogEvent.type.split('/')[1], [fieldOf(catalogEvent), '', ''], motionAttributes(splitIn)));
  layers.push(panel(cartBox, inspectEvent.type.split('/')[1], ['items', fieldOf(inspectEvent), ''], motionAttributes(splitIn)));
  const inspected = move('inspected', [[5.0, 'opacity:0'], [5.2, 'opacity:1']]);
  layers.push(`<text${motionAttributes(inspected)} x="${cartBox.x + 20}" y="${cartBox.y + 136}" font-family="${MONO}" font-size="14" fill="${palette.orangeLight}">${escapeXml(`= ${JSON.stringify(inspectEvent.changes?.[0]?.after)}  ${inspectEvent.action?.type ?? ''}`)}</text>`);

  // The writes: each feature into `selected`, then each into its own store
  const intoShared = { x: selectedField.x + 60, y: selectedField.y - 8 };
  const writes: Array<{ from: Point; to: Point; at: number; name: string; lasts?: boolean }> = [
    { from: catalogAt, to: intoShared, at: 0.8, name: 'catalog-shared' },
    { from: cartAt, to: { x: intoShared.x + 40, y: intoShared.y }, at: 2.0, name: 'cart-shared' },
    { from: catalogAt, to: { x: catalogBox.x + 107, y: catalogBox.y }, at: 4.2, name: 'catalog-own', lasts: true },
    { from: cartAt, to: { x: cartBox.x + 107, y: cartBox.y }, at: 4.6, name: 'cart-own', lasts: true },
  ];
  for (const write of writes) {
    const ray = beam(palette, write.from, write.to);
    const frames: Array<[number, string]> = write.lasts
      ? [[write.at, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [write.at + 0.4, 'stroke-dasharray:100 100;stroke-dashoffset:0']]
      : [[write.at, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [write.at + 0.4, 'stroke-dasharray:100 100;stroke-dashoffset:0'], [3.4, 'stroke-dasharray:100 100;stroke-dashoffset:0'], [3.8, 'stroke-dasharray:100 100;stroke-dashoffset:100']];
    const drawn = move(write.name, frames);
    layers.push(ray.soft.replace('<line ', `<line${motionAttributes(drawn)} `), ray.bright.replace('<line ', `<line${motionAttributes(drawn)} `));
  }

  // The product page
  const app = (CAPTURE.runs['before-anon'].calls[0]?.result as { app?: string } | undefined)?.app ?? '';
  const shop = browserWindow(palette, { x: 690, y: 160, width: 450, height: 300 }, 'localhost/product', app);
  layers.push(shop.markup);
  const titleAt = { x: shop.page.x, y: shop.page.y + 96 };
  const title = (text: string, colour: string, motion: Motion) =>
    `<text${motionAttributes(motion)} x="${titleAt.x}" y="${titleAt.y}" font-family="${SANS}" font-size="38" font-weight="700" fill="${colour}">${escapeXml(text)}</text>`;
  const product = BEFORE.titles[0];
  const notFound = BEFORE.titles[BEFORE.titles.length - 1];
  layers.push(title(product, palette.text, move('title-product', [[1.2, 'opacity:0'], [1.4, 'opacity:1'], [2.4, 'opacity:1'], [2.55, 'opacity:0']])));
  layers.push(title(notFound, palette.orangeLight, move('title-broken', [[2.4, 'opacity:0'], [2.55, 'opacity:1'], [4.2, 'opacity:1'], [4.4, 'opacity:0']])));
  layers.push(title(AFTER.titles[AFTER.titles.length - 1], palette.text, move('title-kept', [[4.3, 'opacity:0'], [4.5, 'opacity:1']])));
  const ghost = move('ghost', [[4.4, 'opacity:0'], [4.8, 'opacity:1']]);
  const ghostY = titleAt.y + 52;
  layers.push(
    `<g${motionAttributes(ghost)}><text x="${titleAt.x}" y="${ghostY}" font-family="${SANS}" font-size="22" fill="${palette.textFaint}">${escapeXml(notFound)}</text><line x1="${titleAt.x - 4}" x2="${titleAt.x + notFound.length * 11.5}" y1="${ghostY - 8}" y2="${ghostY - 8}" stroke="${palette.orange}" stroke-width="2.4"/></g>`,
  );

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 860, y: 640, radius: 560, strength: 0.3 },
    horizon: { x: 900, y: 1210, radius: 700, turn: 0.6 },
    motions,
    layers,
  });
}
