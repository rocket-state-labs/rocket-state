import { lock } from '../../covers/glyphs.ts';
import { orbitPath, pointOn, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { REFUSED, SAVED, TESTS } from './story.ts';

/**
 * The cover of "How to Build AI-Friendly Applications From Day One": five habits, set up on the
 * first day, light one after another around the cart's module, and at the end a check comes back
 * with evidence. The module at the left, the five habits on an orbit around it, a terminal at the
 * right. In about six seconds each habit lights and adds its line to the module (the label, the
 * action's name, the secret kept in the app, the refusal's event), then the terminal prints the
 * tests and one event. At rest: all five lit, the module full, the terminal with its evidence.
 */
const PREFIX = 'friendly';
const palette = NIGHT_PALETTE;

const HABITS = ['owned', 'named', 'synthetic', 'visible errors', 'checked'];

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  // The module, and the orbit of the habits around it
  const module = { x: 150, y: 214, width: 304, height: 188 };
  const centre: Point = { x: module.x + module.width / 2, y: module.y + module.height / 2 };
  const orbit = { cx: centre.x, cy: centre.y, rx: 262, ry: 196 };
  const places = [1.22, 1.52, 1.82, 0.3, 0.7].map((turn) => pointOn(orbit, Math.PI * turn));
  const at = (index: number) => 0.5 + index * 0.85;

  // What each habit adds to the module, from the capture: the label, the action, the kept secret, the refusal
  const write = SAVED[0];
  const refusal = REFUSED.find((event) => event.type.startsWith('broadcast/'));
  const moduleLines = [
    `label: '${(write?.type ?? '').split('/')[1] ?? ''}'`,
    `origin: ${write?.origin ?? ''}`,
    'accessToken:',
    (refusal?.type ?? '').replace('broadcast/', 'broadcast: '),
  ];
  const lines = moduleLines.map((line, index) => {
    const shown = move(`line-${index}`, [[at(index) + 0.2, 'opacity:0'], [at(index) + 0.5, 'opacity:1']]);
    const y = module.y + 74 + index * 28;
    const chip =
      index === 2
        ? `<g transform="translate(${module.x + 136} ${y - 15})"><rect width="92" height="22" rx="11" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>${lock(palette, { x: 14, y: 10, size: 0.5 })}<text x="26" y="15" font-family="${MONO}" font-size="12" fill="${palette.textMuted}">Redacted</text></g>`
        : '';
    return `<g class="${shown.className}" style="${shown.rest}"><text x="${module.x + 22}" y="${y}" font-family="${MONO}" font-size="15" fill="${palette.text}">${escapeXml(line)}</text>${chip}</g>`;
  });

  const habits = HABITS.map((name, index) => {
    const place = places[index];
    const parts = satellite(palette, place, name, { below: place.y > centre.y });
    const lit = move(`habit-${index}`, [[at(index), 'opacity:0'], [at(index) + 0.25, 'opacity:1']]);
    return [
      parts.dot,
      parts.label,
      `<g class="${lit.className}" style="${lit.rest}"><circle cx="${place.x}" cy="${place.y}" r="30" fill="url(#${glowId})"/><circle cx="${place.x}" cy="${place.y}" r="11" fill="${palette.orange}"/><circle cx="${place.x}" cy="${place.y}" r="4.5" fill="${palette.sky}"/></g>`,
    ].join('');
  });

  // The terminal: the tests as the runner counted them, then one event of the save
  const terminal = { x: 660, y: 150, width: 492, height: 300 };
  const counts = TESTS.filter((line) => /^ℹ (tests|pass|fail) /.test(line));
  const printed = [
    '$ node --test src/cart/state.spec.ts',
    ...counts,
    '',
    '> wait_for_event',
    `{ "type": "${write?.type ?? ''}",`,
    `  "origin": "${write?.origin ?? ''}" }`,
  ];
  const colourOf = (line: string): string => {
    if (line.startsWith('$') || line.startsWith('>')) return palette.text;
    if (line.includes('origin')) return palette.orangeLight;
    return palette.textMuted;
  };
  const terminalLines = printed.map((line, index) => {
    const shown = move(`print-${index}`, [[4.4 + index * 0.16, 'opacity:0'], [4.5 + index * 0.16, 'opacity:1']]);
    const colour = colourOf(line);
    return `<text class="${shown.className}" style="${shown.rest}" x="${terminal.x + 22}" y="${terminal.y + 66 + index * 26}" font-family="${MONO}" font-size="15" fill="${colour}" xml:space="preserve">${escapeXml(line)}</text>`;
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: centre.x, y: centre.y + 80, radius: 480, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, orbit),
      `<rect x="${module.x}" y="${module.y}" width="${module.width}" height="${module.height}" rx="16" fill="${palette.panel}" stroke="${palette.orange}" stroke-opacity="0.55" stroke-width="1.4"/>`,
      `<text x="${module.x + 22}" y="${module.y + 36}" font-family="${MONO}" font-size="14" letter-spacing="1.4" fill="${palette.textFaint}">SRC/CART/</text>`,
      ...lines,
      ...habits,
      terminalWindow(palette, terminal, 'terminal', []),
      ...terminalLines,
    ],
  });
}
