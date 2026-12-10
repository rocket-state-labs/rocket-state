// Fallback for "consistently interactive" when Lighthouse cannot run: under a 4x CPU
// throttle, trace a page load and report the time from navigation start to the end
// of the first frame committed after main.js has evaluated (script evaluation +
// first render). This is an APPROXIMATION, labelled as such in results.json.
import { parseTrace, TRACE_CATEGORIES } from './trace.mjs';

const end = (event) => event.ts + (event.dur ?? 0);

export async function measureLoadApproximation(browser, url) {
  const page = await browser.newPage();
  try {
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.tracing.start({ categories: TRACE_CATEGORIES });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#run');
    await page.evaluate(
      () =>
        new Promise((resolveFrames) =>
          requestAnimationFrame(() => requestAnimationFrame(resolveFrames)),
        ),
    );
    const events = parseTrace(await page.tracing.stop());
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    const navigationStart = events.find(
      (event) => event.name === 'navigationStart' && event.args?.data?.isLoadingMainFrame,
    );
    const scriptEvaluation = events.find(
      (event) =>
        event.name === 'EvaluateScript' && String(event.args?.data?.url ?? '').endsWith('/main.js'),
    );
    if (navigationStart === undefined || scriptEvaluation === undefined) {
      throw new Error('Load trace is missing navigationStart or the main.js EvaluateScript event.');
    }
    const firstCommit = events
      .filter(
        (event) =>
          event.name === 'Commit' &&
          event.pid === scriptEvaluation.pid &&
          event.tid === scriptEvaluation.tid,
      )
      .sort((first, second) => first.ts - second.ts)
      .find((event) => event.ts >= end(scriptEvaluation));
    const renderedAt = firstCommit ? end(firstCommit) : end(scriptEvaluation);
    return {
      interactiveMs: (renderedAt - navigationStart.ts) / 1000,
      scriptEvaluationMs: (scriptEvaluation.dur ?? 0) / 1000,
    };
  } finally {
    await page.close();
  }
}
