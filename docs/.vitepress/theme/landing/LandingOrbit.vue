<script setup lang="ts">
/**
 * "Launch from any orbit": the places the library runs, the one command that
 * lets an agent watch any of them, and the picture of that (`orbit/OrbitScene.vue`).
 * The badge of whichever runtime the picture is showing lights up in the row.
 */
import { withBase } from 'vitepress';
import { ref } from 'vue';
import OrbitScene from './orbit/OrbitScene.vue';
import RuntimeLogo from './orbit/RuntimeLogo.vue';
import { RUNTIMES } from './orbit/runtimes';
import { useReveal } from './useReveal';

const linkedRuntimeId = ref('');
const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('orbit', root);
</script>

<template>
  <section
    ref="root"
    class="rs-lorbit rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lorbit-inner">
      <header class="rs-lorbit-head">
        <h2 class="rs-rise">Launch from any orbit</h2>
        <ul class="rs-lorbit-runtimes">
          <li
            v-for="(runtime, index) in RUNTIMES"
            :key="runtime.id"
            class="rs-rise"
            :style="{ '--rs-rise-order': 1 + index * 0.6 }"
          >
            <span v-if="index > 0" class="rs-lorbit-plus" aria-hidden="true">
              <svg viewBox="0 0 12 12"><path d="M6 2.5v7M2.5 6h7" /></svg>
            </span>
            <a
              class="rs-lorbit-runtime"
              :class="{ 'is-linked': runtime.id === linkedRuntimeId }"
              :href="withBase(runtime.link)"
            >
              <RuntimeLogo :runtime="runtime.id" />
              {{ runtime.name }}
            </a>
          </li>
        </ul>
      </header>

      <OrbitScene
        :is-revealed="isRevealed"
        :has-arrived="hasArrived"
        :skips-entrance="wasSeenBefore"
        @link="linkedRuntimeId = $event"
      >
        <p class="rs-lorbit-lede rs-rise" style="--rs-rise-order: 3">
          The same state runs in a browser, on a server and on a phone. One command on your
          machine lets your agent read any of them.
        </p>
        <template #after>
          <p class="rs-lorbit-foot rs-rise" style="--rs-rise-order: 6">
            One app reports at a time.
            <a :href="withBase('/learn/practice/mcp')">How the MCP server works</a>
          </p>
        </template>
      </OrbitScene>
    </div>
  </section>
</template>

<style scoped>
.rs-lorbit {
  position: relative;
  overflow: hidden;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper);
}

.rs-lorbit-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 40px var(--rs-gutter) 36px;
}

.rs-lorbit-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px 32px;
  margin-bottom: 12px;
}

.rs-lorbit h2 {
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

/* -------------------------------------------------------------- the runtimes */

.rs-lorbit-runtimes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-lorbit-runtimes li {
  display: flex;
  align-items: center;
  margin: 0;
}

.rs-lorbit-plus {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin: 0 7px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 50%;
  color: var(--rs-text-faint);
}

.rs-lorbit-plus svg {
  width: 9px;
  height: 9px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.rs-lorbit-runtime {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px 5px 6px;
  border: 1px solid var(--rs-border);
  border-radius: 11px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--rs-text);
  text-decoration: none;
  white-space: nowrap;
  transition:
    border-color 0.3s ease,
    box-shadow 0.3s ease,
    transform 0.18s ease;
}

.rs-lorbit-runtime:hover {
  border-color: var(--rs-ink);
  transform: translateY(-1px);
}

.rs-lorbit-runtime:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

/* The one whose satellite holds the link in the picture below */
.rs-lorbit-runtime.is-linked {
  border-color: var(--rs-orange);
  box-shadow: 0 0 0 4px rgba(246, 130, 31, 0.16);
}

.rs-lorbit-runtime .rs-runtime-logo {
  width: 24px;
  height: 24px;
}

.rs-lorbit-lede {
  margin: 0;
  font-size: 17.5px;
  line-height: 1.6;
  color: var(--rs-text-muted);
}

.rs-lorbit-foot {
  margin: -6px 0 0;
  font-size: 13.5px;
  color: var(--rs-text-faint);
}

.rs-lorbit-foot a {
  margin-left: 6px;
  color: var(--rs-text);
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-lorbit-foot a:hover {
  text-decoration-color: var(--rs-text);
}

@media (max-width: 560px) {
  .rs-lorbit-inner {
    padding-top: 44px;
    padding-bottom: 44px;
  }

  .rs-lorbit h2 {
    white-space: normal;
  }

  /* The badges wrap here, and a plus sign left at the start of a line reads as a mistake */
  .rs-lorbit-plus {
    display: none;
  }

  .rs-lorbit-runtimes {
    gap: 8px;
  }

  .rs-lorbit-runtime {
    font-size: 14px;
    padding: 5px 10px 5px 6px;
  }

  .rs-lorbit-runtime .rs-runtime-logo {
    width: 21px;
    height: 21px;
  }

  .rs-lorbit-lede {
    font-size: 16.5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-lorbit-runtime:hover {
    transform: none;
  }
}
</style>
