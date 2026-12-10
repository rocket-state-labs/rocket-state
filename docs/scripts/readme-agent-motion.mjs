// Helpers for the README's animated picture of the agent scene (build-readme-agent.mjs):
// a timeline of states written out as CSS keyframes, rough text widths for laying out
// system fonts, and the colours the home page's scene declares.
//
// An SVG shown through <img> runs no script, so every change in the picture is one CSS
// animation on the loop's clock. Each animated element also carries, as plain attributes
// and as its class's own style, how it looks at the end of the scenario: that is the still
// a reader who asked for less motion sees, and what a renderer that does not animate draws.
import { readFileSync } from 'node:fs';

/** A new state needs a moment to be told from the one before it (keyframes at one percent merge). */
const INSTANT = 0.01;

const EASE_OUT = 'cubic-bezier(0.2,0.8,0.2,1)';

/**
 * Collects the animations of one picture. `loopSeconds` is the length of the loop; every
 * time given to `track` is in seconds from its start.
 */
export function createMotion(loopSeconds) {
  const rules = [];
  let trackCount = 0;

  const percent = (seconds) => `${((Math.min(seconds, loopSeconds) / loopSeconds) * 100).toFixed(3)}%`;

  /**
   * Animates one element through `states`, each `{ at, opacity?, x?, y?, scale?, dash?, over?, ease? }`:
   * at `at` it starts to change to that state and takes `over` seconds to get there. The first
   * state is the one at 0. `still` is how it looks when nothing moves (the last state by default).
   * Returns the attributes to put on the element.
   */
  function track(states, { still, isScaledFromCentre = false } = {}) {
    const name = `m${trackCount.toString(36)}`;
    trackCount += 1;
    const frames = [{ at: 0, state: states[0] }];
    let current = states[0];
    for (const next of states.slice(1)) {
      const lastAt = frames[frames.length - 1].at;
      const start = Math.max(next.at, lastAt);
      const end = start + Math.max(next.over ?? 0, INSTANT);
      if (start > lastAt) {
        frames.push({ at: start, state: current });
      }
      frames[frames.length - 1].ease = next.ease ?? EASE_OUT;
      frames.push({ at: end, state: { ...current, ...next } });
      current = { ...current, ...next };
    }
    frames.push({ at: loopSeconds, state: current });
    const stillState = { ...current, ...still };

    const keyframes = frames
      .map((frame) => {
        const ease = frame.ease === undefined ? '' : `;animation-timing-function:${frame.ease}`;
        return `${percent(frame.at)}{${styleOf(frame.state)}${ease}}`;
      })
      .join('');
    const origin = isScaledFromCentre ? ';transform-box:fill-box;transform-origin:center' : '';
    rules.push(
      `@keyframes ${name}{${keyframes}}` +
        `.${name}{${styleOf(stillState)};animation:${name} ${loopSeconds}s linear infinite${origin}}`,
    );
    return ` class="${name}"${attributesOf(stillState)}`;
  }

  return { track, css: () => rules.join('') };
}

function styleOf(state) {
  const parts = [];
  if (state.opacity !== undefined) {
    parts.push(`opacity:${state.opacity}`);
  }
  if (state.x !== undefined || state.y !== undefined || state.scale !== undefined) {
    parts.push(`transform:translate(${state.x ?? 0}px,${state.y ?? 0}px) scale(${state.scale ?? 1})`);
  }
  if (state.dash !== undefined) {
    parts.push(`stroke-dashoffset:${state.dash}`);
  }
  return parts.join(';');
}

/** The same still as plain attributes, for a renderer that ignores the style sheet. */
function attributesOf(state) {
  let attributes = '';
  if (state.opacity !== undefined && state.opacity !== 1) {
    attributes += ` opacity="${state.opacity}"`;
  }
  if ((state.x ?? 0) !== 0 || (state.y ?? 0) !== 0) {
    attributes += ` transform="translate(${state.x ?? 0} ${state.y ?? 0})"`;
  }
  if (state.dash !== undefined) {
    attributes += ` stroke-dashoffset="${state.dash}"`;
  }
  return attributes;
}

