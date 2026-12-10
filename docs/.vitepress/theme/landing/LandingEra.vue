<script setup lang="ts">
/**
 * "Built for the Agentic Era": why the library, said to three readers at once.
 * Six proofs are on the page for everyone (`era/eraData.ts`, with figures read
 * from the repository). On the left a reader is chosen, by the timer or by a
 * click, and wires run from that reader's card to the three proofs that matter
 * most to them, which light up and play as the wires arrive.
 *
 * The wires never cross a tile: they leave the card, turn down or up the gap
 * beside it, run along the gap between the two rows, and turn into each tile.
 * On a narrow screen there is no room beside the cards, and no wires: the tiles
 * light one after another.
 */
import { withBase } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import type { Component } from 'vue';
import { useInView } from '../components/useInView';
import EraTile from './era/EraTile.vue';
import { AUDIENCES, PROOFS } from './era/eraData';
import type { ProofId } from './era/eraData';
import AdoptVisual from './era/visuals/AdoptVisual.vue';
import AgentVisual from './era/visuals/AgentVisual.vue';
import OriginVisual from './era/visuals/OriginVisual.vue';
import PackageVisual from './era/visuals/PackageVisual.vue';
import ReactVisual from './era/visuals/ReactVisual.vue';
import TuningVisual from './era/visuals/TuningVisual.vue';
import { useReveal } from './useReveal';

const VISUALS: Record<ProofId, Component> = {
  adopt: AdoptVisual,
  react: ReactVisual,
  origin: OriginVisual,
  tuning: TuningVisual,
  package: PackageVisual,
  agent: AgentVisual,
};

/** A reader is shown this long before the next one. */
const AUDIENCE_MILLISECONDS = 9000;
/** A card takes this long to open (the transition of `.rs-era-audience-more`). */
const CARD_OPENS_IN_MILLISECONDS = 340;
/** A wire is drawn at this speed, in pixels a second: the nearest tile lights first. */
const WIRE_SPEED = 950;
/** Without wires, the tiles light one after another, this many seconds apart. */
const STAGGER_SECONDS = 0.12;
const CORNER_RADIUS = 10;
const LONGEST_FRAME_MILLISECONDS = 64;

interface Point {
  x: number;
  y: number;
}

interface Wire {
  id: string;
  path: string;
  end: Point;
  /** Seconds it takes to draw. */
  drawsIn: number;
}

const root = ref<HTMLElement>();
const body = ref<HTMLElement>();
const audiences = ref<HTMLElement>();
const grid = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('era', root);
const isInView = useInView(root, 0.05);

const prefersReducedMotion = ref(false);
const isTabHidden = ref(false);
const isPausedByReader = ref(false);
const isPointerOver = ref(false);
const hasRoomForWires = ref(false);

const audienceIndex = ref(0);
const audience = computed(() => AUDIENCES[audienceIndex.value]);
const wires = ref<Wire[]>([]);
const wireStart = ref<Point>();
/** Goes up each time wires are drawn, so the same wire drawn again is a new one. */
const wireRun = ref(0);
/** Wires that are simply there: no drawing. */
const areWiresStill = ref(false);
const arrivals = reactive<Record<string, number>>({});
const playCounts = reactive<Record<string, number>>({});

const isStill = computed(() => prefersReducedMotion.value);

// ------------------------------------------------------------------ the wires

function boxWithin(element: Element, container: DOMRect) {
  const box = element.getBoundingClientRect();
  return {
    left: box.left - container.left,
    right: box.right - container.left,
    top: box.top - container.top,
    bottom: box.bottom - container.top,
    middleX: box.left - container.left + box.width / 2,
    middleY: box.top - container.top + box.height / 2,
  };
}

/** A line through the points that turns each corner on a small curve. */
function roundedPath(points: Point[]): { path: string; length: number } {
  let path = `M${points[0].x} ${points[0].y}`;
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const next = points[index + 1];
    const legLength = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    length += legLength;
    if (next === undefined) {
      path += `L${to.x} ${to.y}`;
      break;
    }
    const nextLength = Math.abs(next.x - to.x) + Math.abs(next.y - to.y);
    const radius = Math.min(CORNER_RADIUS, legLength / 2, nextLength / 2);
    const before = {
      x: to.x - Math.sign(to.x - from.x) * radius,
      y: to.y - Math.sign(to.y - from.y) * radius,
    };
    const after = {
      x: to.x + Math.sign(next.x - to.x) * radius,
      y: to.y + Math.sign(next.y - to.y) * radius,
    };
    path += `L${before.x} ${before.y}Q${to.x} ${to.y} ${after.x} ${after.y}`;
  }
  return { path, length };
}

