import React from 'react';
import { liftoff, origin, pod, satellite } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';
import { reducerPod } from 'rocket-state/reducer';
import {
  Satellite,
  usePod,
  usePodValue,
  useSatellite,
  useSyncedPod,
} from 'rocket-state/react';
import { stayQuiet, useRenderFlash } from './flash';

/**
 * The mission panel: a small app written with the library, the way the code in
 * the editor beside it says. Its state is real pods; its pieces are real
 * components that read them. The only thing added for the home page is
 * `useRenderFlash`, which makes a piece flash when React renders it.
 *
 * The code shown in the editor (`chapters.ts`) is this code. Keep the two alike.
 */

interface CrewMember {
  id: number;
  name: string;
  suit: string;
  oxygen: number;
}

interface Reading {
  request: number;
  probe: string;
  altitude: number;
  velocity: number;
}

interface DockState {
  phase: 'approach' | 'captured';
  distance: number;
}

type DockAction = { type: 'CLOSE_IN'; payload: number } | { type: 'CAPTURE' } | { type: 'RESET' };

const CREW: CrewMember[] = [
  { id: 1, name: 'Ada', suit: 'sealed', oxygen: 98 },
  { id: 2, name: 'Grace', suit: 'sealed', oxygen: 96 },
  { id: 3, name: 'Linus', suit: 'sealed', oxygen: 97 },
];

const MARGARET: CrewMember = { id: 4, name: 'Margaret', suit: 'sealed', oxygen: 99 };

const START_FUEL = 82;
const START_DOCK: DockState = { phase: 'approach', distance: 120 };
const TELEMETRY_MILLISECONDS = 900;

function dockReducer(state: DockState, action: DockAction): DockState {
  switch (action.type) {
    case 'CLOSE_IN':
      return { ...state, distance: Math.max(0, state.distance - action.payload) };
    case 'CAPTURE':
      return { ...state, phase: 'captured' };
    case 'RESET':
      return START_DOCK;
    default:
      return state;
  }
}

/** Everything the panel's state is made of, and the few things that can be done to it. */
export function createMission() {
  const mission$ = pod({ name: 'Artemis IX', fuel: START_FUEL, crew: CREW }, { identify: 'Mission' });
  const range$ = pod(0, { identify: 'Range' });
  const alert$ = pod('', { identify: 'Alert' });
  const log$ = pod('', { identify: 'Flight log' });
  const dropped$ = pod(0);

  // Runs now, and again whenever a pod it read changes
  const [stopRange] = satellite(
    () => {
      range$.set(Math.round(mission$.fuel.get() * 4.2));
    },
    { identify: 'Compute range' },
  );

  // Waits until it is true, then runs once
  let stopLowFuel = (): void => {};
  function armLowFuel(): void {
    stopLowFuel();
    [stopLowFuel] = liftoff(
      () => mission$.fuel.get() < 30,
      () => alert$.set('Low fuel'),
      { identify: 'Low fuel' },
    );
  }
  armLowFuel();

  let requestCount = 0;
  const telemetry$ = asyncPod(
    (probe: string): Promise<Reading> => {
      requestCount += 1;
      const request = requestCount;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          resolve({
            request,
            probe,
            altitude: 400 + ((request * 37) % 60),
            velocity: 7.6 + ((request * 13) % 9) / 100,
          });
        }, TELEMETRY_MILLISECONDS);
        onCancel((reason) => {
          clearTimeout(timer);
          if (reason.replaced) {
            dropped$.set((count) => count + 1);
          }
        });
      });
    },
    { initialArgs: ['voyager'], identify: 'Telemetry' },
  );

  const dock$ = reducerPod(dockReducer, START_DOCK, { identify: 'Dock' });

  return {
    mission$,
    range$,
    alert$,
    log$,
    dropped$,
    telemetry$,
    dock$,

    // What the runnable lines in the editor do. Each is the line, and nothing more,
    // unless the panel first has to be put back so the line has something to show.
    burn() {
      if (mission$.fuel.peek() < 12) {
        stayQuiet();
        mission$.fuel.set(START_FUEL);
      }
      mission$.fuel.set((fuel) => fuel - 6);
    },
    rename(name: string) {
      mission$.name.set(name);
    },
    breathe() {
      if (mission$.crew[1].oxygen.peek() < 70) {
        stayQuiet();
        mission$.crew[1].oxygen.set(96);
      }
      mission$.crew[1].oxygen.set((oxygen) => oxygen - 4);
    },
    board() {
      if (mission$.crew.length.peek() === CREW.length) {
        mission$.crew.push(MARGARET);
      }
    },
    disembark() {
      mission$.crew.remove((member) => member.id === MARGARET.id);
    },
    burnHard() {
      mission$.fuel.set((fuel) => Math.max(0, fuel - 25));
    },
    fetchCassini() {
      telemetry$.fetch('cassini');
    },
    refetch() {
      telemetry$.refetch();
    },
    closeIn() {
      if (dock$.distance.peek() === 0) {
        stayQuiet();
        dock$.dispatch((type) => ({ type: type.RESET }));
      }
      dock$.dispatch((type) => ({ type: type.CLOSE_IN, payload: 40 }));
    },
    capture() {
      dock$.dispatch((type) => ({ type: type.CAPTURE }));
    },
    refuel() {
      if (mission$.fuel.peek() === 100) {
        stayQuiet();
        mission$.fuel.set(64);
      }
      mission$.fuel.set(100, origin('RefuelButton'));
    },

    /** Puts the whole panel where a chapter starts, without showing it as a change. */
    prepare(chapterId: string) {
      stayQuiet();
      const startFuel = { react: 76, why: 64 }[chapterId] ?? START_FUEL;
      mission$.fuel.set(startFuel);
      mission$.name.set('Artemis IX');
      mission$.crew[1].oxygen.set(96);
      mission$.crew.remove((member) => member.id === MARGARET.id);
      alert$.set('');
      armLowFuel();
      dock$.dispatch((type) => ({ type: type.RESET }));
    },

    dispose() {
      stopRange();
      stopLowFuel();
      telemetry$.cancel();
    },
  };
}

