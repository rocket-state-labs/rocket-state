// One benchmark sample = one fresh tab. These helpers open an app, drive the
// unmeasured init / warm-up steps, and wrap the CDP calls the measurements need.
import { domMismatch } from './benchmarks.mjs';

const STEP_TIMEOUT_MS = 60_000;

export class BenchmarkFailure extends Error {}

/** Opens a new tab on the app and waits until it has rendered its buttons. */
export async function openApp(browser, origin, appName) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/${appName}/index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#run', { timeout: STEP_TIMEOUT_MS });
  const cdp = await page.createCDPSession();
  await cdp.send('HeapProfiler.enable');
  return { page, cdp, pageErrors };
}

/** Waits for two animation frames: the frame that renders pending DOM changes, and one more. */
export async function nextFrames(page) {
  await page.evaluate(
    () =>
      new Promise((resolveFrames) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolveFrames())),
      ),
  );
}

/** Forced, full garbage collection (twice, with a short pause, so weak/finalizer work settles). */
export async function collectGarbage(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await new Promise((resolvePause) => setTimeout(resolvePause, 50));
  await cdp.send('HeapProfiler.collectGarbage');
}

export async function usedHeapMegabytes(cdp) {
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  return usedSize / 1048576;
}

export async function assertDom(session, expect, description) {
  const mismatch = await session.page.evaluate(domMismatch, expect);
  if (mismatch !== '' || session.pageErrors.length > 0) {
    throw new BenchmarkFailure(
      `${description}: the app did not do the work (${mismatch || 'page error'})` +
        (session.pageErrors.length > 0 ? `; page errors: ${session.pageErrors.join(' | ')}` : ''),
    );
  }
}

/** The `ctx` handed to a benchmark's `prepare()`: unmeasured clicks that wait for their result. */
export function createStepContext(session, description) {
  const { page } = session;
  return {
    async step(selector, expect) {
      await page.click(selector);
      try {
        await page.waitForFunction(`(${domMismatch})(${JSON.stringify(expect)}) === ''`, {
          timeout: STEP_TIMEOUT_MS,
          polling: 'raf',
        });
      } catch {
        await assertDom(session, expect, `${description}, step "${selector}"`);
      }
      await nextFrames(page);
    },
    async cellText(row, col) {
      return page.evaluate(
        (rowNumber, colNumber) =>
          document.querySelector(
            `tbody > tr:nth-of-type(${rowNumber}) > td:nth-of-type(${colNumber})`,
          )?.textContent,
        row,
        col,
      );
    },
  };
}

/**
 * Runs in the page right after the measured click: lets the click's frame finish
 * undisturbed (two animation frames), then polls until the DOM shows the expected
 * result, then waits two more frames plus a 50 ms settle so that every bit of
 * work the click caused is inside the trace.
 */
export function waitForResultInPage(expected, checkSource, timeoutMs) {
  const check = new Function(`return (${checkSource})`)();
  const frame = () => new Promise((resolveFrame) => requestAnimationFrame(() => resolveFrame()));
  const pause = (ms) => new Promise((resolvePause) => setTimeout(resolvePause, ms));
  return (async () => {
    await frame();
    await frame();
    const deadline = performance.now() + timeoutMs;
    let mismatch = check(expected);
    while (mismatch !== '' && performance.now() < deadline) {
      await pause(10);
      mismatch = check(expected);
    }
    await frame();
    await frame();
    await pause(50);
    return mismatch;
  })();
}