/** The wires from the chosen reader's card to its three proofs, as the page is laid out now. */
function measureWires(): { wires: Wire[]; start: Point } | undefined {
  const bodyElement = body.value;
  const card = audiences.value?.children[audienceIndex.value];
  const tiles = Array.from(grid.value?.querySelectorAll<HTMLElement>('[data-proof]') ?? []);
  if (bodyElement === undefined || card === undefined || tiles.length === 0) {
    return undefined;
  }
  const container = bodyElement.getBoundingClientRect();
  const cardBox = boxWithin(card, container);
  const tileBoxes = tiles.map((tile) => ({ id: tile.dataset.proof, ...boxWithin(tile, container) }));
  const firstRowBottom = Math.max(
    ...tileBoxes.filter((box) => box.top <= tileBoxes[0].top + 1).map((box) => box.bottom),
  );
  const secondRowTop = Math.min(
    ...tileBoxes.filter((box) => box.top > firstRowBottom).map((box) => box.top),
  );
  hasRoomForWires.value = tileBoxes[0].left > cardBox.right + 24 && Number.isFinite(secondRowTop);
  if (!hasRoomForWires.value) {
    return undefined;
  }
  const busX = Math.round((cardBox.right + tileBoxes[0].left) / 2);
  const busY = Math.round((firstRowBottom + secondRowTop) / 2);
  const start = { x: cardBox.right, y: Math.round(cardBox.middleY) };

  const measured = audience.value.proofs.flatMap((proofId) => {
    const tile = tileBoxes.find((box) => box.id === proofId);
    if (tile === undefined) {
      return [];
    }
    const isAbove = tile.bottom <= busY;
    const end = { x: Math.round(tile.middleX), y: isAbove ? tile.bottom + 3 : tile.top - 3 };
    const points =
      Math.abs(start.y - busY) < 2
        ? [start, { x: end.x, y: busY }, end]
        : [start, { x: busX, y: start.y }, { x: busX, y: busY }, { x: end.x, y: busY }, end];
    const { path, length } = roundedPath(points);
    return [{ id: proofId, path, end, drawsIn: length / WIRE_SPEED }];
  });
  return { wires: measured, start };
}

let wireTimer: ReturnType<typeof setTimeout> | undefined;

/** Lights the chosen reader's proofs: at once, or as each wire reaches its tile. */
function showProofs(isFirstShowing: boolean, previousProofs: ReadonlyArray<ProofId>): void {
  clearTimeout(wireTimer);
  wires.value = [];
  const opensIn = isFirstShowing ? 0 : CARD_OPENS_IN_MILLISECONDS;
  const drawNow = measureWires();
  audience.value.proofs.forEach((proofId, index) => {
    const isNewlyLit = isFirstShowing || !previousProofs.includes(proofId);
    const wire = drawNow?.wires.find((other) => other.id === proofId);
    const wait = wire === undefined ? 0.15 + index * STAGGER_SECONDS : opensIn / 1000 + wire.drawsIn;
    arrivals[proofId] = isStill.value || !isNewlyLit ? 0 : wait;
    if (isNewlyLit && !isStill.value) {
      playCounts[proofId] = (playCounts[proofId] ?? 0) + 1;
    }
  });
  // The card is still opening, which moves where the wires leave it: they are drawn once it has
  wireTimer = setTimeout(() => {
    const measured = measureWires();
    areWiresStill.value = isStill.value;
    wireRun.value += 1;
    wires.value = measured?.wires ?? [];
    wireStart.value = measured?.start;
  }, opensIn);
}

/** The wires as they stand, with no drawing: the page was resized, or is simply there. */
function placeWires(): void {
  const measured = measureWires();
  areWiresStill.value = true;
  wires.value = measured?.wires ?? [];
  wireStart.value = measured?.start;
}

// ------------------------------------------------------------------ the timer

