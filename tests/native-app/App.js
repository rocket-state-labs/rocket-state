/**
 * The screen of the React Native check. It runs the engine checks (`engineChecks.js`),
 * then the checks that need React Native's renderer (the hooks and components of
 * `rocket-state/react`), shows how each went, and, when `EXPO_PUBLIC_REPORT_URL` is set,
 * sends the results there (`check.mjs --device` waits for them).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { launchPods, liftoff, origin, persist, pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import {
  Satellite,
  useAsyncPod,
  usePod,
  useReducerPod,
  usePodValue,
  useSatellite,
  useSyncedPod,
} from 'rocket-state/react';
import { describeEngine, runEngineChecks } from './engineChecks';

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Long enough for React Native to render and commit what a write caused. */
const untilRendered = () => wait(120);

function expectEqual(actual, expected, what) {
  const actualText = JSON.stringify(actual);
  const expectedText = JSON.stringify(expected);
  if (actualText !== expectedText) {
    throw new Error(`${what}: expected ${expectedText}, got ${actualText}`);
  }
}

// ---- pods and records the components under test write to -----------------------------
const count$ = pod(0);
const rows$ = pod([
  { id: 1, label: 'one' },
  { id: 2, label: 'two' },
  { id: 3, label: 'three' },
]);

/** What the components rendered and did, for the checks to read. */
const seen = {
  usePodValues: [],
  satelliteValues: [],
  rowLabels: {},
  rowRenders: {},
  mountedRows: new Set(),
  localPod: undefined,
  localValues: [],
  satelliteEffectValues: [],
  syncedValues: [],
  setParentValue: undefined,
  reducerPod: undefined,
  reducerValues: [],
  asyncPod: undefined,
};

function CountReader() {
  const count = usePodValue(count$);
  seen.usePodValues.push(count);
  return <Text>{count}</Text>;
}

function RowMount({ id, children }) {
  useEffect(() => {
    seen.mountedRows.add(id);
    return () => {
      seen.mountedRows.delete(id);
    };
  }, [id]);
  return children;
}

function renderRow(row$) {
  const id = row$.id.get();
  const label = row$.label.get();
  seen.rowLabels[id] = label;
  seen.rowRenders[id] = (seen.rowRenders[id] ?? 0) + 1;
  return (
    <RowMount id={id}>
      <Text>{label}</Text>
    </RowMount>
  );
}

function LocalState() {
  const local$ = usePod({ steps: 0 });
  seen.localPod = local$;
  const steps = usePodValue(local$.steps);
  seen.localValues.push(steps);
  useSatellite(() => {
    seen.satelliteEffectValues.push(local$.steps.get());
  });
  return <Text>{steps}</Text>;
}

function SyncedChild({ value }) {
  const value$ = useSyncedPod(value);
  useSatellite(() => {
    seen.syncedValues.push(value$.get());
  });
  return null;
}

function SyncedParent() {
  const [value, setValue] = useState('first');
  seen.setParentValue = setValue;
  return <SyncedChild value={value} />;
}

function LocalReducer() {
  const counter$ = useReducerPod(
    (state, action) => (action.type === 'add' ? { total: state.total + action.payload } : state),
    { total: 0 },
  );
  seen.reducerPod = counter$;
  seen.reducerValues.push(usePodValue(counter$.total));
  return null;
}

function LocalAsync() {
  const greeting$ = useAsyncPod(
    async (name) => {
      await wait(10);
      return `Hello ${name}`;
    },
    { initialArgs: ['Hermes'] },
  );
  seen.asyncPod = greeting$;
  return <Text>{usePodValue(greeting$.data) ?? '...'}</Text>;
}

function ComponentsUnderTest() {
  return (
    <View>
      <CountReader />
      <Satellite>
        {() => {
          const count = count$.get();
          seen.satelliteValues.push(count);
          return <Text>{count}</Text>;
        }}
      </Satellite>
      <Satellite.Each pod={rows$} keyExtractor={(row) => row.id}>
        {renderRow}
      </Satellite.Each>
      <LocalState />
      <SyncedParent />
      <LocalReducer />
      <LocalAsync />
    </View>
  );
}

