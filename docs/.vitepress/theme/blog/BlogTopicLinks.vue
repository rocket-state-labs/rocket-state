<script setup lang="ts">
/**
 * The topics as a row of links, at the top of a list of articles, so a reader can narrow it at
 * once: each topic's name and how many articles it has. `current` marks the topic whose page
 * this is.
 */
import { withBase } from 'vitepress';
import { topicPath } from './site.ts';
import { useBlog } from './useBlog.ts';

defineProps<{ current?: string }>();
const { topicsInUse } = useBlog();
</script>

<template>
  <nav v-if="topicsInUse.length > 0" class="rs-btopiclinks" aria-label="Topics">
    <span class="rs-btopiclinks-label">Topics</span>
    <ul>
      <li v-for="{ topic, count } in topicsInUse" :key="topic.id">
        <a
          :href="withBase(topicPath(topic.id))"
          :aria-current="topic.id === current ? 'page' : undefined"
          :class="{ 'is-current': topic.id === current }"
        >
          {{ topic.name }}
          <span class="rs-btopiclinks-count">{{ count }}</span>
        </a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.rs-btopiclinks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.rs-btopiclinks-label {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-btopiclinks ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-btopiclinks li {
  margin: 0;
}

.rs-btopiclinks a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 8px 0 14px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 99px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
  text-decoration: none;
  transition:
    border-color 0.18s ease,
    transform 0.18s ease;
}

.rs-btopiclinks a:hover {
  border-color: var(--rs-ink);
  transform: translateY(-1px);
}

.rs-btopiclinks a.is-current {
  border-color: var(--rs-orange);
  box-shadow: 0 0 0 3px var(--rs-orange-soft);
}

.rs-btopiclinks a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-btopiclinks-count {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 99px;
  background: var(--rs-paper-tint);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .rs-btopiclinks a {
    transition: none;
  }

  .rs-btopiclinks a:hover {
    transform: none;
  }
}
</style>
