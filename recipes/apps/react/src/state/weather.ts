import { pod } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';

export interface Weather {
  site: string;
  windKmh: number;
  isClear: boolean;
}

/** Stands in for a server: answers after a moment, and can be aborted. */
function requestWeather(site: string, signal: AbortSignal): Promise<Weather> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => resolve({ site, windKmh: 8 + site.length * 3, isClear: site.length % 2 === 0 }),
      600,
    );
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });
}

export const site$ = pod('Kourou', { identify: 'Launch site' });

// #region snippet
// One request slot: asking for another site drops the answer still on its way, and
// `onCancel` stops the real request, so a slow answer never overwrites a newer one.
export const weather$ = asyncPod(
  (site: string) => {
    const controller = new AbortController();
    onCancel(() => controller.abort());
    return requestWeather(site, controller.signal);
  },
  { initialArgs: [site$.peek()], identify: 'Weather' },
);

// The site changing is what asks again: no effect, no dependency array
site$.onChange((site) => void weather$.fetch(site));
// #endregion snippet
