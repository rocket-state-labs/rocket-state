import { beam, offsetTo, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml, terminalWindow } from '../../covers/windows.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import { FACTS, STATE_BEFORE, waitedFor, BEFORE } from './story.ts';

/**
 * The cover of "The Complete Guide to Debugging Vibe-Coded Applications": a click that never
 * reached the state. The shop at the left, the cart's state in the middle, the agent's terminal at
 * the right, and between the button and the state a line with a gap in it. In about six seconds: the
 * button is pressed and a pulse runs along the line and stops at the gap, the state does not
 * change; the reporter above the state sends what it has to the terminal, which prints the wait and
 * its empty answer; then the gap lights orange: the click never reached the state. At rest: the gap
 * lit, the cart empty, the terminal showing no event.
 */
const PREFIX = 'debug';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-gap-glow`;

  // The shop, with its button, its badge and its cart panel, as the capture's screen showed them
  const shop = browserWindow(palette, { x: 48, y: 104, width: 380, height: 292 }, 'localhost/shop', 'Orbit Supply');
  const { page } = shop;
  const button = { x: page.x, y: page.y + 46, width: 236, height: 40 };
  const pressed = move('press', [[0.3, 'opacity:0'], [0.45, 'opacity:1'], [0.8, 'opacity:0']]);
  const shopParts = [
    `<text x="${page.x + page.width}" y="${page.y + 18}" text-anchor="end" font-family="${SANS}" font-size="17" font-weight="700" fill="${palette.text}">${escapeXml(FACTS.badgeBefore)}</text>`,
    `<rect x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="9" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<rect class="${pressed.className}" style="${pressed.rest}" x="${button.x}" y="${button.y}" width="${button.width}" height="${button.height}" rx="9" fill="${palette.orange}" fill-opacity="0.28" stroke="${palette.orange}"/>`,
    `<text x="${button.x + button.width / 2}" y="${button.y + 26}" text-anchor="middle" font-family="${SANS}" font-size="15" fill="${palette.text}">Add Fuel cell to cart</text>`,
    `<line x1="${page.x}" x2="${page.x + page.width}" y1="${button.y + 70}" y2="${button.y + 70}" stroke="${palette.panelBorder}"/>`,
    `<text x="${page.x}" y="${button.y + 102}" font-family="${SANS}" font-size="16" fill="${palette.textMuted}">${escapeXml(FACTS.panelBefore)}</text>`,
  ].join('');

  // The cart's state: a panel that holds what get_state returned, and does not change
  const state = { x: 528, y: 176, width: 214, height: 150 };
  const stateLines = [`items: ${compactJson(STATE_BEFORE.items)}`, `total: ${compactJson(STATE_BEFORE.total)}`];
  const statePanel = [
    `<rect x="${state.x}" y="${state.y}" width="${state.width}" height="${state.height}" rx="14" fill="${palette.panel}" stroke="${palette.orange}" stroke-opacity="0.55" stroke-width="1.5"/>`,
    `<text x="${state.x + 22}" y="${state.y + 34}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">STATE · CART</text>`,
    ...stateLines.map(
      (line, index) =>
        `<text x="${state.x + 22}" y="${state.y + 74 + index * 30}" font-family="${MONO}" font-size="18" fill="${palette.text}">${escapeXml(line)}</text>`,
    ),
  ].join('');

  // The line from the button to the state, with a gap in it, and the pulse that stops at the gap
  const lineY = button.y + button.height / 2;
  const lineStart = shop.page.x + shop.page.width + 20;
  const gap = { from: 466, to: 490 };
  const wire = [
    `<line x1="${lineStart}" x2="${gap.from}" y1="${lineY}" y2="${lineY}" stroke="${palette.textMuted}" stroke-width="2" stroke-linecap="round"/>`,
    `<line x1="${gap.to}" x2="${state.x}" y1="${lineY}" y2="${lineY}" stroke="${palette.textMuted}" stroke-width="2" stroke-linecap="round"/>`,
  ].join('');
  const pulseFrom: Point = { x: button.x + button.width, y: lineY };
  const pulseTo: Point = { x: gap.from - 4, y: lineY };
  const pulse = move('pulse', [
    [0.4, 'transform:translate(0px,0px);opacity:0'],
    [0.5, 'transform:translate(0px,0px);opacity:1'],
    [1.4, `${offsetTo(pulseFrom, pulseTo)};opacity:1`],
    [1.9, `${offsetTo(pulseFrom, pulseTo)};opacity:0`],
  ]);
  const gapLit = move('gap', [[3.9, 'opacity:0'], [4.4, 'opacity:1']]);
  const gapLabel = move('gap-label', [[4.3, 'opacity:0'], [4.8, 'opacity:1']]);
  const gapMiddle = (gap.from + gap.to) / 2;
  const labelY = 446;

  // The reporter above the state, and the beam it sends to the agent's terminal
  const reporterAt: Point = { x: state.x + state.width / 2, y: 100 };
  const reporter = satellite(palette, reporterAt, 'reporter');
  const blink = move('reporter', [[1.7, 'opacity:0'], [1.9, 'opacity:1'], [2.6, 'opacity:0']]);
  const terminal = { x: 820, y: 132, width: 332, height: 214 };
  const terminalAt: Point = { x: terminal.x, y: terminal.y + 70 };
  const ray = beam(palette, reporterAt, terminalAt);
  const packet = move('packet', [
    [1.9, 'transform:translate(0px,0px);opacity:0'],
    [2.0, 'transform:translate(0px,0px);opacity:1'],
    [2.7, `${offsetTo(reporterAt, terminalAt)};opacity:1`],
    [2.85, `${offsetTo(reporterAt, terminalAt)};opacity:0`],
  ]);

  // What the terminal prints, a line at a time: the wait and its empty answer, from the capture
  const { timedOut, events } = waitedFor(BEFORE);
  const printed = ['> wait_for_event', `{ "events": ${events.length === 0 ? '[]' : '[…]'},`, `  "timedOut": ${timedOut} }`];
  const printAt = [2.9, 3.4, 3.6];
  const terminalLines = printed.map((line, index) => {
    const shown = move(`print-${index}`, [[printAt[index], 'opacity:0'], [printAt[index] + 0.2, 'opacity:1']]);
    const colour = index === 0 ? palette.text : palette.orangeLight;
    return `<text class="${shown.className}" style="${shown.rest}" x="${terminal.x + 20}" y="${terminal.y + 64 + index * 28}" font-family="${MONO}" font-size="16" fill="${colour}" xml:space="preserve">${escapeXml(line)}</text>`;
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 480, y: 560, radius: 560, strength: 0.3 },
    horizon: { x: 600, y: 1210, radius: 700, turn: 1.4 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.6"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      shop.markup,
      shopParts,
      statePanel,
      wire,
      `<line x1="${reporterAt.x}" x2="${reporterAt.x}" y1="${reporterAt.y + 12}" y2="${state.y}" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round"/>`,
      ray.soft.replace('stroke-opacity="0.18"', 'stroke-opacity="0.1"'),
      `<line x1="${reporterAt.x}" y1="${reporterAt.y}" x2="${terminalAt.x}" y2="${terminalAt.y}" stroke="${palette.textMuted}" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="4 6"/>`,
      reporter.dot + reporter.label,
      `<g class="${blink.className}" style="${blink.rest}"><circle cx="${reporterAt.x}" cy="${reporterAt.y}" r="11" fill="${palette.orange}"/><circle cx="${reporterAt.x}" cy="${reporterAt.y}" r="4.5" fill="${palette.sky}"/></g>`,
      `<g class="${packet.className}" style="${packet.rest}">${[0, 12, 24].map((offset) => `<circle cx="${reporterAt.x - offset * 0.9}" cy="${reporterAt.y + offset * 0.18}" r="${3.6 - offset / 12}" fill="${palette.orangeLight}"/>`).join('')}</g>`,
      terminalWindow(palette, terminal, 'agent', []),
      ...terminalLines,
      `<g class="${pulse.className}" style="${pulse.rest}"><circle cx="${pulseFrom.x}" cy="${pulseFrom.y}" r="14" fill="${palette.orange}" fill-opacity="0.22"/><circle cx="${pulseFrom.x}" cy="${pulseFrom.y}" r="6" fill="${palette.orangeLight}"/></g>`,
      `<g class="${gapLit.className}" style="${gapLit.rest}"><circle cx="${gapMiddle}" cy="${lineY}" r="40" fill="url(#${glowId})"/><line x1="${gap.from}" x2="${gap.to}" y1="${lineY - 12}" y2="${lineY + 12}" stroke="${palette.orange}" stroke-width="3" stroke-linecap="round"/><line x1="${gap.from}" x2="${gap.to}" y1="${lineY + 12}" y2="${lineY - 12}" stroke="${palette.orange}" stroke-width="3" stroke-linecap="round"/></g>`,
      `<g class="${gapLabel.className}" style="${gapLabel.rest}"><line x1="${gapMiddle}" x2="${gapMiddle}" y1="${lineY + 26}" y2="${labelY - 24}" stroke="${palette.orange}" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="2 5" stroke-linecap="round"/><text x="${gapMiddle}" y="${labelY}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.orangeLight}">the click never reached the state</text></g>`,
    ],
  });
}
