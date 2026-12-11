// Draws the README's animated picture of the home page's hero: a coding agent drives the
// app in a browser, and reads through Rocket State's MCP server what each click did to the
// state.
//
// It replays one of the two sessions the home page replays, Rocket State's bug, from the same
// script (docs/.vitepress/theme/landing/scene/scenarios.ts): this file runs that scenario's
// cues against a stage that only writes down what each cue asked for and when, and draws that.
// So every tool, argument, event field and value in the picture is the one the home page
// shows, which are the ones `npx rocket-state mcp` returned in a real run (the scene's
// fixtures, docs/scripts/capture-hero-scenes.mjs). It is an illustration of the
// home page's scene, not a copy of its pixels: one animated SVG per colour scheme, driven
// by CSS keyframes on one loop, which shows the end of the session as a still to a reader
// who asked for less motion and wherever nothing animates.
//
//   node docs/scripts/build-readme-agent.mjs -> docs/public/readme/agent-{light,dark}.svg
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { drawBrowser } from './readme-agent-browser.mjs';
import { drawConsole } from './readme-agent-console.mjs';
import { createMotion, readCssVariables } from './readme-agent-motion.mjs';
import { MONO, svgDocument, THEMES } from './svg.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(repoRoot, 'docs/public/readme');
const sceneDir = join(repoRoot, 'docs/.vitepress/theme/landing/scene');

/** The bug triage: the session whose answer is the headline, "the state was right, the screen was not". */
const SCENARIO_ID = 'triage';
/** As on the home page: how long the finished session fades before it starts again. */
const HANDOVER_SECONDS = 0.42;

const WIDTH = 880;
const HEIGHT = 612;
const CONSOLE_BOX = { x: 326, y: 16, width: 538, height: 306 };
const BROWSER_BOX = { x: 16, y: 300, width: 520, height: 296 };

// ---------------------------------------------------------------------------
// 1. Record what the scenario does, and when
// ---------------------------------------------------------------------------

/** Runs every cue against a stage that writes down each call: `{ at, method, args }`, `at` in seconds. */
async function recordScenario() {
  // The script reads each library's capture (JSON) through modules of its own: it is bundled
  // into one module first, with the esbuild that tsup installs
  const rootRequire = createRequire(join(repoRoot, 'package.json'));
  const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
  const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  const bundle = join(mkdtempSync(join(tmpdir(), 'rocket-readme-agent-')), 'scenarios.mjs');
  await build({
    entryPoints: [join(sceneDir, 'scenarios.ts')],
    outfile: bundle,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  });
  const { SCENARIOS } = await import(pathToFileURL(bundle).href);
  const scenario = SCENARIOS.find((candidate) => candidate.id === SCENARIO_ID);
  if (scenario === undefined) {
    throw new Error(`scenarios.ts has no scenario "${SCENARIO_ID}"`);
  }
  const calls = [];
  let now = 0;
  const stage = new Proxy(
    {},
    { get: (unused, method) => (...args) => calls.push({ at: now / 1000, method, args }) },
  );
  for (const cue of scenario.cues) {
    now = cue.at;
    cue.run(stage);
  }
  return { scenario, calls };
}

