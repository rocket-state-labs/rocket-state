<script setup lang="ts">
/**
 * "Escape Velocity. Zero Compromise.": the benchmarks where Rocket State leads,
 * three tables to a slide, each table a race (`bench/BenchRace.vue`). Which
 * benchmarks those are, and every number in them, is read from the benchmark
 * report (`bench/benchTables.ts`); the rest of the report is one link away.
 *
 * The slides go by on a timer, which the tab of the slide showing fills up as
 * it runs, and which the reader can pause. The reader can also choose a slide
 * from the tabs, with the arrow keys, or by dragging the tables aside. A slide's
 * races start when it has come to rest, and only the first time it is shown.
 */
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useInView } from '../components/useInView';
import BenchRace from './bench/BenchRace.vue';
import { BENCH_PAGES } from './bench/benchTables';
import { useReveal } from './useReveal';

/** A slide is shown this long before the next one comes on. */
const PAGE_MILLISECONDS = 10000;
/** A slide takes this long to come on (the transition of `.rs-lbench-track`). */
const SLIDE_MILLISECONDS = 650;
/** The tables of a slide start their races one after another, this far apart. */
const RACE_STAGGER_MILLISECONDS = 130;
/** A frame that took longer than this (a sleeping tab) counts as this long. */
const LONGEST_FRAME_MILLISECONDS = 64;
/** A drag has begun once the pointer has gone this far sideways, in pixels. */
const DRAG_STARTS_AFTER = 8;

const root = ref<HTMLElement>();
const slides = ref<HTMLElement>();
const pager = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('bench', root);
// Any part of the section on screen counts: the timer starts as soon as the section has arrived
const isInView = useInView(root, 0.05);

const isMounted = ref(false);
const prefersReducedMotion = ref(false);
const isTabHidden = ref(false);
const isPausedByReader = ref(false);
const isPointerOver = ref(false);

const pageIndex = ref(0);
/** The slide that has come to rest in front of the reader: its races may run. */
const restingPageIndex = ref(0);
const lastPageIndex = BENCH_PAGES.length - 1;
const libraryCount = (BENCH_PAGES[0]?.tables[0]?.contenders.length ?? 1) - 1;

// ------------------------------------------------------------------ the timer

let elapsed = 0;
let lastFrameTime = 0;
let frameHandle = 0;
let restTimer: ReturnType<typeof setTimeout> | undefined;

const dragOffset = ref(0);
const isDragging = ref(false);

const isTimerRunning = computed(
  () =>
    hasArrived.value &&
    isInView.value &&
    !isTabHidden.value &&
    !isPausedByReader.value &&
    !isPointerOver.value &&
    !isDragging.value &&
    BENCH_PAGES.length > 1,
);

function showTimer(): void {
  pager.value?.style.setProperty('--rs-bench-timer', (elapsed / PAGE_MILLISECONDS).toFixed(4));
}

/** Brings a slide on. Its timer starts from nothing, whoever asked for it. */
function showPage(index: number): void {
  elapsed = 0;
  showTimer();
  if (index === pageIndex.value) {
    return;
  }
  pageIndex.value = index;
  clearTimeout(restTimer);
  restTimer = setTimeout(
    () => {
      restingPageIndex.value = index;
    },
    prefersReducedMotion.value ? 0 : SLIDE_MILLISECONDS,
  );
}

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
  lastFrameTime = time;
  if (elapsed >= PAGE_MILLISECONDS) {
    showPage(pageIndex.value === lastPageIndex ? 0 : pageIndex.value + 1);
    return;
  }
  showTimer();
}

watch(isTimerRunning, (shouldRun) => {
  cancelAnimationFrame(frameHandle);
  if (shouldRun) {
    lastFrameTime = performance.now();
    frameHandle = requestAnimationFrame(onFrame);
  }
});

function onPagerKey(event: KeyboardEvent): void {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (step === undefined) {
    return;
  }
  event.preventDefault();
  const next = Math.min(lastPageIndex, Math.max(0, pageIndex.value + step));
  showPage(next);
  pager.value?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
}

/**
 * The timer holds while the reader's mouse is at work over the tables. A page
 * scrolled under a mouse that is lying still also "enters" them, and the browser
 * then reports a move of no distance: that is not the reader reading, and must
 * not hold the timer, or a section scrolled into view would sit there waiting.
 */
function onPointerOver(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && (event.movementX !== 0 || event.movementY !== 0)) {
    isPointerOver.value = true;
  }
}

// --------------------------------------------------------- dragging the slides

let dragPointerId: number | undefined;
let dragStartX = 0;
let dragStartY = 0;
let dragStartTime = 0;

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return;
  }
  dragPointerId = event.pointerId;
  dragStartX = event.clientX;
  dragStartY = event.clientY;
  dragStartTime = performance.now();
}

