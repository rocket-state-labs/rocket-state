// The nine duration benchmarks and the memory benchmarks of the krausest
// js-framework-benchmark, with the steps, warm-ups and CPU throttling factors of the
// official runner as it stands (webdriver-ts/src/benchmarksCommon.ts and
// benchmarksPuppeteer.ts, read on 2026-11-23). `extraRuns` is the official
// `additionalNumberOfRuns`.
//
// Two memory benchmarks (23 and 26) are switched off in the official runner today;
// they are kept here, marked `official: false`, because Legend-State's "fast" page
// still shows them.
//
// Every step states the DOM it must produce (`expect`), which serves both to wait
// for unmeasured steps and to verify that the measured action really did its work.
// Row ids are predictable because every sample runs on a freshly loaded page.

const labelLink = (row) => `tbody > tr:nth-of-type(${row}) > td:nth-of-type(2) > a`;
const removeLink = (row) => `tbody > tr:nth-of-type(${row}) > td:nth-of-type(3) > a`;
const id = (row, text) => ({ row, col: 1, text });

async function runThenClear(ctx, times) {
  for (let round = 1; round <= times; round += 1) {
    await ctx.step('#run', { rows: 1000, cells: [id(1000, String(round * 1000))] });
    await ctx.step('#clear', { rows: 0 });
  }
}

export const DURATION_BENCHMARKS = [
  {
    id: '01_run1k',
    name: 'create rows',
    throttle: 1,
    async prepare(ctx) {
      await runThenClear(ctx, 5);
    },
    selector: '#run',
    expect: () => ({ rows: 1000, cells: [id(1, '5001'), id(1000, '6000')] }),
  },
  {
    id: '02_replace1k',
    name: 'replace all rows',
    throttle: 1,
    async prepare(ctx) {
      for (let round = 0; round < 5; round += 1) {
        await ctx.step('#run', { rows: 1000, cells: [id(1, String(round * 1000 + 1))] });
      }
    },
    selector: '#run',
    expect: () => ({ rows: 1000, cells: [id(1, '5001'), id(1000, '6000')] }),
  },
  {
    id: '03_update10th1k',
    name: 'partial update',
    throttle: 4,
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      ctx.labels = {
        first: await ctx.cellText(1, 2),
        second: await ctx.cellText(2, 2),
        last: await ctx.cellText(991, 2),
      };
      for (let round = 1; round <= 3; round += 1) {
        await ctx.step('#update', {
          cells: [{ row: 1, col: 2, text: ctx.labels.first + ' !!!'.repeat(round) }],
        });
      }
    },
    selector: '#update',
    expect: (ctx) => ({
      rows: 1000,
      cells: [
        { row: 1, col: 2, text: ctx.labels.first + ' !!!'.repeat(4) },
        { row: 991, col: 2, text: ctx.labels.last + ' !!!'.repeat(4) },
        { row: 2, col: 2, text: ctx.labels.second },
      ],
    }),
  },
  {
    id: '04_select1k',
    name: 'select row',
    throttle: 4,
    extraRuns: 10,
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      await ctx.step(labelLink(5), { selectedRows: [5], dangerCount: 1 });
    },
    selector: labelLink(2),
    expect: () => ({ rows: 1000, selectedRows: [2], dangerCount: 1 }),
  },
  {
    id: '05_swap1k',
    name: 'swap rows',
    throttle: 4,
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      for (let round = 1; round <= 6; round += 1) {
        const swapped = round % 2 === 1;
        await ctx.step('#swaprows', {
          cells: [id(2, swapped ? '999' : '2'), id(999, swapped ? '2' : '999')],
        });
      }
    },
    selector: '#swaprows',
    // After six warm-up swaps the rows are back in place; the seventh swaps them
    expect: () => ({ rows: 1000, cells: [id(2, '999'), id(999, '2')] }),
  },
  {
    id: '06_remove-one-1k',
    name: 'remove row',
    throttle: 2,
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      let rows = 1000;
      for (const row of [9, 8, 7, 6, 5]) {
        rows -= 1;
        // Rows 5..9 (ids 5..9) are gone, so the row at that position is now id 10
        await ctx.step(removeLink(row), { rows, cells: [id(row, '10')] });
      }
      // One more, as the official runner does: row 6 (id 11) goes, id 12 moves up
      await ctx.step(removeLink(6), { rows: 994, cells: [id(5, '10'), id(6, '12')] });
    },
    selector: removeLink(4),
    expect: () => ({ rows: 993, cells: [id(3, '3'), id(4, '10'), id(5, '12')] }),
  },
  {
    id: '07_create10k',
    name: 'create many rows',
    throttle: 1,
    async prepare(ctx) {
      await runThenClear(ctx, 5);
    },
    selector: '#runlots',
    expect: () => ({ rows: 10000, cells: [id(1, '5001'), id(10000, '15000')] }),
  },
  {
    id: '08_append1k',
    name: 'append rows to large table',
    throttle: 1,
    async prepare(ctx) {
      // Warm-up happens before the 1,000-row init (appending is not repeatable on a fixed size)
      await runThenClear(ctx, 5);
      await ctx.step('#run', { rows: 1000, cells: [id(1000, '6000')] });
    },
    selector: '#add',
    expect: () => ({
      rows: 2000,
      cells: [id(1000, '6000'), id(1001, '6001'), id(2000, '7000')],
    }),
  },
  {
    id: '09_clear1k',
    name: 'clear rows',
    throttle: 4,
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      for (let round = 1; round <= 5; round += 1) {
        await ctx.step('#clear', { rows: 0 });
        await ctx.step('#run', { rows: 1000, cells: [id(1, String(round * 1000 + 1))] });
      }
    },
    selector: '#clear',
    expect: () => ({ rows: 0 }),
  },
];

