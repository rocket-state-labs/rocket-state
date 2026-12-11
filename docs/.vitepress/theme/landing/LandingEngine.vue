<script setup lang="ts">
/**
 * The turn of the page: everything above it works with the reader's own library, everything
 * below it is Rocket State's own engine. A hero of its own, on the night panel of the page's
 * last section: the line that turns, the engine's headline, what it adds, three figures read
 * from the repository (`engine/engineFigures.ts`), and one write seen from inside
 * (`engine/EngineDiagram.vue`), which plays while it is on screen.
 *
 * The panel carries the class `dark`, as the start section's does, so what is inside it takes
 * the dark theme's colours in both themes.
 */
import { withBase } from 'vitepress';
import { computed, ref } from 'vue';
import { useInView } from '../components/useInView';
import EngineDiagram from './engine/EngineDiagram.vue';
import {
  CORE_SIZE_LIMIT,
  LEADING_ROW_COUNT,
  MEASURED_LIBRARY_COUNT,
  REACT_RANGE,
} from './engine/engineFigures';
import { useReveal } from './useReveal';

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('engine', root);
const isInView = useInView(root, 0.2);
const isPlaying = computed(() => hasArrived.value && isInView.value);

const FIGURES = [
  {
    value: String(LEADING_ROW_COUNT),
    label: `benchmark rows where it is ahead of, or level with, all ${MEASURED_LIBRARY_COUNT} libraries measured`,
  },
  { value: CORE_SIZE_LIMIT, label: 'the whole core, gzipped, at most' },
  { value: REACT_RANGE, label: 'React, every stable release tested, one build for all' },
];
</script>

<template>
  <section
    ref="root"
    class="rs-lengine rs-reveal dark"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lengine-glow" aria-hidden="true" />
    <div class="rs-lengine-inner">
      <p class="rs-lengine-turn rs-rise">
        <span>Adapters see your state from outside.</span>
        We also built an engine that shows it from inside.
      </p>

      <div class="rs-lengine-body">
        <div class="rs-lengine-copy">
          <h2 class="rs-rise" style="--rs-rise-order: 1">
            Reactive state for React and <span>TypeScript.</span>
          </h2>
          <p class="rs-lengine-lede rs-rise" style="--rs-rise-order: 2">
            Rocket State's own engine, built from the ground up around the MCP server. Every write
            says who made it and what it woke up, and a change renders the one thing that shows
            it.
          </p>
          <div class="rs-lengine-actions rs-rise" style="--rs-rise-order: 3">
            <a class="rs-cta is-primary" :href="withBase('/learn/quickstart')">
              Meet the engine
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
            </a>
            <a class="rs-cta" :href="withBase('/learn/how-it-works')">How it works</a>
          </div>
        </div>

        <div class="rs-lengine-visual rs-rise" style="--rs-rise-order: 2">
          <EngineDiagram :is-playing="isPlaying" />
        </div>
      </div>

      <dl class="rs-lengine-figures">
        <div
          v-for="(figure, index) in FIGURES"
          :key="figure.label"
          class="rs-rise"
          :style="{ '--rs-rise-order': 4 + index * 0.6 }"
        >
          <dt>{{ figure.label }}</dt>
          <dd>{{ figure.value }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.rs-lengine {
  position: relative;
  overflow: hidden;
  background: var(--rs-panel);
  color: var(--rs-text);
  border-bottom: 1px solid var(--rs-panel-border);
}

/* The dots of the hero, in the night of the panel, and a light rising from below */
.rs-lengine::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(circle, rgba(255, 255, 255, 0.09) 1px, transparent 1.4px);
  background-size: 24px 24px;
  -webkit-mask-image: radial-gradient(70% 80% at 70% 40%, #000 0, transparent 80%);
  mask-image: radial-gradient(70% 80% at 70% 40%, #000 0, transparent 80%);
  pointer-events: none;
}

.rs-lengine-glow {
  position: absolute;
  left: 50%;
  bottom: -70%;
  width: 120%;
  aspect-ratio: 2.4;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(246, 130, 31, 0.3), rgba(246, 130, 31, 0.08) 55%, transparent);
  pointer-events: none;
}

.rs-lengine-inner {
  position: relative;
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 72px var(--rs-gutter) 64px;
}

/* The line that turns the page: what came before, in grey, then what comes now */
.rs-lengine-turn {
  max-width: 760px;
  margin: 0 0 40px;
  padding-left: 16px;
  border-left: 2px solid var(--rs-orange);
  font-family: var(--rs-font-display);
  font-size: clamp(19px, 1.8vw, 23px);
  line-height: 1.4;
  font-weight: 500;
  letter-spacing: -0.02em;
  color: #ffffff;
}

.rs-lengine-turn span {
  color: var(--rs-panel-label);
}

.rs-lengine-body {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1fr);
  gap: 56px;
  align-items: center;
}

.rs-lengine-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 24px;
}

.rs-lengine h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(42px, 4.9vw, 66px);
  line-height: 1.02;
  font-weight: 600;
  letter-spacing: -0.048em;
  color: #ffffff;
  text-wrap: balance;
}

.rs-lengine h2 span {
  color: var(--rs-orange-light);
}

.rs-lengine-lede {
  max-width: 34em;
  margin: 0;
  font-size: 18px;
  line-height: 1.6;
  color: var(--rs-panel-text);
}

.rs-lengine-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.rs-lengine-visual {
  min-width: 0;
  padding: 26px 26px 22px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.02);
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.02),
    0 30px 60px -30px rgba(0, 0, 0, 0.8);
}

.rs-lengine-figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px 32px;
  margin: 56px 0 0;
}

.rs-lengine-figures > div {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  gap: 6px;
  padding-top: 14px;
  border-top: 1px solid var(--rs-panel-border);
}

.rs-lengine-figures dd {
  margin: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(34px, 3.4vw, 46px);
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: #ffffff;
}

.rs-lengine-figures dt {
  font-size: 14px;
  line-height: 1.45;
  color: var(--rs-panel-label);
}

@media (max-width: 1020px) {
  .rs-lengine-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 40px;
  }
}

@media (max-width: 560px) {
  .rs-lengine-inner {
    padding-top: 52px;
    padding-bottom: 48px;
  }

  .rs-lengine-turn {
    margin-bottom: 28px;
  }

  .rs-lengine h2 {
    font-size: 40px;
  }

  .rs-lengine-lede {
    font-size: 16.5px;
  }

  .rs-lengine-visual {
    padding: 16px 14px 14px;
    border-radius: 16px;
  }

  .rs-lengine-figures {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
    margin-top: 40px;
  }
}
</style>