/** What the picture needs, in the order and at the times the scenario does it. */
function readScene({ scenario, calls }) {
  const of = (method) => calls.filter((call) => call.method === method);
  const prompts = of('setPrompt');
  const sent = of('sendPrompt')[0];
  const items = [{ kind: 'user', at: sent.at, text: sent.args[0] }];
  for (const call of calls) {
    if (call.method === 'startTool') {
      const [id, server, toolCall, detail] = call.args;
      const done = of('finishTool').find((finish) => finish.args[0] === id);
      items.push({ kind: 'tool', at: call.at, doneAt: done.at, server, call: toolCall, detail });
    }
    if (call.method === 'showResult') {
      items.push({ kind: 'result', at: call.at, rows: call.args[1] });
    }
    if (call.method === 'showDiff') {
      items.push({ kind: 'diff', at: call.at, edit: call.args[1] });
    }
    if (call.method === 'say') {
      items.push({ kind: 'say', at: call.at, parts: call.args[1], isFromEngine: call.args[2] });
    }
  }
  const knownPatches = new Set(['hasCartLine', 'badgeCount', 'badgeStatus', 'pressedTarget']);
  const patches = of('patchApp').map((call) => ({ at: call.at, patch: call.args[0] }));
  for (const { patch } of patches) {
    const unknown = Object.keys(patch).find((key) => !knownPatches.has(key));
    if (unknown !== undefined) {
      throw new Error(`The picture does not draw the app's "${unknown}" yet`);
    }
  }
  return {
    assistantName: scenario.assistantName,
    taskName: scenario.taskName,
    panelTitle: scenario.panelTitle,
    duration: scenario.duration / 1000,
    initialApp: scenario.initialApp,
    initialActions: scenario.initialActions,
    prompt: {
      text: sent.args[0],
      typingStart: prompts[0].at,
      typedAt: prompts[prompts.length - 1].at,
      sentAt: sent.at,
    },
    workingUntil: of('finishTurn')[0].at,
    items,
    patches,
    pointer: of('movePointer').map((call) => ({ at: call.at, target: call.args[0] })),
    clicks: of('click').map((call) => call.at),
    reloads: of('reloadApp').map((call) => call.at),
    reports: of('report').map((call) => ({ at: call.at, action: call.args[0] })),
    pulses: of('pulse').map((call) => ({ at: call.at, link: call.args[0] })),
  };
}

// ---------------------------------------------------------------------------
// 2. Draw it
// ---------------------------------------------------------------------------

/** The home page's colours for one scheme: its tokens, the console's skin and the browser's. */
function readPalette(themeName) {
  const tokensFile = join(repoRoot, 'docs/.vitepress/theme/styles/tokens.css');
  const tokens = { ...readCssVariables(tokensFile, ':root') };
  const browser = { ...readCssVariables(join(sceneDir, 'AppBrowser.vue'), '.rs-browser') };
  if (themeName === 'dark') {
    Object.assign(tokens, readCssVariables(tokensFile, '.dark'));
    Object.assign(browser, readCssVariables(join(sceneDir, 'AppBrowser.vue'), '.dark .rs-browser'));
  }
  return {
    ...readCssVariables(join(sceneDir, 'AgentConsole.vue'), '.rs-console'),
    ...browser,
    ...tokens,
    control: browser['b-control'],
    orange: tokens['rs-orange'],
    orangeLight: tokens['rs-orange-light'],
    orangeSoft: tokens['rs-orange-soft'],
    panel: tokens['rs-panel'],
    // A name the agent quotes: the console's own warm accent, lightened to read as text
    code: '#f0b99c',
    ...Object.fromEntries(
      Object.entries(tokens)
        .filter(([name]) => name.startsWith('rs-panel'))
        .map(([name, value]) => [name.slice(3), value]),
    ),
  };
}

function curve(start, startHandle, endHandle, end) {
  return `M${start.x} ${start.y}C${startHandle.x} ${startHandle.y} ${endHandle.x} ${endHandle.y} ${end.x} ${end.y}`;
}

function middleOf(start, startHandle, endHandle, end) {
  return {
    x: (start.x + 3 * startHandle.x + 3 * endHandle.x + end.x) / 8,
    y: (start.y + 3 * startHandle.y + 3 * endHandle.y + end.y) / 8,
  };
}

