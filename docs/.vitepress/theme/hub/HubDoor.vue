<script setup lang="ts">
/**
 * The door from a library's pages to Rocket State's own engine: the library's logo beside the
 * engine's mark, what the engine adds for someone who uses that library (the slot), and the two
 * ways in: the "Coming from" guide of that library, and the quickstart. It sells the engine, and
 * says nothing against the library: both run in one app, and report to the one session.
 *
 *     <HubDoor library="redux" guide="/from/redux-toolkit" guide-name="Redux Toolkit">...</HubDoor>
 */
import { ref } from 'vue';
import { withBase } from 'vitepress';
import LibraryLogo from '../components/LibraryLogo.vue';
import RocketMark from '../landing/RocketMark.vue';
import { libraryOf } from '../libraries/libraries';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{
  library: string;
  /** The "Coming from" guide of the library, and the name it is written for. */
  guide: string;
  guideName: string;
  title: string;
}>();

const site = libraryOf(props.library);
const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal('door', root);
</script>

<template>
  <section
    ref="root"
    class="rs-visual vp-raw rs-hub-door rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-hub-door-marks rs-rise" aria-hidden="true">
      <span class="rs-hub-door-tile"><LibraryLogo :id="site.logo" /></span>
      <span class="rs-hub-door-plus">+</span>
      <span class="rs-hub-door-tile is-rocket"><RocketMark :plays-launch="false" /></span>
    </div>
    <h3 class="rs-hub-door-title rs-rise" style="--rs-rise-order: 0.6">{{ title }}</h3>
    <div class="rs-hub-door-text rs-rise" style="--rs-rise-order: 1"><slot /></div>
    <div class="rs-hub-door-links rs-rise" style="--rs-rise-order: 1.4">
      <a class="is-primary" :href="withBase(guide)">
        Coming from {{ guideName }}
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
      </a>
      <a :href="withBase('/learn/quickstart')">Build something in 5 minutes</a>
    </div>
  </section>
</template>

<style scoped>
.rs-hub-door {
  margin: 32px 0;
  padding: 30px 28px 28px;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background:
    radial-gradient(90% 120% at 100% 0%, var(--rs-orange-soft), transparent 55%),
    var(--rs-paper);
  text-align: left;
}

.rs-hub-door-marks {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rs-hub-door-tile {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  box-shadow: 0 14px 26px -14px rgba(22, 24, 28, 0.35);
}

.rs-hub-door-tile :deep(.rs-library-logo) {
  margin: 0;
  width: 28px;
  height: 28px;
}

/* The logo at the tile's size, whatever it is drawn as: a file, React's atom, the rocket */
.rs-hub-door-tile :deep(.rs-library-logo img) {
  max-width: 28px;
  max-height: 28px;
}

.rs-hub-door-tile :deep(.rs-library-logo .rs-react-atom),
.rs-hub-door-tile :deep(.rs-library-logo .rs-mark) {
  width: 28px;
}

.rs-hub-door-tile :deep(.rs-library-logo img) {
  width: 28px;
  height: 28px;
}

.rs-hub-door-tile.is-rocket :deep(svg) {
  width: 34px;
  height: auto;
}

.rs-hub-door-plus {
  font-family: var(--rs-font-display);
  font-size: 18px;
  color: var(--rs-text-ghost);
}

.rs-hub-door-title {
  margin: 20px 0 6px;
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--rs-text);
}

.rs-hub-door-text {
  font-size: 15px;
  line-height: 1.65;
  color: var(--rs-text-muted);
}

.rs-hub-door-text :deep(p) {
  margin: 0 0 10px;
}

.rs-hub-door-text :deep(code) {
  font-family: var(--rs-font-mono);
  font-size: 0.86em;
  color: var(--rs-text);
}

.rs-hub-door-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.rs-hub-door-links a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--rs-text);
  text-decoration: none;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.rs-hub-door-links a:hover {
  border-color: var(--rs-ink);
}

.rs-hub-door-links a.is-primary {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  color: #1a1206;
}

.rs-hub-door-links a.is-primary:hover {
  background: var(--rs-orange-light);
}

.rs-hub-door-links a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-hub-door-links svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.rs-hub-door-links a:hover svg {
  transform: translateX(3px);
}

@media (max-width: 640px) {
  .rs-hub-door {
    padding: 22px 18px 20px;
  }

  .rs-hub-door-links a {
    flex: 1 1 100%;
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-hub-door-links a,
  .rs-hub-door-links svg {
    transition: none;
  }
}
</style>
