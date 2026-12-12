<script setup lang="ts">
/**
 * One benchmark as a race. Every bar grows at the same speed, like a stopwatch
 * running for each library, and stops at what was measured: so Rocket State's,
 * the shortest, stops first, and its row lights up while the others are still
 * going. The numbers count up with the bars and end on the measured values.
 *
 * The race runs once, the first time `isRunning` is true: when the table's slide
 * has come to rest in front of the reader. Coming back to a slide does not run
 * it again. What does come back, every few seconds while the table is on show
 * (`isOnShow`), is the light across Rocket State's row: often enough to be seen,
 * seldom enough to be lived with.
 *
 * With `isInstant` (a reader who asked for less motion) or `startsFinished` (a
 * reader back on the page) the table is simply the finished table.
 *
 * A library the report calls level with Rocket State (`Contender.isTied`) has a
 * green row that says "tie". In such a table Rocket State's row is one of the
 * tied rows: green too, with a green "tie" pill in place of "fastest".
 */
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import RocketMark from '../RocketMark.vue';
import { formatExtra, formatValue } from './benchTables';
import type { BenchTable, Contender } from './benchTables';
import { LOGO_SIZES } from '../../components/logoSizes';

const props = defineProps<{
  table: BenchTable;
  isRunning: boolean;
  /** The table is in front of the reader: its slide is the one showing, on screen, in a visible tab. */
  isOnShow: boolean;
  isInstant: boolean;
  startsFinished: boolean;
  /** Milliseconds after `isRunning` before this table's race starts, so the tables go in turn. */
  startsAfter: number;
}>();

/** The longest bar takes this long; every other bar stops when it reaches its own length. */
const RACE_MILLISECONDS = 1500;

/** The light crosses Rocket State's row again this often while the table is on show. */
const HIGHLIGHT_EVERY_MILLISECONDS = 6500;

/** What a tied row says, and what Rocket State's pill says in a table with a tie. */
const TIE_WORD = 'tie';

/**
 * In a table with a tie, Rocket State's row turns green with the rows it is tied
 * with. With `false` its row stays orange and its green "tie" pill alone says so.
 */
const OUR_ROW_TURNS_GREEN_IN_A_TIE = true;

/**
 * How far the race has run: 0 at the start, 1 when the longest bar is done. A
 * page that never runs a script (and the page as the server writes it) shows the
 * finished table, so it starts at 1 and is wound back when the table is mounted.
 */
const progress = ref(1);
/** The table is there without having raced: nothing flares or pops as it appears. */
const isStill = ref(true);
/** Goes up each time the light crosses Rocket State's row; 0 is "not yet". */
const highlightCount = ref(0);
let hasRaced = false;
let frameHandle = 0;
let startTimer: ReturnType<typeof setTimeout> | undefined;
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

function highlightAgainLater(): void {
  clearTimeout(highlightTimer);
  if (!props.isOnShow || props.isInstant || progress.value < 1) {
    return;
  }
  highlightTimer = setTimeout(
    () => {
      highlightCount.value += 1;
      highlightAgainLater();
    },
    // The tables of a slide take their turn, as they did in the race
    HIGHLIGHT_EVERY_MILLISECONDS + (highlightCount.value === 0 ? props.startsAfter : 0),
  );
}

function race(): void {
  const startedAt = performance.now();
  const onFrame = (time: number): void => {
    progress.value = Math.min(1, (time - startedAt) / RACE_MILLISECONDS);
    if (progress.value < 1) {
      frameHandle = requestAnimationFrame(onFrame);
      return;
    }
    highlightAgainLater();
  };
  frameHandle = requestAnimationFrame(onFrame);
}

function startRace(): void {
  if (hasRaced || props.isInstant) {
    return;
  }
  hasRaced = true;
  isStill.value = false;
  startTimer = setTimeout(race, props.startsAfter);
}

onMounted(() => {
  if (props.isInstant || props.startsFinished) {
    hasRaced = true;
    highlightAgainLater();
    return;
  }
  progress.value = 0;
  if (props.isRunning) {
    startRace();
  }
});

watch(
  () => props.isRunning,
  (shouldRun) => {
    if (shouldRun) {
      startRace();
    }
  },
);

watch(() => props.isOnShow, highlightAgainLater);

// Known only once the page is in a browser: the reader asked for less motion
watch(
  () => props.isInstant,
  (isInstant) => {
    if (isInstant) {
      cancelAnimationFrame(frameHandle);
      clearTimeout(startTimer);
      clearTimeout(highlightTimer);
      hasRaced = true;
      isStill.value = true;
      progress.value = 1;
    }
  },
);

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  clearTimeout(startTimer);
  clearTimeout(highlightTimer);
});

