/**
 * React list benchmarks in jsdom: Rocket State `<Satellite.Each>` (keyed with
 * `keyExtractor`, and recycled without it) vs Legend-State `<For>` and
 * `<For optimized>` (2.x and v3). Rows render identical markup.
 *
 * CAVEAT: jsdom has no layout, no style recalculation and no paint, and its DOM is
 * much slower than a browser's. These numbers only compare the JavaScript work done
 * by React plus each library. The authoritative React comparison is the real-Chrome
 * krausest reproduction in `benchmarks/krausest/` (see its README).
 *
 * Lists are mounted with `createRoot` + synchronous `act()` (React 19). Except in
 * the mount and unmount cases, mounting happens in `beforeAll` and only the update
 * is measured. State a case needs to start from (a fresh list, a restored item)
 * is prepared in `beforeEach`, outside the measured window. Every case is checked
 * once against the DOM before it is measured.
 */
import { observable as observableV2, type Observable as ObservableV2 } from '@legendapp/state';
import { For as ForV2, useSelector as useSelectorV2 } from '@legendapp/state/react';
import { observable as observableV3, type Observable as ObservableV3 } from '@legendapp/state-v3';
import { For as ForV3, use$ as useV3 } from '@legendapp/state-v3/react';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { test } from 'vitest';
import {
  assertEqual,
  compareLibraries,
  consume as sharedConsume,
  HOOK_HEAVY_RUN,
  SLOW_RUN,
} from './shared/bench';
import { buildRows, type Row } from './shared/data';
import { loadRocketReact, rocketCore, type Pod } from './shared/rocket';

// Rocket State is the built package (see shared/rocket.ts); local bindings keep
// module export getters out of the measured code
const { pod } = rocketCore;
const { Satellite } = await loadRocketReact();
const consume = sharedConsume;

// Tells React that updates are wrapped in `act()` (no warnings, synchronous flush)
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROW_COUNT = 1_000;
const UPDATED_INDEX = 500;

// ---------------------------------------------------------------------------
// Row components: the same markup in every library
// ---------------------------------------------------------------------------

function RowView({ row }: { row: Row }) {
  return (
    <div className="row">
      <span className="id">{row.id}</span>
      <span className="label">{row.label}</span>
    </div>
  );
}

const rowKey = (row: Row) => row.id;
const renderRocketRow = (row$: Pod<Row>) => <RowView row={row$.get()} />;

function LegendRowV2({ item$ }: { item$: ObservableV2<Row> }) {
  return <RowView row={useSelectorV2(item$)} />;
}

function LegendRowV3({ item$ }: { item$: ObservableV3<Row> }) {
  return <RowView row={useV3(item$)} />;
}

// ---------------------------------------------------------------------------
// One "list implementation" per column. Each owns a list of rows and can render it.
// ---------------------------------------------------------------------------

interface ListImplementation {
  name: string;
  create(rows: Row[]): ListState;
}

interface ListState {
  element: React.ReactElement;
  setRows(rows: Row[]): void;
  peekRows(): Row[];
  setLabel(index: number, label: string): void;
  removeAt(index: number): void;
}

function rocketList(keyed: boolean): ListImplementation {
  return {
    name: keyed ? 'rocket-state keyed' : 'rocket-state recycled',
    create(rows) {
      const rows$ = pod<Row[]>(rows);
      const element = keyed ? (
        <Satellite.Each pod={rows$} keyExtractor={rowKey}>
          {renderRocketRow}
        </Satellite.Each>
      ) : (
        <Satellite.Each pod={rows$}>{renderRocketRow}</Satellite.Each>
      );
      return {
        element,
        setRows: (next) => rows$.set(next),
        peekRows: () => rows$.peek(),
        setLabel: (index, label) => rows$[index].label.set(label),
        removeAt(index) {
          const target = rows$.peek()[index];
          rows$.remove((row) => row === target);
        },
      };
    },
  };
}

