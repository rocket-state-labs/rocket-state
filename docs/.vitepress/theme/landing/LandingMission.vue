<script setup lang="ts">
/**
 * "Every store, one mission control": one app whose state is in every library the site
 * documents and in pods, all reporting to one session, which one agent reads
 * (`mission/MissionScene.vue`). The scene starts once the section has arrived.
 */
import { withBase } from 'vitepress';
import { ref } from 'vue';
import MissionScene from './mission/MissionScene.vue';
import { useReveal } from './useReveal';

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('mission', root);
</script>

<template>
  <section
    ref="root"
    class="rs-lmission rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lmission-inner">
      <header class="rs-lmission-head">
        <h2 class="rs-rise">Every store, one mission control.</h2>
        <p class="rs-rise" style="--rs-rise-order: 1">
          Redux for the cart, TanStack Query for the stock, React's own hooks for a form, pods
          for what is new. Every store reports to the same session, and your agent reads them
          all with the same tools, in the order things happened.
          <a :href="withBase('/learn/practice/adapters')">Keep your state library</a>
        </p>
      </header>
      <div class="rs-rise" style="--rs-rise-order: 2">
        <MissionScene :can-start="hasArrived" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lmission {
  position: relative;
  overflow: hidden;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper);
}

/* The dots of the hero, faint, behind the board */
.rs-lmission::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(circle, var(--rs-border-strong) 1px, transparent 1.4px);
  background-size: 24px 24px;
  -webkit-mask-image: radial-gradient(60% 70% at 40% 60%, #000 0, transparent 75%);
  mask-image: radial-gradient(60% 70% at 40% 60%, #000 0, transparent 75%);
  opacity: 0.55;
  pointer-events: none;
}

.rs-lmission-inner {
  position: relative;
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 44px var(--rs-gutter) 48px;
}

.rs-lmission-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 48px;
  margin-bottom: 28px;
}

.rs-lmission h2 {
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

.rs-lmission-head p {
  flex: 1 1 360px;
  max-width: 520px;
  margin: 0;
  font-size: 16.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-lmission-head a {
  margin-left: 4px;
  color: var(--rs-text);
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-lmission-head a:hover {
  text-decoration-color: var(--rs-text);
}

.rs-lmission-head a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 3px;
}

@media (max-width: 960px) {
  .rs-lmission-head p {
    max-width: none;
  }
}

@media (max-width: 560px) {
  .rs-lmission-inner {
    padding-top: 40px;
    padding-bottom: 44px;
  }

  .rs-lmission h2 {
    white-space: normal;
    text-wrap: balance;
  }

  .rs-lmission-head p {
    font-size: 16px;
  }
}
</style>
