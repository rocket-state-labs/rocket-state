<script setup lang="ts">
/**
 * The picture under "Launch from any orbit": a turning globe with the places
 * the library runs circling it as satellites, and beside it the reader's own
 * machine, a terminal where `npx rocket-state mcp` is running.
 *
 * What it shows is what the server does. One app reports at a time, so one
 * satellite at a time holds a link to the terminal: the link follows the
 * satellite, a report travels along it, and the event the agent would read
 * appears in the terminal. Then another satellite takes the link.
 *
 * The satellites go behind the globe and come round in front of it; which one
 * links next is whichever is in front and has waited longest. The globe's land
 * is a scatter of dots on a ball, turned and drawn each frame, so it has depth.
 * Everything moves on one clock, which runs only while the picture is on screen
 * and the tab is visible. Readers who asked for less motion get one still frame.
 *
 * The picture arrives with its section (`useReveal`): the sky comes in when the
 * section does, and the first link is made once the section is there. Under the
 * terminal's output is a second place the same reports go, for the reader who
 * would rather look than ask: Redux DevTools.
 */
import { withBase } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useInView } from '../../components/useInView';
import { sampleLandDots } from './globeLand';
import type { LandDot } from './globeLand';
import ReduxDevtoolsLogo from './ReduxDevtoolsLogo.vue';
import RuntimeLogo from './RuntimeLogo.vue';
import { RUNTIMES } from './runtimes';
import type { ReportedEvent, Runtime } from './runtimes';

const props = withDefaults(
  defineProps<{
    /** The section has begun to arrive: the sky comes in and starts to turn. */
    isRevealed?: boolean;
    /** The section is there: the first link can be made. */
    hasArrived?: boolean;
    /** The reader has seen the section arrive in this visit: the sky is simply there. */
    skipsEntrance?: boolean;
  }>(),
  { isRevealed: true, hasArrived: true, skipsEntrance: false },
);

const emit = defineEmits<{ link: [runtimeId: string] }>();

interface Orbit {
  /** Its long radius, as a share of the widest orbit. */
  reach: number;
  /** How far it is turned on the page, in degrees. */
  tilt: number;
  /** Seconds for one turn. */
  period: number;
}

// All three take the same time for a turn. Real ones would not, but then the
// satellites would bunch up; this way they stay evenly spread round the globe.
const ORBITS: Orbit[] = [
  { reach: 1, tilt: -15, period: 32 },
  { reach: 0.8, tilt: 11, period: 32 },
  { reach: 0.61, tilt: -5, period: 32 },
];

const COMMAND = 'npx rocket-state mcp';
const COPIED_MILLISECONDS = 1600;

/** A link is held this long, in seconds; the two reports leave at these moments of it. */
const LINK_SECONDS = 5.4;
const REPORT_TIMES = [0.5, 2.1];
const REPORT_TRAVEL_SECONDS = 0.62;
/** After a link is let go, this long passes before the next is made. */
const PAUSE_SECONDS = 0.5;
/** The satellite that just had the link may have it again only after this long with no other in reach. */
const SAME_AGAIN_SECONDS = 3;
/** A satellite can take the link once it is this far round to the front (1 is nearest). */
const NEAR_ENOUGH = 0.3;
const LONGEST_FRAME_SECONDS = 1 / 15;

/** The world turns once in this many seconds, leaning back by this many degrees. */
const GLOBE_TURN_SECONDS = 80;
const GLOBE_LEAN = (18 * Math.PI) / 180;
/** The longitude facing the reader when the page arrives: the Atlantic, Africa coming round. */
const GLOBE_START = (25 * Math.PI) / 180;
const LAND_SPACING_DEGREES = 4.5;

interface ShownEvent extends ReportedEvent {
  id: number;
}

const root = ref<HTMLElement>();
const stage = ref<HTMLElement>();
const terminal = ref<HTMLElement>();
const globeCanvas = ref<HTMLCanvasElement>();
const satelliteElements = ref<HTMLElement[]>([]);
const beam = ref<SVGLineElement>();
const reportDots = ref<SVGCircleElement[]>([]);

const layout = reactive({
  isReady: false,
  isStacked: false,
  isSmall: false,
  stageHeight: 300,
  centerX: 0,
  centerY: 0,
  globeRadius: 70,
  reach: 230,
  flatness: 0.34,
  /** Where the link lands on the terminal, from the top left of the whole picture. */
  antennaX: 0,
  antennaY: 0,
});

