// Turns a Chrome trace of one measured click into a duration, the way the
// official js-framework-benchmark does: from the start of the click event to
// the end of the frame that click produced.

export const TRACE_CATEGORIES = [
  'devtools.timeline',
  'blink.user_timing',
  'disabled-by-default-devtools.timeline',
];

// Top-level main-thread tasks that run JavaScript
const SCRIPT_TASK_NAMES = new Set([
  'EventDispatch',
  'RunMicrotasks',
  'FunctionCall',
  'TimerFire',
  'FireAnimationFrame',
]);

// Code injected by puppeteer (page.evaluate / waitForFunction) has a `pptr:` URL
function isHarnessCall(event) {
  return event.name === 'FunctionCall' && String(event.args?.data?.url ?? '').startsWith('pptr:');
}

function end(event) {
  return event.ts + (event.dur ?? 0);
}

function contains(outer, inner) {
  return inner.ts >= outer.ts && end(inner) <= end(outer);
}

export function parseTrace(traceBuffer) {
  const parsed = JSON.parse(Buffer.from(traceBuffer).toString('utf8'));
  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
}

/**
 * Returns `{ durationMs, scriptMs, paintFrames, endEvent }` for the single click in `events`.
 *
 * The harness waits two animation frames after the click so that the result is on
 * screen; those idle frames also emit (empty) `Commit` events. So the end of the
 * click's frame is the first `Commit` that follows the LAST `Paint` after the click:
 * idle frames do not paint, and if the work spilled over several frames, the last
 * painting frame is the one that finished it.
 */
export function measureClick(events) {
  const click = events.find(
    (event) => event.name === 'EventDispatch' && event.args?.data?.type === 'click',
  );
  if (click === undefined) {
    throw new Error('Trace contains no click EventDispatch: the click was not delivered.');
  }
  // The renderer main thread is the thread that dispatched the click
  const mainThreadEvents = events
    .filter(
      (event) =>
        event.pid === click.pid &&
        event.tid === click.tid &&
        event.ph === 'X' &&
        event.ts >= click.ts,
    )
    .sort((first, second) => first.ts - second.ts);

  const paints = mainThreadEvents.filter((event) => event.name === 'Paint');
  const commits = mainThreadEvents.filter((event) => event.name === 'Commit');
  const lastPaint = paints.at(-1);
  if (lastPaint === undefined) {
    throw new Error('Trace contains no Paint after the click: nothing was rendered.');
  }
  const frameCommit = commits.find((commit) => commit.ts >= end(lastPaint));
  const endEvent = frameCommit ?? lastPaint;
  const endTs = end(endEvent);

  return {
    durationMs: (endTs - click.ts) / 1000,
    scriptMs: sumScriptTime(mainThreadEvents, click, endTs),
    paintFrames: countPaintingFrames(paints, commits),
    endEvent: endEvent.name,
  };
}

/** Self-contained JS time: top-level script tasks between the click and the end of its frame. */
function sumScriptTime(mainThreadEvents, click, endTs) {
  const harnessCalls = mainThreadEvents.filter(isHarnessCall);
  const counted = [];
  for (const event of mainThreadEvents) {
    if (!SCRIPT_TASK_NAMES.has(event.name) || event.ts > endTs) {
      continue;
    }
    // Only the click itself counts among the EventDispatches (mousedown/up are not part of it)
    if (event.name === 'EventDispatch' && event !== click) {
      continue;
    }
    if (counted.some((outer) => contains(outer, event))) {
      continue;
    }
    if (isHarnessCall(event) || harnessCalls.some((call) => contains(event, call))) {
      continue;
    }
    counted.push(event);
  }
  return counted.reduce((total, event) => total + (event.dur ?? 0), 0) / 1000;
}

function countPaintingFrames(paints, commits) {
  const framesWithPaint = new Set();
  for (const paint of paints) {
    framesWithPaint.add(commits.findIndex((commit) => commit.ts >= end(paint)));
  }
  return framesWithPaint.size;
}
