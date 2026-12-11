<script setup lang="ts">
/**
 * The two ways in of the Agent arm, side by side: the library the reader has (every library an
 * adapter serves, to `/libraries/`) and Rocket State's own engine (to the quick start). Each door
 * shows the one line that connects its state and the event the agent then reads.
 *
 * The library door steps through the libraries by itself while it is on screen, lighting one
 * logo at a time with its line, as the hero moves from library to library. It starts at the
 * library the visitor picked somewhere on the site, and never picks one itself: only a click
 * does. A reader who asked for less motion gets the first library, still.
 */
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import RocketMark from '../landing/RocketMark.vue';
import { LIBRARIES } from '../libraries/libraries';
import { pickedLibraryId } from '../libraries/pickedLibrary';
import LibraryLogo from './LibraryLogo.vue';
import { agentFactsOf } from './libraryAgentFacts';
import { useInView, usePrefersReducedMotion } from './useInView';

/** How long each library stays lit before the next one. */
const STEP_MILLISECONDS = 2600;

const adapterLibraries = LIBRARIES.filter((library) => library.id !== 'rocket');
const engineFacts = agentFactsOf('rocket');

function startIndex(): number {
  const picked = adapterLibraries.findIndex((library) => library.id === pickedLibraryId.value);
  return Math.max(picked, 0);
}

const root = ref<HTMLElement>();
const isInView = useInView(root);
const prefersReducedMotion = usePrefersReducedMotion();
const shownIndex = ref(startIndex());
const shown = computed(() => adapterLibraries[shownIndex.value]);
const shownFacts = computed(() => agentFactsOf(shown.value.id));

let timer: ReturnType<typeof setInterval> | undefined;

function stopTimer(): void {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

watch(
  () => isInView.value && !prefersReducedMotion.value,
  (isMoving) => {
    stopTimer();
    if (isMoving) {
      timer = setInterval(() => {
        shownIndex.value = (shownIndex.value + 1) % adapterLibraries.length;
      }, STEP_MILLISECONDS);
    }
  },
  { immediate: true },
);

// A pick made elsewhere on the page (a library's icon) moves the door to that library
watch(pickedLibraryId, () => {
  shownIndex.value = startIndex();
});

onBeforeUnmount(stopTimer);
</script>

<template>
  <div ref="root" class="rs-doors vp-raw">
    <a class="rs-door is-library" :href="withBase('/libraries/')">
      <span class="rs-door-kicker">Keep the library you have</span>
      <span class="rs-door-title">Your library, read by your agent</span>
      <span class="rs-door-text">
        One line per store. Your state stays where it is, and none of Rocket State's engine comes into your app.
      </span>
      <span class="rs-door-logos" aria-hidden="true">
        <span
          v-for="(library, index) in adapterLibraries"
          :key="library.id"
          class="rs-door-logo"
          :class="{ 'is-shown': index === shownIndex }"
          :title="library.name"
        >
          <LibraryLogo :id="library.logo" />
        </span>
      </span>
      <span class="rs-door-code" aria-hidden="true">
        <span class="rs-door-code-name">{{ shown.name }}</span>
        <Transition name="rs-door-swap" mode="out-in">
          <span :key="shown.id" class="rs-door-code-lines">
            <code>{{ shownFacts.connect }}</code>
            <span class="rs-door-event"><i />{{ shownFacts.eventType }}</span>
          </span>
        </Transition>
      </span>
      <span class="rs-door-go">
        Find your library
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.5M8.5 4l4 4-4 4" /></svg>
      </span>
    </a>

    <a class="rs-door is-engine dark" :href="withBase('/learn/quickstart')">
      <span class="rs-door-glow" aria-hidden="true" />
      <span class="rs-door-mark" aria-hidden="true"><RocketMark :plays-launch="false" /></span>
      <span class="rs-door-kicker">Or the engine</span>
      <span class="rs-door-title">State built around the server</span>
      <span class="rs-door-text">
        Pods report every write with its origin and every reaction with what woke it, and re-render only what read a change.
      </span>
      <span class="rs-door-code" aria-hidden="true">
        <span class="rs-door-code-name">Rocket State</span>
        <span class="rs-door-code-lines">
          <code>{{ engineFacts.connect }}</code>
          <span class="rs-door-event"><i />{{ engineFacts.eventType }}</span>
        </span>
      </span>
      <span class="rs-door-go">
        Start with the engine
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.5M8.5 4l4 4-4 4" /></svg>
      </span>
    </a>
  </div>
</template>

<style scoped>
.rs-doors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 28px 0 36px;
}