const linkedRuntime = ref<Runtime>();
const shownEvents = ref<ShownEvent[]>([]);
const isLinkLive = ref(false);
const hasCopied = ref(false);

const isInView = useInView(root, 0.15);
const isMounted = ref(false);
const isTabHidden = ref(false);
const prefersReducedMotion = ref(false);
const isRunning = computed(
  () =>
    isMounted.value &&
    props.isRevealed &&
    isInView.value &&
    !isTabHidden.value &&
    !prefersReducedMotion.value,
);

async function copyCommand(): Promise<void> {
  try {
    await navigator.clipboard.writeText(COMMAND);
    hasCopied.value = true;
    setTimeout(() => {
      hasCopied.value = false;
    }, COPIED_MILLISECONDS);
  } catch {
    // Clipboard access can be refused; the command is on screen to copy by hand
  }
}

// ------------------------------------------------------------------ geometry

function measure(): void {
  const rootElement = root.value;
  const stageElement = stage.value;
  const terminalElement = terminal.value;
  if (rootElement === undefined || stageElement === undefined || terminalElement === undefined) {
    return;
  }
  const stageWidth = stageElement.clientWidth;
  const isSmall = stageWidth < 440;
  const reach = Math.min(stageWidth / 2 - (isSmall ? 24 : 50), 240);
  const flatness = isSmall ? 0.44 : 0.34;
  // The tallest any orbit stands above or below the middle, turned as it is
  let orbitHalfHeight = 0;
  for (const orbit of ORBITS) {
    const tilt = (orbit.tilt * Math.PI) / 180;
    const long = reach * orbit.reach;
    const short = long * flatness;
    orbitHalfHeight = Math.max(
      orbitHalfHeight,
      Math.sqrt((long * Math.sin(tilt)) ** 2 + (short * Math.cos(tilt)) ** 2),
    );
  }
  // A satellite's body is above and below its place; its name hangs under it
  const roomAbove = isSmall ? 22 : 26;
  const roomBelow = isSmall ? 22 : 48;
  layout.isSmall = isSmall;
  layout.reach = reach;
  layout.flatness = flatness;
  layout.globeRadius = Math.min(reach * 0.31, 72);
  // Everything that moves is placed from the top left of the whole picture
  const rootBox = rootElement.getBoundingClientRect();
  const stageBox = stageElement.getBoundingClientRect();
  const terminalBox = terminalElement.getBoundingClientRect();
  layout.centerX = stageBox.left - rootBox.left + stageWidth / 2;
  layout.centerY = stageBox.top - rootBox.top + orbitHalfHeight + roomAbove;
  layout.stageHeight = orbitHalfHeight * 2 + roomAbove + roomBelow;

  // Side by side, the link lands on the terminal's near edge; stacked, on its top
  const terminalLeft = terminalBox.left - rootBox.left;
  const terminalTop = terminalBox.top - rootBox.top;
  layout.isStacked = terminalBox.left < stageBox.right - 8;
  if (layout.isStacked) {
    layout.antennaX = terminalLeft + terminalBox.width / 2;
    layout.antennaY = terminalTop;
  } else {
    layout.antennaX = terminalLeft;
    layout.antennaY = terminalTop + 26;
  }
  layout.isReady = true;
}

/** Where a satellite is at a moment, and how near the reader it is (1 in front, -1 behind). */
function locate(runtime: Runtime, seconds: number): { x: number; y: number; nearness: number } {
  const orbit = ORBITS[runtime.orbit];
  const turn = 2 * Math.PI * (runtime.phase + seconds / orbit.period);
  const tilt = (orbit.tilt * Math.PI) / 180;
  const long = layout.reach * orbit.reach;
  const short = long * layout.flatness;
  const alongLong = long * Math.cos(turn);
  const alongShort = short * Math.sin(turn);
  return {
    x: layout.centerX + alongLong * Math.cos(tilt) - alongShort * Math.sin(tilt),
    y: layout.centerY + alongLong * Math.sin(tilt) + alongShort * Math.cos(tilt),
    // The lower half of an orbit is the half nearer the reader
    nearness: Math.sin(turn),
  };
}

const orbitShapes = computed(() =>
  ORBITS.map((orbit) => {
    const long = layout.reach * orbit.reach;
    const short = long * layout.flatness;
    return {
      long,
      short,
      transform: `translate(${layout.centerX} ${layout.centerY}) rotate(${orbit.tilt})`,
      // The near half: from the right-hand end, round under the middle, to the left-hand end
      nearHalf: `M${long} 0A${long} ${short} 0 0 1 ${-long} 0`,
    };
  }),
);