/** The last column: Rocket State's pill, "tie", or how much more than Rocket State the library took. */
function extraLabel(contender: Contender): string {
  if (contender.isRocket) {
    return props.table.hasTie ? TIE_WORD : props.table.bestWord;
  }
  if (contender.isTied) {
    return TIE_WORD;
  }
  // One that took less shows its figure, which says it
  if (contender.extra < 0) {
    return '';
  }
  return formatExtra(contender.extra);
}

const rows = computed(() =>
  props.table.contenders.map((contender) => {
    const share = contender.value / props.table.longest;
    const reached = Math.min(share, progress.value);
    const isOurRowInTie = contender.isRocket && props.table.hasTie;
    return {
      contender,
      barWidth: `${(reached * 100).toFixed(2)}%`,
      shownValue: formatValue(reached * props.table.longest),
      isDone: progress.value >= share,
      isTiedRow: contender.isTied || (isOurRowInTie && OUR_ROW_TURNS_GREEN_IN_A_TIE),
      hasTieBadge: isOurRowInTie,
      extraLabel: extraLabel(contender),
    };
  }),
);
</script>

<template>
  <article class="rs-race" :class="{ 'is-still': isStill }">
    <header class="rs-race-head">
      <h3>{{ table.title }}</h3>
      <span class="rs-race-unit">
        {{ table.unit }}<template v-if="table.cpuSlowdown > 1">, CPU slowed {{ table.cpuSlowdown }}×</template>
      </span>
    </header>
    <ol class="rs-race-rows">
      <li
        v-for="row in rows"
        :key="row.contender.id"
        class="rs-race-row"
        :class="{ 'is-rocket': row.contender.isRocket, 'is-tied': row.isTiedRow, 'is-done': row.isDone }"
      >
        <span class="rs-race-logo">
          <RocketMark v-if="row.contender.isRocket" :plays-launch="false" />
          <img
            v-else-if="row.contender.logo"
            :src="withBase(row.contender.logo)"
            :width="LOGO_SIZES[row.contender.logo]?.[0]"
            :height="LOGO_SIZES[row.contender.logo]?.[1]"
            :class="`is-${row.contender.id}`"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </span>
        <span class="rs-race-name">{{ row.contender.name }}</span>
        <span class="rs-race-track"><i :style="{ width: row.barWidth }" /></span>
        <span class="rs-race-value">{{ row.shownValue }}</span>
        <span
          class="rs-race-extra"
          :class="{ 'is-empty': row.extraLabel === '', 'is-tie-badge': row.hasTieBadge }"
        >{{ row.extraLabel }}</span>
        <i
          v-if="row.contender.isRocket && row.isDone && (!isStill || highlightCount > 0)"
          :key="highlightCount"
          class="rs-race-flare"
          aria-hidden="true"
        />
      </li>
    </ol>
  </article>
</template>

<style scoped>
.rs-race {
  min-width: 0;
  padding: 12px 12px 10px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.04),
    0 14px 30px -18px rgba(22, 24, 28, 0.22);
  text-align: left;
}

.dark .rs-race {
  box-shadow: 0 14px 30px -18px rgba(0, 0, 0, 0.8);
}

.rs-race-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 0 4px 9px;
}

.rs-race h3 {
  margin: 0;
  font-family: var(--rs-font-display);
  font-size: 15.5px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--rs-text);
}

.rs-race-unit {
  flex: none;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-race-rows {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-race-row {
  position: relative;
  display: grid;
  grid-template-columns: 18px var(--rs-race-name, 96px) minmax(0, 1fr) 42px 54px;
  align-items: center;
  gap: 8px;
  height: 21px;
  margin: 0;
  padding: 0 4px;
  border-radius: 7px;
  font-size: 12.5px;
  line-height: 1;
  color: var(--rs-text-muted);
  overflow: hidden;
}

.rs-race-logo {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
}

.rs-race-logo img {
  display: block;
  /* The tag's size is the file's, for its shape: the box below decides how large it is drawn */
  width: auto;
  height: auto;
  max-width: 16px;
  max-height: 16px;
  object-fit: contain;
}

/* Two of the logos are dark on a clear background: on the dark page they get an edge of light */
.dark .rs-race-logo img.is-zustand,
.dark .rs-race-logo img.is-valtio {
  filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.7));
}

.rs-race-logo :deep(.rs-mark) {
  display: block;
  width: 20px;
  height: auto;
  overflow: visible;
}

.rs-race-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-race-track {
  display: block;
  height: 6px;
  border-radius: 999px;
  background: var(--rs-paper-tint);
}

.rs-race-track i {
  display: block;
  height: 100%;
  min-width: 3px;
  border-radius: 999px;
  background: var(--rs-text-ghost);
  opacity: 0.55;
}

