import { short } from '../../cover/random.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml } from '../../covers/windows.ts';
import { inWords, type CapturedEvent } from '../capture.ts';
import { CLICK_EVENT, PAGE_EVENTS, SIZES } from './story.ts';

/**
 * The cover of "How to Give AI Coding Agents Application Context Without Stuffing Their Context
 * Windows": a long reply cut down to the one event that answers the question. At the left a tall
 * terminal with the unfiltered page of events, a wall of clock ticks; at the right a small one;
 * between them a funnel whose neck is an orbit with three filters on it, `except`, `label` and
 * `path`. In about six seconds: the page scrolls in and its size appears; the events run down the
 * funnel, the ticks go grey at the filters and one goes through; it arrives orange in the small
 * terminal with its size. At rest: the long one dim, the short one lit, both sizes in view.
 */
const PREFIX = 'context';
const palette = NIGHT_PALETTE;
const BAR = 34;

const LONG = { x: 48, y: 36, width: 420, height: 560 };
const SHORT = { x: 790, y: 236, width: 370, height: 150 };
const NECK = { cx: 640, cy: 314, rx: 40, ry: 96 };

/** A terminal's frame: its body, its bar and its title. */
function terminalFrame(box: { x: number; y: number; width: number; height: number }, title: string, stroke: string): string {
  const { x, y, width, height } = box;
  return [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${palette.panel}" stroke="${stroke}"/>`,
    `<path d="M${x + 12} ${y}h${width - 24}a12 12 0 0 1 12 12v${BAR - 12}h-${width}v-${BAR - 12}a12 12 0 0 1 12-12z" fill="${palette.panelBar}"/>`,
    ...[0, 1, 2].map((index) => `<circle cx="${x + 18 + index * 14}" cy="${y + BAR / 2}" r="4.2" fill="${palette.panelBorder}"/>`),
    `<text x="${x + 66}" y="${y + BAR / 2 + 5}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">${escapeXml(title.toUpperCase())}</text>`,
  ].join('');
}

