<script setup lang="ts">
/**
 * The logo: a rocket that has just left the cloud of its own launch.
 *
 * At rest it is a still picture, drawn from the numbers in `markGeometry.ts`:
 * three domes on a flat base, a lighter lobe behind the left shoulder, the
 * rocket on a radius of the tall dome, and a cut tapering back into the cloud
 * along its line of flight. The gaps are masks, so they are really empty.
 *
 * It has one motion, the launch, and everything it ever does is a part of it:
 *
 *   1. The cloud swells up from the ground, the tall dome first, then the
 *      shoulders, then the lobe.
 *   2. The cut opens from the middle of the tall dome out to its surface.
 *   3. The rocket comes out of the cloud along the cut, stretched by its own
 *      speed, overshoots, and settles. As it clears the surface the cloud
 *      takes the push: the tall dome swells, then the shoulders, then the lobe.
 *
 * On page load the whole launch plays once. The pointer over the home link is
 * step 3 again, smaller: the rocket pushes forward and holds, the cut flares,
 * the cloud takes the push; it comes back when the pointer leaves.
 *
 * Every moving number is a spring, so a motion that is interrupted carries on
 * from where it is, at the speed it has. Nothing runs while nothing moves.
 * Readers who asked for less motion get the still picture.
 */
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import {
  BASE,
  CLOUD_AT_REST,
  cloudOutline,
  DOMES,
  FILLET,
  GAP,
  LOBE,
  LOBE_PATH,
  placeRocket,
  ROCKET_BODY,
  ROCKET_FINS,
  ROCKET_REST,
  ROCKET_SCALE,
  ROCKET_WINDOW,
  TALL_DOME,
  WAKE_PATH,
  WAKE_TIP,
} from './markGeometry';
import type { Dome } from './markGeometry';
import { createSpring, isSpringAtRest, stepSpring } from './spring';
import type { Spring } from './spring';

const props = withDefaults(defineProps<{ playsLaunch?: boolean }>(), { playsLaunch: true });

// A mask is found by its id, and a page may show the logo more than once
const markId = useId();
const cloudCutId = `${markId}-cloud-cut`;
const lobeCutId = `${markId}-lobe-cut`;
const rocketCutId = `${markId}-rocket-cut`;

const restingRocket = placeRocket(ROCKET_REST);
const ROCKET_AT_REST = `translate(${restingRocket.x} ${restingRocket.y}) rotate(45) scale(${ROCKET_SCALE})`;
const WAKE_AT_REST = `translate(${TALL_DOME[0]} ${TALL_DOME[1]}) rotate(-45) translate(${WAKE_TIP} 0)`;

// ------------------------------------------------------------------ the motion

/** The tail's distance from the middle of the tall dome while the rocket is still inside it. */
const ROCKET_INSIDE = -5;
/** How far forward the rocket holds while the pointer is over the home link. */
const ROCKET_PUSH = 2.6;
/** The tail passes this distance on its way out: the moment the cloud takes the push. */
const CLOUD_SURFACE = 9;
/** How much a dome is smaller than itself when it starts to swell. */
const DOME_START = 0.8;
/** How much wider the cut is while the engine pushes. */
const WAKE_FLARE = 1.4;
/** Simulation steps are this long, whatever the screen's refresh rate. */
const STEP_SECONDS = 1 / 240;
/** A frame that took longer than this (a sleeping tab) counts as this long. */
const LONGEST_FRAME_SECONDS = 1 / 20;

interface Cue {
  atSeconds: number;
  run(): void;
}

const svg = ref<SVGSVGElement>();
const cloudGroup = ref<SVGGElement>();
const rocketCutGroup = ref<SVGGElement>();
const domePath = ref<SVGPathElement>();
const lobePath = ref<SVGPathElement>();
const lobeCutPath = ref<SVGPathElement>();
const rocketCutPath = ref<SVGPathElement>();
const wakePath = ref<SVGPathElement>();
const rocketGroup = ref<SVGGElement>();
const isLive = ref(false);

// One spring per moving number. Each starts where the still picture has it.
const cloudSize = createSpring(1, 180, 19);
const domeSizes = [createSpring(1, 140, 11), createSpring(1, 140, 11), createSpring(1, 140, 11)];
const lobeSize = createSpring(1, 200, 18);
const wakeLength = createSpring(1, 260, 32);
const wakeWidth = createSpring(1, 200, 18);
const rocketDistance = createSpring(ROCKET_REST, 150, 14);
const springs: Spring[] = [cloudSize, ...domeSizes, lobeSize, wakeLength, wakeWidth, rocketDistance];

let cues: Cue[] = [];
let clockSeconds = 0;
let lastFrameTime = 0;
let frameHandle = 0;
let hasCloudTakenPush = true;
let stopListening: (() => void) | undefined;
/** Below 1 the motion plays slower. Only the review hook in development changes it. */
let playbackRate = 1;