// ----------------------------------------------------------------- the globe

let landDots: LandDot[] = [];

function drawGlobe(): void {
  const canvas = globeCanvas.value;
  const context = canvas?.getContext('2d');
  if (canvas === undefined || context === null || context === undefined) {
    return;
  }
  const size = layout.globeRadius * 2;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const pixels = Math.round(size * pixelRatio);
  if (canvas.width !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, size, size);

  const radius = layout.globeRadius - 1.5;
  const turn = GLOBE_START + (clockSeconds / GLOBE_TURN_SECONDS) * 2 * Math.PI;
  const cosTurn = Math.cos(turn);
  const sinTurn = Math.sin(turn);
  const cosLean = Math.cos(GLOBE_LEAN);
  const sinLean = Math.sin(GLOBE_LEAN);
  const styles = getComputedStyle(canvas);
  const orange = styles.getPropertyValue('--rs-orange').trim();
  const light = styles.getPropertyValue('--rs-orange-light').trim();

  for (const dot of landDots) {
    // Turn the world about its axis, then lean the axis back
    const turnedX = dot.x * cosTurn + dot.z * sinTurn;
    const turnedZ = dot.z * cosTurn - dot.x * sinTurn;
    const y = dot.y * cosLean - turnedZ * sinLean;
    const depth = dot.y * sinLean + turnedZ * cosLean;
    if (depth <= 0.03) {
      continue;
    }
    // Toward the edge a dot is seen slantwise: smaller and fainter
    context.globalAlpha = 0.28 + 0.72 * depth;
    context.fillStyle = dot.isLight ? light : orange;
    context.beginPath();
    context.arc(
      size / 2 + radius * turnedX,
      size / 2 - radius * y,
      radius * 0.027 * (0.5 + 0.5 * depth),
      0,
      2 * Math.PI,
    );
    context.fill();
  }
  context.globalAlpha = 1;
}

// --------------------------------------------------------------------- clock

let clockSeconds = 0;
let lastFrameTime = 0;
let frameHandle = 0;
let linkStartedAt = -1;
let linkEndedAt = -PAUSE_SECONDS;
let reportsSent = 0;
let nextEventId = 12;
const lastLinkedAt = new Map<string, number>();

function drawSatellites(): void {
  RUNTIMES.forEach((runtime, index) => {
    const element = satelliteElements.value[index];
    if (element === undefined) {
      return;
    }
    const place = locate(runtime, clockSeconds);
    const near = (place.nearness + 1) / 2;
    const scale = 0.8 + 0.2 * near;
    element.style.transform = `translate3d(${place.x}px, ${place.y}px, 0) translate(-50%, -50%) scale(${scale})`;
    element.style.opacity = String(0.5 + 0.5 * near);
    element.style.zIndex = place.nearness > 0 ? '4' : '1';
  });
}

function drawLink(): void {
  const line = beam.value;
  const runtime = linkedRuntime.value;
  if (line === undefined || runtime === undefined) {
    return;
  }
  const from = locate(runtime, clockSeconds);
  const to = { x: layout.antennaX, y: layout.antennaY };
  line.setAttribute('x1', String(from.x));
  line.setAttribute('y1', String(from.y));
  line.setAttribute('x2', String(to.x));
  line.setAttribute('y2', String(to.y));

  const sinceLink = clockSeconds - linkStartedAt;
  REPORT_TIMES.forEach((leavesAt, index) => {
    const dot = reportDots.value[index];
    if (dot === undefined) {
      return;
    }
    const progress = (sinceLink - leavesAt) / REPORT_TRAVEL_SECONDS;
    const isTravelling = isLinkLive.value && progress > 0 && progress < 1;
    dot.style.opacity = isTravelling ? '1' : '0';
    if (isTravelling) {
      // It starts quickly and slows as it arrives
      const eased = 1 - (1 - progress) ** 2;
      dot.setAttribute('cx', String(from.x + (to.x - from.x) * eased));
      dot.setAttribute('cy', String(from.y + (to.y - from.y) * eased));
    }
  });
}