.rs-door {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 22px 22px 20px;
  overflow: hidden;
  border: 1px solid var(--rs-border-strong);
  border-radius: 14px;
  background: var(--rs-paper);
  color: var(--rs-text);
  text-decoration: none;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 14px 30px -14px rgba(22, 24, 28, 0.2);
  transition:
    border-color 0.25s ease,
    transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.25s ease;
}

.rs-door:hover {
  border-color: var(--rs-orange);
  transform: translateY(-2px);
}

.rs-door:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

/* The engine's door is the home page's night sky, in both themes */
.rs-door.is-engine {
  border-color: var(--rs-panel-border);
  background: radial-gradient(120% 90% at 85% 100%, rgba(246, 130, 31, 0.16), transparent 60%), #111317;
  color: var(--rs-panel-bright);
}

.rs-door.is-engine:hover {
  border-color: var(--rs-orange);
}

.rs-door-glow {
  position: absolute;
  right: -40px;
  bottom: -60px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(246, 130, 31, 0.22), transparent 70%);
  pointer-events: none;
}

.rs-door-mark {
  position: absolute;
  top: 16px;
  right: 18px;
  width: 52px;
  opacity: 0.95;
}

/* The mark sits in the corner: the words beside it keep clear of it */
.is-engine .rs-door-kicker,
.is-engine .rs-door-title {
  padding-right: 60px;
}

.rs-door-mark :deep(.rs-mark) {
  display: block;
  width: 100%;
  height: auto;
}

.rs-door-kicker {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-orange-deep);
}

.is-engine .rs-door-kicker {
  color: var(--rs-orange-light);
}

.rs-door-title {
  max-width: 22ch;
  font-family: var(--rs-font-display);
  font-size: 23px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.015em;
}

.rs-door-text {
  font-size: 14.5px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.is-engine .rs-door-text {
  color: var(--rs-panel-text);
}

.rs-door-logos {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.rs-door-logo {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--rs-border);
  border-radius: 9px;
  background: var(--rs-paper-tint);
  opacity: 0.72;
  filter: saturate(0.55);
  transition:
    opacity 0.35s ease,
    filter 0.35s ease,
    border-color 0.35s ease,
    transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.35s ease;
}

.rs-door-logo :deep(.rs-library-logo) {
  margin: 0;
}

.rs-door-logo.is-shown {
  opacity: 1;
  filter: none;
  border-color: var(--rs-orange);
  transform: translateY(-2px);
  box-shadow: 0 0 0 3px var(--rs-orange-soft);
}

.rs-door-code {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: auto;
  padding: 12px 14px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
}

.rs-door-code-name {
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.rs-door-code-lines {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* Room for a call on two lines, so the door keeps its height as the libraries go by */
  min-height: 64px;
}

.rs-door-code code {
  padding: 0;
  background: none;
  color: var(--rs-panel-bright);
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.rs-door-event {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--rs-panel-accent);
}

.rs-door-event i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 6px rgba(246, 130, 31, 0.8);
}

.rs-door-go {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 14.5px;
  color: var(--rs-orange-deep);
}

.is-engine .rs-door-go {
  color: var(--rs-orange-light);
}

.rs-door-go svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-door:hover .rs-door-go svg {
  transform: translateX(3px);
}

.rs-door-swap-enter-active,
.rs-door-swap-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-door-swap-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.rs-door-swap-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

@media (max-width: 720px) {
  .rs-doors {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-door,
  .rs-door-logo,
  .rs-door-go svg {
    transition: none;
  }

  .rs-door:hover {
    transform: none;
  }

  .rs-door-swap-enter-active,
  .rs-door-swap-leave-active {
    transition: none;
  }
}
</style>
