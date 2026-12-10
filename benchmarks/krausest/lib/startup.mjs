// Startup metrics: Lighthouse "interactive" (TTI) and "total-byte-weight", with
// Lighthouse's default mobile emulation and simulated throttling. If Lighthouse
// cannot run, a clearly labelled trace-based approximation is used instead.
import { measureLoadApproximation } from './loadTrace.mjs';

let lighthouseModule;

async function loadLighthouse() {
  lighthouseModule ??= (await import('lighthouse')).default;
  return lighthouseModule;
}

/** One Lighthouse run against the already-running static server, in the shared Chrome. */
export async function runLighthouse(browser, url) {
  const lighthouse = await loadLighthouse();
  const port = Number(new URL(browser.wsEndpoint()).port);
  const result = await lighthouse(url, {
    port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance'],
  });
  const { lhr } = result;
  if (lhr.runtimeError) {
    throw new Error(
      `Lighthouse runtime error: ${lhr.runtimeError.code} ${lhr.runtimeError.message}`,
    );
  }
  const interactive = lhr.audits.interactive;
  if (typeof interactive?.numericValue !== 'number') {
    throw new Error(
      `Lighthouse produced no "interactive" value (${interactive?.errorMessage ?? 'missing audit'})`,
    );
  }
  return {
    interactiveMs: interactive.numericValue,
    bootupMs: lhr.audits['bootup-time']?.numericValue,
    mainThreadMs: lhr.audits['mainthread-work-breakdown']?.numericValue,
    totalByteWeight: lhr.audits['total-byte-weight']?.numericValue,
    lighthouseVersion: lhr.lighthouseVersion,
    warnings: lhr.runWarnings,
  };
}

/**
 * Returns `{ method, samples }` for one app. `method` is "lighthouse" or, when
 * Lighthouse failed, "trace-approximation" together with the Lighthouse error.
 */
export async function measureStartupSample(browser, origin, appName, lighthouseState) {
  const url = `${origin}/${appName}/index.html`;
  if (!lighthouseState.failed) {
    try {
      return { method: 'lighthouse', ...(await runLighthouse(browser, url)) };
    } catch (error) {
      lighthouseState.failed = true;
      lighthouseState.error = String(error?.stack ?? error);
      console.error(
        `\n!! Lighthouse failed; falling back to a trace-based approximation:\n${lighthouseState.error}\n`,
      );
    }
  }
  return { method: 'trace-approximation', ...(await measureLoadApproximation(browser, url)) };
}

/** When the browser first painted a freshly loaded app, in ms from the start of navigation. */
export async function measureFirstPaint(browser, url) {
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#run');
    return await page.evaluate(
      () =>
        new Promise((resolvePaint) => {
          const readEntry = () =>
            performance.getEntriesByType('paint').find((entry) => entry.name === 'first-paint');
          const waitForIt = () => {
            const entry = readEntry();
            if (entry === undefined) {
              requestAnimationFrame(waitForIt);
            } else {
              resolvePaint(entry.startTime);
            }
          };
          waitForIt();
        }),
    );
  } finally {
    await page.close();
  }
}