/** The satellite in front that has gone longest without the link. */
function chooseNextRuntime(): Runtime | undefined {
  const candidates = RUNTIMES.filter((runtime) => {
    const now = locate(runtime, clockSeconds).nearness;
    // It must still be in front when the link ends, or the link would pass through the globe
    const atEnd = locate(runtime, clockSeconds + LINK_SECONDS).nearness;
    return now > NEAR_ENOUGH && atEnd > 0.12;
  });
  // Another satellite is always better than the same one twice; the same one may
  // have the link again only when no other has come round for a while
  const others = candidates.filter((runtime) => runtime.id !== linkedRuntime.value?.id);
  const hasWaitedForAnother = clockSeconds - linkEndedAt >= SAME_AGAIN_SECONDS;
  const choices = others.length > 0 || !hasWaitedForAnother ? others : candidates;
  if (choices.length === 0) {
    return undefined;
  }
  return choices.reduce((longestWaiting, runtime) =>
    (lastLinkedAt.get(runtime.id) ?? -Infinity) < (lastLinkedAt.get(longestWaiting.id) ?? -Infinity)
      ? runtime
      : longestWaiting,
  );
}

function startLink(runtime: Runtime): void {
  linkedRuntime.value = runtime;
  shownEvents.value = [];
  isLinkLive.value = true;
  linkStartedAt = clockSeconds;
  reportsSent = 0;
  lastLinkedAt.set(runtime.id, clockSeconds);
  emit('link', runtime.id);
}

function showReport(runtime: Runtime, index: number): void {
  shownEvents.value.push({ ...runtime.events[index], id: nextEventId });
  nextEventId += 1;
}

function advance(): void {
  const runtime = linkedRuntime.value;
  if (isLinkLive.value && runtime !== undefined) {
    const sinceLink = clockSeconds - linkStartedAt;
    while (
      reportsSent < REPORT_TIMES.length &&
      sinceLink >= REPORT_TIMES[reportsSent] + REPORT_TRAVEL_SECONDS
    ) {
      showReport(runtime, reportsSent);
      reportsSent += 1;
    }
    const hasGoneBehind = locate(runtime, clockSeconds).nearness < 0.05;
    if (sinceLink >= LINK_SECONDS || hasGoneBehind) {
      isLinkLive.value = false;
      linkEndedAt = clockSeconds;
    }
    return;
  }
  // The satellites drift as the section arrives; the first report waits until it is there
  if (!props.hasArrived) {
    return;
  }
  if (clockSeconds - linkEndedAt >= PAUSE_SECONDS) {
    const next = chooseNextRuntime();
    if (next !== undefined) {
      startLink(next);
    }
  }
}

function drawEverything(): void {
  drawGlobe();
  drawSatellites();
  drawLink();
}

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  clockSeconds += Math.min((time - lastFrameTime) / 1000, LONGEST_FRAME_SECONDS);
  lastFrameTime = time;
  advance();
  drawEverything();
}

watch(isRunning, (shouldRun) => {
  cancelAnimationFrame(frameHandle);
  if (shouldRun) {
    lastFrameTime = performance.now();
    frameHandle = requestAnimationFrame(onFrame);
  }
});

// The terminal rose into place as the section arrived; the link must land where it is now
watch(
  () => props.hasArrived,
  () => {
    measure();
    void nextTick(drawEverything);
  },
);

/** One frame that says it all, for readers who asked for less motion. */
function showStill(): void {
  const runtime = chooseNextRuntime() ?? RUNTIMES[2];
  startLink(runtime);
  showReport(runtime, 0);
  showReport(runtime, 1);
  reportsSent = REPORT_TIMES.length;
  void nextTick(drawEverything);
}

// -------------------------------------------------------------------- set up

let stopWatchingPage: (() => void) | undefined;

onMounted(() => {
  prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  landDots = sampleLandDots(LAND_SPACING_DEGREES);

  const resizeObserver = new ResizeObserver(() => {
    measure();
    void nextTick(drawEverything);
  });
  if (root.value !== undefined) {
    resizeObserver.observe(root.value);
  }
  // The dots are drawn in the theme's colours, so a change of theme needs them drawn again
  const themeObserver = new MutationObserver(() => drawGlobe());
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  stopWatchingPage = () => {
    resizeObserver.disconnect();
    themeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };

  measure();
  void nextTick(() => {
    // The stage has its real height now, which moves what stands beside or under it
    measure();
    drawEverything();
    if (prefersReducedMotion.value) {
      showStill();
    }
    isMounted.value = true;
  });
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  stopWatchingPage?.();
});
</script>