/** The two arrows between the windows, laid out as the home page lays them out (AgentScene.vue). */
function drawLinks({ motion, scene, palette, theme }) {
  const agent = { left: CONSOLE_BOX.x, right: CONSOLE_BOX.x + CONSOLE_BOX.width, top: CONSOLE_BOX.y, bottom: CONSOLE_BOX.y + CONSOLE_BOX.height };
  const page = { left: BROWSER_BOX.x, right: BROWSER_BOX.x + BROWSER_BOX.width, top: BROWSER_BOX.y, bottom: BROWSER_BOX.y + BROWSER_BOX.height };
  const gap = 9;
  // Down: out of the bottom of the console, round to the right-hand edge of the browser
  const driveStart = { x: agent.right - 58, y: agent.bottom + 3 };
  const driveEnd = { x: page.right + gap, y: page.top + (page.bottom - page.top) * 0.6 };
  const drivePoints = [
    driveStart,
    { x: driveStart.x, y: driveStart.y + (driveEnd.y - driveStart.y) * 0.82 },
    { x: driveEnd.x + (driveStart.x - driveEnd.x) * 0.72, y: driveEnd.y },
    driveEnd,
  ];
  // Up: out of the top of the browser, round to the left-hand edge of the console
  const stateStart = { x: page.left + 62, y: page.top - 3 };
  const stateEnd = { x: agent.left - gap, y: agent.top + 64 };
  const statePoints = [
    stateStart,
    { x: stateStart.x, y: stateStart.y - (stateStart.y - stateEnd.y) * 0.82 },
    { x: stateEnd.x - (stateEnd.x - stateStart.x) * 0.72, y: stateEnd.y },
    stateEnd,
  ];
  const links = { drive: drivePoints, state: statePoints };

  const comets = scene.pulses
    .map((pulse) => {
      const travel = motion.track(
        [
          { at: 0, opacity: 0, dash: 16 },
          { at: pulse.at, opacity: 1, dash: 16, over: 0.11 },
          { at: pulse.at + 0.11, opacity: 1, dash: -82, over: 0.73, ease: 'cubic-bezier(0.45,0.05,0.3,1)' },
          { at: pulse.at + 0.84, opacity: 0, dash: -100, over: 0.11, ease: 'linear' },
        ],
        { still: { opacity: 0 } },
      );
      const isState = pulse.link === 'state';
      return `<path${travel} d="${curve(...links[pulse.link])}" pathLength="100" fill="none" stroke="${isState ? palette.orange : palette['rs-ink']}" stroke-width="${isState ? 3 : 2.6}" stroke-linecap="round" stroke-dasharray="16 200"${isState ? ' filter="url(#comet-glow)"' : ''}/>`;
    })
    .join('');

  const label = (point, text, isState) => {
    const width = text.length * 11 * 0.61 + (isState ? 34 : 22);
    const left = point.x - width / 2;
    const dot = isState ? `<circle cx="${left + 13}" cy="${point.y}" r="3.2" fill="${palette.orange}"/>` : '';
    return (
      `<rect x="${left}" y="${point.y - 12}" width="${width}" height="24" rx="12" fill="${theme.tint}" stroke="${isState ? 'rgba(246,130,31,0.55)' : palette['rs-border']}"/>` +
      dot +
      `<text x="${left + (isState ? 23 : 11)}" y="${point.y + 4}" font-family="${MONO}" font-size="11" fill="${isState ? palette['rs-text'] : palette['rs-text-muted']}">${text}</text>`
    );
  };
  return (
    `<g fill="none" stroke="${palette['rs-text-ghost']}" stroke-width="1.6" stroke-linecap="round">` +
    `<path class="march" d="${curve(...drivePoints)}" stroke-dasharray="2 7" marker-end="url(#arrow-head)"/>` +
    `<path class="march" d="${curve(...statePoints)}" stroke-dasharray="2 7" marker-end="url(#arrow-head)"/></g>` +
    comets +
    label(middleOf(...drivePoints), 'clicks and types', false) +
    label(middleOf(...statePoints), 'what changed, and why', true)
  );
}

