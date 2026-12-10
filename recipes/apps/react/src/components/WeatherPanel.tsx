import { origin } from 'rocket-state';
import { Satellite, usePodValue, useSyncedPod } from 'rocket-state/react';
import { site$, weather$ } from '../state/weather';

const SITES = ['Kourou', 'Cape Canaveral', 'Baikonur'];

/**
 * Loading, data and error are state you read. Each is read where it is shown, so a
 * request that starts dims one paragraph and its answer rewrites it; the panel is
 * rendered when its prop changes, and for nothing else.
 */
export function WeatherPanel({ windLimitKmh }: { windLimitKmh: number }) {
  // A prop brought into a pod in the same render, so that code which reads pods can use it
  const limit$ = useSyncedPod(windLimitKmh);

  return (
    <section>
      <Satellite>
        {() => (
          <select
            value={site$.get()}
            onChange={(event) => site$.set(event.target.value, origin('Site picker'))}
          >
            {SITES.map((site) => (
              <option key={site}>{site}</option>
            ))}
          </select>
        )}
      </Satellite>{' '}
      <button onClick={() => void weather$.refetch(origin('Refresh button'))}>Refresh</button>
      <Satellite>
        {() =>
          weather$.error.get() === undefined ? null : (
            <p role="alert">Could not load the weather.</p>
          )
        }
      </Satellite>
      <Satellite>
        {() => {
          const data = weather$.data.get();
          if (data === undefined) {
            return weather$.isLoading.get() ? <p>Loading the weather.</p> : null;
          }
          // The old answer stays on screen, dimmed, while the new one loads
          return (
            <p style={{ opacity: weather$.isLoading.get() ? 0.5 : 1 }}>
              {data.site}: wind {data.windKmh} km/h, {data.isClear ? 'clear' : 'cloudy'}.{' '}
              <Verdict limit$={limit$} />
            </p>
          );
        }}
      </Satellite>
    </section>
  );
}

/** `usePodValue` with a function: renders when the answer flips, not when the wind changes by a little. */
function Verdict({ limit$ }: { limit$: { get(): number } }) {
  const isGo = usePodValue(() => (weather$.data.windKmh.get() ?? Infinity) <= limit$.get());
  return <>{isGo ? 'Go for launch.' : 'Hold.'}</>;
}