<template>
  <div
    ref="root"
    class="rs-orbit"
    :class="{
      'is-ready': layout.isReady,
      'is-shown': isRevealed,
      'skips-entrance': skipsEntrance,
      'is-small': layout.isSmall,
      'is-stacked': layout.isStacked,
    }"
    :style="{
      '--rs-globe': `${layout.globeRadius * 2}px`,
      '--rs-globe-x': `${layout.centerX}px`,
      '--rs-globe-y': `${layout.centerY}px`,
    }"
  >
    <p class="visually-hidden">
      An animation: a globe with five satellites circling it, one each for JavaScript, Node.js,
      React, React Native and Next.js. One at a time, a satellite sends its app's state changes
      to the Rocket State MCP server running in a terminal on your machine, where they are listed.
    </p>

    <div ref="stage" class="rs-orbit-stage" :style="{ height: `${layout.stageHeight}px` }" />

    <div class="rs-orbit-side">
      <div class="rs-orbit-before"><slot /></div>
      <div
        ref="terminal"
        class="rs-orbit-terminal rs-rise"
        :class="{ 'is-live': isLinkLive }"
        style="--rs-rise-order: 4"
      >
        <i class="rs-orbit-antenna" aria-hidden="true" />
        <button
          type="button"
          class="rs-orbit-command"
          :title="hasCopied ? 'Copied' : 'Copy the command'"
          @click="copyCommand"
        >
          <span class="rs-orbit-dollar" aria-hidden="true">$</span>
          <code>{{ COMMAND }}</code>
          <span class="rs-orbit-copy" :class="{ 'has-copied': hasCopied }">
            <svg v-if="hasCopied" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.4 8.6 6.6 11.6 12.8 4.8" /></svg>
            <svg v-else viewBox="0 0 16 16" aria-hidden="true"><rect x="5.4" y="5.4" width="8" height="8" rx="1.8" /><path d="M10.6 3.2a1.6 1.6 0 0 0-1.5-.6H4.2a1.6 1.6 0 0 0-1.6 1.6v4.9a1.6 1.6 0 0 0 .6 1.5" /></svg>
            <span class="visually-hidden" aria-live="polite">{{ hasCopied ? 'Copied' : '' }}</span>
          </span>
        </button>
        <div class="rs-orbit-output" aria-hidden="true">
          <div class="rs-orbit-from">
            <Transition name="rs-orbit-swap" mode="out-in">
              <span v-if="linkedRuntime" :key="linkedRuntime.id">
                <RuntimeLogo :runtime="linkedRuntime.id" />
                <b>{{ linkedRuntime.name }}</b>
                is reporting
              </span>
              <span v-else class="is-waiting">waiting for an app</span>
            </Transition>
          </div>
          <TransitionGroup name="rs-orbit-event" tag="div" class="rs-orbit-events">
            <div v-for="event in shownEvents" :key="event.id" class="rs-orbit-event">
              <span class="rs-orbit-event-id">#{{ event.id }}</span>
              <span class="rs-orbit-event-type">{{ event.type }}</span>
              <span class="rs-orbit-event-fields">
                <span v-for="field in event.fields" :key="field.key">
                  <i>{{ field.key }}</i>
                  {{ field.value }}
                </span>
              </span>
            </div>
          </TransitionGroup>
        </div>
        <a class="rs-orbit-devtools" :href="withBase('/learn/practice/devtools')">
          <ReduxDevtoolsLogo :is-turning="isRunning" />
          <span class="rs-orbit-devtools-words">
            <b>Redux DevTools works out of the box.</b>
            Bring the tools you already know.
          </span>
          <svg class="rs-orbit-devtools-arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h9.4M8.6 4l4 4-4 4" />
          </svg>
        </a>
      </div>
      <div class="rs-orbit-after"><slot name="after" /></div>
    </div>

    <!-- Everything that moves is laid over the two columns, measured from the whole picture -->
    <div class="rs-orbit-sky" aria-hidden="true">
      <svg v-if="layout.isReady" class="rs-orbit-lines is-far">
        <ellipse
          v-for="(shape, index) in orbitShapes"
          :key="index"
          :rx="shape.long"
          :ry="shape.short"
          :transform="shape.transform"
        />
      </svg>

      <div class="rs-globe"><canvas ref="globeCanvas" /></div>

      <svg v-if="layout.isReady" class="rs-orbit-lines is-near">
        <path
          v-for="(shape, index) in orbitShapes"
          :key="index"
          :d="shape.nearHalf"
          :transform="shape.transform"
        />
      </svg>

      <div
        v-for="(runtime, index) in RUNTIMES"
        :key="runtime.id"
        ref="satelliteElements"
        class="rs-satellite"
        :class="{ 'is-linked': isLinkLive && linkedRuntime?.id === runtime.id }"
        :style="{ '--rs-pop-order': index }"
      >
        <span class="rs-satellite-craft">
          <span class="rs-satellite-panel" />
          <span class="rs-satellite-body"><RuntimeLogo :runtime="runtime.id" /></span>
          <span class="rs-satellite-panel" />
          <span class="rs-satellite-name">{{ runtime.name }}</span>
        </span>
      </div>

      <svg v-if="layout.isReady" class="rs-orbit-link" :class="{ 'is-live': isLinkLive }">
        <line ref="beam" />
        <circle v-for="index in 2" :key="index" ref="reportDots" r="4" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.rs-orbit {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  gap: 48px;
  align-items: center;
  width: 100%;
}