function drawScene(scene, themeName) {
  const theme = THEMES[themeName];
  const palette = readPalette(themeName);
  const loopSeconds = Number((scene.duration + HANDOVER_SECONDS).toFixed(2));
  const motion = createMotion(loopSeconds);
  // What the session changed fades in as it starts and out as it ends, as the home page
  // hands one session to the next; the still keeps it
  const loopFade = motion.track(
    [
      { at: 0, opacity: 0 },
      { at: 0, opacity: 1, over: 0.3 },
      { at: scene.duration, opacity: 0, over: 0.35, ease: 'ease' },
    ],
    { still: { opacity: 1 } },
  );
  const isDark = themeName === 'dark';
  const shadow = isDark ? 'rgba(0,0,0,0.55)' : 'rgba(22,24,28,0.2)';

  const definitions =
    `<defs>` +
    `<filter id="window-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="${shadow}"/></filter>` +
    `<filter id="pointer-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="rgba(0,0,0,0.3)"/></filter>` +
    `<filter id="comet-glow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color="rgba(246,130,31,0.7)"/></filter>` +
    `<pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="1" fill="${theme.border}"/></pattern>` +
    `<radialGradient id="glow" cx="0.18" cy="0.1" r="0.7"><stop offset="0" stop-color="#f6821f" stop-opacity="${isDark ? 0.1 : 0.08}"/><stop offset="1" stop-color="#f6821f" stop-opacity="0"/></radialGradient>` +
    `<marker id="arrow-head" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M2.5 2 9.5 6 2.5 10" fill="none" stroke="${palette['rs-text-ghost']}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>` +
    `</defs>`;

  const body =
    definitions +
    `<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="12" fill="${theme.tint}" stroke="${theme.border}"/>` +
    `<rect x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="12" fill="url(#dots)"/>` +
    `<rect x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="12" fill="url(#glow)"/>\n` +
    drawLinks({ motion, scene, palette, theme }) +
    '\n' +
    drawConsole({ motion, scene, palette, box: CONSOLE_BOX, loopFade }) +
    '\n' +
    drawBrowser({ motion, scene, palette, box: BROWSER_BOX, loopFade });

  const style =
    `.march{animation:march .9s linear infinite}@keyframes march{to{stroke-dashoffset:-9}}` +
    `.spin{transform-box:fill-box;transform-origin:center;animation:spin .7s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}` +
    `.blink{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}` +
    `.think{animation:think 1s ease-in-out infinite}.think1{animation-delay:.15s}.think2{animation-delay:.3s}` +
    `@keyframes think{0%,100%{opacity:.25}40%{opacity:1}}` +
    `.breathe{animation:breathe 2.8s ease-in-out infinite;opacity:.7}@keyframes breathe{50%{opacity:.3}}` +
    `.live{animation:live 1.6s ease-in-out infinite}@keyframes live{50%{opacity:.45}}` +
    motion.css() +
    // Without motion, every element keeps the style of its class: the end of the session
    `@media (prefers-reduced-motion: reduce){*{animation:none!important}}`;

  return svgDocument({
    width: WIDTH,
    height: HEIGHT,
    title:
      'A replay of the Rocket State home page: Claude is told the cart badge stays at 0. Through the Rocket State MCP server it reads the cart and keeps a cursor, clicks Add to cart in the running app, and waits for the events after the cursor: the click changed Cart.items and woke SaveCart and Total, so the state is right and the fault is in the badge. It changes the badge to read with usePodValue, and the badge shows 1.',
    style,
    body,
  });
}

const scene = readScene(await recordScenario());
mkdirSync(outDir, { recursive: true });
for (const themeName of Object.keys(THEMES)) {
  const file = join(outDir, `agent-${themeName}.svg`);
  writeFileSync(file, drawScene(scene, themeName));
  console.log(`agent: docs/public/readme/agent-${themeName}.svg (${(statSync(file).size / 1024).toFixed(1)} KB)`);
}
