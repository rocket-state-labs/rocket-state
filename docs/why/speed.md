---
title: Speed, memory and startup
description: Nineteen measurements of Rocket State against eight state libraries, in real Chrome, with the method and the raw report.
---

# Speed, memory and startup

<p class="lede">Rocket State and eight other state libraries, each building the same app, measured nineteen ways in real Chrome. Every result is on this page, and you can run all of it on your own machine.</p>

<BenchHeadline />

Each chart is a race: every bar grows at one speed and stops at its measured figure, so the shortest bar finishes first. Lower is better everywhere. Beside each library is how much more it took than Rocket State; green rows are tied, 1% apart or less.

## Updating what is on screen {#updating}

What a running app does all day: one thing changes, and the screen should follow with as little work as possible.

<BenchRaces :tests="[
  ['04_select1k', 'Select one row of 1,000'],
  ['03_update10th1k', 'Update every 10th row of 1,000'],
  ['05_swap1k', 'Swap two rows of 1,000'],
  ['06_remove-one-1k', 'Remove one row of 1,000'],
]" />

## Creating and clearing {#creating}

Most libraries subscribe every row to the store, one row at a time. Rocket State's rows do not subscribe at all: their list listens for them, so a thousand rows appear and disappear without a single subscription being made or dropped.

<BenchRaces :tests="[
  ['01_run1k', 'Create 1,000 rows'],
  ['07_create10k', 'Create 10,000 rows'],
  ['02_replace1k', 'Replace all 1,000 rows'],
  ['08_append1k', 'Append 1,000 rows to 1,000'],
  ['09_clear1k', 'Clear 1,000 rows'],
]" />

## Memory {#memory}

<BenchRaces :tests="[
  ['22_run-memory', 'With 1,000 rows on screen'],
  ['26_run-10k-memory', 'With 10,000 rows on screen'],
  ['23_update5-memory', 'After updating every 10th row, five times'],
  ['25_run-clear-memory', 'After creating and clearing 1,000 rows, five times'],
  ['21_ready-memory', 'When the page is ready, before any row'],
]" />

## Startup {#startup}

Startup in this benchmark is mostly a count of bytes: two of the five figures follow the size of the bundle and nothing else, and the two that measure the library running are level within the noise. Under each chart where a smaller library is ahead is why that is small, and what Rocket State's bytes buy instead.

<BenchRaces :tests="[
  ['32_startup-bt', 'Script bootup time'],
  ['33_startup-mainthreadcost', 'Main thread work'],
  ['31_startup-ci', 'Consistently interactive'],
  ['43_first-paint', 'First paint'],
  ['34_startup-totalbytes', 'Total weight of the app'],
]" />

## Run it yourself {#run-it}

```sh
git clone https://github.com/rocket-state-labs/rocket-state.git && cd rocket-state
pnpm install
pnpm bench:report
```

That builds the library, builds the benchmark apps, drives Chrome through every test and regenerates the report. The apps are in `benchmarks/krausest/apps/`, one short file each, so you can check that every library is used the way its own documentation recommends.

::: details How it was measured

- **The app** is the table from the [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark), which Legend-State publishes its own results from. Every library renders identical HTML and performs identical operations. Where that project has an official app for a library, that app is used.
- **The rules are that project's own**, read from its runner: which operations, how they are warmed up, how much the CPU is slowed for each (four times for the small updates and for clearing, twice for removing a row, not at all for the rest), and how its server sends the files.
- **The browser** is real Chrome. An operation is timed from the click to the end of the frame it produced, read from Chrome's performance trace, not from a JavaScript timer.
- **<BenchSampleCount /> samples** of every timed operation for every library, each on a freshly loaded page, in one session on one machine, with the libraries taking turns. The official runner takes fifteen; more samples tell a small real difference from noise.
- **Recoil** is archived and does not run on React 19, so its app alone is bundled with React 18.3.1.
- **A difference of 1% or less counts as a tie**, in either direction.

Absolute numbers depend on the machine. Compare the bars with each other, not with numbers published elsewhere.

:::

Every pairing with its confidence interval, the micro-benchmarks and the machine it ran on are in [the full benchmark report](/why/report).

<p class="next">Next <a href="/why/bundle-size">Bundle size</a></p>