.rs-orbit-side {
  position: relative;
  z-index: 6;
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.rs-orbit-sky {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.6s ease;
}

.rs-orbit.is-ready.is-shown .rs-orbit-sky {
  opacity: 1;
}

/*
 * As the sky comes in, the globe grows to its size and the satellites pop out one
 * after another. A satellite's place is a `transform` the clock writes every frame,
 * so what grows is the craft inside it, about its own middle.
 */
.rs-globe {
  scale: 0.84;
  transition: scale 1s cubic-bezier(0.2, 0.9, 0.25, 1.12) 0.05s;
}

.rs-satellite-craft {
  scale: 0.4;
  transition: scale 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.35);
  transition-delay: calc(0.25s + var(--rs-pop-order, 0) * 0.09s);
}

.rs-orbit.is-ready.is-shown .rs-globe,
.rs-orbit.is-ready.is-shown .rs-satellite-craft {
  scale: 1;
}

/* Back on the home page after seeing it: the sky is simply there */
.rs-orbit.skips-entrance .rs-orbit-sky,
.rs-orbit.skips-entrance .rs-globe,
.rs-orbit.skips-entrance .rs-satellite-craft {
  transition: none;
}

/* ------------------------------------------------------------------- orbits */

.rs-orbit-lines,
.rs-orbit-link {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.rs-orbit-lines {
  fill: none;
  stroke: var(--rs-text-ghost);
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-dasharray: 1.5 7;
}

.rs-orbit-lines.is-far {
  z-index: 0;
  opacity: 0.5;
}

.rs-orbit-lines.is-near {
  z-index: 3;
  opacity: 0.9;
}

/* -------------------------------------------------------------------- globe */

.rs-globe {
  --sea-lit: #ffffff;
  --sea: #fff4e6;
  --sea-shade: #f3dcc0;
  position: absolute;
  left: var(--rs-globe-x);
  top: var(--rs-globe-y);
  z-index: 2;
  width: var(--rs-globe);
  height: var(--rs-globe);
  translate: -50% -50%;
  border-radius: 50%;
  /* A ball lit from the upper left: bright there, in shade at the lower right */
  background: radial-gradient(circle at 32% 26%, var(--sea-lit) 0, var(--sea) 46%, var(--sea-shade) 100%);
  /* Its edge, the light it gives off, and the shadow it stands on */
  box-shadow:
    inset 0 0 0 1.5px var(--rs-ink),
    inset -10px -12px 22px -8px rgba(22, 24, 28, 0.2),
    0 0 0 8px rgba(246, 130, 31, 0.07),
    0 0 46px 4px rgba(246, 130, 31, 0.24),
    0 24px 36px -20px rgba(22, 24, 28, 0.4);
}

.dark .rs-globe {
  --sea-lit: #343842;
  --sea: #1f2228;
  --sea-shade: #121418;
  box-shadow:
    inset 0 0 0 1.5px var(--rs-ink),
    inset -10px -12px 22px -8px rgba(0, 0, 0, 0.6),
    0 0 0 8px rgba(246, 130, 31, 0.08),
    0 0 56px 6px rgba(246, 130, 31, 0.28),
    0 24px 36px -20px rgba(0, 0, 0, 0.8);
}

.rs-globe canvas {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
}

/* --------------------------------------------------------------- satellites */

.rs-satellite {
  position: absolute;
  left: 0;
  top: 0;
  will-change: transform;
}

.rs-satellite-craft {
  position: relative;
  display: flex;
  align-items: center;
}

.rs-satellite-body {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 12px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 10px 20px -10px rgba(22, 24, 28, 0.35);
  transition:
    border-color 0.3s ease,
    box-shadow 0.3s ease;
}

.rs-satellite-body .rs-runtime-logo {
  width: 23px;
  height: 23px;
}

/* A solar panel on each side, on a short arm */
.rs-satellite-panel {
  position: relative;
  width: 18px;
  height: 13px;
  margin: 0 4px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 3px;
  background:
    repeating-linear-gradient(90deg, transparent 0 4px, var(--rs-border-strong) 4px 5px),
    var(--rs-paper-tint);
}

.rs-satellite-panel::after {
  content: '';
  position: absolute;
  top: 50%;
  width: 5px;
  height: 1px;
  background: var(--rs-border-strong);
}

.rs-satellite-panel:first-child::after {
  left: 100%;
}

.rs-satellite-panel:nth-child(3)::after {
  right: 100%;
}

.rs-satellite-name {
  position: absolute;
  left: 50%;
  top: calc(100% + 6px);
  transform: translateX(-50%);
  padding: 0 7px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  line-height: 18px;
  color: var(--rs-text-muted);
  white-space: nowrap;
  transition:
    border-color 0.3s ease,
    color 0.3s ease;
}

/* The one that holds the link */
.rs-satellite.is-linked .rs-satellite-body {
  border-color: var(--rs-orange);
  box-shadow:
    0 0 0 4px rgba(246, 130, 31, 0.18),
    0 10px 20px -10px rgba(246, 130, 31, 0.6);
}

.rs-satellite.is-linked .rs-satellite-name {
  border-color: rgba(246, 130, 31, 0.6);
  color: var(--rs-text);
}

/* --------------------------------------------------------------------- link */

.rs-orbit-link {
  z-index: 5;
  opacity: 0;
  transition: opacity 0.35s ease;
}

.rs-orbit-link.is-live {
  opacity: 1;
}

.rs-orbit-link line {
  stroke: var(--rs-orange);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2 7;
  animation: rs-orbit-march 0.7s linear infinite;
}

@keyframes rs-orbit-march {
  to {
    stroke-dashoffset: -9;
  }
}

.rs-orbit-link circle {
  fill: var(--rs-orange);
  opacity: 0;
  filter: drop-shadow(0 0 6px rgba(246, 130, 31, 0.9));
}

/* ----------------------------------------------------------------- terminal */

.rs-orbit-terminal {
  position: relative;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
  text-align: left;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 18px 40px -16px rgba(22, 24, 28, 0.45);
}

/* Where the link lands: on the near edge beside the picture, on top under it */
.rs-orbit-antenna {
  position: absolute;
  left: -6px;
  top: 20px;
  width: 12px;
  height: 12px;
  border: 2.5px solid var(--rs-panel);
  border-radius: 50%;
  background: var(--rs-panel-label);
  box-shadow: 0 0 0 1px var(--rs-panel-border);
  transition:
    background-color 0.3s ease,
    box-shadow 0.3s ease;
}

.rs-orbit.is-stacked .rs-orbit-antenna {
  left: 50%;
  top: -6px;
  margin-left: -6px;
}

.rs-orbit-terminal.is-live .rs-orbit-antenna {
  background: var(--rs-orange);
  box-shadow:
    0 0 0 1px var(--rs-panel-border),
    0 0 0 5px rgba(246, 130, 31, 0.25);
}

.rs-orbit-command {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  height: 52px;
  padding: 0 10px 0 20px;
  border: 0;
  border-bottom: 1px solid var(--rs-panel-border);
  border-radius: 13px 13px 0 0;
  background: none;
  font-family: var(--rs-font-mono);
  font-size: 15.5px;
  color: var(--rs-panel-bright);
  text-align: left;
  cursor: pointer;
}

.rs-orbit-command:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -3px;
}

