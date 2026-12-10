// Finds and launches the system Chrome with flags that keep timings stable.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

export const VIEWPORT = { width: 1280, height: 900 };

/** The top left corner of the main screen (the one with the menu bar on macOS). */
const WINDOW_POSITION = '0,0';

/** How many frames are timed to tell how often the window is given one. */
const FRAMES_TO_TIME = 60;

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LINUX_CANDIDATES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];

function findOnPath(command) {
  try {
    return execFileSync('which', [command], { encoding: 'utf8' }).trim() || undefined;
  } catch {
    return undefined;
  }
}

export function detectChromePath() {
  if (process.env.CHROME_PATH) {
    if (!existsSync(process.env.CHROME_PATH)) {
      throw new Error(`CHROME_PATH=${process.env.CHROME_PATH} does not exist.`);
    }
    return process.env.CHROME_PATH;
  }
  if (process.platform === 'darwin' && existsSync(MAC_CHROME)) {
    return MAC_CHROME;
  }
  for (const candidate of LINUX_CANDIDATES) {
    const found = findOnPath(candidate);
    if (found) {
      return found;
    }
  }
  throw new Error(
    'No Chrome found. Set CHROME_PATH to a Chrome/Chromium binary ' +
      `(looked for "${MAC_CHROME}" and ${LINUX_CANDIDATES.join(', ')} on PATH).`,
  );
}

/**
 * Chrome is shown in a window unless `headless` is asked for, as the official runner shows
 * it. That is not about watching: headless Chrome draws on a fixed 60 Hz clock and a click's
 * paint waits for its next tick, while a window on a screen is given a frame when it asks
 * for one. The wait is up to 16.7 ms, the same for every app, and larger than the whole of
 * the short rows (benchmarks/krausest/README.md, "A visible window").
 */
export async function launchChrome({ chromePath, headless }) {
  return puppeteer.launch({
    executablePath: chromePath,
    headless,
    defaultViewport: VIEWPORT,
    args: [
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      // On the main screen, not wherever the last window of the person at the machine was:
      // the paint that ends a measurement waits for the screen the window is on, and a
      // second monitor has its own clock (benchmarks/krausest/README.md, "One screen")
      `--window-position=${WINDOW_POSITION}`,
      // Background tabs / occluded windows must not be throttled while we measure
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-default-apps',
      '--disable-component-update',
    ],
  });
}

/**
 * How many frames a second Chrome's window is given right now: the refresh rate of the
 * screen it is on (60 for headless Chrome's own clock). The run notes it at its start and
 * after every benchmark, because a window that moved to another screen in the middle of a
 * run (a monitor that went to sleep or woke up) measured the rows before and after it on
 * two different clocks.
 */
export async function measureFramesPerSecond(browser) {
  const page = await browser.newPage();
  try {
    const medianFrameMilliseconds = await page.evaluate(async (framesToTime) => {
      const frameTimes = [];
      await new Promise((resolveFrames) => {
        const onFrame = (time) => {
          frameTimes.push(time);
          if (frameTimes.length > framesToTime) {
            resolveFrames();
            return;
          }
          requestAnimationFrame(onFrame);
        };
        requestAnimationFrame(onFrame);
      });
      const gaps = frameTimes
        .slice(1)
        .map((time, index) => time - frameTimes[index])
        .sort((first, second) => first - second);
      return gaps[Math.floor(gaps.length / 2)];
    }, FRAMES_TO_TIME);
    return Math.round(1000 / medianFrameMilliseconds);
  } finally {
    await page.close();
  }
}
