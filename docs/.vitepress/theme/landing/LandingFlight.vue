<script setup lang="ts">
/**
 * "Flight-tested on every release": the proof that the adapters work with the version the
 * reader runs. Every release of every line the daily checks follow, as marks, and how many
 * that is, for the adapters' libraries and for React. All of it is read from the record those
 * checks write (`compatibility/verified.json`, through `components/compatibilityData.ts`).
 *
 * When the section arrives the two counts run up to their figures and each line lays its
 * marks down, oldest first, one line after another. A reader who asked for less motion gets
 * the finished figures.
 */
import { withBase } from 'vitepress';
import { onBeforeUnmount, ref, watch } from 'vue';
import { ADAPTER_LINE_IDS, LINE_SUMMARIES } from '../components/compatibilityData';
import ReleaseStrip from './flight/ReleaseStrip.vue';
import { useReveal } from './useReveal';

const adapterLines = LINE_SUMMARIES.filter((line) => ADAPTER_LINE_IDS.includes(line.id));
const reactLine = LINE_SUMMARIES.find((line) => line.id === 'react');

const adapterReleaseCount = adapterLines.reduce((sum, line) => sum + line.count, 0);
const adapterLibraryCount = new Set(adapterLines.map((line) => line.name)).size;
const reactReleaseCount = reactLine?.count ?? 0;

/** How long the counts take to run up. */
const COUNT_MILLISECONDS = 1400;
/** The lines lay their marks one after another, this many seconds apart. */
const LINE_STAGGER_SECONDS = 0.07;

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('flight', root);

/** The share of each count shown, 0 to 1: the full figures until the section starts to count. */
const countedShare = ref(1);
let frameHandle = 0;

function formatCount(count: number): string {
  return Math.round(count * countedShare.value).toLocaleString('en-US');
}

watch(isRevealed, (isShown) => {
  const hasEntrance =
    isShown && !wasSeenBefore && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (hasEntrance) {
    countedShare.value = 0;
  }
});

watch(hasArrived, (isThere) => {
  if (!isThere || countedShare.value === 1) {
    return;
  }
  const startedAt = performance.now();
  const step = (time: number): void => {
    const progress = Math.min(1, (time - startedAt) / COUNT_MILLISECONDS);
    countedShare.value = 1 - (1 - progress) ** 3;
    frameHandle = progress < 1 ? requestAnimationFrame(step) : 0;
  };
  frameHandle = requestAnimationFrame(step);
});

onBeforeUnmount(() => cancelAnimationFrame(frameHandle));
</script>

<template>
  <section
    ref="root"
    class="rs-lflight rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lflight-inner">
      <div class="rs-lflight-copy">
        <h2 class="rs-rise">Flight-tested on every release.</h2>
        <p class="rs-lflight-lede rs-rise" style="--rs-rise-order: 1">
          Whichever version your app is on, its adapter has run against it. Every published
          release of every library is installed in a container of its own and put through its
          adapter's tests, and every new one is, within a day of coming out.
        </p>
        <dl class="rs-lflight-figures">
          <div class="rs-rise" style="--rs-rise-order: 2">
            <dt>
              releases of {{ adapterLibraryCount }} libraries, each tested against its adapter
            </dt>
            <dd>{{ formatCount(adapterReleaseCount) }}</dd>
          </div>
          <div v-if="reactLine" class="rs-rise" style="--rs-rise-order: 3">
            <dt>stable releases of React, {{ reactLine.range }}, against the whole suite</dt>
            <dd>{{ formatCount(reactReleaseCount) }}</dd>
          </div>
        </dl>
        <div class="rs-lflight-links rs-rise" style="--rs-rise-order: 4">
          <a :href="withBase('/why/adapter-compatibility')">
            Every release of every library
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
          </a>
          <a :href="withBase('/why/react-compatibility')">
            Every React release
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
          </a>
        </div>
      </div>

      <div class="rs-lflight-board rs-rise" style="--rs-rise-order: 2" role="img" :aria-label="`Each line's verified releases, one mark per release: ${adapterReleaseCount} releases of ${adapterLibraryCount} libraries, and ${reactReleaseCount} of React`">
        <ReleaseStrip
          v-for="(line, index) in adapterLines"
          :key="line.id"
          :line="line"
          :has-arrived="hasArrived"
          :delay="index * LINE_STAGGER_SECONDS"
        />
        <ReleaseStrip
          v-if="reactLine"
          class="rs-lflight-react"
          :line="reactLine"
          :has-arrived="hasArrived"
          :delay="adapterLines.length * LINE_STAGGER_SECONDS"
          is-wide
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lflight {
  position: relative;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
}

.rs-lflight-inner {
  display: grid;
  grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.22fr);
  gap: 56px;
  align-items: center;
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 52px var(--rs-gutter) 56px;
}

.rs-lflight-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}

.rs-lflight h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(32px, 3.3vw, 44px);
  line-height: 1.05;
  font-weight: 600;
  letter-spacing: -0.045em;
  color: var(--rs-text);
  text-wrap: balance;
}

.rs-lflight-lede {
  margin: 0;
  font-size: 16.5px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-lflight-figures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin: 4px 0 0;
}

.rs-lflight-figures > div {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  gap: 4px;
  padding-top: 12px;
  border-top: 2px solid var(--rs-orange);
}

.rs-lflight-figures dd {
  margin: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(40px, 4vw, 54px);
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.045em;
  font-variant-numeric: tabular-nums;
  color: var(--rs-text);
}

.rs-lflight-figures dt {
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--rs-text-muted);
}

.rs-lflight-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
}

.rs-lflight-links a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
  text-decoration: none;
}

.rs-lflight-links svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.18s ease;
}

.rs-lflight-links a:hover svg {
  transform: translateX(3px);
}

.rs-lflight-links a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 4px;
}

/* -------------------------------------------------------------- the board */

.rs-lflight-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.rs-lflight-react {
  grid-column: 1 / -1;
}

@media (max-width: 1020px) {
  .rs-lflight-inner {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
  }
}

@media (max-width: 560px) {
  .rs-lflight-inner {
    padding-top: 40px;
    padding-bottom: 44px;
  }

  .rs-lflight-lede {
    font-size: 16px;
  }

  .rs-lflight-board {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-lflight-links a:hover svg {
    transform: none;
  }
}
</style>