/**
 * Shown from `from` until `until` (or for good), fading in over `over` seconds and rising
 * `rise` pixels as it does; it leaves over `leave` seconds.
 */
export function shownBetween(track, from, until, { over = 0.3, rise = 0, leave, still } = {}) {
  const states = [{ at: 0, opacity: 0, y: rise }];
  states.push({ at: from, opacity: 1, y: 0, over });
  if (until !== undefined) {
    states.push({ at: until, opacity: 0, over: leave ?? Math.min(over, 0.2) });
  }
  return track(states, { still });
}

// ---------------------------------------------------------------------------------- text

// Advance widths of Helvetica (thousandths of the font size), the narrowest of the system
// sans fonts the picture names. The fonts a reader really gets run up to a few percent wider,
// so every width is taken a little wider than this and every line is left room to spare.
const SANS_WIDTHS =
  ' 278!278"355#556$556%889&667\'191(333)333*389+584,278-333.278/278:278;278<584=584>584?556@1015' +
  'A667B667C722D722E667F611G778H722I278J500K667L556M833N722O778P667Q778R722S667T611U722V667W944' +
  'X667Y667Z611[278]278_556a556b556c500d556e556f278g556h556i222j222k500l222m833n556o556p556q556' +
  'r333s500t278u556v500w722x500y500z500';
const SANS_WIDTH_OF = new Map(
  [...SANS_WIDTHS.matchAll(/(.)(\d+)/g)].map(([, letter, width]) => [letter, Number(width)]),
);
const SANS_WIDENING = 1.06;
/** Every mono font the picture names advances 0.6 of its size or a little less. */
export const MONO_ADVANCE = 0.61;

export function sansWidth(text, fontSize, weight = 400) {
  let thousandths = 0;
  for (const letter of text) {
    thousandths += SANS_WIDTH_OF.get(letter) ?? 556;
  }
  const boldWidening = weight >= 600 ? 1.06 : 1;
  return (thousandths / 1000) * fontSize * SANS_WIDENING * boldWidening;
}

export function monoWidth(text, fontSize) {
  return text.length * fontSize * MONO_ADVANCE;
}

/**
 * Breaks a sentence of plain words and code names into lines no wider than `maxWidth`.
 * A code name is never broken. Each line is a list of `{ text, isCode }` runs.
 */
export function wrapRichText(parts, { maxWidth, fontSize, codeFontSize }) {
  // A word remembers whether a space came before it: only there may a line break
  const words = [];
  let hasSpaceBefore = false;
  for (const part of parts) {
    if (typeof part !== 'string') {
      words.push({ text: part.code, isCode: true, hasSpaceBefore });
      hasSpaceBefore = false;
      continue;
    }
    part.split(' ').forEach((piece, index) => {
      hasSpaceBefore = hasSpaceBefore || index > 0;
      if (piece !== '') {
        words.push({ text: piece, isCode: false, hasSpaceBefore });
        hasSpaceBefore = false;
      }
    });
  }

  const widthOf = (word) =>
    word.isCode ? monoWidth(word.text, codeFontSize) : sansWidth(word.text, fontSize);
  const space = sansWidth(' ', fontSize);
  const lines = [[]];
  let lineWidth = 0;
  for (const word of words) {
    const line = lines[lines.length - 1];
    const gap = line.length > 0 && word.hasSpaceBefore ? space : 0;
    if (gap > 0 && lineWidth + gap + widthOf(word) > maxWidth) {
      lines.push([{ text: word.text, isCode: word.isCode }]);
      lineWidth = widthOf(word);
      continue;
    }
    line.push({ text: `${gap > 0 ? ' ' : ''}${word.text}`, isCode: word.isCode });
    lineWidth += gap + widthOf(word);
  }
  return lines;
}

// ------------------------------------------------------------------------------- colours

/**
 * The custom properties a rule declares (`--k-bg: #2b2420;` -> `{ 'k-bg': '#2b2420' }`), read
 * from the home page's own style sheet so the picture takes its colours from the same place.
 */
export function readCssVariables(file, selector) {
  const source = readFileSync(file, 'utf8');
  const start = source.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`No rule "${selector}" in ${file}`);
  }
  const block = source.slice(start, source.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
  );
}