.rs-orbit-dollar {
  color: var(--rs-panel-label);
  user-select: none;
}

.rs-orbit-command code {
  flex: 1;
  min-width: 0;
  font: inherit;
  white-space: nowrap;
}

.rs-orbit-copy {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  color: var(--rs-panel-label);
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.rs-orbit-command:hover .rs-orbit-copy {
  background: var(--rs-panel-soft);
  color: var(--rs-panel-bright);
}

.rs-orbit-copy.has-copied {
  color: var(--rs-orange-light);
}

.rs-orbit-copy svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-orbit-output {
  padding: 12px 20px 16px;
}

.rs-orbit-from {
  height: 22px;
  font-family: var(--rs-font-body);
  font-size: 13px;
  color: var(--rs-panel-label);
}

.rs-orbit-from span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}

.rs-orbit-from b {
  font-weight: 600;
  color: var(--rs-panel-bright);
}

.rs-orbit-from .rs-runtime-logo {
  width: 18px;
  height: 18px;
}

.rs-orbit-swap-enter-active,
.rs-orbit-swap-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.rs-orbit-swap-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.rs-orbit-swap-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

/* Room for two events, always: the terminal does not change size as they come and go */
.rs-orbit-events {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 78px;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.45;
}

.rs-orbit-event {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 9px;
}