let elapsed = 0;
let lastFrameTime = 0;
let frameHandle = 0;

function showTimer(): void {
  audiences.value?.style.setProperty(
    '--rs-era-timer',
    (elapsed / AUDIENCE_MILLISECONDS).toFixed(4),
  );
}

function showAudience(index: number): void {
  elapsed = 0;
  showTimer();
  if (index === audienceIndex.value) {
    return;
  }
  const previousProofs = audience.value.proofs;
  audienceIndex.value = index;
  showProofs(false, previousProofs);
}

const isTimerRunning = computed(
  () =>
    hasArrived.value &&
    isInView.value &&
    !isTabHidden.value &&
    !isPausedByReader.value &&
    !isPointerOver.value,
);

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
  lastFrameTime = time;
  if (elapsed >= AUDIENCE_MILLISECONDS) {
    showAudience((audienceIndex.value + 1) % AUDIENCES.length);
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

/**
 * The timer holds while the reader's mouse is at work here. A page scrolled
 * under a mouse lying still reports a move of no distance, which is not that.
 */
function onPointerMove(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && (event.movementX !== 0 || event.movementY !== 0)) {
    isPointerOver.value = true;
  }
}

// The section has arrived: the first reader's wires are drawn, and their proofs play
watch(hasArrived, (isThere) => {
  if (!isThere) {
    return;
  }
  if (wasSeenBefore) {
    void nextTick(placeWires);
    return;
  }
  showProofs(true, []);
});

// --------------------------------------------------------------------- set up

let stopWatchingPage: (() => void) | undefined;

onMounted(() => {
  prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  isPausedByReader.value = prefersReducedMotion.value;
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  // A new width moves every tile: the wires follow, without being drawn again
  const resizeObserver = new ResizeObserver(() => {
    if (hasArrived.value) {
      placeWires();
    }
  });
  if (body.value !== undefined) {
    resizeObserver.observe(body.value);
  }
  stopWatchingPage = () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    resizeObserver.disconnect();
  };
  if (wasSeenBefore) {
    void nextTick(placeWires);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  clearTimeout(wireTimer);
  stopWatchingPage?.();
});
</script>

