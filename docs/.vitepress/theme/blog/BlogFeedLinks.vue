<script setup lang="ts">
/** The feeds, as a line of small links under the index's lede. */
import { withBase } from 'vitepress';
import { JSON_FEED_PATH, RSS_FEED_PATH } from './site.ts';
</script>

<template>
  <p class="rs-bfeedlinks">
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 3.5a9.5 9.5 0 0 1 9.5 9.5M3 7.5A5.5 5.5 0 0 1 8.5 13" />
      <circle cx="3.6" cy="12.4" r="1.3" />
    </svg>
    Follow it by
    <a :href="withBase(RSS_FEED_PATH)">RSS</a>
    or
    <a :href="withBase(JSON_FEED_PATH)">JSON Feed</a>
  </p>
</template>

<style scoped>
.rs-bfeedlinks {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 2px 0 0;
  font-size: 14.5px;
  color: var(--rs-text-faint);
}

.rs-bfeedlinks svg {
  width: 14px;
  height: 14px;
  margin-right: 2px;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
}

.rs-bfeedlinks circle {
  fill: var(--rs-orange);
  stroke: none;
}

.rs-bfeedlinks a {
  color: var(--rs-text);
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-bfeedlinks a:hover {
  text-decoration-color: var(--rs-text);
}
</style>
