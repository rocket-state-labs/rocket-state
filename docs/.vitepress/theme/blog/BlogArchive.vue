<script setup lang="ts">
/**
 * The older articles, as a dense archive: by year, newest first, one row each with its date,
 * topic, title and reading time, the whole row a link. Set as considered as the home page's
 * footer lists: the mono labels, the line drawn in orange under the title as the pointer comes on.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import type { BlogPost } from './posts.ts';
import { topicOf } from './topics.ts';

const props = defineProps<{ posts: BlogPost[] }>();

const years = computed(() => {
  const byYear = new Map<string, BlogPost[]>();
  for (const post of props.posts) {
    const year = post.date.slice(0, 4);
    byYear.set(year, [...(byYear.get(year) ?? []), post]);
  }
  return [...byYear.entries()].map(([year, posts]) => ({ year, posts }));
});

/** "Dec 11", the year being the heading above. */
function monthAndDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
</script>

<template>
  <div class="rs-barchive">
    <section v-for="group in years" :key="group.year" class="rs-barchive-year" :aria-labelledby="`archive-${group.year}`">
      <h3 :id="`archive-${group.year}`">{{ group.year }}</h3>
      <ul>
        <li v-for="post in group.posts" :key="post.slug">
          <a :href="withBase(post.url)">
            <time :datetime="post.date">{{ monthAndDay(post.date) }}</time>
            <span class="rs-barchive-topic">{{ topicOf(post.topic)?.name }}</span>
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
  display: flex;
  flex-direction: column;
  gap: 36px;
}

.rs-barchive-year {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 0 24px;
}

.rs-barchive h3 {
  margin: 0;
  padding-top: 14px;
  font-family: var(--rs-font-display);
  font-size: 30px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: var(--rs-text);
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

.rs-barchive a {
  display: grid;
  grid-template-columns: 70px 170px minmax(0, 1fr) 64px;
  gap: 16px;
  align-items: baseline;
  padding: 14px 4px;
  color: var(--rs-text);
  text-decoration: none;
  transition: background-color 0.2s ease;
}

.rs-barchive a:hover {
  background: var(--rs-paper-tint);
}

.rs-barchive a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
  border-radius: 6px;
}

.rs-barchive time,
.rs-barchive-minutes {
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  color: var(--rs-text-faint);
}

.rs-barchive-minutes {
  text-align: right;
}

.rs-barchive-topic {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-orange-deep);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-barchive-title {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
}

/* The line drawn from the left under the title, as the footer's links draw theirs */
.rs-barchive-title span {
  background: linear-gradient(var(--rs-orange), var(--rs-orange)) left 100% / 0 1.5px no-repeat;
  transition: background-size 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-barchive a:hover .rs-barchive-title span,
.rs-barchive a:focus-visible .rs-barchive-title span {
  background-size: 100% 1.5px;
}

@media (max-width: 760px) {
  .rs-barchive-year {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .rs-barchive h3 {
    padding-top: 0;
    font-size: 24px;
  }

  .rs-barchive a {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 4px 12px;
    padding: 12px 2px;
  }

  .rs-barchive time {
    grid-row: 1;
  }

  .rs-barchive-topic {
    grid-row: 1;
    grid-column: 2;
    text-align: right;
  }

  .rs-barchive-title {
    grid-column: 1 / -1;
  }

  .rs-barchive-minutes {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-barchive a,
  .rs-barchive-title span {
    transition: none;
  }
}
</style>
