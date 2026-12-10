<script setup lang="ts">
/**
 * The live code section: the library's syntax, shown by running it. The stage
 * itself is React (`demos/syntax/`), because what it shows is React rendering;
 * this component is its place on the page. React is loaded in the browser only,
 * when the reader comes near the section, so the rest of the page does not wait
 * for it.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useReveal } from './useReveal';

/** The stage is loaded once the section is this close to the screen. */
const LOAD_AHEAD = '500px';

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('syntax', root);

// What the stage waits for before it runs a line by itself: the section being there
const whenArrived = new Promise<void>((resolve) => {
  watch(
    hasArrived,
    (isThere) => {
      if (isThere) {
        resolve();
      }
    },
    { immediate: true },
  );
});

const container = ref<HTMLElement>();
const hasFailed = ref(false);
let unmountStage: (() => void) | undefined;
let observer: IntersectionObserver | undefined;

async function mountStage(): Promise<void> {
  try {
    const { mountDemo } = await import('../demos/mount');
    if (container.value !== undefined) {
      unmountStage = mountDemo('syntax', container.value, { whenArrived });
    }
  } catch (error) {
    hasFailed.value = true;
    console.error(error);
  }
}

onMounted(() => {
  if (container.value === undefined || typeof IntersectionObserver === 'undefined') {
    void mountStage();
    return;
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer?.disconnect();
        void mountStage();
      }
    },
    { rootMargin: LOAD_AHEAD },
  );
  observer.observe(container.value);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  unmountStage?.();
});
</script>

<template>
  <section
    ref="root"
    class="rs-lsyntax rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lsyntax-inner">
      <header class="rs-lsyntax-head">
        <h2 class="rs-rise">Change one thing. One thing renders.</h2>
        <p class="rs-rise" style="--rs-rise-order: 1">
          Not a recording: the library is running in your browser. Run a line and watch what
          renders, and what does not.
        </p>
      </header>
      <div ref="container" class="rs-lsyntax-stage">
        <p v-if="hasFailed" class="rs-lsyntax-fallback">
          The live panel could not start in this browser.
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lsyntax {
  position: relative;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
}

.rs-lsyntax-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 44px var(--rs-gutter) 44px;
}

/* The heading on one line with what it promises beside it, as in the section above */
.rs-lsyntax-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 48px;
  margin-bottom: 20px;
}

.rs-lsyntax h2 {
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

.rs-lsyntax-head p {
  flex: 1 1 360px;
  max-width: 460px;
  margin: 0;
  font-size: 16.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

/* Room for the stage before it has loaded, so the page does not jump when it does */
.rs-lsyntax-stage {
  min-height: 480px;
}

.rs-lsyntax-fallback {
  margin: 0;
  padding: 40px 0;
  color: var(--rs-text-faint);
}

@media (max-width: 960px) {
  .rs-lsyntax-head p {
    max-width: none;
  }

  .rs-lsyntax-stage {
    min-height: 0;
  }
}

@media (max-width: 560px) {
  .rs-lsyntax h2 {
    white-space: normal;
    text-wrap: balance;
  }

  .rs-lsyntax-head p {
    font-size: 16px;
  }
}
</style>
