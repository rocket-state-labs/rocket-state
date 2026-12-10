/**
 * The chapters of the home page's live code section: what the editor shows,
 * which of its lines can be run, and what each run does to the mission panel.
 *
 * The code here is shown, not executed: the panel runs `mission.tsx`. The two
 * say the same thing; keep them alike, and keep every call true to the library.
 */
import type { Mission } from './mission';

export interface PanelControls {
  mission: Mission;
  /** Ordinary React state of the panel's parent, for the chapter about React's own values. */
  toggleThrottle(): void;
}

export interface CodeLine {
  text: string;
  /** A line that can be run: what running it does. */
  run?(controls: PanelControls): void;
  /**
   * What the line turns into once it has run: the statement that takes it back.
   * Running that one puts the first back, so the reader can go to and fro.
   */
  undo?: { text: string; run(controls: PanelControls): void };
}

export interface Chapter {
  id: string;
  title: string;
  /** What a developer types in this chapter, as on the docs' sidebar. */
  apis: string[];
  /** One sentence: why it matters. */
  point: string;
  /** The same thing for state owned by one component, where there is one. */
  also?: string;
  lines: CodeLine[];
  /** The pieces of the panel this chapter is about; the rest are dimmed. */
  parts: string[];
  /**
   * When the page plays by itself: which lines it runs, in order (their place in
   * `lines`, from 0), and how long it waits before each, in milliseconds.
   * Without it, every runnable line runs once, in order.
   */
  autoplay?: Array<{ line: number; wait: number }>;
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'hold',
    title: 'Hold state',
    apis: ['pod', 'usePodValue'],
    point: 'Every field of a pod is a pod. A component re-renders for the field it read, and for nothing else.',
    parts: ['fuel', 'name', 'range', 'log'],
    lines: [
      { text: "const mission$ = pod({ name: 'Artemis IX', fuel: 82, crew });" },
      { text: '' },
      { text: 'function FuelGauge() {' },
      { text: '  const fuel = usePodValue(mission$.fuel); // reads fuel, only fuel' },
      { text: '  return <Gauge percent={fuel} />;' },
      { text: '}' },
      { text: '' },
      { text: 'mission$.fuel.set((fuel) => fuel - 6);', run: ({ mission }) => mission.burn() },
      {
        text: "mission$.name.set('Artemis X');",
        run: ({ mission }) => mission.rename('Artemis X'),
        undo: { text: "mission$.name.set('Artemis IX');", run: ({ mission }) => mission.rename('Artemis IX') },
      },
    ],
  },
  {
    id: 'lists',
    title: 'Render lists',
    apis: ['<Satellite.Each>', '<Satellite>'],
    point: 'A list row is not a subscription. Change one cell and one cell renders, in a list of three or of ten thousand.',
    parts: ['crew'],
    // One cell, then one more row. The line is then the one that removes the row, and
    // stays that until the reader runs it or the chapter is opened again.
    autoplay: [
      { line: 11, wait: 1600 },
      { line: 12, wait: 1700 },
    ],
    lines: [
      { text: '<Satellite.Each pod={mission$.crew}' },
      { text: '                keyExtractor={(member) => member.id}>' },
      { text: '  {(member$) => (' },
      { text: '    <Row>' },
      { text: '      {member$.name.peek()}' },
      { text: '      <Satellite>{member$.suit}</Satellite>' },
      { text: '      <Satellite>{member$.oxygen}</Satellite>' },
      { text: '    </Row>' },
      { text: '  )}' },
      { text: '</Satellite.Each>' },
      { text: '' },
      { text: 'mission$.crew[1].oxygen.set((oxygen) => oxygen - 4);', run: ({ mission }) => mission.breathe() },
      {
        text: 'mission$.crew.push(margaret); // one more crew member',
        run: ({ mission }) => mission.board(),
        undo: {
          text: 'mission$.crew.remove((member) => member.id === margaret.id);',
          run: ({ mission }) => mission.disembark(),
        },
      },
    ],
  },
  {
    id: 'react',
    title: 'React to change',
    apis: ['satellite', 'useSatellite', 'liftoff'],
    point: 'Side effects track what they read. No dependency array to keep right, and a wait that fires once.',
    parts: ['fuel', 'range', 'alert', 'log'],
    // Three burns: the alarm goes off at the second, and not again at the third
    autoplay: [
      { line: 12, wait: 1600 },
      { line: 12, wait: 1700 },
      { line: 12, wait: 1900 },
    ],
    lines: [
      { text: '// runs now, and whenever a pod it read changes' },
      { text: 'satellite(() => range$.set(Math.round(mission$.fuel.get() * 4.2)));' },
      { text: '' },
      { text: 'function FlightLog() { // the same, while it is mounted' },
      { text: '  useSatellite(() => log$.set(`Fuel at ${mission$.fuel.get()}%`));' },
      { text: '}' },
      { text: '' },
      { text: 'liftoff( // waits until this is true, then runs once' },
      { text: '  () => mission$.fuel.get() < 30,' },
      { text: "  () => alert$.set('Low fuel')," },
      { text: ');' },
      { text: '' },
      { text: 'mission$.fuel.set((fuel) => fuel - 25);', run: ({ mission }) => mission.burnHard() },
    ],
  },
  {
    id: 'async',
    title: 'Fetch data',
    apis: ['asyncPod', 'useAsyncPod'],
    point: 'Loading, data and errors are pods. Ask twice and only the newest request writes; the older one is cancelled.',
    also: 'In a component, useAsyncPod(fetcher) fetches on mount and cancels on unmount.',
    parts: ['telemetry'],
    // The second request leaves while the first is still in flight
    autoplay: [
      { line: 11, wait: 1800 },
      { line: 12, wait: 380 },
    ],
    lines: [
      { text: 'const telemetry$ = asyncPod(' },
      { text: '  (probe: string) => fetchReading(probe), // any async function' },
      { text: "  { initialArgs: ['voyager'] }," },
      { text: ');' },
      { text: '' },
      { text: 'function Telemetry() {' },
      { text: '  const reading = usePodValue(telemetry$.data);' },
      { text: '  const isLoading = usePodValue(telemetry$.isLoading);' },
      { text: '  return <Reading value={reading} isLoading={isLoading} />;' },
      { text: '}' },
      { text: '' },
      { text: "telemetry$.fetch('cassini');", run: ({ mission }) => mission.fetchCassini() },
      { text: 'telemetry$.refetch(); // while the first is in flight', run: ({ mission }) => mission.refetch() },
    ],
  },
  {
    id: 'actions',
    title: 'Dispatch actions',
    apis: ['reducerPod', 'useReducerPod'],
    point: 'A reducer you already know how to write, with no action types to import. Only the leaves that changed notify.',
    also: 'useReducerPod(reducer, initialState) is the same pod, owned by one component.',
    parts: ['dock-phase', 'dock-distance'],
    lines: [
      { text: 'const dock$ = reducerPod(dockReducer, {' },
      { text: "  phase: 'approach'," },
      { text: '  distance: 120,' },
      { text: '});' },
      { text: '' },
      { text: 'function DockPhase() {' },
      { text: '  const phase = usePodValue(dock$.phase); // only phase' },
      { text: '  return <Chip>{phase}</Chip>;' },
      { text: '}' },
      { text: '' },
      {
        text: 'dock$.dispatch((type) => ({ type: type.CLOSE_IN, payload: 40 }));',
        run: ({ mission }) => mission.closeIn(),
      },
      { text: 'dock$.dispatch((type) => ({ type: type.CAPTURE }));', run: ({ mission }) => mission.capture() },
      { text: "// type.CAPTURE is 'CAPTURE': no action types to import" },
    ],
  },
  {
    id: 'bring',
    title: 'Bring React in',
    apis: ['useSyncedPod', 'usePod'],
    point: "Props and other hooks' values become pods in the same render, so you can move one screen at a time.",
    parts: ['throttle'],
    lines: [
      { text: 'function Throttle({ percent }) { // a prop: plain React state' },
      { text: '  const percent$ = useSyncedPod(percent); // a pod, same render' },
      { text: '  const thrust$ = usePod(() => percent$.get() * 9.2);' },
      { text: "  const note$ = usePod(''); // pods this component owns" },
      { text: '  return (' },
      { text: '    <Row>' },
      { text: '      <Satellite>{thrust$}</Satellite>' },
      { text: '      <input onChange={(event) => note$.set(event.target.value)} />' },
      { text: '      <Satellite>{note$}</Satellite>' },
      { text: '    </Row>' },
      { text: '  );' },
      { text: '}' },
      { text: '' },
      { text: 'setPercent(percent === 80 ? 35 : 80); // ordinary React state', run: ({ toggleThrottle }) => toggleThrottle() },
    ],
  },
  {
    id: 'why',
    title: 'See why',
    apis: ['identify', 'origin'],
    point: 'Name a thing once and every change says who made it and what it woke: in Redux DevTools, and to your coding agent.',
    parts: ['fuel', 'range', 'log'],
    lines: [
      { text: "const mission$ = pod({ name, fuel, crew }, { identify: 'Mission' });" },
      { text: '' },
      { text: 'satellite(() => range$.set(Math.round(mission$.fuel.get() * 4.2)), {' },
      { text: "  identify: 'Compute range'," },
      { text: '});' },
      { text: '' },
      { text: "mission$.fuel.set(100, origin('RefuelButton'));", run: ({ mission }) => mission.refuel() },
      { text: '' },
      { text: '// Below the panel: what Redux DevTools and your agent receive.' },
    ],
  },
];
