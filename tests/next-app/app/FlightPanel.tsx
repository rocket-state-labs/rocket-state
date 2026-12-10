'use client';

import React, { useState } from 'react';
import { origin, type ReadonlyPod } from 'rocket-state';
import {
  Satellite,
  useAsyncPod,
  useReducerPod,
  usePodValue,
  useSatellite,
  useSyncedPod,
} from 'rocket-state/react';
import { checkCount$, flight$, launches$ } from './state/flight';

function BoostLabel({ boost$ }: { boost$: ReadonlyPod<number> }) {
  const boost = usePodValue(boost$);
  return <span id="boost">{boost}</span>;
}

export function FlightPanel() {
  const fuel = usePodValue(flight$.fuel);
  const isReady = usePodValue(() => flight$.fuel.get() >= 50);
  const launches = usePodValue(launches$);

  const [boost, setBoost] = useState(1);
  const boost$ = useSyncedPod(boost);

  const steps$ = useReducerPod((steps: number, action: { type: 'step' }) => {
    return action.type === 'step' ? steps + boost : steps;
  }, 0);

  const weather$ = useAsyncPod(async (site: string) => `Clear skies over ${site}`, {
    initialArgs: ['Kourou'],
  });
  const weather = usePodValue(weather$.data);
  const isLoadingWeather = usePodValue(weather$.isLoading);

  const [effectRuns, setEffectRuns] = useState(0);
  useSatellite(() => {
    flight$.fuel.get();
    setEffectRuns((runs) => runs + 1);
  });

  return (
    <section>
      <p id="fuel">{fuel}</p>
      <p id="ready">{isReady ? 'ready' : 'hold'}</p>
      <p id="commander">
        <Satellite>{flight$.commander}</Satellite>
      </p>
      <p id="check-count">
        <Satellite>{() => <b>{checkCount$.get()} checks</b>}</Satellite>
      </p>
      <ul id="checks">
        <Satellite.Each pod={flight$.checks} keyExtractor={(check) => check.id}>
          {(check$) => (
            <li>
              <Satellite>{check$.title}</Satellite>
            </li>
          )}
        </Satellite.Each>
      </ul>
      <p id="launches">{launches}</p>
      <BoostLabel boost$={boost$} />
      <p id="steps">
        <Satellite>{steps$}</Satellite>
      </p>
      <p id="weather">{isLoadingWeather ? 'Loading weather' : weather}</p>
      <p id="effect-runs">{effectRuns}</p>

      <button
        id="burn"
        type="button"
        onClick={() => flight$.fuel.set((previousFuel) => previousFuel - 60, origin('BurnButton'))}
      >
        Burn
      </button>
      <button id="rename" type="button" onClick={() => flight$.commander.set('Grace')}>
        Rename
      </button>
      <button
        id="add-check"
        type="button"
        onClick={() => flight$.checks.push({ id: 3, title: 'Weather' }, origin('AddCheckButton'))}
      >
        Add check
      </button>
      <button
        id="launch"
        type="button"
        onClick={() =>
          launches$.dispatch((type) => ({ type: type.launched }), origin('LaunchButton'))
        }
      >
        Launch
      </button>
      <button id="boost-up" type="button" onClick={() => setBoost(5)}>
        Boost
      </button>
      <button
        id="step"
        type="button"
        onClick={() => steps$.dispatch((type) => ({ type: type.step }))}
      >
        Step
      </button>
    </section>
  );
}
