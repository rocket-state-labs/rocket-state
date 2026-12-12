import { short } from '../../cover/random.ts';
import { beam, orbitPath, pointOn, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { STUCK_STORY, buttonText } from './story.ts';

/**
 * The cover of "The Best MCP Servers for React and TypeScript Developers": one agent, six jobs
 * around it, and the two that answer this bug. A terminal at the centre of an orbit, a browser
 * beside it with a button stuck on "Saving...", six satellites for docs, browser, repository,
 * state, testing and errors. In about six seconds: the question leaves the terminal; the browser
 * satellite lights and its line arrives (the 503); the state satellite lights orange and its lines
 * arrive (the save started, and nothing followed). At rest: those two lit, the four others dim
 * but labelled. The lines are the capture's; the layout of the satellites is a sketch.
 */
const PREFIX = 'mcpservers';
const palette = NIGHT_PALETTE;

const ORBIT = { cx: 600, cy: 318, rx: 520, ry: 236 };
const JOBS: Array<{ name: string; turn: number; below?: boolean }> = [
  { name: 'Docs', turn: 195 },
  { name: 'Browser', turn: 247 },
  { name: 'Repository', turn: 293 },
  { name: 'Testing', turn: 345 },
  { name: 'Errors', turn: 40, below: true },
  { name: 'State', turn: 136, below: true },
];
const BROWSER = 1;
const STATE = 5;
const TERMINAL = { x: 446, y: 192, width: 400, height: 226 };
const BAR = 34;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;
  const places: Point[] = JOBS.map((job) => pointOn(ORBIT, (job.turn / 180) * Math.PI));

  // The browser, with the button that is stuck
  const browser = browserWindow(palette, { x: 150, y: 222, width: 252, height: 196 }, 'localhost/shop', 'Orbit Supply');
  const { page } = browser;
  const buttonBox = `x="${page.x}" y="${page.y + 40}" width="150" height="40" rx="9"`;
  const pressed = move('pressed', [[0.35, 'opacity:0'], [0.6, 'opacity:1']]);
  const ready = move('ready', [[0.35, 'opacity:1'], [0.6, 'opacity:0']]);
  const button = [
    `<g class="${ready.className}" style="${ready.rest}"><rect ${buttonBox} fill="${palette.text}"/><text x="${page.x + 75}" y="${page.y + 65}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${palette.sky}">${escapeXml(buttonText(STUCK_STORY.before))}</text></g>`,
    `<g class="${pressed.className}" style="${pressed.rest}"><rect ${buttonBox} fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${page.x + 75}" y="${page.y + 65}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${palette.textFaint}">${escapeXml(buttonText(STUCK_STORY.after))}</text></g>`,
  ].join('');

  // The terminal: the question, then the two answers as they arrive
  const event = STUCK_STORY.first.events[0];
  const requestLine = (STUCK_STORY.requests[0] ?? '').replace(/ \{.*\}/, '');
  const lines: Array<{ text: string; at: number; colour: string }> = [
    { text: '> Why is the button stuck?', at: 0.3, colour: palette.text },
    { text: `browser  ${requestLine}`, at: 2.0, colour: palette.textMuted },
    { text: `state    ${event?.type ?? ''} · ${event?.action?.type ?? ''}`, at: 3.0, colour: palette.orangeLight },
    { text: `         ${(STUCK_STORY.changeLines[0] ?? '').replace(/^Cart\./, '')}`, at: 3.35, colour: palette.orangeLight },
    { text: `         no event for ${STUCK_STORY.secondTimeoutMs / 1000} s`, at: 4.1, colour: palette.textMuted },
  ];
  const frameMarkup = [
    `<rect x="${TERMINAL.x}" y="${TERMINAL.y}" width="${TERMINAL.width}" height="${TERMINAL.height}" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<path d="M${TERMINAL.x + 12} ${TERMINAL.y}h${TERMINAL.width - 24}a12 12 0 0 1 12 12v${BAR - 12}h-${TERMINAL.width}v-${BAR - 12}a12 12 0 0 1 12-12z" fill="${palette.panelBar}"/>`,
    ...[0, 1, 2].map((index) => `<circle cx="${TERMINAL.x + 18 + index * 14}" cy="${TERMINAL.y + BAR / 2}" r="4.2" fill="${palette.panelBorder}"/>`),
    `<text x="${TERMINAL.x + 66}" y="${TERMINAL.y + BAR / 2 + 5}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">AGENT</text>`,
  ].join('');
  const lineMarkup = lines
    .map((line, index) => {
      const shown = move(`line-${index}`, [[line.at, 'opacity:0'], [line.at + 0.3, 'opacity:1']]);
      const y = TERMINAL.y + BAR + 34 + index * 30;
      return `<text class="${shown.className}" style="${shown.rest}" x="${TERMINAL.x + 22}" y="${y}" font-family="${MONO}" font-size="16" fill="${line.colour}" xml:space="preserve">${escapeXml(line.text)}</text>`;
    })
    .join('');
  // A tick beside the last line: the wait that ran out
  const tickY = TERMINAL.y + BAR + 34 + 4 * 30 - 5;
  const tick = move('tick', [[4.1, 'opacity:0'], [4.4, 'opacity:1']]);
  const tickMarkup = `<g class="${tick.className}" style="${tick.rest}"><circle cx="${TERMINAL.x + 40}" cy="${tickY}" r="7" fill="none" stroke="${palette.textMuted}" stroke-width="1.6"/><path d="M${TERMINAL.x + 40} ${tickY - 4}v4l3 2" fill="none" stroke="${palette.textMuted}" stroke-width="1.6" stroke-linecap="round"/></g>`;

  // The question goes out as a ring from the terminal
  const centre = { x: TERMINAL.x + TERMINAL.width / 2, y: TERMINAL.y + TERMINAL.height / 2 };
  const ring = move('ring', [
    [0.6, 'transform:scale(0.4);opacity:0'],
    [0.75, 'transform:scale(0.5);opacity:0.7'],
    [1.5, 'transform:scale(2.4);opacity:0'],
  ]);
  const ringMarkup = `<circle class="${ring.className}" style="${ring.rest};transform-origin:${centre.x}px ${centre.y}px;transform-box:view-box" cx="${centre.x}" cy="${centre.y}" r="200" fill="none" stroke="${palette.orangeLight}" stroke-width="2"/>`;

  // The six jobs, and the two that answer
  const dim = move('dim', [[2.4, 'opacity:1'], [3.2, 'opacity:0.45']]);
  const satellites = JOBS.map((job, index) => {
    const at = places[index];
    const labelY = job.below === true ? at.y + 38 : at.y - 24;
    const isAnswering = index === BROWSER || index === STATE;
    const body = `<circle cx="${short(at.x)}" cy="${short(at.y)}" r="11" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="5" fill="${palette.textMuted}"/><text x="${short(at.x)}" y="${short(labelY)}" text-anchor="middle" font-family="${MONO}" font-size="18" fill="${isAnswering ? palette.text : palette.textMuted}">${escapeXml(job.name)}</text>`;
    return isAnswering ? body : `<g class="${dim.className}" style="${dim.rest}">${body}</g>`;
  }).join('');
  const light = (index: number, colour: string, from: number) => {
    const at = places[index];
    const motion = move(`lit-${index}`, [[from, 'opacity:0'], [from + 0.3, 'opacity:1']]);
    return `<g class="${motion.className}" style="${motion.rest}"><circle cx="${short(at.x)}" cy="${short(at.y)}" r="36" fill="url(#${glowId})" opacity="${colour === palette.orange ? 1 : 0.5}"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="12" fill="${colour}"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="4.5" fill="${palette.sky}"/></g>`;
  };
  const answer = (index: number, from: number) => {
    const at = places[index];
    const to = { x: centre.x + (at.x < centre.x ? -TERMINAL.width / 2 : TERMINAL.width / 2), y: at.y < centre.y ? TERMINAL.y + 40 : TERMINAL.y + TERMINAL.height - 40 };
    const ray = beam(palette, at, to);
    const drawn = move(`beam-${index}`, [[from, 'stroke-dasharray:100 100;stroke-dashoffset:100'], [from + 0.45, 'stroke-dasharray:100 100;stroke-dashoffset:0']]);
    const lit = (markup: string) => markup.replace('<line ', `<line class="${drawn.className}" style="${drawn.rest}" `);
    return lit(ray.soft) + lit(ray.bright);
  };

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 330, radius: 560, strength: 0.3 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.55"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [
      orbitPath(palette, ORBIT),
      answer(BROWSER, 1.55),
      answer(STATE, 2.55),
      ringMarkup,
      browser.markup,
      button,
      frameMarkup,
      lineMarkup,
      tickMarkup,
      satellites,
      light(BROWSER, palette.text, 1.4),
      light(STATE, palette.orange, 2.4),
    ],
  });
}
