import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { useInView } from '../../components/useInView';

/**
 * The clock of a scripted replay: cues run at their time, the replay ends, fades for a
 * moment and starts again. It moves only while its element is on screen, the tab is visible,
 * the reader has not paused it, and `canStart` says the page is ready for it (a section of
 * the home page waits until it has arrived). A reader who asked for less motion gets the
 * finished replay as a still, and a play button.
 *
 * Used by the scenes of one session (`AdapterScene.vue` and `MissionScene.vue`).
 */
export interface ReplayCue<Stage> {
  at: number;
  run(stage: Stage): void;
}

export interface ReplayOptions<Stage> {
  cues: Array<ReplayCue<Stage>>;
  stage: Stage;
  /** Milliseconds from the first cue to the hand-over to the next replay. */
  duration: number;
  /** Puts the stage as it is before anything has happened. */
  reset(): void;
  /** A still shows where things ended up, not something on its way there. */
  settleForStill(): void;
  /** Where the share played so far is written, as `--<name>` on `progressElement`. */
  progressElement: Ref<HTMLElement | undefined>;
  progressProperty: string;
  canStart?: Ref<boolean>;
}

/** How long the finished replay fades before it starts again. */
const HANDOVER_MILLISECONDS = 420;
/** A frame that took longer than this (a sleeping tab, a breakpoint) counts as this long. */
const LONGEST_FRAME_MILLISECONDS = 64;

export function useReplay<Stage>(root: Ref<HTMLElement | undefined>, options: ReplayOptions<Stage>) {
  const isInView = useInView(root, 0.25);
  const isMounted = ref(false);
  const isTabHidden = ref(false);
  const isPausedByReader = ref(false);
  const isHandingOver = ref(false);
  const canStart = options.canStart ?? ref(true);

  const isRunning = computed(
    () =>
      isMounted.value &&
      canStart.value &&
      isInView.value &&
      !isTabHidden.value &&
      !isPausedByReader.value,
  );

  let elapsed = 0;
  let nextCueIndex = 0;
  let lastFrameTime = 0;
  let frameHandle = 0;

  function showProgress(): void {
    const share = Math.min(1, elapsed / options.duration);
    options.progressElement.value?.style.setProperty(options.progressProperty, share.toFixed(4));
  }

  function runCuesUntil(time: number): void {
    while (nextCueIndex < options.cues.length && options.cues[nextCueIndex].at <= time) {
      options.cues[nextCueIndex].run(options.stage);
      nextCueIndex += 1;
    }
  }

  function loadReplay(): void {
    options.reset();
    isHandingOver.value = false;
    elapsed = 0;
    nextCueIndex = 0;
    showProgress();
  }

  function showFinishedReplay(): void {
    runCuesUntil(Number.POSITIVE_INFINITY);
    options.settleForStill();
    elapsed = options.duration;
    showProgress();
  }

  function onFrame(time: number): void {
    frameHandle = requestAnimationFrame(onFrame);
    elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
    lastFrameTime = time;
    runCuesUntil(elapsed);
    showProgress();
    if (elapsed >= options.duration) {
      isHandingOver.value = true;
    }
    if (elapsed >= options.duration + HANDOVER_MILLISECONDS) {
      loadReplay();
    }
  }

  watch(isRunning, (shouldRun) => {
    cancelAnimationFrame(frameHandle);
    if (shouldRun) {
      lastFrameTime = performance.now();
      frameHandle = requestAnimationFrame(onFrame);
    }
  });

  function togglePause(): void {
    if (isPausedByReader.value && nextCueIndex >= options.cues.length) {
      // Paused on a finished replay: play starts it from the beginning
      loadReplay();
    }
    isPausedByReader.value = !isPausedByReader.value;
  }

  let stopWatchingPage: (() => void) | undefined;

  onMounted(() => {
    const onVisibilityChange = (): void => {
      isTabHidden.value = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    stopWatchingPage = () => document.removeEventListener('visibilitychange', onVisibilityChange);
    loadReplay();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      isPausedByReader.value = true;
      showFinishedReplay();
    }
    isMounted.value = true;
  });

  onBeforeUnmount(() => {
    cancelAnimationFrame(frameHandle);
    stopWatchingPage?.();
  });

  return { isPausedByReader, isHandingOver, togglePause };
}