function legendV2List(optimized: boolean): ListImplementation {
  return {
    name: optimized ? 'legend-state For optimized' : 'legend-state For',
    create(rows) {
      const rows$ = observableV2<Row[]>(rows);
      return {
        element: <ForV2 each={rows$} item={LegendRowV2} optimized={optimized} />,
        setRows: (next) => rows$.set(next),
        peekRows: () => rows$.peek(),
        setLabel: (index, label) => rows$[index].label.set(label),
        removeAt: (index) => void rows$.splice(index, 1),
      };
    },
  };
}

function legendV3List(optimized: boolean): ListImplementation {
  return {
    name: optimized ? 'legend-state-v3 For optimized' : 'legend-state-v3 For',
    create(rows) {
      const rows$ = observableV3<Row[]>(rows);
      return {
        element: <ForV3 each={rows$} item={LegendRowV3} optimized={optimized} />,
        setRows: (next) => rows$.set(next),
        peekRows: () => rows$.peek(),
        setLabel: (index, label) => rows$[index].label.set(label),
        removeAt: (index) => void rows$.splice(index, 1),
      };
    },
  };
}

const IMPLEMENTATIONS: ListImplementation[] = [
  rocketList(true),
  rocketList(false),
  legendV2List(false),
  legendV2List(true),
  legendV3List(false),
  legendV3List(true),
];

// ---------------------------------------------------------------------------
// Mounting helpers
// ---------------------------------------------------------------------------

interface Mounted {
  list: ListState;
  root: Root;
  container: HTMLElement;
}

function mount(implementation: ListImplementation, rows: Row[]): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const list = implementation.create(rows);
  const root = createRoot(container);
  act(() => root.render(list.element));
  return { list, root, container };
}

function unmount(mounted: Mounted): void {
  act(() => mounted.root.unmount());
  mounted.container.remove();
}

function renderedRows(container: HTMLElement): NodeListOf<Element> {
  return container.querySelectorAll('.row');
}

function labelAt(container: HTMLElement, index: number): string | null {
  return renderedRows(container)[index]?.querySelector('.label')?.textContent ?? null;
}

function idAt(container: HTMLElement, index: number): string | null {
  return renderedRows(container)[index]?.querySelector('.id')?.textContent ?? null;
}

/**
 * A benchmark case on an already mounted list: `prepare` runs before each measured
 * call (outside the window), `measure` is the measured action, `verify` checks the
 * DOM after one prepare + measure.
 */
interface MountedCase {
  prepare?(mounted: Mounted): void;
  measure(mounted: Mounted): void;
  verify(mounted: Mounted): void;
}