function after(seconds: number, run: () => void): void {
  cues.push({ atSeconds: clockSeconds + seconds, run });
}

/** The cloud takes the rocket's push: the tall dome first, then the shoulders, then the lobe. */
function pushCloud(strength: number): void {
  domeSizes[1].velocity += 0.7 * strength;
  after(0.06, () => {
    domeSizes[0].velocity += 0.5 * strength;
    domeSizes[2].velocity += 0.5 * strength;
  });
  after(0.12, () => {
    lobeSize.velocity += 0.6 * strength;
  });
}

function scaleAround(x: number, y: number, scale: number): string {
  const safeScale = Math.max(scale, 0.001);
  return `translate(${x} ${y}) scale(${safeScale}) translate(${-x} ${-y})`;
}

/** Writes the springs' numbers into the picture. */
function draw(): void {
  const swollenDomes = DOMES.map(
    (dome, index): Dome => [dome[0], dome[1], dome[2] * domeSizes[index].value],
  );
  const outline = cloudOutline(swollenDomes, BASE, FILLET);
  domePath.value?.setAttribute('d', outline);
  lobeCutPath.value?.setAttribute('d', outline);
  rocketCutPath.value?.setAttribute('d', outline);

  // The whole cloud grows from the middle of the ground it stands on
  const cloudTransform = scaleAround(TALL_DOME[0], BASE, cloudSize.value);
  cloudGroup.value?.setAttribute('transform', cloudTransform);
  rocketCutGroup.value?.setAttribute('transform', cloudTransform);
  lobePath.value?.setAttribute('transform', scaleAround(LOBE[0], BASE, lobeSize.value));

  const length = Math.max(wakeLength.value, 0.001);
  wakePath.value?.setAttribute(
    'transform',
    `${WAKE_AT_REST} scale(${length} ${length * wakeWidth.value})`,
  );

  // Speed stretches the rocket along its line of flight and narrows it by as much
  const stretch = 1 + Math.min(Math.abs(rocketDistance.velocity) * 0.0022, 0.16);
  const place = placeRocket(rocketDistance.value);
  rocketGroup.value?.setAttribute(
    'transform',
    `translate(${place.x} ${place.y}) rotate(45) scale(${ROCKET_SCALE / Math.sqrt(stretch)} ${ROCKET_SCALE * stretch})`,
  );
}

function runDueCues(): void {
  const dueCues = cues.filter((cue) => cue.atSeconds <= clockSeconds);
  cues = cues.filter((cue) => cue.atSeconds > clockSeconds);
  for (const cue of dueCues) {
    cue.run();
  }
}

function onFrame(time: number): void {
  let remaining = Math.min((time - lastFrameTime) / 1000, LONGEST_FRAME_SECONDS) * playbackRate;
  lastFrameTime = time;
  while (remaining > 0) {
    const step = Math.min(STEP_SECONDS, remaining);
    remaining -= step;
    clockSeconds += step;
    runDueCues();
    for (const spring of springs) {
      stepSpring(spring, step);
    }
    if (!hasCloudTakenPush && rocketDistance.value > CLOUD_SURFACE) {
      hasCloudTakenPush = true;
      pushCloud(1);
    }
  }
  if (cues.length === 0 && springs.every(isSpringAtRest)) {
    // Settled: put every number exactly on its target, so the picture at rest is the still one
    for (const spring of springs) {
      spring.value = spring.target;
      spring.velocity = 0;
    }
    draw();
    frameHandle = 0;
    return;
  }
  draw();
  frameHandle = requestAnimationFrame(onFrame);
}

function wake(): void {
  if (frameHandle === 0) {
    lastFrameTime = performance.now();
    frameHandle = requestAnimationFrame(onFrame);
  }
}

/** The whole launch, from bare ground. */
function playLaunch(): void {
  cues = [];
  hasCloudTakenPush = false;
  for (const spring of springs) {
    spring.velocity = 0;
  }
  cloudSize.value = 0;
  lobeSize.value = 0;
  wakeLength.value = 0;
  wakeWidth.value = 1;
  rocketDistance.value = ROCKET_INSIDE;
  for (const domeSize of domeSizes) {
    domeSize.value = DOME_START;
    domeSize.target = DOME_START;
  }
  cloudSize.target = 0;
  lobeSize.target = 0;
  wakeLength.target = 0;
  rocketDistance.target = ROCKET_INSIDE;
  draw();

  // 1. The cloud swells: the tall dome, the shoulders, the lobe
  after(0.12, () => {
    cloudSize.target = 1;
    domeSizes[1].target = 1;
  });
  after(0.19, () => {
    domeSizes[0].target = 1;
  });
  after(0.25, () => {
    domeSizes[2].target = 1;
  });
  after(0.3, () => {
    lobeSize.target = 1;
  });
  // 2. The cut opens
  after(0.46, () => {
    wakeLength.target = 1;
  });
  // 3. The rocket leaves
  after(0.56, () => {
    rocketDistance.target = ROCKET_REST;
  });
  wake();
}