<template>
  <section
    ref="root"
    class="rs-lera rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lera-inner">
      <header class="rs-lera-head">
        <h2 class="rs-rise">Built for the Agentic Era</h2>
        <p class="rs-rise" style="--rs-rise-order: 1">
          Agents write a growing share of your code. They need state they can read, an API they
          cannot get wrong, and a way in that is not a rewrite.
        </p>
      </header>

      <div
        ref="body"
        class="rs-lera-body"
        @pointermove="onPointerMove"
        @pointerleave="isPointerOver = false"
      >
        <div ref="audiences" class="rs-era-audiences">
          <div
            v-for="(reader, index) in AUDIENCES"
            :key="reader.id"
            class="rs-era-audience rs-rise"
            :class="{ 'is-active': index === audienceIndex }"
            :style="{ '--rs-rise-order': 2 + index * 0.7 }"
          >
            <button
              type="button"
              class="rs-era-audience-pick"
              :aria-expanded="index === audienceIndex"
              @click="showAudience(index)"
            >
              <span class="rs-era-audience-icon" aria-hidden="true">
                <svg v-if="reader.id === 'enterprise'" viewBox="0 0 24 24">
                  <path d="M4 20.5V6.4l7.5-3v17.1M11.5 9.2l8 2.6v8.7M2.5 20.5h19" />
                  <path d="M7.4 8.6v.01M7.4 12.2v.01M7.4 15.8v.01M15.6 14v.01M15.6 17.2v.01" />
                </svg>
                <svg v-else-if="reader.id === 'startups'" viewBox="0 0 24 24">
                  <path d="M12 2.8c3.1 2.3 4.9 5.6 4.9 9.6l-1.9 3.9H9l-1.9-3.9c0-4 1.8-7.3 4.9-9.6Z" />
                  <path d="M7.2 12.6 4.6 15l1 3.4 2.6-1.6M16.8 12.6l2.6 2.4-1 3.4-2.6-1.6M10.4 19c.4 1.4.9 2.1 1.6 2.4.7-.3 1.2-1 1.6-2.4" />
                  <circle cx="12" cy="9.6" r="1.7" />
                </svg>
                <svg v-else viewBox="0 0 24 24">
                  <path d="M9.6 3.4 11.4 8l4.6 1.8-4.6 1.8-1.8 4.6-1.8-4.6L3.2 9.8 7.8 8Z" />
                  <path d="M17.6 13.6l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9Z" />
                </svg>
              </span>
              <span class="rs-era-audience-words">
                <b>{{ reader.title }}</b>
                <span>{{ reader.pitch }}</span>
              </span>
            </button>
            <div class="rs-era-audience-more">
              <div>
                <p>{{ reader.detail }}</p>
                <div class="rs-era-audience-next">
                  <a :href="withBase(reader.link)" :tabindex="index === audienceIndex ? 0 : -1">
                    {{ reader.linkText }}
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
                  </a>
                  <button
                    type="button"
                    class="rs-era-pause"
                    :tabindex="index === audienceIndex ? 0 : -1"
                    :aria-label="isPausedByReader ? 'Go through the three readers automatically' : 'Stop going through the three readers'"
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
              </div>
            </div>
            <i class="rs-era-audience-timer" aria-hidden="true" />
          </div>
        </div>

        <div ref="grid" class="rs-era-grid">
          <EraTile
            v-for="(proof, index) in PROOFS"
            :key="proof.id"
            class="rs-rise"
            :style="{ '--rs-rise-order': 3 + index * 0.6 }"
            :proof="proof"
            :visual="VISUALS[proof.id]"
            :is-lit="audience.proofs.includes(proof.id)"
            :arrives-after="arrivals[proof.id] ?? 0"
            :play-count="playCounts[proof.id] ?? 0"
          />
        </div>

        <svg
          v-if="hasRoomForWires"
          class="rs-era-wires"
          :class="{ 'is-still': areWiresStill }"
          aria-hidden="true"
        >
          <g v-for="wire in wires" :key="`${wireRun}-${wire.id}`" :style="{ '--rs-era-draws-in': `${wire.drawsIn}s` }">
            <path class="rs-era-wire" :d="wire.path" pathLength="1" />
            <circle class="rs-era-wire-end" :cx="wire.end.x" :cy="wire.end.y" r="3.5" />
          </g>
          <circle
            v-if="wireStart && wires.length > 0"
            :key="`start-${wireRun}`"
            class="rs-era-wire-start"
            :cx="wireStart.x"
            :cy="wireStart.y"
            r="4.5"
          />
        </svg>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lera {
  position: relative;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
  overflow: hidden;
}

.rs-lera-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 44px var(--rs-gutter) 48px;
}

.rs-lera-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 48px;
  margin-bottom: 24px;
}

.rs-lera h2 {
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

.rs-lera-head p {
  flex: 1 1 360px;
  max-width: 520px;
  margin: 0;
  font-size: 16.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-lera-body {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 300px) minmax(0, 1fr);
  gap: 56px;
  align-items: stretch;
}

/* -------------------------------------------------------------- the readers */

.rs-era-audiences {
  --rs-era-timer: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.rs-era-audience {
  position: relative;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  overflow: hidden;
  transition:
    border-color 0.3s ease,
    box-shadow 0.3s ease;
}

.rs-era-audience:not(.is-active):hover {
  border-color: var(--rs-border-strong);
}

.rs-era-audience.is-active {
  flex: 1;
  display: flex;
  flex-direction: column;
  border-color: var(--rs-ink);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 18px 34px -20px rgba(22, 24, 28, 0.4);
}

.dark .rs-era-audience.is-active {
  box-shadow: 0 18px 34px -20px rgba(0, 0, 0, 0.9);
}

.rs-era-audience-pick {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px 16px;
  border: 0;
  background: none;
  text-align: left;
  cursor: pointer;
}

.rs-era-audience-pick:focus-visible,
.rs-era-pause:focus-visible,
.rs-era-audience-next a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -3px;
  border-radius: 12px;
}

.rs-era-audience-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--rs-border);
  border-radius: 11px;
  background: var(--rs-paper-tint);
  color: var(--rs-text-faint);
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease,
    color 0.3s ease;
}

.rs-era-audience-icon svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-era-audience.is-active .rs-era-audience-icon {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  color: #16181c;
}

