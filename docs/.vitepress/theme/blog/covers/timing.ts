/**
 * The timing of an article's cover. A cover tells its story once, in about six seconds, then
 * holds still on its last frame, or keeps one quiet loop (a star that twinkles, a light that
 * breathes). The last frame is the cover's rest: what a reader who asked for less motion sees,
 * what the share image shows, and what the picture shows wherever its animation is not run.
 *
 * Every movement is CSS in the picture's own `<style>`, so the same file moves through an `<img>`
 * in a card and in a header, with no script. An element is drawn at rest (its `style` is the last
 * frame), and its animation runs from the first frame to that rest, `both` ways filled.
 */
export const STORY_SECONDS = 6;

/** A moment of the story, in seconds from its start, and what the element looks like then. */
export type Frame = [seconds: number, declarations: string];

export interface Motion {
  /** The class the moving element wears. */
  className: string;
  /** Its `@keyframes` and the rule that runs them. */
  css: string;
  /** The element's rest: the declarations of its last frame, for its `style` attribute. */
  rest: string;
}

function percentOf(seconds: number, total: number): string {
  return `${Math.round((seconds / total) * 10000) / 100}%`;
}

function keyframesOf(name: string, frames: Frame[], total: number): string {
  const steps = frames.map(([seconds, declarations]) => `${percentOf(seconds, total)}{${declarations}}`);
  return `@keyframes ${name}{${steps.join('')}}`;
}

/**
 * A movement of the story: `frames` from 0 to (at most) `STORY_SECONDS`. The element holds its
 * first frame until the first moment and its last after the last moment.
 */
export function storyMotion(prefix: string, name: string, frames: Frame[]): Motion {
  const className = `${prefix}-${name}`;
  const held: Frame[] = [...frames];
  if (held[0][0] > 0) held.unshift([0, held[0][1]]);
  const last = held[held.length - 1];
  if (last[0] < STORY_SECONDS) held.push([STORY_SECONDS, last[1]]);
  const css = `${keyframesOf(className, held, STORY_SECONDS)}.${className}{animation:${className} ${STORY_SECONDS}s ease-in-out both}`;
  return { className, css, rest: last[1] };
}

/**
 * A quiet loop that starts once the story has ended, for an element whose rest is `rest`: its
 * `frames` run over `period` seconds and must begin and end at that rest, so the loop and the
 * still picture never disagree.
 */
export function quietLoop(prefix: string, name: string, rest: string, frames: Frame[], period: number): Motion {
  const className = `${prefix}-${name}`;
  const all: Frame[] = [[0, rest], ...frames, [period, rest]];
  const css = `${keyframesOf(className, all, period)}.${className}{animation:${className} ${period}s ease-in-out ${STORY_SECONDS}s infinite}`;
  return { className, css, rest };
}

/** The rule that leaves every element at rest for a reader who asked for less motion. */
export const REDUCED_MOTION_RULE = '@media (prefers-reduced-motion: reduce){*{animation:none!important}}';