function buildMountedCases(mountedCase: MountedCase) {
  return IMPLEMENTATIONS.map((implementation) => {
    const check = mount(implementation, buildRows(ROW_COUNT));
    mountedCase.prepare?.(check);
    mountedCase.measure(check);
    mountedCase.verify(check);
    unmount(check);

    let mounted: Mounted | undefined;
    const active = () => {
      if (mounted === undefined) {
        throw new Error('list is not mounted');
      }
      return mounted;
    };
    return {
      name: implementation.name,
      options: {
        beforeAll() {
          mounted = mount(implementation, buildRows(ROW_COUNT));
        },
        afterAll() {
          unmount(active());
          mounted = undefined;
        },
        beforeEach:
          mountedCase.prepare === undefined ? undefined : () => mountedCase.prepare?.(active()),
      },
      fn() {
        mountedCase.measure(active());
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

test('mount a 1,000-item list', async ({ bench }) => {
  const cases = IMPLEMENTATIONS.map((implementation) => {
    const check = mount(implementation, buildRows(ROW_COUNT));
    assertEqual(
      renderedRows(check.container).length,
      ROW_COUNT,
      `${implementation.name} mounted rows`,
    );
    unmount(check);

    let rows: Row[] = [];
    let mounted: Mounted | undefined;
    return {
      name: implementation.name,
      options: {
        beforeEach() {
          rows = buildRows(ROW_COUNT);
        },
        afterEach() {
          if (mounted !== undefined) {
            unmount(mounted);
            mounted = undefined;
          }
        },
      },
      fn() {
        mounted = mount(implementation, rows);
        consume(mounted.container.firstChild);
      },
    };
  });
  await compareLibraries(bench, cases, SLOW_RUN, 0);
});

test('update one field of one item in a mounted 1,000-item list', async ({ bench }) => {
  let counter = 0;
  const cases = buildMountedCases({
    measure({ list }) {
      counter += 1;
      act(() => list.setLabel(UPDATED_INDEX, `updated ${counter}`));
    },
    verify({ container }) {
      assertEqual(labelAt(container, UPDATED_INDEX), `updated ${counter}`, 'updated label');
      assertEqual(renderedRows(container).length, ROW_COUNT, 'row count after update');
    },
  });
  await compareLibraries(bench, cases, SLOW_RUN, 1);
});

test('replace all 1,000 items of a mounted list (new ids)', async ({ bench }) => {
  let nextRows: Row[] = [];
  const cases = buildMountedCases({
    prepare() {
      nextRows = buildRows(ROW_COUNT);
    },
    measure({ list }) {
      act(() => list.setRows(nextRows));
    },
    verify({ container }) {
      assertEqual(idAt(container, 0), String(nextRows[0].id), 'first id after replace');
      assertEqual(
        idAt(container, ROW_COUNT - 1),
        String(nextRows[ROW_COUNT - 1].id),
        'last id after replace',
      );
    },
  });
  await compareLibraries(bench, cases, SLOW_RUN, 2);
});

test('swap two items (index 1 and 998) in a mounted 1,000-item list', async ({ bench }) => {
  const cases = buildMountedCases({
    measure({ list }) {
      const rows = list.peekRows().slice();
      const second = rows[1];
      rows[1] = rows[998];
      rows[998] = second;
      act(() => list.setRows(rows));
    },
    verify({ container, list }) {
      const rows = list.peekRows();
      assertEqual(idAt(container, 1), String(rows[1].id), 'row 1 after swap');
      assertEqual(idAt(container, 998), String(rows[998].id), 'row 998 after swap');
      assertEqual(rows[1].id > rows[998].id, true, 'rows were swapped');
    },
  });
  await compareLibraries(bench, cases, SLOW_RUN, 3);
});

test('remove one item (index 500) from a mounted 1,000-item list', async ({ bench }) => {
  // Every measured removal starts from the same 1,000 rows: `prepare` puts the full
  // list back (a copy, because Legend's `splice` mutates the array it holds)
  const fullLists = new WeakMap<ListState, Row[]>();
  let expectedId = '';
  const cases = buildMountedCases({
    prepare({ list }) {
      let full = fullLists.get(list);
      if (full === undefined) {
        full = list.peekRows().slice();
        fullLists.set(list, full);
      }
      const restored = full.slice();
      act(() => list.setRows(restored));
      expectedId = String(full[UPDATED_INDEX + 1].id);
    },
    measure({ list }) {
      act(() => list.removeAt(UPDATED_INDEX));
    },
    verify({ container }) {
      assertEqual(renderedRows(container).length, ROW_COUNT - 1, 'row count after remove');
      assertEqual(idAt(container, UPDATED_INDEX), expectedId, 'row after the removed one');
    },
  });
  await compareLibraries(bench, cases, HOOK_HEAVY_RUN, 4);
});

test('unmount a 1,000-item list', async ({ bench }) => {
  const cases = IMPLEMENTATIONS.map((implementation) => {
    let mounted: Mounted | undefined;
    return {
      name: implementation.name,
      options: {
        beforeEach() {
          mounted = mount(implementation, buildRows(ROW_COUNT));
        },
      },
      fn() {
        if (mounted === undefined) {
          throw new Error('list is not mounted');
        }
        unmount(mounted);
        consume(mounted.container.childNodes.length);
        mounted = undefined;
      },
    };
  });
  for (const implementation of IMPLEMENTATIONS) {
    const check = mount(implementation, buildRows(ROW_COUNT));
    unmount(check);
    assertEqual(
      check.container.childNodes.length,
      0,
      `${implementation.name} unmounted container is empty`,
    );
  }
  await compareLibraries(bench, cases, HOOK_HEAVY_RUN, 5);
});