.rs-orbit-event-id {
  color: var(--rs-panel-label);
}

.rs-orbit-event-type {
  color: var(--rs-panel-bright);
  font-weight: 500;
}

.rs-orbit-event-fields {
  grid-column: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  white-space: nowrap;
}

.rs-orbit-event-fields i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.rs-orbit-event-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-orbit-event-enter-from {
  opacity: 0;
  transform: translateX(-10px);
}

.rs-orbit-event-leave-active {
  display: none !important;
}

/* ------------------------------------------------------------ Redux DevTools */

/* The other place the reports go: the tool a React developer already has open */
.rs-orbit-devtools {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 12px 9px 18px;
  border-top: 1px solid var(--rs-panel-border);
  border-radius: 0 0 13px 13px;
  background: var(--rs-panel-soft);
  font-family: var(--rs-font-body);
  font-size: 13px;
  line-height: 1.4;
  color: var(--rs-panel-label);
  text-decoration: none;
  transition: background-color 0.2s ease;
}

.rs-orbit-devtools .rs-redux-devtools {
  flex: none;
  width: 26px;
  height: 26px;
}

.rs-orbit-devtools-words {
  flex: 1;
  min-width: 0;
}

.rs-orbit-devtools b {
  margin-right: 3px;
  font-weight: 600;
  color: var(--rs-panel-bright);
}

.rs-orbit-devtools-arrow {
  flex: none;
  width: 28px;
  height: 28px;
  padding: 7px;
  border-radius: 8px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition:
    transform 0.2s ease,
    color 0.2s ease;
}

.rs-orbit-devtools:hover {
  background: #262a30;
}

.rs-orbit-devtools:hover .rs-orbit-devtools-arrow {
  color: var(--rs-panel-bright);
  transform: translateX(3px);
}

.rs-orbit-devtools:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -3px;
}

/* ------------------------------------------------------------ small screens */

/*
 * One column: the words first, then the picture, then the terminal under it, so
 * the link runs straight down from a satellite to the terminal and crosses nothing.
 * The side column gives its three parts to the grid to be put in that order.
 */
@media (max-width: 900px) {
  .rs-orbit {
    grid-template-columns: minmax(0, 1fr);
    gap: 26px;
  }

  .rs-orbit-side {
    display: contents;
  }

  .rs-orbit-stage {
    order: 1;
  }

  .rs-orbit-terminal {
    order: 2;
    z-index: 6;
  }

  .rs-orbit-after {
    order: 3;
    margin-top: -8px;
  }
}

.rs-orbit.is-stacked .rs-orbit-event-enter-from {
  transform: translateY(-8px);
}

.rs-orbit.is-small .rs-satellite-body {
  width: 34px;
  height: 34px;
  border-radius: 10px;
}

.rs-orbit.is-small .rs-satellite-body .rs-runtime-logo {
  width: 20px;
  height: 20px;
}

.rs-orbit.is-small .rs-satellite-panel {
  width: 12px;
  height: 10px;
  margin: 0 3px;
}

.rs-orbit.is-small .rs-satellite-panel::after {
  width: 4px;
}

.rs-orbit.is-small .rs-satellite-name {
  display: none;
}

.rs-orbit.is-small .rs-orbit-command {
  font-size: 14px;
  padding-left: 16px;
}

.rs-orbit.is-small .rs-orbit-output {
  padding: 12px 16px 14px;
}

/* On a narrow terminal an event's fields take a line each */
.rs-orbit.is-small .rs-orbit-events {
  height: 116px;
}

@media (prefers-reduced-motion: reduce) {
  .rs-orbit-link line {
    animation: none;
  }

  .rs-orbit-sky,
  .rs-globe,
  .rs-satellite-craft {
    transition: none;
  }

  .rs-orbit-devtools-arrow {
    transition: none;
  }
}
</style>
