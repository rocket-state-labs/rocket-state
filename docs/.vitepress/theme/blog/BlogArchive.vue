<script setup lang="ts">
/**
 * The articles after the first cards, as a dense list grouped by pillar: the pillar's name as a
 * small heading, then one row per article with its title and reading time, the whole row a link,
 * in the blog's order. Set as considered as the home page's footer lists: the mono labels, the
 * line drawn in orange under the title as the pointer comes on.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import type { BlogPost } from './posts.ts';
import { topicPath } from './site.ts';
import { TOPICS } from './topics.ts';

const props = defineProps<{ posts: BlogPost[] }>();

const pillars = computed(() =>
  TOPICS.map((topic) => ({ topic, posts: props.posts.filter((post) => post.topic === topic.id) })).filter(
    (pillar) => pillar.posts.length > 0,
  ),
);
</script>

<template>
  <div class="rs-barchive">
    <section
      v-for="{ topic, posts: listed } in pillars"
      :key="topic.id"
      class="rs-barchive-pillar"
      :aria-labelledby="`archive-${topic.id}`"
    >
      <h3 :id="`archive-${topic.id}`">
        <a :href="withBase(topicPath(topic.id))">{{ topic.name }}</a>
      </h3>
      <ul>
        <li v-for="post in listed" :key="post.slug">
          <a :href="withBase(post.url)">
            <span class="rs-barchive-title"><span>{{ post.title }}</span></span>
            <span class="rs-barchive-minutes">{{ post.readingMinutes }} min</span>
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.rs-barchive {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 48px;
}

.rs-barchive h3 {
  margin: 0 0 10px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.14em;
  line-height: 1.4;
  text-transform: uppercase;
}

.rs-barchive h3 a {
  color: var(--rs-orange-deep);
  text-decoration: none;
}

.rs-barchive h3 a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.rs-barchive ul {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--rs-border);
}

.rs-barchive li {
  margin: 0;
  border-bottom: 1px solid var(--rs-border);
}

.rs-barchive li a {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: baseline;
  padding: 12px 4px;
  color: var(--rs-text);
  text-decoration: none;
  transition: background-color 0.2s ease;
}

.rs-barchive li a:hover {
  background: var(--rs-paper-tint);
}

.rs-barchive a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
  border-radius: 6px;
}

.rs-barchive-minutes {
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-barchive-title {
  font-family: var(--rs-font-display);
  font-size: 16.5px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
}

/* The line drawn from the left under the title, as the footer's links draw theirs */
.rs-barchive-title span {
  background: linear-gradient(var(--rs-orange), var(--rs-orange)) left 100% / 0 1.5px no-repeat;
  transition: background-size 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-barchive li a:hover .rs-barchive-title span,
.rs-barchive li a:focus-visible .rs-barchive-title span {
  background-size: 100% 1.5px;
}

@media (max-width: 760px) {
  .rs-barchive {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-barchive li a,
  .rs-barchive-title span {
    transition: none;
  }
}
</style>
