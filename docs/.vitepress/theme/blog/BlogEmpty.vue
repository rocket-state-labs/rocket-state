<script setup lang="ts">
/**
 * The index before the first article is published: where the newest article would stand, a
 * finished panel on the night of the covers (a launch, the releases' drawing) that says the first
 * article is coming and where to read in the meantime.
 */
import { withBase } from 'vitepress';
import BlogCover from './BlogCover.vue';

const WHILE_YOU_WAIT = [
  { text: 'Give your agent your state', link: '/agent/' },
  { text: 'Find your library', link: '/libraries/' },
  { text: 'Meet the engine', link: '/learn/quickstart' },
];
</script>

<template>
  <section class="rs-bempty dark" aria-labelledby="first-article">
    <BlogCover class="rs-bempty-art" slug="blog-before-launch" motif="launch" is-inline />
    <div class="rs-bempty-words">
      <p class="rs-bempty-label">Countdown</p>
      <h2 id="first-article">The first article is on the launch pad.</h2>
      <p>Follow a feed to read it the day it ships. In the meantime, the docs:</p>
      <ul>
        <li v-for="page in WHILE_YOU_WAIT" :key="page.link">
          <a :href="withBase(page.link)">
            {{ page.text }}
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.rs-bempty {
  position: relative;
  display: flex;
  align-items: flex-end;
  min-height: 420px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 26px;
  overflow: hidden;
  background: var(--rs-panel);
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.02),
    0 34px 64px -34px rgba(22, 24, 28, 0.7);
}

.rs-bempty-art {
  position: absolute;
  inset: 0;
  aspect-ratio: auto;
}

/* The words stand on the darker sky at the panel's foot */
.rs-bempty-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 30%, rgba(22, 24, 28, 0.88) 78%);
}

.rs-bempty-words {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 28px 30px 30px;
}

.rs-bempty-label {
  margin: 0;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--rs-orange-light);
}

.rs-bempty h2 {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(26px, 2.6vw, 34px);
  line-height: 1.08;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: #ffffff;
  text-wrap: balance;
}

.rs-bempty-words > p:not(.rs-bempty-label) {
  margin: 0;
  font-size: 15.5px;
  line-height: 1.55;
  color: var(--rs-panel-text);
}

.rs-bempty ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.rs-bempty li {
  margin: 0;
}

.rs-bempty a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: rgba(22, 24, 28, 0.6);
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  color: #ffffff;
  text-decoration: none;
}

.rs-bempty a:hover {
  border-color: var(--rs-orange-light);
}

.rs-bempty a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bempty svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--rs-orange-light);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (max-width: 560px) {
  .rs-bempty {
    min-height: 460px;
    border-radius: 20px;
  }

  .rs-bempty-words {
    padding: 22px 20px 22px;
  }
}
</style>