export type Mission = ReturnType<typeof createMission>;

// ------------------------------------------------------------------ the pieces

/** A piece of the panel: its name, how often it has rendered since the page arrived, and its content. */
export function Part({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { partRef, countRef } = useRenderFlash(id);
  return (
    <div ref={partRef} className={`sx-part ${className ?? ''}`} data-part={id}>
      {label !== undefined && (
        <span className="sx-part-label">
          {label}
          <i ref={countRef} title="Times React has rendered this piece">
            0
          </i>
        </span>
      )}
      {children}
    </div>
  );
}

function MissionName({ mission }: { mission: Mission }) {
  const name = usePodValue(mission.mission$.name);
  return (
    <Part id="name" className="sx-name">
      <b>{name}</b>
    </Part>
  );
}

function AlertLight({ mission }: { mission: Mission }) {
  const alert = usePodValue(mission.alert$);
  return (
    <Part id="alert" className={`sx-alert ${alert === '' ? '' : 'is-on'}`}>
      <i />
      {alert === '' ? 'All nominal' : alert}
    </Part>
  );
}

function FuelGauge({ mission }: { mission: Mission }) {
  const fuel = usePodValue(mission.mission$.fuel); // subscribes to fuel, and only fuel
  return (
    <Part id="fuel" label="Fuel" className="sx-fuel">
      <span className="sx-fuel-row">
        <span className="sx-big">
          {fuel}
          <small>%</small>
        </span>
        <span className="sx-bar">
          <i className={fuel < 30 ? 'is-low' : ''} style={{ width: `${fuel}%` }} />
        </span>
      </span>
    </Part>
  );
}

function RangeReadout({ mission }: { mission: Mission }) {
  const range = usePodValue(mission.range$);
  return (
    <Part id="range" label="Range" className="sx-range">
      <span className="sx-big">
        {range}
        <small>km</small>
      </span>
    </Part>
  );
}

function DockPhase({ mission }: { mission: Mission }) {
  const phase = usePodValue(mission.dock$.phase); // re-renders when phase changes
  return (
    <Part id="dock-phase" label="Dock" className={`sx-dock-phase is-${phase}`}>
      <span className="sx-chip">{phase}</span>
    </Part>
  );
}

function DockDistance({ mission }: { mission: Mission }) {
  const distance = usePodValue(mission.dock$.distance);
  return (
    <Part id="dock-distance" label="Distance" className="sx-dock-distance">
      <span className="sx-big">
        {distance}
        <small>m</small>
      </span>
    </Part>
  );
}

/** One cell of the crew table. It is inside a <Satellite>, so it renders alone. */
export function Cell({ id, children }: { id: string; children: React.ReactNode }) {
  const { partRef } = useRenderFlash(id);
  return (
    <span ref={partRef} className="sx-cell" data-part={id}>
      {children}
    </span>
  );
}

function CrewRow({ member$ }: { member$: Mission['mission$']['crew'][number] }) {
  const id = member$.id.peek();
  const { partRef } = useRenderFlash(`crew-${id}`, true);
  return (
    <div ref={partRef} className="sx-crew-row" data-part={`crew-${id}`}>
      <span className="sx-crew-name">{member$.name.peek()}</span>
      <Satellite>{() => <Cell id={`crew-${id}-suit`}>{member$.suit.get()}</Cell>}</Satellite>
      <Satellite>
        {() => (
          <Cell id={`crew-${id}-oxygen`}>
            {member$.oxygen.get()}
            <small>% O₂</small>
          </Cell>
        )}
      </Satellite>
    </div>
  );
}

function CrewTable({ mission }: { mission: Mission }) {
  return (
    <Part id="crew" label="Crew" className="sx-crew">
      <Satellite.Each pod={mission.mission$.crew} keyExtractor={(member) => member.id}>
        {(member$) => <CrewRow member$={member$} />}
      </Satellite.Each>
    </Part>
  );
}

function Telemetry({ mission }: { mission: Mission }) {
  const reading = usePodValue(mission.telemetry$.data);
  const isLoading = usePodValue(mission.telemetry$.isLoading);
  const dropped = usePodValue(mission.dropped$);
  return (
    <Part id="telemetry" label="Telemetry" className={`sx-telemetry ${isLoading ? 'is-loading' : ''}`}>
      <span className="sx-telemetry-probe">
        {reading?.probe ?? 'voyager'}
        <small>{isLoading ? 'requesting' : `request #${reading?.request ?? 1}`}</small>
      </span>
      <span className="sx-telemetry-values">
        <span>
          {reading === undefined ? '—' : reading.altitude}
          <small>km up</small>
        </span>
        <span>
          {reading === undefined ? '—' : reading.velocity.toFixed(2)}
          <small>km/s</small>
        </span>
      </span>
      <span className="sx-telemetry-dropped">
        {dropped === 0 ? 'no request dropped' : `${dropped} older request${dropped === 1 ? '' : 's'} dropped`}
      </span>
    </Part>
  );
}

function Thrust({ kilonewtons }: { kilonewtons: number }) {
  const { partRef } = useRenderFlash('thrust');
  return (
    <span ref={partRef} className="sx-cell sx-thrust" data-part="thrust">
      {kilonewtons}
      <small>kN</small>
    </span>
  );
}

/**
 * The note, shown back. It is given the same pod every time and `memo` lets React
 * skip it, so it renders when the note changes and not when the throttle does.
 */
const NoteEcho = React.memo(function NoteEcho({ note$ }: { note$: { get(): string } }) {
  return <Satellite>{() => <Cell id="note">{note$.get() === '' ? 'no note' : note$.get()}</Cell>}</Satellite>;
});

function Throttle({ percent }: { percent: number }) {
  const percent$ = useSyncedPod(percent); // a prop, now a pod, in this same render
  const thrust$ = usePod(() => Math.round(percent$.get() * 9.2)); // derived from it
  const note$ = usePod(''); // pods owned by this component
  return (
    <Part id="throttle" label="Throttle" className="sx-throttle">
      <span className="sx-throttle-row">
        <span className="sx-big">
          {percent}
          <small>%</small>
        </span>
        <Satellite>{() => <Thrust kilonewtons={thrust$.get()} />}</Satellite>
      </span>
      <label className="sx-note">
        <input
          type="text"
          placeholder="Note to crew"
          maxLength={22}
          onChange={(event) => note$.set(event.target.value)}
        />
        <NoteEcho note$={note$} />
      </label>
    </Part>
  );
}

function FlightLog({ mission }: { mission: Mission }) {
  // The same as satellite(), for as long as this component is mounted
  useSatellite(() => {
    mission.log$.set(`Fuel at ${mission.mission$.fuel.get()}%`);
  });
  const entry = usePodValue(mission.log$);
  return (
    <Part id="log" className="sx-log">
      <span>Log</span>
      {entry}
    </Part>
  );
}

/** What the editor's line about React's own state can reach: the setter of the state below. */
export interface ThrottleControl {
  toggle(): void;
}

/**
 * Ordinary React state, owned by an ordinary component, handed to <Throttle> as
 * a prop. It lives here, next to the one piece that uses it, so changing it
 * renders that piece and no other.
 */
function ThrottleOwner({ control }: { control: ThrottleControl }) {
  const [percent, setPercent] = React.useState(35);
  React.useEffect(() => {
    control.toggle = () => setPercent((current) => (current === 80 ? 35 : 80));
  }, [control]);
  return <Throttle percent={percent} />;
}

/**
 * The whole panel. It is given the same two things every time, and `memo` lets
 * React skip it when they are the same, so the page around it (the editor, the
 * wires) can change without the panel rendering. What renders inside it is then
 * only what the pods say.
 */
export const MissionPanel = React.memo(function MissionPanel({
  mission,
  throttle,
}: {
  mission: Mission;
  throttle: ThrottleControl;
}) {
  return (
    <div className="sx-mission">
      <header className="sx-mission-head">
        <span className="sx-mission-title">
          <i />
          Mission control
        </span>
        <MissionName mission={mission} />
        <FlightLog mission={mission} />
        <AlertLight mission={mission} />
      </header>
      <div className="sx-mission-grid">
        <FuelGauge mission={mission} />
        <RangeReadout mission={mission} />
        <DockPhase mission={mission} />
        <DockDistance mission={mission} />
        <CrewTable mission={mission} />
        <Telemetry mission={mission} />
        <ThrottleOwner control={throttle} />
      </div>
    </div>
  );
});