.rs-race-value,
.rs-race-extra {
  font-family: var(--rs-font-mono);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.rs-race-value {
  font-size: 11.5px;
  color: var(--rs-text);
}

/* How much more than Rocket State: it is known when the library's own bar has stopped */
.rs-race-extra {
  font-size: 10.5px;
  color: var(--rs-text-faint);
  opacity: 0;
  transform: translateX(-4px);
  transition:
    opacity 0.3s ease,
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-race-row.is-done .rs-race-extra {
  opacity: 1;
  transform: none;
}

/* ------------------------------------------------------------ Rocket State */

.rs-race-row.is-rocket {
  height: 27px;
  margin-bottom: 3px;
  background: var(--rs-orange-soft);
  box-shadow: inset 0 0 0 1px rgba(246, 130, 31, 0.42);
  color: var(--rs-text);
  font-weight: 600;
}

.rs-race-row.is-rocket .rs-race-track {
  height: 8px;
  background: rgba(246, 130, 31, 0.16);
}

.rs-race-row.is-rocket .rs-race-track i {
  background: linear-gradient(90deg, var(--rs-orange), var(--rs-orange-light));
  box-shadow: 0 0 10px rgba(246, 130, 31, 0.55);
  opacity: 1;
}

.rs-race-row.is-rocket .rs-race-value {
  font-size: 12.5px;
  font-weight: 600;
}

.rs-race-row.is-rocket .rs-race-extra {
  justify-self: end;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--rs-orange);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 16px;
  color: #16181c;
  transform: scale(0.6);
  transition:
    opacity 0.25s ease,
    transform 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.5);
}

.rs-race-row.is-rocket.is-done .rs-race-extra {
  transform: none;
}

.rs-race-row.is-rocket .rs-race-extra.is-empty {
  visibility: hidden;
}

/* The moment it stops, first, and every few seconds after: a light crosses its row and its edge glows */
.rs-race-flare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.85), transparent);
  background-size: 34% 100%;
  background-repeat: no-repeat;
  mix-blend-mode: overlay;
  animation: rs-race-flare 0.9s cubic-bezier(0.3, 0.1, 0.3, 1) both;
}

.dark .rs-race-flare {
  background-image: linear-gradient(90deg, transparent, rgba(251, 173, 65, 0.6), transparent);
  mix-blend-mode: normal;
}

@keyframes rs-race-flare {
  from {
    background-position: -60% 0;
    box-shadow: inset 0 0 0 1.5px rgba(246, 130, 31, 0.95);
    opacity: 1;
  }
  to {
    background-position: 170% 0;
    box-shadow: inset 0 0 0 1.5px rgba(246, 130, 31, 0);
    opacity: 0;
  }
}

/* ------------------------------------------------------------ A tie */

/* A library level with Rocket State: green, and quieter than Rocket State's own row */
.rs-race-row.is-tied:not(.is-rocket) {
  background: var(--rs-green-faint);
}

.rs-race-row.is-tied:not(.is-rocket) .rs-race-track i {
  background: var(--rs-green);
  opacity: 0.6;
}

.rs-race-row.is-tied:not(.is-rocket) .rs-race-extra {
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--rs-green-deep);
}

/* Rocket State's row in a tie: its own height, weight and mark, in green */
.rs-race-row.is-rocket.is-tied {
  background: var(--rs-green-soft);
  box-shadow: inset 0 0 0 1px rgba(47, 158, 98, 0.45);
}

.rs-race-row.is-rocket.is-tied .rs-race-track {
  background: rgba(47, 158, 98, 0.16);
}

.rs-race-row.is-rocket.is-tied .rs-race-track i {
  background: linear-gradient(90deg, var(--rs-green), var(--rs-green-light));
  box-shadow: 0 0 10px rgba(47, 158, 98, 0.45);
}

.rs-race-row.is-rocket .rs-race-extra.is-tie-badge {
  background: var(--rs-green);
}

.rs-race-row.is-rocket.is-tied .rs-race-flare {
  animation-name: rs-race-flare-tied;
}

.dark .rs-race-row.is-rocket.is-tied .rs-race-flare {
  background-image: linear-gradient(90deg, transparent, rgba(111, 211, 156, 0.55), transparent);
}

@keyframes rs-race-flare-tied {
  from {
    background-position: -60% 0;
    box-shadow: inset 0 0 0 1.5px rgba(47, 158, 98, 0.95);
    opacity: 1;
  }
  to {
    background-position: 170% 0;
    box-shadow: inset 0 0 0 1.5px rgba(47, 158, 98, 0);
    opacity: 0;
  }
}

/* A table that is simply there: nothing pops as it appears */
.rs-race.is-still .rs-race-extra {
  transition: none;
}



@media (max-width: 420px) {
  .rs-race-row {
    grid-template-columns: 18px 88px minmax(0, 1fr) 40px 52px;
    gap: 6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-race-extra,
  .rs-race-row.is-rocket .rs-race-extra {
    transition: none;
  }

  .rs-race-flare {
    display: none;
  }
}
</style>