function push(): void {
  rocketDistance.target = ROCKET_REST + ROCKET_PUSH;
  wakeWidth.target = WAKE_FLARE;
  pushCloud(0.7);
  wake();
}

function release(): void {
  rocketDistance.target = ROCKET_REST;
  wakeWidth.target = 1;
  wake();
}

// The closing section of the home page plays the launch when it arrives, and pushes the
// rocket while the reader is on its main button
defineExpose({ playLaunch, push, release });

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  isLive.value = true;
  // The pointer anywhere on the link the logo is in pushes the rocket, not only on the logo
  const trigger: Element | undefined = svg.value?.closest('a') ?? svg.value;
  trigger?.addEventListener('pointerenter', push);
  trigger?.addEventListener('pointerleave', release);
  trigger?.addEventListener('focus', push);
  trigger?.addEventListener('blur', release);
  stopListening = () => {
    trigger?.removeEventListener('pointerenter', push);
    trigger?.removeEventListener('pointerleave', release);
    trigger?.removeEventListener('focus', push);
    trigger?.removeEventListener('blur', release);
  };
  if (props.playsLaunch) {
    playLaunch();
  }
  if (import.meta.env.DEV) {
    // For reviewing the motion slowly while developing: __rocketMark.play(0.1)
    Object.assign(window, {
      __rocketMark: {
        play(rate = 1) {
          playbackRate = rate;
          playLaunch();
        },
        push,
        release,
      },
    });
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  stopListening?.();
});
</script>

<template>
  <svg
    ref="svg"
    class="rs-mark"
    :class="{ 'is-live': isLive, 'plays-launch': playsLaunch }"
    viewBox="0 1.5 52.5 32.5"
    aria-hidden="true"
    focusable="false"
  >
    <!-- The cut behind the rocket, taken out of the cloud -->
    <mask :id="cloudCutId" maskUnits="userSpaceOnUse" x="-20" y="-20" width="100" height="80">
      <rect x="-20" y="-20" width="100" height="80" fill="#fff" />
      <path ref="wakePath" :d="WAKE_PATH" :transform="WAKE_AT_REST" fill="#000" />
    </mask>
    <!-- The cloud and a gap around it, taken out of the lobe behind it -->
    <mask :id="lobeCutId" maskUnits="userSpaceOnUse" x="-20" y="-20" width="100" height="80">
      <rect x="-20" y="-20" width="100" height="80" fill="#fff" />
      <path
        ref="lobeCutPath"
        :d="CLOUD_AT_REST"
        fill="#000"
        stroke="#000"
        :stroke-width="GAP * 2"
        stroke-linejoin="round"
      />
    </mask>
    <!-- The cloud and a gap around it, taken out of the rocket: it comes out from inside -->
    <mask :id="rocketCutId" maskUnits="userSpaceOnUse" x="-20" y="-20" width="100" height="80">
      <rect x="-20" y="-20" width="100" height="80" fill="#fff" />
      <g ref="rocketCutGroup">
        <path
          ref="rocketCutPath"
          :d="CLOUD_AT_REST"
          fill="#000"
          stroke="#000"
          :stroke-width="GAP * 2"
          stroke-linejoin="round"
        />
      </g>
    </mask>

    <g ref="cloudGroup">
      <g :mask="`url(#${lobeCutId})`">
        <path ref="lobePath" class="rs-mark-lobe" :d="LOBE_PATH" />
      </g>
      <g :mask="`url(#${cloudCutId})`">
        <path ref="domePath" class="rs-mark-dome" :d="CLOUD_AT_REST" />
      </g>
    </g>
    <g class="rs-mark-rocket" :mask="`url(#${rocketCutId})`">
      <g ref="rocketGroup" :transform="ROCKET_AT_REST">
        <path fill-rule="evenodd" :d="ROCKET_BODY + ROCKET_WINDOW" />
        <path :d="ROCKET_FINS" />
      </g>
    </g>
  </svg>
</template>

<style>
.rs-mark {
  display: block;
  flex: none;
  height: 30px;
  width: auto;
  overflow: visible;
  color: var(--rs-ink);
}

.rs-mark-dome {
  fill: var(--rs-orange);
}

.rs-mark-lobe {
  fill: var(--rs-orange-light);
}

.rs-mark-rocket {
  fill: currentColor;
}

/*
 * The page arrives as a still picture and the launch starts from bare ground, so
 * until the script has taken over the logo is held back: otherwise it would show,
 * vanish, and then launch. If the script never comes, the wait ends by itself.
 */
.rs-mark.plays-launch:not(.is-live) {
  animation: rs-mark-wait 2.5s steps(1, end);
}

@keyframes rs-mark-wait {
  from,
  to {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-mark.plays-launch:not(.is-live) {
    animation: none;
  }
}
</style>
