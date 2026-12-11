<script setup lang="ts">
/**
 * The two ways in, both first-class, in the order the page told them: add the agent tooling
 * to the app you have (the session switch, the one line of the library the reader picked, the
 * command for the agent), then start with the engine, which has the last word. Every line of
 * code is read from the files the code section shows (`stores/samples/`), so the two sections
 * cannot disagree, and each is type-checked.
 *
 * The engine's main button pushes the rocket of the panel while the reader is on it: it says
 * so to the section, which owns the rocket.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import { libraryOf } from '../../libraries/libraries';
import { pickedLibraryId } from '../../libraries/pickedLibrary';
import { rocketStateCallOf } from '../stores/storeCode';
import { sampleOf } from '../stores/storeEvents';

defineEmits<{ push: []; release: [] }>();

/** The library of an app that has one: the one picked, or Redux until then, and when it is ours. */
const FIRST_LIBRARY_ID = 'redux';

const library = computed(() => {
  const pickedId = pickedLibraryId.value;
  return libraryOf(pickedId === undefined || pickedId === 'rocket' ? FIRST_LIBRARY_ID : pickedId);
});

const SESSION_LINE = rocketStateCallOf('session.ts');
const AGENT_COMMAND = 'claude mcp add rocket-state -- npx rocket-state mcp';
const libraryLine = computed(() => rocketStateCallOf(sampleOf(library.value.id).file));
const POD_LINE = rocketStateCallOf('rocket.ts');
</script>

<template>
  <div class="rs-paths">
    <div class="rs-path">
      <div class="rs-path-head">
        <h3>Add it to the app you have</h3>
        <Transition name="rs-path-swap" mode="out-in">
          <span :key="library.id" class="rs-path-library">
            <LibraryLogo :id="library.logo" />
            {{ library.name }}
          </span>
        </Transition>
      </div>
      <ol class="rs-path-steps">
        <li>
          <span>Turn the session on</span>
          <code>{{ SESSION_LINE }}</code>
        </li>
        <li>
          <span>One line per store</span>
          <Transition name="rs-path-swap" mode="out-in">
            <code :key="library.id">{{ libraryLine }}</code>
          </Transition>
        </li>
        <li>
          <span>Give your agent the server</span>
          <code>{{ AGENT_COMMAND }}</code>
        </li>
      </ol>
      <a class="rs-path-link" :href="withBase(library.link)">
        The {{ library.name }} guide
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
      </a>
    </div>

    <div class="rs-path is-engine">
      <div class="rs-path-head">
        <h3>Start with the engine</h3>
        <span class="rs-path-library">
          <LibraryLogo id="rocket" />
          Rocket State
        </span>
      </div>
      <ol class="rs-path-steps">
        <li>
          <span>State your agent can read, from the first line</span>
          <code>{{ POD_LINE }}</code>
        </li>
      </ol>
      <div class="rs-path-actions">
        <a
          class="rs-cta is-primary"
          :href="withBase('/learn/install')"
          @pointerenter="$emit('push')"
          @pointerleave="$emit('release')"
          @focus="$emit('push')"
          @blur="$emit('release')"
        >
          Read the Docs
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
        </a>
        <a class="rs-cta" :href="withBase('/learn/quickstart')">Quick Start</a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rs-paths {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  width: 100%;
}

.rs-path {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px 18px 18px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 16px;
  /* (Opaque enough that the orbits behind pass under it, not through it) */
  background: rgba(26, 28, 33, 0.92);
}

/* The engine's way: the one the page ends on, in the logo's warmth */
.rs-path.is-engine {
  border-color: rgba(246, 130, 31, 0.4);
  background:
    linear-gradient(135deg, rgba(246, 130, 31, 0.12), rgba(246, 130, 31, 0) 60%),
    rgba(26, 28, 33, 0.92);
}

.rs-path-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 14px;
}

.rs-path h3 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.rs-path-library {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-panel-label);
  white-space: nowrap;
}

.rs-path-library :deep(.rs-library-logo) {
  margin: 0;
}

.rs-path-library :deep(.rs-library-logo img) {
  filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.55));
}

.rs-path-library :deep(.rs-library-logo .rs-mark) {
  color: #ffffff;
}

.rs-path-steps {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: rs-path-step;
}

.rs-path-steps li {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin: 0;
  padding-left: 30px;
  counter-increment: rs-path-step;
}

.rs-path-steps li::before {
  content: counter(rs-path-step);
  position: absolute;
  left: 0;
  top: 1px;
  display: grid;
  place-items: center;
  width: 19px;
  height: 19px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 50%;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-panel-label);
}

.rs-path.is-engine .rs-path-steps li {
  padding-left: 0;
}

.rs-path.is-engine .rs-path-steps li::before {
  display: none;
}

.rs-path-steps span {
  font-size: 13.5px;
  color: var(--rs-panel-text);
}

.rs-path-steps code {
  align-self: flex-start;
  max-width: 100%;
  padding: 4px 9px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.25);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-orange-light);
  overflow-wrap: anywhere;
}

.rs-path-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  color: #ffffff;
  text-decoration: none;
}

.rs-path-link svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.18s ease;
}

.rs-path-link:hover svg {
  transform: translateX(3px);
}

.rs-path-link:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 4px;
}

.rs-path-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 2px;
}

.rs-path-swap-enter-active,
.rs-path-swap-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.rs-path-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-path-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 560px) {
  .rs-path {
    padding: 14px 14px 16px;
  }

  .rs-path-actions {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-path-link:hover svg {
    transform: none;
  }

  .rs-path-swap-enter-active,
  .rs-path-swap-leave-active {
    transition: none;
  }
}
</style>