function onPointerMove(event: PointerEvent): void {
  onPointerOver(event);
  if (event.pointerId !== dragPointerId) {
    return;
  }
  const sideways = event.clientX - dragStartX;
  if (!isDragging.value) {
    // Up and down is the page being scrolled, which is not ours to take
    const isSideways = Math.abs(sideways) > Math.abs(event.clientY - dragStartY);
    if (Math.abs(sideways) < DRAG_STARTS_AFTER || !isSideways) {
      return;
    }
    isDragging.value = true;
    slides.value?.setPointerCapture(event.pointerId);
  }
  // Past the first or the last slide there is nothing to bring on: the slides resist
  const isPastTheEnd =
    (pageIndex.value === 0 && sideways > 0) || (pageIndex.value === lastPageIndex && sideways < 0);
  dragOffset.value = isPastTheEnd ? sideways * 0.25 : sideways;
}

function onPointerUp(event: PointerEvent, wasCancelled: boolean): void {
  if (event.pointerId !== dragPointerId) {
    return;
  }
  dragPointerId = undefined;
  if (!isDragging.value) {
    return;
  }
  const sideways = dragOffset.value;
  const width = slides.value?.clientWidth ?? 1;
  // A quick flick counts from a short way; a slow drag has to go a fifth of the way across
  const wasQuick = performance.now() - dragStartTime < 320;
  const wentFarEnough = Math.abs(sideways) > (wasQuick ? 36 : width * 0.2);
  isDragging.value = false;
  dragOffset.value = 0;
  if (wasCancelled || !wentFarEnough) {
    return;
  }
  const next = pageIndex.value + (sideways < 0 ? 1 : -1);
  showPage(Math.min(lastPageIndex, Math.max(0, next)));
}

const trackStyle = computed(() => ({
  transform: `translate3d(calc(${-pageIndex.value} * (100% + var(--rs-bench-gap)) + ${dragOffset.value}px), 0, 0)`,
}));

// --------------------------------------------------------------------- set up

let stopWatchingPage: (() => void) | undefined;

onMounted(() => {
  prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Readers who asked for less motion get slides that stay put until they say otherwise
  isPausedByReader.value = prefersReducedMotion.value;
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  stopWatchingPage = () => document.removeEventListener('visibilitychange', onVisibilityChange);
  isMounted.value = true;
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  clearTimeout(restTimer);
  stopWatchingPage?.();
});
</script>

<template>
  <section
    ref="root"
    class="rs-lbench rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lbench-inner">
      <header class="rs-lbench-head">
        <h2 class="rs-rise">Escape Velocity. Zero Compromise.</h2>
        <p class="rs-rise" style="--rs-rise-order: 1">
          One app, written in each of {{ libraryCount }} libraries and in Rocket State, timed by
          the js-framework-benchmark in a single run. This is where Rocket State leads.
        </p>
      </header>

      <div
        ref="slides"
        class="rs-lbench-slides"
        :class="{ 'is-dragging': isDragging, 'is-still': prefersReducedMotion }"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp($event, false)"
        @pointercancel="onPointerUp($event, true)"
        @pointerleave="isPointerOver = false"
      >
        <div class="rs-lbench-track" :style="trackStyle">
          <div
            v-for="(page, index) in BENCH_PAGES"
            :id="`rs-bench-page-${index}`"
            :key="page.title"
            class="rs-lbench-page"
            role="tabpanel"
            :aria-label="page.title"
            :inert="isMounted && index !== pageIndex"
          >
            <BenchRace
              v-for="(table, tableIndex) in page.tables"
              :key="table.id"
              class="rs-rise"
              :style="{ '--rs-rise-order': 2 + tableIndex * 0.8 }"
              :table="table"
              :is-running="hasArrived && index === restingPageIndex"
              :is-on-show="hasArrived && index === restingPageIndex && isInView && !isTabHidden"
              :is-instant="prefersReducedMotion"
              :starts-finished="wasSeenBefore"
              :starts-after="tableIndex * RACE_STAGGER_MILLISECONDS"
            />
          </div>
        </div>
      </div>

      <footer class="rs-lbench-foot rs-rise" style="--rs-rise-order: 5">
        <div
          ref="pager"
          class="rs-lbench-pager"
          role="tablist"
          aria-label="Benchmark slides"
          @keydown="onPagerKey"
        >
          <button
            v-for="(page, index) in BENCH_PAGES"
            :key="page.title"
            type="button"
            role="tab"
            class="rs-lbench-tab"
            :class="{ 'is-active': index === pageIndex }"
            :aria-selected="index === pageIndex"
            :aria-controls="`rs-bench-page-${index}`"
            :tabindex="index === pageIndex ? 0 : -1"
            @click="showPage(index)"
          >
            <i>{{ index + 1 }}</i>
            <span>{{ page.title }}</span>
          </button>
          <button
            type="button"
            class="rs-lbench-pause"
            :aria-label="isPausedByReader ? 'Go through the slides automatically' : 'Stop going through the slides'"
            @click="isPausedByReader = !isPausedByReader"
          >
            <svg v-if="isPausedByReader" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3.4 1.9v8.2L10 6Z" />
            </svg>
            <svg v-else viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" />
            </svg>
          </button>
        </div>
        <a class="rs-lbench-all" :href="withBase('/why/speed')">
          Every benchmark, and how it was measured
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
        </a>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.rs-lbench {
  --rs-bench-gap: 40px;
  position: relative;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper);
  overflow: hidden;
}