export const MEMORY_BENCHMARKS = [
  {
    id: '21_ready-memory',
    name: 'ready memory',
    async prepare() {},
    expect: { rows: 0 },
  },
  {
    id: '22_run-memory',
    name: 'run memory',
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
    },
    expect: { rows: 1000, cells: [id(1000, '1000')] },
  },
  {
    id: '23_update5-memory',
    official: false,
    name: 'update every 10th row for 1k rows (5 cycles)',
    async prepare(ctx) {
      await ctx.step('#run', { rows: 1000 });
      const firstLabel = await ctx.cellText(1, 2);
      for (let round = 1; round <= 5; round += 1) {
        await ctx.step('#update', {
          cells: [{ row: 1, col: 2, text: firstLabel + ' !!!'.repeat(round) }],
        });
      }
    },
    expect: { rows: 1000 },
  },
  {
    id: '25_run-clear-memory',
    name: 'creating/clearing 1k rows (5 cycles)',
    async prepare(ctx) {
      await runThenClear(ctx, 5);
    },
    expect: { rows: 0 },
  },
  {
    id: '26_run-10k-memory',
    official: false,
    name: 'run memory 10k',
    async prepare(ctx) {
      await ctx.step('#runlots', { rows: 10000 });
    },
    expect: { rows: 10000, cells: [id(10000, '10000')] },
  },
];

/**
 * Runs in the page: does the DOM match `expect`? Returns `''` when it does, or a
 * description of the first mismatch.
 */
export function domMismatch(expect) {
  const rows = document.querySelectorAll('tbody > tr');
  if (expect.rows !== undefined && rows.length !== expect.rows) {
    return `expected ${expect.rows} rows, found ${rows.length}`;
  }
  for (const cell of expect.cells ?? []) {
    const row = rows[cell.row - 1];
    const text = row?.children[cell.col - 1]?.textContent;
    if (text !== cell.text) {
      return `row ${cell.row} column ${cell.col}: expected "${cell.text}", found "${text}"`;
    }
  }
  for (const selectedRow of expect.selectedRows ?? []) {
    const className = rows[selectedRow - 1]?.className;
    if (className !== 'danger') {
      return `row ${selectedRow}: expected class "danger", found "${className}"`;
    }
  }
  if (expect.dangerCount !== undefined) {
    const dangerCount = document.querySelectorAll('tbody > tr.danger').length;
    if (dangerCount !== expect.dangerCount) {
      return `expected ${expect.dangerCount} selected row(s), found ${dangerCount}`;
    }
  }
  return '';
}