/** An event on one line: its store, then what it changed or what it was. */
function eventLine(event: CapturedEvent): string {
  const store = event.type.replace(/^zustand\//, '');
  const change = event.changes?.[0];
  if (event.action !== undefined) return `${store}  ${event.action.type}`;
  if (change === undefined) return store;
  return `${store}  ${change.path.replace(/^Clock\./, '')} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const clipId = `${PREFIX}-long-clip`;

  // The long reply: the page of events scrolls in, then its ticks go grey
  const scroll = move('scroll', [[0.1, 'transform:translate(0px,260px)'], [1.6, 'transform:translate(0px,0px)']]);
  const grey = move('grey', [[2.3, 'opacity:1'], [2.9, 'opacity:0.32']]);
  const rows = PAGE_EVENTS.map((event, index) => {
    const isClick = event === CLICK_EVENT;
    const y = LONG.y + BAR + 28 + index * 22;
    const colour = isClick ? palette.orangeLight : palette.textMuted;
    const text = `<text x="${LONG.x + 20}" y="${y}" font-family="${MONO}" font-size="14.5" fill="${colour}" xml:space="preserve">${escapeXml(eventLine(event))}</text>`;
    return isClick ? text : `<g class="${grey.className}" style="${grey.rest}">${text}</g>`;
  }).join('');
  const longSize = move('long-size', [[1.5, 'opacity:0'], [1.8, 'opacity:1']]);
  const longMarkup = [
    terminalFrame(LONG, 'wait_for_event · no filter', palette.panelBorder),
    `<g clip-path="url(#${clipId})"><g class="${scroll.className}" style="${scroll.rest}">${rows}</g></g>`,
    `<g class="${longSize.className}" style="${longSize.rest}"><rect x="${LONG.x + LONG.width - 196}" y="${LONG.y + LONG.height - 50}" width="180" height="34" rx="17" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${LONG.x + LONG.width - 106}" y="${LONG.y + LONG.height - 28}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${escapeXml(inWords(SIZES.waitAll))} characters</text></g>`,
  ].join('');

  // The funnel, its neck an orbit with the three filters on it
  const funnelTop = `M${LONG.x + LONG.width} ${LONG.y + 70}C560 ${LONG.y + 90} 600 ${NECK.cy - 50} ${NECK.cx} ${NECK.cy - 22}C690 ${NECK.cy - 18} 740 ${SHORT.y + 70} ${SHORT.x} ${SHORT.y + 76}`;
  const funnelBottom = `M${LONG.x + LONG.width} ${LONG.y + LONG.height - 70}C560 ${LONG.y + LONG.height - 90} 600 ${NECK.cy + 50} ${NECK.cx} ${NECK.cy + 22}C690 ${NECK.cy + 18} 740 ${SHORT.y + SHORT.height - 70} ${SHORT.x} ${SHORT.y + SHORT.height - 76}`;
  const funnel = [funnelTop, funnelBottom]
    .map((d) => `<path d="${d}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`)
    .join('');
  const neck = `<ellipse cx="${NECK.cx}" cy="${NECK.cy}" rx="${NECK.rx}" ry="${NECK.ry}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`;
  // The three filters on the neck: one above, one on the near side, one below
  const places = [
    { name: 'except', at: { x: NECK.cx, y: NECK.cy - NECK.ry }, label: { dx: 0, dy: -18, anchor: 'middle' } },
    { name: 'label', at: { x: NECK.cx - NECK.rx, y: NECK.cy }, label: { dx: -16, dy: 6, anchor: 'end' } },
    { name: 'path', at: { x: NECK.cx, y: NECK.cy + NECK.ry }, label: { dx: 0, dy: 32, anchor: 'middle' } },
  ];
  const filters = places.map(({ name, at, label }, index) => {
    const lit = move(`filter-${index}`, [[2.1 + index * 0.15, 'opacity:0'], [2.4 + index * 0.15, 'opacity:1']]);
    return [
      `<circle cx="${short(at.x)}" cy="${short(at.y)}" r="9" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/>`,
      `<circle class="${lit.className}" style="${lit.rest}" cx="${short(at.x)}" cy="${short(at.y)}" r="9" fill="${palette.orange}"/>`,
      `<text x="${short(at.x + label.dx)}" y="${short(at.y + label.dy)}" text-anchor="${label.anchor}" font-family="${MONO}" font-size="16" fill="${palette.text}">${escapeXml(name)}</text>`,
    ].join('');
  });

  // The events run down the funnel: the ticks stop at the neck, one goes through
  const route = `M${LONG.x + LONG.width} ${NECK.cy}C540 ${NECK.cy} 580 ${NECK.cy} ${NECK.cx} ${NECK.cy}C700 ${NECK.cy} 740 ${NECK.cy} ${SHORT.x} ${NECK.cy}`;
  const ticks = [0, 1, 2, 3].map((index) => {
    const start = 1.8 + index * 0.18;
    const flight = move(`tick-${index}`, [
      [start, 'offset-distance:0%;opacity:0'],
      [start + 0.05, 'offset-distance:0%;opacity:0.8'],
      [start + 0.6, 'offset-distance:46%;opacity:0.8'],
      [start + 0.85, 'offset-distance:48%;opacity:0'],
    ]);
    return `<circle class="${flight.className}" style="${flight.rest};offset-path:path('${route}')" r="6" fill="${palette.textMuted}"/>`;
  }).join('');
  const through = move('through', [
    [2.5, 'offset-distance:0%;opacity:0'],
    [2.55, 'offset-distance:0%;opacity:1'],
    [3.4, 'offset-distance:100%;opacity:1'],
    [3.6, 'offset-distance:100%;opacity:0'],
  ]);
  const throughMarkup = `<g class="${through.className}" style="${through.rest};offset-path:path('${route}')"><circle r="16" fill="${palette.orange}" fill-opacity="0.25"/><circle r="7" fill="${palette.orange}"/></g>`;

  // The short reply: the one event, and its size
  const shortLit = move('short-lit', [[3.4, 'opacity:0'], [3.8, 'opacity:1']]);
  const changes = (CLICK_EVENT?.changes ?? []).map((change) => {
    const path = change.path.replace(/^Shop\./, '');
    if (!('before' in change)) return `+ ${path} ${JSON.stringify(change.after)}`;
    return `${path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
  });
  const shortLines = [`Shop  ${CLICK_EVENT?.action?.type ?? ''}`, ...changes]
    .map((line, index) => `<text x="${SHORT.x + 20}" y="${SHORT.y + BAR + 32 + index * 26}" font-family="${MONO}" font-size="${index === 0 ? 16 : 13.5}" fill="${index === 0 ? palette.orangeLight : palette.text}" xml:space="preserve">${escapeXml(line)}</text>`)
    .join('');
  const shortMarkup = [
    terminalFrame(SHORT, 'wait_for_event · label: Shop', palette.panelBorder),
    `<g class="${shortLit.className}" style="${shortLit.rest}">`,
    `<rect x="${SHORT.x}" y="${SHORT.y}" width="${SHORT.width}" height="${SHORT.height}" rx="12" fill="none" stroke="${palette.orange}" stroke-width="2"/>`,
    shortLines,
    `<rect x="${SHORT.x + SHORT.width - 180}" y="${SHORT.y + SHORT.height + 16}" width="180" height="34" rx="17" fill="${palette.orange}" fill-opacity="0.16" stroke="${palette.orange}"/><text x="${SHORT.x + SHORT.width - 90}" y="${SHORT.y + SHORT.height + 38}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.orangeLight}">${escapeXml(inWords(SIZES.waitLabel))} characters</text>`,
    '</g>',
  ].join('');

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 330, radius: 520, strength: 0.3 },
    defs: `<clipPath id="${clipId}"><rect x="${LONG.x}" y="${LONG.y + BAR}" width="${LONG.width}" height="${LONG.height - BAR - 60}"/></clipPath>`,
    motions,
    layers: [funnel, neck, longMarkup, ticks, throughMarkup, ...filters, shortMarkup],
  });
}
