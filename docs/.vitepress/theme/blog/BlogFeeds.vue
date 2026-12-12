<script setup lang="ts">
/**
 * Ways to follow the blog: its two feeds, and, for a coding agent or a language model, the site's
 * `llms.txt`, which lists every article with its Markdown copy beside it.
 */
import { withBase } from 'vitepress';
import { JSON_FEED_PATH, RSS_FEED_PATH } from './site.ts';

const FEEDS = [
  { name: 'RSS', detail: 'feed.xml', href: RSS_FEED_PATH },
  { name: 'JSON Feed', detail: 'feed.json', href: JSON_FEED_PATH },
  { name: 'For your agent', detail: 'llms.txt', href: '/llms.txt' },
];
</script>

<template>
  <div class="rs-bfeeds">
    <div class="rs-bfeeds-words">
      <h2 class="ignore-header">Follow along</h2>
      <p>Every article in your reader, or in your agent's context: each one is also served as plain Markdown.</p>
    </div>
    <ul>
      <li v-for="feed in FEEDS" :key="feed.href">
        <a :href="withBase(feed.href)" target="_blank" rel="noopener">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 3.5a9.5 9.5 0 0 1 9.5 9.5M3 7.5A5.5 5.5 0 0 1 8.5 13" />
            <circle cx="3.6" cy="12.4" r="1.3" />
          </svg>
          <span>{{ feed.name }}</span>
          <code>{{ feed.detail }}</code>
        </a>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.rs-bfeeds {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 20px 40px;
  padding: 26px 28px;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background:
    radial-gradient(50% 120% at 100% 50%, var(--rs-orange-soft), transparent 70%),
    var(--rs-paper-tint);
}

.rs-bfeeds h2 {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--rs-text);
}

.rs-bfeeds p {
  max-width: 34em;
  margin: 6px 0 0;
  font-size: 15px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-bfeeds ul {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-bfeeds li {
  margin: 0;
}

.rs-bfeeds a {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 42px;
  padding: 0 14px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 11px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  color: var(--rs-text);
  text-decoration: none;
  transition:
    border-color 0.18s ease,
    transform 0.18s ease;
}

.rs-bfeeds a:hover {
  border-color: var(--rs-ink);
  transform: translateY(-1px);
}

.rs-bfeeds a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bfeeds svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
}

.rs-bfeeds circle {
  fill: var(--rs-orange);
  stroke: none;
}

.rs-bfeeds code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 400;
  color: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .rs-bfeeds a:hover {
    transform: none;
  }
}
</style>
