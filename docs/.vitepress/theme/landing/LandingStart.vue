<script setup lang="ts">
/**
 * The last section of the home page: one sentence, the command to install, and
 * the two ways on (the docs, the quick start). It is the page's night sky: the
 * logo, large, launches once when the section arrives, over the edge of a world
 * with its orbits, and the rocket pushes on while the reader is on the main
 * button.
 *
 * The panel is dark in both themes. It carries the class `dark`, which is the
 * class the site's dark theme sets, so everything inside it (the install box,
 * the buttons) takes its dark colours with no rules of its own.
 */
import { withBase } from 'vitepress';
import { onMounted, ref, watch } from 'vue';
import { DEPENDENCY_COUNT, LICENSE, REACT_VERSIONS } from './era/eraData';
import InstallTabs from './InstallTabs.vue';
import RocketMark from './RocketMark.vue';
import { useReveal } from './useReveal';

interface Star {
  left: string;
  top: string;
  size: string;
  delay: string;
  isBright: boolean;
}

const STAR_COUNT = 64;

/** A number from 0 to 1 that depends only on its two arguments: the same sky on the server and in the browser. */
function scatter(index: number, salt: number): number {
  const wave = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
}

const STARS: Star[] = Array.from({ length: STAR_COUNT }, (_unused, index) => ({
  left: `${(scatter(index, 1) * 100).toFixed(2)}%`,
  top: `${(scatter(index, 2) * 100).toFixed(2)}%`,
  size: `${(1 + scatter(index, 3) * 1.6).toFixed(2)}px`,
  delay: `${(scatter(index, 4) * -6).toFixed(2)}s`,
  isBright: scatter(index, 5) > 0.72,
}));

/** The orbits round the world at the foot of the panel, nearest first. */
const ORBITS = [
  { id: 'near', radiusX: 270, radiusY: 92 },
  { id: 'middle', radiusX: 390, radiusY: 138 },
  { id: 'far', radiusX: 520, radiusY: 190 },
];

const root = ref<HTMLElement>();
const mark = ref<InstanceType<typeof RocketMark>>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('start', root);
const prefersReducedMotion = ref(false);
/** The logo has been let out: before that it waits below the horizon, out of sight. */
const hasLaunched = ref(wasSeenBefore);

const reactRange = `React ${REACT_VERSIONS[0]} to ${REACT_VERSIONS[REACT_VERSIONS.length - 1]}`;

onMounted(() => {
  prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion.value) {
    hasLaunched.value = true;
  }
});

// The section is there: the launch is the first thing that happens in it
watch(hasArrived, (isThere) => {
  if (!isThere || hasLaunched.value) {
    return;
  }
  hasLaunched.value = true;
  mark.value?.playLaunch();
});

function pushRocket(): void {
  if (!prefersReducedMotion.value) {
    mark.value?.push();
  }
}

function releaseRocket(): void {
  mark.value?.release();
}
</script>

<template>
  <section
    ref="root"
    class="rs-lstart rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lstart-inner">
      <div class="rs-lstart-panel dark rs-rise" :class="{ 'has-launched': hasLaunched }">
        <div class="rs-lstart-sky" aria-hidden="true">
          <i
            v-for="(star, index) in STARS"
            :key="index"
            class="rs-lstart-star"
            :class="{ 'is-bright': star.isBright }"
            :style="{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              animationDelay: star.delay,
            }"
          />
          <svg class="rs-lstart-orbits" viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMax slice">
            <g transform="translate(900 452) rotate(-9)">
              <ellipse
                v-for="orbit in ORBITS"
                :key="orbit.id"
                :rx="orbit.radiusX"
                :ry="orbit.radiusY"
              />
              <template v-if="!prefersReducedMotion">
                <circle class="rs-lstart-satellite" r="3.5">
                  <animateMotion
                    dur="26s"
                    repeatCount="indefinite"
                    :path="`M${-ORBITS[1].radiusX} 0a${ORBITS[1].radiusX} ${ORBITS[1].radiusY} 0 1 1 ${ORBITS[1].radiusX * 2} 0a${ORBITS[1].radiusX} ${ORBITS[1].radiusY} 0 1 1 ${-ORBITS[1].radiusX * 2} 0`"
                  />
                </circle>
                <circle class="rs-lstart-satellite is-far" r="2.5">
                  <animateMotion
                    dur="41s"
                    begin="-17s"
                    repeatCount="indefinite"
                    :path="`M${-ORBITS[2].radiusX} 0a${ORBITS[2].radiusX} ${ORBITS[2].radiusY} 0 1 1 ${ORBITS[2].radiusX * 2} 0a${ORBITS[2].radiusX} ${ORBITS[2].radiusY} 0 1 1 ${-ORBITS[2].radiusX * 2} 0`"
                  />
                </circle>
              </template>
            </g>
          </svg>
          <div class="rs-lstart-glow" />
          <div class="rs-lstart-mark">
            <RocketMark ref="mark" :plays-launch="false" />
          </div>
        </div>

        <div class="rs-lstart-words">
          <h2>Ready for liftoff.</h2>
          <p>
            Install it, name the state you care about, and run one command. Your agent reads the
            rest.
          </p>
          <InstallTabs />
          <div class="rs-lstart-actions">
            <a
              class="rs-cta is-primary"
              :href="withBase('/learn/install')"
              @pointerenter="pushRocket"
              @pointerleave="releaseRocket"
              @focus="pushRocket"
              @blur="releaseRocket"
            >
              Read the Docs
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
            </a>
            <a class="rs-cta" :href="withBase('/learn/quickstart')">Quick Start</a>
          </div>
          <ul class="rs-lstart-facts">
            <li>{{ LICENSE }} licensed</li>
            <li>{{ DEPENDENCY_COUNT }} dependencies</li>
            <li>{{ reactRange }}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lstart {
  position: relative;
  background: var(--rs-paper);
}