/** Checks that need the components above to be on screen. */
const RENDERER_CHECKS = [
  [
    'usePodValue() and <Satellite> render a pod and render again when it is written',
    async () => {
      await untilRendered();
      count$.set(1);
      await untilRendered();
      launchPods(() => {
        count$.set(2);
        count$.set(3);
      });
      await untilRendered();
      expectEqual(seen.usePodValues, [0, 1, 3], 'values usePodValue() rendered');
      expectEqual(seen.satelliteValues, [0, 1, 3], 'values <Satellite> rendered');
    },
  ],
  [
    '<Satellite.Each> renders one row per item and only the row whose item changed again',
    async () => {
      expectEqual(seen.rowLabels, { 1: 'one', 2: 'two', 3: 'three' }, 'rows rendered');
      expectEqual([...seen.mountedRows].sort(), [1, 2, 3], 'rows mounted');
      rows$[1].label.set('TWO');
      await untilRendered();
      expectEqual(seen.rowLabels[2], 'TWO', 'the changed row');
      expectEqual(seen.rowRenders, { 1: 1, 2: 2, 3: 1 }, 'renders per row');
    },
  ],
  [
    '<Satellite.Each> adds, removes and reorders rows with the list',
    async () => {
      rows$.push({ id: 4, label: 'four' });
      await untilRendered();
      rows$.remove((row) => row.id === 1);
      await untilRendered();
      expectEqual([...seen.mountedRows].sort(), [2, 3, 4], 'rows mounted after push and remove');
      rows$.set(rows$.peek().slice().reverse());
      await untilRendered();
      expectEqual([...seen.mountedRows].sort(), [2, 3, 4], 'rows mounted after a reverse');
      expectEqual(seen.rowRenders[3], 1, 'renders of a row that only moved');
      rows$.set([]);
      await untilRendered();
      expectEqual([...seen.mountedRows], [], 'rows mounted after the list was emptied');
    },
  ],
  [
    'usePod() and useSatellite() belong to their component',
    async () => {
      seen.localPod.steps.set(5);
      await untilRendered();
      expectEqual(seen.localValues, [0, 5], 'values the component rendered');
      expectEqual(seen.satelliteEffectValues, [0, 5], 'values useSatellite() saw');
    },
  ],
  [
    'useSyncedPod() carries a value React owns into a pod',
    async () => {
      seen.setParentValue('second');
      await untilRendered();
      expectEqual(seen.syncedValues, ['first', 'second'], 'values read from the synced pod');
    },
  ],
  [
    'useReducerPod() dispatches and renders the new state',
    async () => {
      seen.reducerPod.dispatch((type) => ({ type: type.add, payload: 4 }));
      await untilRendered();
      expectEqual(seen.reducerValues, [0, 4], 'totals rendered');
    },
  ],
  [
    'useAsyncPod() fetches when its component mounts',
    async () => {
      await liftoff(seen.asyncPod.isReady);
      expectEqual(seen.asyncPod.data.get(), 'Hello Hermes', 'data');
    },
  ],
  [
    "a persisted pod loads what another pod saved in the device's AsyncStorage",
    async () => {
      const key = `rocket-state-check-${Date.now()}`;
      const first$ = pod({ theme: 'light' }, { persist: persist({ key, storage: AsyncStorage }) });
      await liftoff(first$.isHydrated);
      first$.theme.set('dark');
      await wait(200);
      const second$ = pod({ theme: 'light' }, { persist: persist({ key, storage: AsyncStorage }) });
      await liftoff(second$.isHydrated);
      expectEqual(second$.theme.get(), 'dark', 'value loaded by the second pod');
      await AsyncStorage.removeItem(key);
    },
  ],
];

/** Asks the MCP server on the developer's machine for one tool's result, as a model would. */
async function callMcpTool(port, name, toolArguments) {
  const response = await fetch(`http://localhost:${port}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: toolArguments },
    }),
  });
  return (await response.json()).result.structuredContent;
}

/**
 * React Native has no Redux DevTools extension; the MCP server is its way to see the
 * state. Only checked when `check.mjs --device` started one and said where it is.
 */
const MCP_CHECKS =
  process.env.EXPO_PUBLIC_MCP_PORT === undefined
    ? []
    : [
        [
          'the DevTools bridge reports to the MCP server, and the server shows what it reported',
          async () => {
            const port = Number(process.env.EXPO_PUBLIC_MCP_PORT);
            rocketStateReduxDevTools.enable({ name: 'Native check', mcp: { port } });
            try {
              const nativeCart$ = pod({ items: 0 }, { identify: 'NativeCart' });
              nativeCart$.items.set(2, origin('NativeButton'));
              const waited = await callMcpTool(port, 'wait_for_event', {
                since: '0-0',
                match: 'NativeCart',
                timeoutMs: 10000,
              });
              expectEqual(waited.timedOut, false, 'the report arrived');
              expectEqual(
                waited.events.map((event) => [event.type, event.origin]),
                [['pod/NativeCart', 'NativeButton']],
                'the event the server holds',
              );
              const state = await callMcpTool(port, 'get_state', { path: 'NativeCart' });
              expectEqual(state.state, { items: 2 }, 'the state the server holds');
            } finally {
              rocketStateReduxDevTools.disable();
            }
          },
        ],
      ];

async function sendReport(report) {
  const reportUrl = process.env.EXPO_PUBLIC_REPORT_URL;
  if (reportUrl === undefined || reportUrl === '') {
    return;
  }
  try {
    await fetch(reportUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
  } catch {
    // Nobody is listening: the screen shows the results all the same
  }
}

export default function App() {
  const [results, setResults] = useState(undefined);

  useEffect(() => {
    let isCurrent = true;
    runEngineChecks([...RENDERER_CHECKS, ...MCP_CHECKS]).then((checkResults) => {
      if (isCurrent) {
        setResults(checkResults);
        sendReport({ engine: describeEngine(), results: checkResults });
      }
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const passedCount = results?.filter((result) => result.passed).length ?? 0;
  const hasFailure = results !== undefined && passedCount < results.length;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <Text style={styles.title}>Rocket State on React Native</Text>
      <Text style={styles.engine}>{describeEngine()}</Text>
      <Text style={[styles.summary, hasFailure ? styles.failed : styles.passed]} testID="summary">
        {results === undefined
          ? 'Running the checks...'
          : `${passedCount} of ${results.length} checks passed`}
      </Text>
      <ScrollView>
        {results?.map((result) => (
          <Text key={result.name} style={result.passed ? styles.row : styles.failedRow}>
            {result.passed ? 'pass' : 'FAIL'} {result.name}
            {result.detail === '' ? '' : `\n     ${result.detail}`}
          </Text>
        ))}
        <ComponentsUnderTest />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff', padding: 16 },
  title: { fontSize: 20, fontWeight: '600', marginTop: 48, marginHorizontal: 16 },
  engine: { fontSize: 12, color: '#555555', marginHorizontal: 16, marginTop: 4 },
  summary: { fontSize: 18, fontWeight: '600', margin: 16 },
  passed: { color: '#1a7f37' },
  failed: { color: '#cf222e' },
  row: { fontSize: 12, marginHorizontal: 16, marginBottom: 6, color: '#222222' },
  failedRow: { fontSize: 12, marginHorizontal: 16, marginBottom: 6, color: '#cf222e' },
});
