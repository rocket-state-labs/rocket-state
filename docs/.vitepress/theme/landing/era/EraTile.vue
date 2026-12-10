<script setup lang="ts">
/**
 * One of the six proofs: a small picture that plays, a name, a sentence, and a
 * link to the page that backs it. While the reader chosen on the left cares
 * about it, it is lit; otherwise it steps back. Its picture plays each time it
 * becomes lit, starting when the wire from the reader's card has reached it.
 */
import { withBase } from 'vitepress';
import type { Component } from 'vue';
import type { Proof } from './eraData';

defineProps<{
  proof: Proof;
  visual: Component;
  isLit: boolean;
  /** Seconds from being lit until the wire arrives: the tile lights, and its picture starts, then. */
  arrivesAfter: number;
  /** How many times the picture has been started; each new count plays it again. 0 is "at rest". */
  playCount: number;
}>();
</script>

<template>
  <a
    class="rs-era-tile"
    :class="{ 'is-lit': isLit }"
    :href="withBase(proof.link)"
    :style="{ '--rs-era-wait': `${arrivesAfter}s` }"
    :data-proof="proof.id"
  >
    <span class="rs-era-tile-visual" :class="{ 'is-playing': playCount > 0 }" aria-hidden="true">
      <component :is="visual" :key="playCount" />
    </span>
    <span class="rs-era-tile-title">
      {{ proof.title }}
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
    </span>
    <span class="rs-era-tile-text">{{ proof.text }}</span>
  </a>
</template>

<style scoped>
.rs-era-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 13px 14px 14px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  color: var(--rs-text);
  text-align: left;
  text-decoration: none;
  /* Stepped back, until the reader chosen cares about it */
  opacity: 0.5;
  filter: saturate(0.15);
  transition:
    opacity 0.4s ease,
    filter 0.4s ease,
    border-color 0.4s ease,
    box-shadow 0.4s ease,
    transform 0.2s ease;
}

/* Lit when the wire arrives, and not before */
.rs-era-tile.is-lit {
  border-color: var(--rs-orange);
  box-shadow:
    0 0 0 4px rgba(246, 130, 31, 0.13),
    0 16px 32px -20px rgba(246, 130, 31, 0.55);
  opacity: 1;
  filter: none;
  transition-delay: var(--rs-era-wait), var(--rs-era-wait), var(--rs-era-wait), var(--rs-era-wait), 0s;
}

.rs-era-tile:hover,
.rs-era-tile:focus-visible {
  opacity: 1;
  filter: none;
  transform: translateY(-2px);
  transition-delay: 0s;
}

.rs-era-tile:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-era-tile-visual {
  display: block;
  height: 84px;
  margin-bottom: 11px;
}

.rs-era-tile-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.rs-era-tile-title svg {
  flex: none;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--rs-text-ghost);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
  transform: translateX(-4px);
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.rs-era-tile:hover .rs-era-tile-title svg,
.rs-era-tile:focus-visible .rs-era-tile-title svg {
  opacity: 1;
  transform: none;
}

.rs-era-tile-text {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .rs-era-tile,
  .rs-era-tile.is-lit,
  .rs-era-tile-title svg {
    transition: none;
  }

  .rs-era-tile:hover {
    transform: none;
  }
}
</style>