.rs-lstart-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 48px var(--rs-gutter) 56px;
}

.rs-lstart-panel {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 420px;
  padding: 52px 56px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 28px;
  background: var(--rs-panel);
  color: var(--rs-text);
  overflow: hidden;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.1),
    0 40px 70px -40px rgba(22, 24, 28, 0.55);
}

/* ------------------------------------------------------------------ the sky */

.rs-lstart-sky {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.rs-lstart-star {
  position: absolute;
  border-radius: 50%;
  background: #ffffff;
  opacity: 0.22;
}

.rs-lstart-star.is-bright {
  opacity: 0.7;
  animation: rs-lstart-twinkle 6s ease-in-out infinite;
}

@keyframes rs-lstart-twinkle {
  50% {
    opacity: 0.15;
  }
}

/* The world's orbits, seen from just above its edge: the same dotted lines as the globe's */
.rs-lstart-orbits {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.rs-lstart-orbits ellipse {
  fill: none;
  stroke: rgba(255, 255, 255, 0.26);
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-dasharray: 1.5 7;
}

.rs-lstart-satellite {
  fill: var(--rs-orange-light);
  filter: drop-shadow(0 0 6px rgba(246, 130, 31, 0.9));
}

.rs-lstart-satellite.is-far {
  fill: #ffffff;
  filter: none;
  opacity: 0.75;
}

/* The light of the launch, on the horizon behind the logo */
.rs-lstart-glow {
  position: absolute;
  right: -6%;
  bottom: -62%;
  width: 62%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(246, 130, 31, 0.42), rgba(246, 130, 31, 0.12) 55%, transparent);
  opacity: 0.55;
  transition: opacity 1.4s ease;
}

.rs-lstart-panel.has-launched .rs-lstart-glow {
  opacity: 1;
}

.rs-lstart-mark {
  position: absolute;
  right: 9%;
  bottom: 9%;
  width: min(33%, 380px);
  color: #ffffff;
}

.rs-lstart-mark :deep(.rs-mark) {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 18px 30px rgba(0, 0, 0, 0.5));
}

/* Where scripts run, the logo waits out of sight for its launch; without them it is simply there */
:global(.rs-js .rs-lstart-panel:not(.has-launched) .rs-lstart-mark) {
  opacity: 0;
}

/* ---------------------------------------------------------------- the words */

.rs-lstart-words {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 22px;
  max-width: 520px;
}

.rs-lstart h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(38px, 4.4vw, 60px);
  line-height: 1.02;
  font-weight: 600;
  letter-spacing: -0.045em;
  color: #ffffff;
}

.rs-lstart-words p {
  margin: 0;
  font-size: 18px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-lstart-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.rs-lstart-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-text-faint);
}

.rs-lstart-facts li {
  margin: 0;
}

.rs-lstart-facts li + li::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 3px;
  margin: 0 10px 3px;
  border-radius: 50%;
  background: var(--rs-orange);
}

/* ------------------------------------------------------------ small screens */

@media (max-width: 960px) {
  .rs-lstart-panel {
    align-items: flex-start;
    min-height: 0;
    padding: 40px 32px 250px;
  }

  .rs-lstart-mark {
    right: 50%;
    bottom: 34px;
    width: min(58%, 300px);
    transform: translateX(50%);
  }

  .rs-lstart-glow {
    right: 10%;
    bottom: -38%;
    width: 80%;
  }

  .rs-lstart-words {
    max-width: none;
  }
}

@media (max-width: 560px) {
  .rs-lstart-inner {
    padding-top: 36px;
    padding-bottom: 40px;
  }

  .rs-lstart-panel {
    padding: 32px 20px 210px;
    border-radius: 22px;
  }

  .rs-lstart-words p {
    font-size: 16.5px;
  }

  .rs-lstart-actions {
    width: 100%;
  }

  /* Three facts do not fit on one line here: one to a line, each behind its own dot */
  .rs-lstart-facts {
    flex-direction: column;
    gap: 5px;
  }

  .rs-lstart-facts li::before {
    content: '';
    display: inline-block;
    width: 3px;
    height: 3px;
    margin: 0 10px 3px 0;
    border-radius: 50%;
    background: var(--rs-orange);
  }

  .rs-lstart-facts li + li::before {
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-lstart-star.is-bright {
    animation: none;
  }

  .rs-lstart-glow {
    transition: none;
  }
}
</style>