.rs-era-audience-words {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rs-era-audience-words b {
  font-family: var(--rs-font-display);
  font-size: 17.5px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.2;
  color: var(--rs-text);
}

.rs-era-audience-words span {
  font-size: 13.5px;
  line-height: 1.35;
  color: var(--rs-text-muted);
}

/* What it means for this reader: there only while they are the one chosen */
.rs-era-audience-more {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.34s cubic-bezier(0.3, 0.1, 0.2, 1);
}

.rs-era-audience.is-active .rs-era-audience-more {
  flex: 1;
  grid-template-rows: 1fr;
}

/* The sentence under the card's name, and the way onward at the card's foot */
.rs-era-audience-more > div {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 0;
  overflow: hidden;
  padding: 0 16px;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.rs-era-audience.is-active .rs-era-audience-more > div {
  opacity: 1;
  transition-delay: 0.12s;
}

.rs-era-audience-more p {
  margin: 0;
  padding-top: 6px;
  font-size: 15px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-era-audience-next {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 0 16px;
}

.rs-era-audience-next a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--rs-text);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 4px;
}

.rs-era-audience-next a:hover {
  text-decoration-color: var(--rs-text);
}

.rs-era-audience-next a svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.rs-era-audience-next a:hover svg {
  transform: translateX(3px);
}

.rs-era-pause {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--rs-ink);
  border-radius: 9px;
  background: var(--rs-ink);
  color: var(--rs-paper);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.rs-era-pause:hover {
  border-color: var(--rs-ink-hover);
  background: var(--rs-ink-hover);
}

.rs-era-pause svg {
  width: 11px;
  height: 11px;
  fill: currentColor;
}

/* The timer: the chosen reader's card fills along its foot until the next reader's turn */
.rs-era-audience-timer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: var(--rs-orange);
  transform: scaleX(0);
  transform-origin: left center;
}

.rs-era-audience.is-active .rs-era-audience-timer {
  transform: scaleX(var(--rs-era-timer));
}

/* --------------------------------------------------------------- the proofs */

/* The gap between the two rows is the road the wires take */
.rs-era-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 30px 14px;
  min-width: 0;
}

/* ---------------------------------------------------------------- the wires */

.rs-era-wires {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.rs-era-wire {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  animation: rs-era-wire var(--rs-era-draws-in) linear backwards;
}

@keyframes rs-era-wire {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}

/* Where a wire meets its tile: it lands as the wire gets there */
.rs-era-wire-end {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  animation: rs-era-wire-land 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.6) var(--rs-era-draws-in) backwards;
  transform-box: fill-box;
  transform-origin: center;
}

.rs-era-wire-start {
  fill: var(--rs-orange);
  stroke: var(--rs-paper);
  stroke-width: 2;
  animation: rs-era-wire-land 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.6) backwards;
  transform-box: fill-box;
  transform-origin: center;
}

@keyframes rs-era-wire-land {
  from {
    opacity: 0;
    transform: scale(0.2);
  }
}

.rs-era-wires.is-still .rs-era-wire,
.rs-era-wires.is-still .rs-era-wire-end,
.rs-era-wires.is-still .rs-era-wire-start {
  animation: none;
}

/* ------------------------------------------------------------ small screens */

@media (max-width: 1100px) {
  .rs-lera-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .rs-era-audience.is-active {
    flex: none;
  }

  .rs-era-grid {
    gap: 14px;
  }

  .rs-lera-head p {
    max-width: none;
  }
}

@media (max-width: 900px) {
  .rs-era-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 620px) {
  .rs-lera h2 {
    white-space: normal;
    text-wrap: balance;
  }

  .rs-lera-head p {
    font-size: 16px;
  }

  .rs-era-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  /* One column: the chosen reader's three proofs come first, in full; the others are named */
  .rs-era-grid > :not(.is-lit) {
    order: 1;
  }

  .rs-era-grid > :not(.is-lit) :deep(.rs-era-tile-visual),
  .rs-era-grid > :not(.is-lit) :deep(.rs-era-tile-text) {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-era-audience-more,
  .rs-era-audience-more > div,
  .rs-era-audience-next a svg {
    transition: none;
  }

  .rs-era-wire,
  .rs-era-wire-end,
  .rs-era-wire-start {
    animation: none;
  }
}
</style>