.rs-lbench-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 44px var(--rs-gutter) 40px;
}

.rs-lbench-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 48px;
  margin-bottom: 22px;
}

.rs-lbench h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(32px, 3.3vw, 44px);
  line-height: 1.05;
  font-weight: 600;
  letter-spacing: -0.045em;
  color: var(--rs-text);
  white-space: nowrap;
}

.rs-lbench-head p {
  flex: 1 1 360px;
  max-width: 470px;
  margin: 0;
  font-size: 16.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

/* --------------------------------------------------------------- the slides */

/*
 * Only the slide showing is seen; the room around it is for the tables' shadows.
 * Without scripts nothing would ever move the track, so there the slides are
 * simply scrolled sideways.
 */
.rs-lbench-slides {
  margin: -8px -14px -30px;
  padding: 8px 14px 30px;
  overflow-x: auto;
}

/* Sideways belongs to the slides; up and down stays the page's own scrolling */
:global(.rs-js .rs-lbench-slides) {
  overflow: hidden;
  cursor: grab;
  touch-action: pan-y;
}

:global(.rs-js .rs-lbench-slides.is-dragging) {
  cursor: grabbing;
  user-select: none;
}

.rs-lbench-track {
  display: flex;
  gap: var(--rs-bench-gap);
  transition: transform 0.65s cubic-bezier(0.3, 0.1, 0.2, 1);
  will-change: transform;
}

.rs-lbench-slides.is-dragging .rs-lbench-track,
.rs-lbench-slides.is-still .rs-lbench-track {
  transition: none;
}

.rs-lbench-page {
  flex: 0 0 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}

/* ---------------------------------------------------------------- the pager */

.rs-lbench-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 24px;
  margin-top: 20px;
}

.rs-lbench-pager {
  --rs-bench-timer: 0;
  display: flex;
  align-items: stretch;
  gap: 6px;
  min-width: 0;
}

.rs-lbench-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 13px 0 10px;
  border: 1px solid var(--rs-border);
  border-radius: 11px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--rs-text-muted);
  white-space: nowrap;
  cursor: pointer;
  overflow: hidden;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    color 0.2s ease,
    transform 0.18s ease;
}

.rs-lbench-tab:hover {
  border-color: var(--rs-border-strong);
  color: var(--rs-text);
  transform: translateY(-1px);
}

.rs-lbench-tab i {
  flex: none;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1px solid var(--rs-border);
  border-radius: 6px;
  background: var(--rs-paper-tint);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  font-style: normal;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 16px;
  color: var(--rs-text-faint);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.rs-lbench-tab.is-active {
  border-color: var(--rs-ink);
  color: var(--rs-text);
  box-shadow: 0 8px 20px -12px rgba(22, 24, 28, 0.4);
}

.rs-lbench-tab.is-active i {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  color: #16181c;
}

/* The timer: the tab of the slide showing fills from left to right until the next comes on */
.rs-lbench-tab::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: var(--rs-orange);
  transform: scaleX(0);
  transform-origin: left center;
}

.rs-lbench-tab.is-active::after {
  transform: scaleX(var(--rs-bench-timer));
}

.rs-lbench-pause {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  border: 1px solid var(--rs-ink);
  border-radius: 11px;
  background: var(--rs-ink);
  color: var(--rs-paper);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    transform 0.18s ease;
}

.rs-lbench-pause:hover {
  border-color: var(--rs-ink-hover);
  background: var(--rs-ink-hover);
  transform: translateY(-1px);
}

.rs-lbench-pause svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

.rs-lbench-all {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 14.5px;
  font-weight: 500;
  color: var(--rs-text);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 4px;
}

.rs-lbench-all:hover {
  text-decoration-color: var(--rs-text);
}

.rs-lbench-all svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.rs-lbench-all:hover svg {
  transform: translateX(3px);
}

.rs-lbench-tab:focus-visible,
.rs-lbench-pause:focus-visible,
.rs-lbench-all:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

/* ------------------------------------------------------------ small screens */

@media (max-width: 1040px) {
  .rs-lbench-page {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  /* Three tables in two columns: the third takes the row under them */
  .rs-lbench-page > :nth-child(3) {
    grid-column: 1 / -1;
  }

  .rs-lbench-head p {
    max-width: none;
  }
}

@media (max-width: 680px) {
  .rs-lbench {
    --rs-bench-gap: 28px;
  }

  .rs-lbench-page {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-lbench h2 {
    white-space: normal;
    text-wrap: balance;
  }

  .rs-lbench-head p {
    font-size: 16px;
  }

  /* Room for four tabs: only the slide showing says its name */
  .rs-lbench-tab:not(.is-active) span {
    display: none;
  }

  .rs-lbench-tab:not(.is-active) {
    padding: 0 9px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-lbench-tab:hover,
  .rs-lbench-pause:hover {
    transform: none;
  }

  .rs-lbench-all svg {
    transition: none;
  }
}
</style>
