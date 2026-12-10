// Draws the README's animated picture of the Redux DevTools inspector.
//
// The picture is generated from what the library really sends: this script runs a
// short scenario against the built package with a stand-in for the browser
// extension, records every `send(action, state)` call, and lays those calls out as
// a looping animation. Nothing in the picture is typed by hand, so it cannot show
// something Rocket State does not do. It is a recreation of the inspector's layout,
// not a screenshot of the extension.
//
//   pnpm build && node docs/scripts/build-readme-devtools.mjs
//     -> docs/public/readme/devtools-{light,dark}.svg
//     -> docs/public/readme/devtools-frames.json   (the recorded calls)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeXml, MONO, SANS, svgDocument, THEMES } from './svg.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(repoRoot, 'docs/public/readme');
const fromDist = (path) => import(pathToFileURL(join(repoRoot, 'dist', path)).href);

// ---------------------------------------------------------------------------
// 1. Record what the library reports
// ---------------------------------------------------------------------------

async function recordScenario() {
  const frames = [];
  let caption = '';
  globalThis.__REDUX_DEVTOOLS_EXTENSION__ = {
    connect: () => ({
      init() {},
      send(action, state) {
        frames.push({ caption, action, state });
      },
    }),
  };
  const { liftoff, origin, pod, satellite } = await fromDist('index.js');
  const { asyncPod } = await fromDist('async/index.js');
  const { rocketStateReduxDevTools } = await fromDist('devtools/index.js');
  rocketStateReduxDevTools.enable();

  const cart$ = pod({ items: [], coupon: '' }, { identify: 'Cart' });
  const total$ = pod(() => cart$.items.get().reduce((sum, item) => sum + item.price, 0), {
    identify: 'Cart total',
  });
  caption = "satellite(saveDraft, { identify: 'Save draft' })";
  satellite(() => void total$.get(), { identify: 'Save draft' });
  liftoff(
    () => total$.get() >= 150,
    () => {},
    { identify: 'Free shipping' },
  );
  const rates$ = asyncPod(() => new Promise(() => {}), { identify: 'Shipping rates' });

  caption = "cart$.items.push({ name: 'Fuel cell', price: 40 })";
  cart$.items.push({ name: 'Fuel cell', price: 40 });
  caption = "cart$.items.push(heatShield, origin('AddButton'))";
  cart$.items.push({ name: 'Heat shield', price: 120 }, origin('AddButton'));
  caption = "rates$.fetch('Mars')";
  void rates$.fetch('Mars');
  caption = 'rates$.cancel()';
  rates$.cancel();
  rocketStateReduxDevTools.disable();
  return frames;
}

// ---------------------------------------------------------------------------
// 2. Draw it
// ---------------------------------------------------------------------------

const WIDTH = 880;
const HEIGHT = 420;
const LIST_X = 16;
const LIST_WIDTH = 330;
const DETAIL_X = LIST_X + LIST_WIDTH + 1;
const ROW_HEIGHT = 22;
const TOP = 86;
const SECONDS_PER_FRAME = 1.5;
const HOLD_SECONDS = 3;

function payloadLines(frame) {
  const text = JSON.stringify({ type: frame.action.type, payload: frame.action.payload }, null, 2);
  return (text ?? '').split('\n').slice(0, 13);
}

