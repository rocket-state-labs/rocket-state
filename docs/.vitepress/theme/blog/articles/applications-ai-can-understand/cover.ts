import { short } from '../../cover/random.ts';
import { beam, pointOn, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { inWords } from '../capture.ts';
import { DEFAULT, FIRST_PAY, HANDOVER, QUOTE_SUCCESS, SECOND_PAY, eventsOf, type CheckoutEvent } from './story.ts';

/**
 * The cover of "Beyond State Management": four state libraries, one ordered stream of evidence,
 * and one moment lit because it changed nothing. A small world, the checkout, with four stores on
 * rings of their own (`Account`, `Cart`, `Queries`, `Checkout`) and the broadcast's ring outside;
 * an agent's terminal at the right. Each store reports in turn along a beam, and a line types into
 * the terminal; the first PAY arrives and changes nothing; the quote comes in; the second PAY
 * lights `Checkout` orange and the broadcast's ring pulses. At rest: every store lit, `Checkout`
 * orange, five lines in the terminal, the PAY that changed nothing dimmed.
 */
const PREFIX = 'aiapp';
const palette = NIGHT_PALETTE;
const CENTRE = { x: 410, y: 330 };

const RINGS: Record<string, Ellipse & { turn: number; library: string }> = {
  Account: { cx: CENTRE.x, cy: CENTRE.y, rx: 165, ry: 50, turn: 1.18, library: 'zustand' },
  Cart: { cx: CENTRE.x, cy: CENTRE.y, rx: 212, ry: 66, turn: 1.72, library: 'redux' },
  Queries: { cx: CENTRE.x, cy: CENTRE.y, rx: 258, ry: 82, turn: 0.22, library: 'tanstackQuery' },
  Checkout: { cx: CENTRE.x, cy: CENTRE.y, rx: 304, ry: 98, turn: 0.8, library: 'xstate' },
};
const OUTER: Ellipse = { cx: CENTRE.x, cy: CENTRE.y, rx: 352, ry: 114 };

/** The five reports the terminal shows, in their order: who sent each, and what it said. */
function reportLine(event: CheckoutEvent, store: string, what: string): string {
  return `${inWords(event.msSinceSessionStart).padStart(5)}  ${store.padEnd(8)} ${what}`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const events = eventsOf(DEFAULT);
  const signedIn = events.find((event) => event.action?.type === 'account/signedIn') as CheckoutEvent;
  const itemAdded = events.find((event) => event.action?.type === 'cart/itemAdded') as CheckoutEvent;
  const REPORTS = [
    { store: 'Account', event: signedIn, text: reportLine(signedIn, 'Account', signedIn.action?.type ?? ''), dim: false },
    { store: 'Cart', event: itemAdded, text: reportLine(itemAdded, 'Cart', itemAdded.action?.type ?? ''), dim: false },
    { store: 'Checkout', event: FIRST_PAY, text: reportLine(FIRST_PAY, 'Checkout', 'PAY: no change'), dim: true },
    { store: 'Queries', event: QUOTE_SUCCESS, text: reportLine(QUOTE_SUCCESS, 'Queries', 'quote: success'), dim: false },
    { store: 'Checkout', event: SECOND_PAY, text: reportLine(SECOND_PAY, 'Checkout', 'PAY: shipping → payment'), dim: false },
  ];
  const at = (index: number) => 0.8 + index * 0.95;

  // The rings, and each store's satellite on its own
  const ringMarkup = [...Object.values(RINGS), OUTER].map(
    (ring, index) =>
      `<ellipse cx="${ring.cx}" cy="${ring.cy}" rx="${ring.rx}" ry="${ring.ry}" fill="none" stroke="${palette.textFaint}" stroke-opacity="${index === 4 ? 0.35 : 0.55}" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`,
  );
  const places: Record<string, Point> = Object.fromEntries(Object.entries(RINGS).map(([store, ring]) => [store, pointOn(ring, Math.PI * ring.turn)]));
  const satellites = Object.entries(places).map(([store, place]) => {
    const isCheckout = store === 'Checkout';
    const firstReport = REPORTS.findIndex((report) => report.store === store);
    const lit = move(`sat-${store}`, [[at(firstReport) - 0.05, 'opacity:0'], [at(firstReport) + 0.15, 'opacity:1']]);
    const orange = isCheckout ? move('sat-checkout-orange', [[at(4) - 0.05, 'opacity:0'], [at(4) + 0.2, 'opacity:1']]) : undefined;
    const labelX = place.x + (place.x < CENTRE.x ? -18 : 18);
    const anchor = place.x < CENTRE.x ? 'end' : 'start';
    return [
      `<circle cx="${short(place.x)}" cy="${short(place.y)}" r="9" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="2"/>`,
      `<g class="${lit.className}" style="${lit.rest}"><circle cx="${short(place.x)}" cy="${short(place.y)}" r="10" fill="${palette.panel}" stroke="${palette.text}" stroke-width="2"/><circle cx="${short(place.x)}" cy="${short(place.y)}" r="4.5" fill="${palette.text}"/></g>`,
      orange === undefined
        ? ''
        : `<g class="${orange.className}" style="${orange.rest}"><circle cx="${short(place.x)}" cy="${short(place.y)}" r="34" fill="url(#${glowId})"/><circle cx="${short(place.x)}" cy="${short(place.y)}" r="12" fill="${palette.orange}"/><circle cx="${short(place.x)}" cy="${short(place.y)}" r="4.5" fill="${palette.sky}"/></g>`,
      `<text x="${short(labelX)}" y="${short(place.y - 12)}" text-anchor="${anchor}" font-family="${MONO}" font-size="17" fill="${palette.text}">${store}</text>`,
      `<text x="${short(labelX)}" y="${short(place.y + 8)}" text-anchor="${anchor}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${RINGS[store].library}</text>`,
    ].join('');
  });

  // The broadcast: a ring of its own, outside, that pulses once when the hand-over is announced
  const pulse = move('outer', [[at(4), 'opacity:0'], [at(4) + 0.3, 'opacity:1'], [at(4) + 1.1, 'opacity:0.25']]);
  const broadcastLabel = pointOn(OUTER, Math.PI * 1.5);
  const broadcastMarkup = [
    `<ellipse class="${pulse.className}" style="${pulse.rest}" cx="${OUTER.cx}" cy="${OUTER.cy}" rx="${OUTER.rx}" ry="${OUTER.ry}" fill="none" stroke="${palette.orangeLight}" stroke-width="2" stroke-dasharray="3 6"/>`,
    `<text x="${short(broadcastLabel.x)}" y="${short(broadcastLabel.y - 12)}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.textMuted}">${escapeXml(HANDOVER.type.replace(/^broadcast\//, ''))}</text>`,
  ];

  // The agent's terminal: one line per report, in order, the PAY that changed nothing dimmed
  const terminal = { x: 776, y: 296, width: 400, height: 262 };
  const lineY = (index: number) => terminal.y + 96 + index * 32;
  const lines = REPORTS.map((report, index) => {
    const typed = move(`line-${index}`, [[at(index) + 0.35, 'opacity:0'], [at(index) + 0.6, 'opacity:1']]);
    let colour = palette.text;
    if (report.dim) colour = palette.textFaint;
    if (index === REPORTS.length - 1) colour = palette.orangeLight;
    return `<text class="${typed.className}" style="${typed.rest}" x="${terminal.x + 20}" y="${lineY(index)}" font-family="${MONO}" font-size="15" fill="${colour}" xml:space="preserve">${escapeXml(report.text)}</text>`;
  });
  const beams = REPORTS.map((report, index) => {
    const ray = beam(palette, places[report.store], { x: terminal.x - 4, y: lineY(index) - 5 });
    const flash = move(`beam-${index}`, [
      [at(index), 'stroke-dasharray:100 100;stroke-dashoffset:100;opacity:1'],
      [at(index) + 0.35, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:1'],
      [at(index) + 0.8, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:0'],
    ]);
    return [ray.soft, ray.bright].map((line) => line.replace('<line ', `<line class="${flash.className}" style="${flash.rest}" `)).join('');
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: CENTRE.x, y: CENTRE.y, radius: 460, strength: 0.28 },
    horizon: { x: CENTRE.x, y: CENTRE.y, radius: 96, turn: 2.6 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      ...ringMarkup,
      ...broadcastMarkup,
      ...beams,
      ...satellites,
      terminalWindow(palette, terminal, 'agent', []),
      `<text x="${terminal.x + 20}" y="${terminal.y + 62}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">› list_events</text>`,
      ...lines,
    ],
  });
}
