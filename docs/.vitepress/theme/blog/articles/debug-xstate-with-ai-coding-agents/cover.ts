import { offsetTo, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { CHECKOUT, MACHINE, PAYMENT } from './story.ts';

/**
 * The cover of "How to Debug XState State Machines With AI Coding Agents": the machine was told
 * the payment succeeded, and stayed at pending, because the event changed nothing. A statechart
 * of three states, `cart`, `pending` and `confirmed`, the guard `paidInFull` as a gate on the way
 * to `confirmed`, and the event in a terminal at the right. In about five seconds: the actor
 * moves from `cart` to `pending`; the payment event leaves the terminal, stops at the gate and
 * falls back, `no changes`; the two numbers the guard compared appear beside it. At rest: the
 * actor on `pending`, the gate lit, `4000` and `40` beside it, `confirmed` dim.
 */
const PREFIX = 'xst';
const palette = NIGHT_PALETTE;

const Y = 372;
const RADIUS = 66;
const CART: Point = { x: 190, y: Y };
const PENDING: Point = { x: 520, y: Y };
const GATE: Point = { x: 720, y: Y };
const CONFIRMED: Point = { x: 940, y: Y };

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const styled = (motion: Motion) => `class="${motion.className}" style="${motion.rest}"`;
  const pendingValue = String((CHECKOUT.changes ?? []).find((change) => change.path === 'Checkout.value')?.after ?? MACHINE.value);

  const state = (at: Point, name: string, attributes: string) =>
    `<circle cx="${at.x}" cy="${at.y}" r="${RADIUS}" ${attributes}/><text x="${at.x}" y="${at.y + 7}" text-anchor="middle" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(name)}</text>`;
  const pendingLit = move('pending', [[1.3, 'opacity:0'], [1.6, 'opacity:1']]);
  const chart = [
    // The arrows: cart to pending, pending to the gate, the gate to confirmed
    `<line x1="${CART.x + RADIUS}" y1="${Y}" x2="${PENDING.x - RADIUS - 8}" y2="${Y}" stroke="${palette.textMuted}" stroke-width="1.8"/>`,
    `<path d="M${PENDING.x - RADIUS - 8} ${Y - 7}l10 7-10 7z" fill="${palette.textMuted}"/>`,
    `<text x="${(CART.x + PENDING.x) / 2}" y="${Y - 16}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${escapeXml(CHECKOUT.action?.type ?? '')}</text>`,
    `<line x1="${PENDING.x + RADIUS}" y1="${Y}" x2="${CONFIRMED.x - RADIUS - 8}" y2="${Y}" stroke="${palette.textFaint}" stroke-width="1.8" stroke-dasharray="6 6"/>`,
    `<path d="M${CONFIRMED.x - RADIUS - 8} ${Y - 7}l10 7-10 7z" fill="${palette.textFaint}"/>`,
    state(CART, 'cart', `fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="2"`),
    state(PENDING, pendingValue, `fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="2"`),
    `<circle ${styled(pendingLit)} cx="${PENDING.x}" cy="${PENDING.y}" r="${RADIUS}" fill="${palette.orange}" fill-opacity="0.12" stroke="${palette.orange}" stroke-width="2.4"/>`,
    `<g opacity="0.4">${state(CONFIRMED, 'confirmed', `fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="2" stroke-dasharray="6 6"`)}</g>`,
  ].join('');

  // The gate: the guard on the way to confirmed
  const gateLit = move('gate', [[2.7, 'opacity:0'], [3.0, 'opacity:1']]);
  const diamond = (fill: string, stroke: string) =>
    `<path d="M${GATE.x} ${GATE.y - 30}l30 30-30 30-30-30z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
  const gate = [
    diamond(palette.panel, palette.textMuted),
    `<g ${styled(gateLit)}>${diamond(palette.panel, palette.orange)}<path d="M${GATE.x} ${GATE.y - 30}l30 30-30 30-30-30z" fill="${palette.orange}" fill-opacity="0.2"/></g>`,
    `<text x="${GATE.x}" y="${GATE.y - 44}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">paidInFull</text>`,
  ].join('');

  // The actor: a token that moves from cart to pending and stays
  const token = move('token', [
    [0.5, 'transform:translate(0px,0px)'],
    [1.4, `${offsetTo(CART, PENDING)}`],
  ]);
  const tokenMarkup = `<g ${styled(token)}><circle cx="${CART.x}" cy="${CART.y + RADIUS + 26}" r="12" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${CART.x}" cy="${CART.y + RADIUS + 26}" r="6" fill="${palette.orangeLight}"/></g>`;
  const actorLabel = move('actor-label', [[1.4, 'opacity:0'], [1.8, 'opacity:1']]);

  // The event, in the terminal, and its pulse that stops at the gate
  const terminal = { x: 800, y: 44, width: 366, height: 176 };
  const terminalMarkup = terminalWindow(palette, terminal, 'rocket-state mcp', ['> wait_for_event']);
  const eventLines = [
    `<text x="${terminal.x + 24}" y="${terminal.y + 108}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(PAYMENT.action?.type ?? '')}</text>`,
    `<text x="${terminal.x + 24}" y="${terminal.y + 136}" font-family="${MONO}" font-size="15" fill="${palette.codeAccent}">amountPaid: ${escapeXml(String(PAYMENT.action?.amountPaid ?? ''))}</text>`,
    `<text x="${terminal.x + 24}" y="${terminal.y + 160}" font-family="${MONO}" font-size="15" fill="${palette.textFaint}">no changes</text>`,
  ].join('');
  const from: Point = { x: terminal.x + 60, y: terminal.y + terminal.height };
  const stopAt: Point = { x: GATE.x + 34, y: GATE.y - 34 };
  const fellBack: Point = { x: GATE.x + 70, y: GATE.y - 70 };
  const pulse = move('pulse', [
    [1.9, 'transform:translate(0px,0px);opacity:0'],
    [2.0, 'transform:translate(0px,0px);opacity:1'],
    [2.7, `${offsetTo(from, stopAt)};opacity:1`],
    [3.3, `${offsetTo(from, fellBack)};opacity:0.9`],
  ]);
  const pulseMarkup = `<g ${styled(pulse)}><circle cx="${from.x}" cy="${from.y}" r="13" fill="${palette.text}" fill-opacity="0.15"/><circle cx="${from.x}" cy="${from.y}" r="6.5" fill="${palette.text}"/></g>`;
  const path = `<line x1="${from.x}" y1="${from.y}" x2="${stopAt.x}" y2="${stopAt.y}" stroke="${palette.text}" stroke-opacity="0.25" stroke-width="1.4" stroke-dasharray="4 6"/>`;
  const stopped = move('stopped', [[3.0, 'opacity:0'], [3.4, 'opacity:1']]);
  const inputs = move('inputs', [[3.6, 'opacity:0'], [4.2, 'opacity:1']]);
  const notes = [
    `<text ${styled(stopped)} x="${fellBack.x + 16}" y="${fellBack.y - 8}" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">no changes</text>`,
    `<g ${styled(inputs)}><text x="${GATE.x}" y="${GATE.y + 62}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">amountPaid: ${escapeXml(String(PAYMENT.action?.amountPaid ?? ''))}</text><text x="${GATE.x}" y="${GATE.y + 86}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">total: ${escapeXml(String(MACHINE.context.total))}</text></g>`,
    `<text ${styled(actorLabel)} x="${PENDING.x}" y="${PENDING.y + RADIUS + 60}" text-anchor="middle" font-family="${SANS}" font-size="15" fill="${palette.textMuted}">the actor stays</text>`,
  ].join('');

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 560, y: 420, radius: 520, strength: 0.28 },
    horizon: { x: 600, y: 1290, radius: 720, turn: 3.1 },
    motions,
    layers: [chart, gate, path, terminalMarkup, eventLines, tokenMarkup, notes, pulseMarkup],
  });
}