function drawInspector(frames, theme) {
  const total = frames.length * SECONDS_PER_FRAME + HOLD_SECONDS;
  const percent = (seconds) => ((seconds / total) * 100).toFixed(2);
  const styles = [
    `text{font-family:${MONO};font-size:12px}`,
    `.cap{font-family:${SANS};font-size:13px}`,
    // Each row appears at its moment and stays; each detail is shown only in its own window
    ...frames.map((_, index) => {
      const start = index * SECONDS_PER_FRAME;
      const end = index === frames.length - 1 ? total - 0.2 : start + SECONDS_PER_FRAME;
      return (
        `@keyframes row${index}{0%,${percent(start)}%{opacity:0}${percent(start + 0.25)}%,98%{opacity:1}100%{opacity:0}}` +
        `@keyframes on${index}{0%,${percent(start)}%{opacity:0}${percent(start + 0.25)}%,${percent(end)}%{opacity:1}${percent(end + 0.2)}%,100%{opacity:0}}` +
        `.row${index}{animation:row${index} ${total}s linear infinite}` +
        `.on${index}{animation:on${index} ${total}s linear infinite}`
      );
    }),
    // Without motion: the finished list, with the last action selected
    `@media (prefers-reduced-motion: reduce){[class^="row"],[class^="on"]{animation:none}` +
      `[class^="on"]{opacity:0}.on${frames.length - 1}{opacity:1}}`,
  ].join('');

  const rows = frames
    .map((frame, index) => {
      const y = TOP + index * ROW_HEIGHT;
      return (
        `<g class="row${index}" opacity="0">` +
        `<rect class="on${index}" opacity="0" x="${LIST_X}" y="${y}" width="${LIST_WIDTH}" height="${ROW_HEIGHT}" fill="${theme.panelSoft}"/>` +
        `<rect class="on${index}" opacity="0" x="${LIST_X}" y="${y}" width="2" height="${ROW_HEIGHT}" fill="${theme.panelAccent}"/>` +
        `<text x="${LIST_X + 12}" y="${y + 15}" fill="${theme.panelBright}">${escapeXml(frame.action.type)}</text>` +
        `</g>`
      );
    })
    .join('\n');

  const details = frames
    .map((frame, index) => {
      const lines = payloadLines(frame)
        .map(
          (line, lineIndex) =>
            `<text x="${DETAIL_X + 16}" y="${TOP + 44 + lineIndex * 17}" fill="${theme.panelBright}" xml:space="preserve">${escapeXml(line)}</text>`,
        )
        .join('');
      const caption = `<text class="cap" x="${LIST_X}" y="${HEIGHT - 16}" fill="${theme.muted}">${escapeXml(`You write:  ${frame.caption}`)}</text>`;
      return `<g class="on${index}" opacity="0">${lines}${caption}</g>`;
    })
    .join('\n');

  const panelHeight = HEIGHT - 86;
  return svgDocument({
    width: WIDTH,
    height: HEIGHT,
    title:
      'A recreation of the Redux DevTools inspector listing what Rocket State reports: each action is named after the API that made it and says which pods triggered it',
    style: styles,
    body:
      `<rect width="${WIDTH}" height="${HEIGHT}" rx="12" fill="${theme.paper}" stroke="${theme.border}"/>` +
      `<rect x="${LIST_X}" y="16" width="${WIDTH - 2 * LIST_X}" height="${panelHeight}" rx="10" fill="${theme.panel}" stroke="${theme.panelBorder}"/>` +
      `<circle cx="${LIST_X + 18}" cy="34" r="4.5" fill="#3a3d44"/><circle cx="${LIST_X + 34}" cy="34" r="4.5" fill="#3a3d44"/><circle cx="${LIST_X + 50}" cy="34" r="4.5" fill="#3a3d44"/>` +
      `<text x="${LIST_X + 70}" y="38" fill="${theme.panelLabel}">Inspector · Rocket State</text>` +
      `<line x1="${LIST_X}" y1="52" x2="${WIDTH - LIST_X}" y2="52" stroke="${theme.panelBorder}"/>` +
      `<line x1="${DETAIL_X}" y1="52" x2="${DETAIL_X}" y2="${16 + panelHeight}" stroke="${theme.panelBorder}"/>` +
      `<text x="${LIST_X + 12}" y="72" fill="${theme.panelLabel}">ACTIONS</text>` +
      `<text x="${DETAIL_X + 16}" y="72" fill="${theme.panelBright}">Action</text>` +
      `<text x="${DETAIL_X + 78}" y="72" fill="${theme.panelLabel}">State</text>` +
      `<text x="${DETAIL_X + 132}" y="72" fill="${theme.panelLabel}">Diff</text>` +
      `<rect x="${DETAIL_X + 14}" y="78" width="46" height="2" fill="${theme.panelAccent}"/>` +
      `<line x1="${LIST_X}" y1="80" x2="${WIDTH - LIST_X}" y2="80" stroke="${theme.panelBorder}"/>\n` +
      `${rows}\n${details}`,
  });
}

const frames = await recordScenario();
if (frames.length === 0) {
  throw new Error('The scenario reported nothing: was the package built (pnpm build)?');
}
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'devtools-frames.json'), JSON.stringify(frames, null, 2) + '\n');
for (const [themeName, theme] of Object.entries(THEMES)) {
  writeFileSync(join(outDir, `devtools-${themeName}.svg`), drawInspector(frames, theme));
}
console.log(`devtools: ${frames.length} recorded reports -> docs/public/readme/devtools-{light,dark}.svg`);
console.log(frames.map((frame) => `  ${frame.action.type}  ${JSON.stringify(frame.action.payload) ?? ''}`).join('\n'));
